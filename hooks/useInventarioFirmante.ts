'use client'

/**
 * Enlace de quien firma el inventario (módulo de inventario v1.1, numeral 6.3): carga el inventario y guarda las
 * observaciones con sus fotos. La observación y cada foto llevan su id desde el celular: reintentar después de un corte
 * no las duplica (la API reconoce la misma).
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiClientError } from '@/lib/api'
import { esErrorTransitorio, mensajeParaProspecto } from '@/lib/errorMessages'
import { dispositivoId } from '@/lib/inventario/almacen'
import { abrirEnPestana } from '@/lib/utils'
import { CODIGO_TIEMPO_AGOTADO, inventarioFirmanteService } from '@/services/inventarioFirmanteService'
import type { DestinoObservacion, IUbicacion, IVistaFirmante } from '@/types/inventario'

/**
 * La vista con lo que agrega la API de la revisión 2 (ausente en una anterior):
 * - `firma.proceso_cerrado`: no firmó y su proceso en la plataforma de firma ya se cerró (rechazado, vencido, cancelado
 *   o fallido): el enlace de firma que le llegó ya no sirve.
 * - `url_miniatura` en las fotos del asesor (ver `FotoConMiniatura`).
 */
export type VistaFirmante = IVistaFirmante & { firma: IVistaFirmante['firma'] & { proceso_cerrado?: boolean } }

/** Una foto del asesor: `url_miniatura` es el cuadrito; `url`, la foto completa, que se descarga solo al ampliarla. */
export interface FotoConMiniatura {
  id: string
  url: string | null
  url_miniatura?: string | null
}

/** Vigencia que se le da a un enlace firmado de foto (la API los da por 1 h), como en la captura. */
const ENLACE_VIGENTE_MS = 45 * 60 * 1000
type Enlaces = Map<string, { url: string; url_miniatura: string | null; desde: number }>

/**
 * Cada carga trae enlaces firmados nuevos de las mismas fotos: se conservan los anteriores mientras sirvan, para que
 * al recargar la vista (p. ej. tras guardar una observación) el celular no vuelva a descargar todas las fotos.
 */
function conservarEnlaces(v: VistaFirmante, enlaces: Enlaces): VistaFirmante {
  const ahora = Date.now()
  const vistas = new Set<string>()
  const fijar = <F extends FotoConMiniatura>(fotos: F[]): F[] =>
    fotos.map((f) => {
      vistas.add(f.id)
      const previo = enlaces.get(f.id)
      if (previo && ahora - previo.desde < ENLACE_VIGENTE_MS) {
        return { ...f, url: previo.url, url_miniatura: previo.url_miniatura ?? f.url_miniatura ?? null }
      }
      if (f.url) enlaces.set(f.id, { url: f.url, url_miniatura: f.url_miniatura ?? null, desde: ahora })
      return f
    })
  const inv = v.inventario
  const resultado: VistaFirmante = {
    ...v,
    inventario: {
      ...inv,
      espacios: inv.espacios.map((e) => ({
        ...e,
        fotos: fijar(e.fotos),
        ...(e.entrada_fotos ? { entrada_fotos: fijar(e.entrada_fotos) } : {}),
        elementos: e.elementos.map((el) => ({
          ...el,
          fotos: fijar(el.fotos),
          ...(el.entrada ? { entrada: { ...el.entrada, fotos: fijar(el.entrada.fotos) } } : {}),
        })),
      })),
      contadores: inv.contadores.map((c) => ({
        ...c,
        fotos: fijar(c.fotos),
        ...(c.entrada ? { entrada: { ...c.entrada, fotos: fijar(c.entrada.fotos) } } : {}),
      })),
      llaves: inv.llaves.map((l) => ({
        ...l,
        fotos: fijar(l.fotos),
        ...(l.entrada ? { entrada: { ...l.entrada, fotos: fijar(l.entrada.fotos) } } : {}),
      })),
    },
    observaciones: v.observaciones.map((o) => ({ ...o, fotos: fijar(o.fotos) })),
  }
  for (const id of enlaces.keys()) if (!vistas.has(id)) enlaces.delete(id)
  return resultado
}

/** El mensaje para la persona; si la conexión no alcanzó a completar la petición, el del límite de tiempo. */
const mensajeDe = (e: unknown, alterno: string) =>
  e instanceof ApiClientError && e.code === CODIGO_TIEMPO_AGOTADO ? e.message : mensajeParaProspecto(e, alterno)

/** Una foto tomada para la observación (en memoria hasta guardarla). */
export interface FotoObservacion {
  id: string
  bytes: ArrayBuffer
  sha256: string
  capturada_en: string
  ubicacion: IUbicacion
  lado_maximo: number
  /** URL local (blob:) de la miniatura. */
  vista: string
}

export interface ObservacionNueva {
  id: string
  destino: DestinoObservacion
  destino_id: string
  texto: string
  creada_en: string
  fotos: FotoObservacion[]
}

/** Lo que ya llegó de una observación que se está guardando: al reintentar se sigue desde ahí. */
export interface AvanceObservacion {
  observacion: boolean
  fotos: Set<string>
}

/** El error al guardar una observación. `cerradas`: venció el plazo (409 OBSERVACIONES_CERRADAS); la vista ya se recargó. */
export class ErrorObservacion extends Error {
  constructor(
    message: string,
    readonly cerradas: boolean,
  ) {
    super(message)
  }
}

export function useInventarioFirmante(token: string) {
  const [vista, setVista] = useState<VistaFirmante | null>(null)
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<{ mensaje: string; reintentable: boolean; codigo?: string } | null>(null)
  const enlaces = useRef<Enlaces>(new Map())

  const cargar = useCallback(async () => {
    setCargando(true)
    try {
      setVista(conservarEnlaces(await inventarioFirmanteService.ver(token), enlaces.current))
      setError(null)
    } catch (e) {
      setError({
        mensaje: mensajeDe(e, 'Este enlace no es válido.'),
        reintentable: esErrorTransitorio(e),
        codigo: e instanceof ApiClientError ? e.code : undefined,
      })
    } finally {
      setCargando(false)
    }
  }, [token])

  useEffect(() => {
    void cargar()
  }, [cargar])

  /**
   * Guarda la observación y después sus fotos, una a una. `avance` lleva lo que ya llegó (se actualiza aquí). Lanza con
   * el mensaje para la persona si algo no llegó; lo que sí llegó no se vuelve a enviar.
   */
  const guardarObservacion = useCallback(
    async (o: ObservacionNueva, avance: AvanceObservacion): Promise<void> => {
      const dispositivo = dispositivoId()
      try {
        if (!avance.observacion) {
          await inventarioFirmanteService.observar(token, {
            id: o.id,
            destino: o.destino,
            destino_id: o.destino_id,
            texto: o.texto,
            creada_en: o.creada_en,
            dispositivo_id: dispositivo,
          })
          avance.observacion = true
        }
        for (const f of o.fotos) {
          if (avance.fotos.has(f.id)) continue
          await inventarioFirmanteService.subirFoto(
            token,
            o.id,
            {
              id: f.id,
              sha256: f.sha256,
              capturada_en: f.capturada_en,
              lat: f.ubicacion.lat,
              lng: f.ubicacion.lng,
              precision: f.ubicacion.precision,
              dispositivo_id: dispositivo,
              lado_maximo: f.lado_maximo,
            },
            new Blob([f.bytes], { type: 'image/jpeg' }),
          )
          avance.fotos.add(f.id)
        }
      } catch (e) {
        const mensaje = mensajeDe(e, 'No se pudo guardar la observación. Intente de nuevo.')
        const error = new ErrorObservacion(
          avance.observacion && !esErrorTransitorio(e)
            ? `La observación quedó guardada, pero una foto no: ${mensaje}`
            : mensaje,
          e instanceof ApiClientError && e.code === 'OBSERVACIONES_CERRADAS',
        )
        // Venció el plazo: se recarga para que la página lo muestre (y lo que sí quedó guardado) en vez de un «Reintentar»
        // que volvería a fallar.
        if (error.cerradas) await cargar()
        throw error
      }
      // Trae la observación con sus fotos como quedaron en Cofianza.
      await cargar()
    },
    [token, cargar],
  )

  /** 8.1: abre el PDF definitivo (enlace de 10 minutos). Lanza con el mensaje para la persona si no se pudo. */
  /** Abre el PDF definitivo. Si todavía se está generando, devuelve el aviso de la API (no es un error). */
  const abrirDocumento = useCallback(async (): Promise<string | null> => {
    try {
      await abrirEnPestana(async () => (await inventarioFirmanteService.documento(token)).url)
      return null
    } catch (e) {
      if (e instanceof ApiClientError && e.code === 'DOCUMENTO_EN_FIRME_PENDIENTE') return e.message
      throw new Error(mensajeParaProspecto(e, 'No se pudo abrir el documento. Intente de nuevo.'))
    }
  }, [token])

  return { vista, cargando, error, cargar, guardarObservacion, abrirDocumento }
}
