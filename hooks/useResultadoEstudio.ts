'use client'

/**
 * La pantalla de resultado del estudio (Adenda 7 §5). La API decide si rige
 * (`vigente`), qué se muestra y qué se ofrece; aquí se pide, se recarga tras
 * cada acción y se llevan las acciones que no tienen flujo propio.
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { ApiClientError } from '@/lib/api'
import { abrirEnPestana } from '@/lib/utils'
import { resultadoService } from '@/services/resultadoService'
import { estudioService } from '@/services/estudioService'
import { expedienteService } from '@/services/expedienteService'
import { coarrendatarioService, type IInvitarCoarrendatarioInput } from '@/services/coarrendatarioService'
import type { EstadoExpediente, ITransicionDisponible } from '@/types/expediente'
import type { IRespuestaResultado } from '@/types/resultado'

/**
 * Con la Adenda 7 apagada la API responde `{vigente: false}` a todo estudio: se recuerda unos minutos en esta
 * pestaña para no pedirlo antes de cada estudio que se abre. Encendida, se nota a más tardar en ese plazo.
 */
const RECUERDO_APAGADA = 'cofianza:resultado-a7-apagada'
const MINUTOS_RECUERDO = 10

export function apagadaRecordada(): boolean {
  try {
    const hasta = Number(sessionStorage.getItem(RECUERDO_APAGADA))
    return Number.isFinite(hasta) && hasta > Date.now()
  } catch {
    return false
  }
}

export function recordarApagada() {
  try {
    sessionStorage.setItem(RECUERDO_APAGADA, String(Date.now() + MINUTOS_RECUERDO * 60_000))
  } catch {
    // Sin almacenamiento (modo privado estricto): se pregunta cada vez.
  }
}

const mensajeDe = (err: unknown, respaldo: string) => (err instanceof Error && err.message ? err.message : respaldo)

/**
 * `activo` = quien mira gestiona el estudio (inmobiliaria o propietario, también en «ver como»). Inactivo no
 * pide nada. `error` = la API no respondió: la página sigue con el detalle de siempre.
 */
export function useResultadoEstudio(expedienteId: string, activo: boolean) {
  const [recarga, setRecarga] = useState(0)
  const clave = `${expedienteId}|${recarga}`
  const [leido, setLeido] = useState<{ clave: string; resultado: IRespuestaResultado | null; error: boolean } | null>(null)
  // Lo último que se leyó bien: si falla la recarga tras una acción, la pantalla no cambia de golpe a la de antes.
  const ultimo = useRef<{ id: string; resultado: IRespuestaResultado } | null>(null)

  useEffect(() => {
    if (!activo) return
    let vigente = true
    const pedido: Promise<IRespuestaResultado> = apagadaRecordada() ? Promise.resolve({ vigente: false }) : resultadoService.obtener(expedienteId)
    pedido.then(
      (r) => {
        if (!r.vigente) recordarApagada()
        if (!vigente) return
        ultimo.current = { id: expedienteId, resultado: r }
        setLeido({ clave, resultado: r, error: false })
      },
      () => {
        if (!vigente) return
        const previo = ultimo.current?.id === expedienteId ? ultimo.current.resultado : null
        if (previo) toast.error('No pudimos actualizar el estudio. Recargue la página.')
        setLeido({ clave, resultado: previo, error: !previo })
      },
    )
    return () => {
      vigente = false
    }
  }, [activo, expedienteId, clave])

  // Tras una acción se recarga sin volver al esqueleto: se sigue mostrando lo último leído.
  const actual = leido && leido.clave.startsWith(`${expedienteId}|`) ? leido : null
  const recargar = useCallback(() => setRecarga((n) => n + 1), [])
  return {
    resultado: actual?.resultado ?? null,
    error: actual?.error ?? false,
    cargando: activo && !actual,
    recargando: activo && !!actual && actual.clave !== clave,
    recargar,
  }
}

/** Ir solo con la tarifa mensual alta (§3.2) y deshacerla. Cada una recarga la pantalla al terminar. */
export function useTarifaAlta(estudioId: string | null, alTerminar: () => void) {
  const [ocupado, setOcupado] = useState(false)

  const ejecutar = useCallback(
    async (accion: () => Promise<{ crc_error?: string | null }>, hecho: string, respaldo: string): Promise<boolean> => {
      if (!estudioId) return false
      setOcupado(true)
      try {
        const r = await accion()
        toast.success(hecho)
        // La tarifa quedó, pero el certificado no se rehízo: la API dice qué hacer (el contrato lo pide al día).
        if (r.crc_error) toast.warning(r.crc_error, { duration: 12_000 })
        return true
      } catch (err) {
        toast.error(mensajeDe(err, respaldo))
        // Las cifras cambiaron (409 TARIFA_ALTA_CAMBIO) o ya hay contrato: se muestran las de ahora.
        if (err instanceof ApiClientError && err.statusCode === 409) alTerminar()
        return false
      } finally {
        setOcupado(false)
      }
    },
    [alTerminar, estudioId],
  )

  const elegir = useCallback(
    async (cifras: { canon_cop: number; tarifa_mensual_pct: number }) => {
      const ok = await ejecutar(
        () => resultadoService.elegirTarifaAlta(estudioId as string, cifras),
        'El estudio quedó aprobado con la tarifa mensual alta.',
        'No se pudo aprobar con la tarifa alta. Inténtelo de nuevo.',
      )
      if (ok) alTerminar()
      return ok
    },
    [alTerminar, ejecutar, estudioId],
  )

  const deshacer = useCallback(async () => {
    const ok = await ejecutar(
      () => resultadoService.deshacerTarifaAlta(estudioId as string),
      'Se deshizo la tarifa alta: el estudio vuelve a su resultado.',
      'No se pudo deshacer la tarifa alta. Inténtelo de nuevo.',
    )
    if (ok) alTerminar()
    return ok
  }, [alTerminar, ejecutar, estudioId])

  return { elegir, deshacer, ocupado }
}

/** Abrir en otra pestaña el certificado o la constancia de una autorización. */
export function useDocumentosResultado(expedienteId: string) {
  const [abriendo, setAbriendo] = useState<string | null>(null)

  const abrir = useCallback(async (que: string, obtenerUrl: () => Promise<string | null | undefined>, respaldo: string) => {
    setAbriendo(que)
    try {
      if (!(await abrirEnPestana(obtenerUrl))) toast.error(respaldo)
    } catch (err) {
      toast.error(mensajeDe(err, respaldo))
    } finally {
      setAbriendo(null)
    }
  }, [])

  const certificado = useCallback(
    (estudioId: string) =>
      abrir('certificado', async () => (await estudioService.descargarCertificado(estudioId)).url, 'No se pudo abrir el certificado. Inténtelo de nuevo.'),
    [abrir],
  )

  const autorizacion = useCallback(
    (autorizacionId: string) =>
      abrir(
        autorizacionId,
        async () => {
          const url = URL.createObjectURL(await resultadoService.autorizacionPdf(expedienteId, autorizacionId))
          // La pestaña ya lo cargó para entonces; se libera la memoria.
          setTimeout(() => URL.revokeObjectURL(url), 60_000)
          return url
        },
        'No se pudo abrir la autorización. Inténtelo de nuevo.',
      ),
    [abrir, expedienteId],
  )

  return { certificado, autorizacion, abriendo }
}

/** Invitar al primer segundo firmante (§3.1, sin costo): el formulario de siempre, con la llamada de siempre. */
export function useInvitarSegundo(expedienteId: string) {
  return useCallback((input: IInvitarCoarrendatarioInput) => coarrendatarioService.invitar(expedienteId, input), [expedienteId])
}

/**
 * «Cerrar estudio» (no aprobado): las transiciones a `cerrado` que la API ofrece a quien mira, en el modal de
 * siempre. Sin ninguna, se dice que no se puede desde aquí.
 */
export function useCerrarEstudio(expedienteId: string, alTerminar: () => void) {
  const [transiciones, setTransiciones] = useState<ITransicionDisponible[] | null>(null)
  const [pidiendo, setPidiendo] = useState(false)
  const [cerrando, setCerrando] = useState(false)

  const abrir = useCallback(async () => {
    setPidiendo(true)
    try {
      const cierre = (await expedienteService.getTransicionesDisponibles(expedienteId)).filter((t) => t.estado_destino === 'cerrado')
      if (cierre.length === 0) toast.error('Este estudio no se puede cerrar desde aquí. Escríbale a Cofianza si necesita cerrarlo.')
      else setTransiciones(cierre)
    } catch (err) {
      toast.error(mensajeDe(err, 'No se pudo preparar el cierre. Inténtelo de nuevo.'))
    } finally {
      setPidiendo(false)
    }
  }, [expedienteId])

  const confirmar = useCallback(
    async (estadoDestino: EstadoExpediente, comentario: string, etiqueta?: string, _documentos?: string[], _evaluacion?: unknown, motivo?: string) => {
      setCerrando(true)
      try {
        await expedienteService.ejecutarTransicion(expedienteId, { estado_destino: estadoDestino, comentario, etiqueta, motivo })
        toast.success('El estudio quedó cerrado.')
        setTransiciones(null)
        alTerminar()
      } catch (err) {
        toast.error(mensajeDe(err, 'No se pudo cerrar el estudio. Inténtelo de nuevo.'))
        throw err
      } finally {
        setCerrando(false)
      }
    },
    [alTerminar, expedienteId],
  )

  return { transiciones, abrir, cerrar: () => setTransiciones(null), confirmar, pidiendo, cerrando }
}
