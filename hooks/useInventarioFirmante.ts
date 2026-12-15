'use client'

/**
 * Enlace de quien firma el inventario (módulo de inventario v1.1, numeral 6.3): carga el inventario y guarda las
 * observaciones con sus fotos. La observación y cada foto llevan su id desde el celular: reintentar después de un corte
 * no las duplica (la API reconoce la misma).
 */

import { useCallback, useEffect, useState } from 'react'
import { ApiClientError } from '@/lib/api'
import { esErrorTransitorio, mensajeParaProspecto } from '@/lib/errorMessages'
import { dispositivoId } from '@/lib/inventario/almacen'
import { abrirEnPestana } from '@/lib/utils'
import { inventarioFirmanteService } from '@/services/inventarioFirmanteService'
import type { DestinoObservacion, IUbicacion, IVistaFirmante } from '@/types/inventario'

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
  const [vista, setVista] = useState<IVistaFirmante | null>(null)
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<{ mensaje: string; reintentable: boolean; codigo?: string } | null>(null)

  const cargar = useCallback(async () => {
    setCargando(true)
    try {
      setVista(await inventarioFirmanteService.ver(token))
      setError(null)
    } catch (e) {
      setError({
        mensaje: mensajeParaProspecto(e, 'Este enlace no es válido.'),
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
        const mensaje = mensajeParaProspecto(e, 'No se pudo guardar la observación. Intente de nuevo.')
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
