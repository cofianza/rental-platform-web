/**
 * Etapa del estudio para el detalle (revisión del Resumen, 23-oct). El estado
 * formal del expediente no alcanza: «borrador» cubre la visita, la
 * autorización, el pago y la consulta. La etapa sale de las mismas lecturas que
 * hacen las tarjetas del Resumen (coalescidas: no son peticiones extra).
 */

'use client'

import { useEffect, useState } from 'react'
import { citaService } from '@/services/citaService'
import { autorizacionService } from '@/services/autorizacionService'
import { pagoEstudioService } from '@/services/pagoEstudioService'
import { estudioService } from '@/services/estudioService'
import { contratoService } from '@/services/contratoService'
import type { EstadoExpediente } from '@/lib/constants'

export {
  calcularEtapa,
  ETAPA_LABEL,
  esEtapaDeTraba,
  etiquetaTraba,
  vigenciaResultado,
  PASOS_DETALLE,
  PASO_DE_ETAPA,
  rotuloPaso,
  tonoDelPaso,
  turnoDeEtapa,
  esEsperaDePersona,
  type DatosEtapa,
  type EtapaEstudio,
  type Turno,
} from '@/lib/etapaEstudio'
import { calcularEtapa, esperaCargaNotariaContratos, type EtapaEstudio } from '@/lib/etapaEstudio'
import { esFallaDeLectura } from '@/lib/erroresApi'

interface ExpedienteEtapa {
  id: string
  estado: EstadoExpediente
  estado_pre_cancelacion?: EstadoExpediente | null
  estudio_habilitado?: boolean
  estudio_rechazado?: boolean | null
  cita_omitida?: boolean
  inmueble?: { id: string } | null
  /** Aprobado con algo que impide el contrato (reporte de Gerencia, 21-nov). Ausente con una API anterior. */
  traba_contrato?: { codigo: string } | null
  /** Reabierto por un reemplazo: espera a la persona nueva (punto 5). Ausente con una API anterior. */
  reapertura_abierta?: boolean
}

/**
 * etapa null mientras carga. `conPago`: el rol puede leer el estado del pago.
 * `version`: el contador de cargas del detalle (la página da el contexto de
 * refresco, así que aquí llega por parámetro). `esperaHasta`: hasta cuándo el
 * titular espera al coarrendatario (Adenda 4 §12), para la franja «Qué sigue».
 * `coaFallido`: la última evaluación del coarrendatario falló (coa_fallido del
 * RPC de la lista): reintentarla es del gestor.
 * `errorEtapa`: una de las lecturas falló y no hay una etapa anterior del mismo
 * estado para mostrar. Tomarla como «no hay» pedía otra vez una autorización o
 * una visita que ya estaban.
 */
export function useEtapaEstudio(
  expediente: ExpedienteEtapa | null,
  conPago: boolean,
  version: number,
): {
  etapa: EtapaEstudio | null
  esperaHasta: string | null
  coaFallido: boolean
  citaActiva: boolean
  firmaNotaria: boolean
  errorEtapa: boolean
} {
  const [leida, setLeida] = useState<{
    /** Estudio, estado y lo que cambia de paso sin cambiar de estado, con lo que se leyó. */
    clave: string | null
    etapa: EtapaEstudio | null
    esperaHasta: string | null
    coaFallido: boolean
    citaActiva: boolean
    firmaNotaria: boolean
    errorEtapa: boolean
  }>({
    clave: null,
    etapa: null,
    esperaHasta: null,
    coaFallido: false,
    citaActiva: false,
    firmaNotaria: false,
    errorEtapa: false,
  })
  const id = expediente?.id
  const estado = expediente?.estado
  const pre = expediente?.estado_pre_cancelacion ?? null
  const habilitado = expediente?.estudio_habilitado ?? false
  const rechazado = !!expediente?.estudio_rechazado
  const citaOmitida = expediente?.cita_omitida ?? false
  const tieneInmueble = !!expediente?.inmueble
  const trabaCodigo = expediente?.traba_contrato?.codigo ?? null
  const reaperturaAbierta = !!expediente?.reapertura_abierta

  useEffect(() => {
    if (!id || !estado) return
    let cancel = false
    let fallo = false
    const clave = [id, estado, habilitado, citaOmitida, reaperturaAbierta].join(':')
    const opcional = <T, V>(lectura: Promise<T>, vacio: V): Promise<T | V> =>
      lectura.catch((err) => {
        if (esFallaDeLectura(err)) fallo = true
        return vacio
      })
    const preDecision = !['aprobado', 'condicionado', 'rechazado', 'cerrado'].includes(estado)
    Promise.all([
      preDecision && !habilitado && tieneInmueble && !citaOmitida
        ? opcional(citaService.getCitasByExpediente(id), [])
        : Promise.resolve([]),
      preDecision && habilitado ? opcional(autorizacionService.getStatus(id), null) : Promise.resolve(null),
      preDecision && habilitado && conPago ? opcional(pagoEstudioService.getEstado(id), null) : Promise.resolve(null),
      // Condicionado o aprobado: solo por la evaluación del coarrendatario (la misma petición que las tarjetas).
      (preDecision && habilitado) || estado === 'condicionado' || estado === 'aprobado'
        ? // Aprobado: el paso sale del estado y del contrato; que falle esta no puede esconder las acciones.
          estado === 'aprobado'
          ? estudioService.getEstudiosForExpediente(id, 1, 10).catch(() => null)
          : opcional(estudioService.getEstudiosForExpediente(id, 1, 10), null)
        : Promise.resolve(null),
      estado === 'aprobado' ? opcional(contratoService.getContratosForExpediente(id, { limit: 20 }), null) : Promise.resolve(null),
    ]).then(([citas, aut, pago, estudios, contratos]) => {
      if (cancel) return
      if (fallo) {
        // Lo último leído de este mismo estado sigue sirviendo; lo de otro estado diría un paso que ya no es.
        setLeida((prev) => (prev.clave === clave && prev.etapa ? prev : { ...prev, clave, etapa: null, errorEtapa: true }))
        return
      }
      const titular = estudios?.data
        .filter((e) => e.tipo !== 'con_coarrendatario' && e.estado !== 'cancelado')
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())[0]
      const esperaHasta = titular?.espera_autorizacion?.hasta ?? null
      const ultimaCoa = estudios?.data
        .filter((e) => e.tipo === 'con_coarrendatario')
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())[0]
      const etapa = calcularEtapa({
        estado,
        estadoPreCancelacion: pre,
        habilitado,
        estudioRechazado: rechazado,
        citaResuelta: citaOmitida || citas.some((c) => c.estado === 'realizada'),
        tieneInmueble,
        autorizacionEstado: aut?.estado ?? null,
        // Mismo veredicto que la lista (vencido por el reloj o detenido).
        enlaceVencido: !!titular?.expiracion?.expirado,
        pago: pago ? { estado: pago.estado, puede_avanzar: pago.puede_avanzar, paga: pago.paga } : null,
        titularEstado: titular?.estado ?? null,
        pagoPor: titular?.pago_por ?? null,
        esperaHasta,
        contratosEstados: (contratos?.data ?? []).map((c) => c.estado),
        // Con el resultado que envía la API, la etapa sale de él; sin él, del estado (como siempre).
        desenlace: titular?.desenlace ?? null,
        trabaCodigo,
        reaperturaAbierta,
      })
      setLeida({
        clave,
        etapa,
        esperaHasta,
        coaFallido: ultimaCoa?.estado === 'fallido',
        // De la misma lectura de citas: en la visita, «agende» o «márquela como realizada».
        citaActiva: citas.some((c) => c.estado === 'solicitada' || c.estado === 'confirmada'),
        // Adenda 6 §2: de la misma lectura de contratos: el turno es de quien gestiona (cargar el firmado en notaría).
        firmaNotaria: esperaCargaNotariaContratos(contratos?.data ?? []),
        errorEtapa: false,
      })
    })
    return () => {
      cancel = true
    }
  }, [id, estado, pre, habilitado, rechazado, citaOmitida, tieneInmueble, trabaCodigo, reaperturaAbierta, conPago, version])

  return leida
}
