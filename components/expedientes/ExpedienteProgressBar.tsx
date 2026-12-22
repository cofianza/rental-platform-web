/**
 * ExpedienteProgressBar
 * - Quien gestiona (BarraPorEtapa): cuatro pasos fijos, Estudio → Resultado → Contrato → Firma
 *   (reporte de Gerencia, 21-nov, punto 11). El nombre del paso no cambia con la etapa: el estado
 *   lo dice la insignia del encabezado. Solo el resultado se rotula «Segundo firmante» mientras el
 *   estudio espera uno (rotuloPaso).
 * - El prospecto (BarraPorEstado): los siete pasos de su flujo (lib/expedienteProcessStep), según el
 *   estado del expediente y si tiene cita realizada (consulta automática al servicio de citas).
 */

'use client'

import { useEffect, useState } from 'react'
import { IconCheck, IconX } from '@/components/icons'
import { citaService } from '@/services/citaService'
import { contratoService } from '@/services/contratoService'
import type { EstadoExpediente } from '@/lib/constants'
import { cn } from '@/lib/utils'
import { PROCESS_STEPS, getProcessStep } from '@/lib/expedienteProcessStep'
import { useRefrescoExpediente } from '@/components/expedientes/ExpedienteRefresco'
import { mensajeCondicionCoarrendatario } from '@/components/expedientes/textoVisible'
import { PASOS_DETALLE, PASO_DE_ETAPA, rotuloPaso, tonoDelPaso, type EtapaEstudio } from '@/hooks/useEtapaEstudio'

export interface ExpedienteProgressBarProps {
  expedienteId: string
  estadoActual: EstadoExpediente
  /** Estado anterior a la cancelacion. Cuando esta presente, el stepper marca
   *  los pasos hasta ese estado como completados y los siguientes en rojo
   *  (no completados). Sin esto, un expediente cancelado se ve identico a uno
   *  cerrado naturalmente — todos los pasos en verde. */
  estadoPreCancelacion?: EstadoExpediente | null
  /** 3.2: la cita se omitió (visita coordinada por fuera) — el paso "Cita
   *  previa" cuenta como resuelto aunque no exista una cita 'realizada'. */
  citaOmitida?: boolean
  /** Condicionado porque el buró no tenía datos (sin score), no por riesgo medio. */
  sinInfoBuro?: boolean
  /** Lo mira el propio solicitante: textos de su ruta (§10/§13), en segunda persona. */
  esProspecto?: boolean
  /** Adenda 3 §6: aprobado con condición de coarrendatario (no lo revisa un analista). */
  conCondicion?: boolean
  /** Adenda 4 V3 §8: la condición es obligatoria; el literal de «Está cerca» no aplica. */
  condicionObligatoria?: boolean
  /** Adenda 4 R3: «Está cerca» con R2: decide un analista; el literal no aplica. */
  condicionDecideAnalista?: boolean
  /**
   * Prospecto, estudio en revisión sin nada que hacer (Cofianza verifica a la otra persona): el texto de la API
   * (`siguiente_accion_texto`), que se muestra bajo «En revisión» en vez del aviso de la condición y su plazo.
   */
  textoRevision?: string | null
  /**
   * Detalle para quien gestiona (revisión del Resumen, 23-oct): pasos con la
   * autorización y el pago, según la etapa real. undefined = la barra de
   * siempre (prospecto); null = la etapa todavía se está leyendo.
   */
  etapa?: EtapaEstudio | null
  /**
   * El nombre de la etapa (el mismo del chip del encabezado). En la barra por etapa no renombra el
   * paso: lo lee el lector de pantalla junto al paso actual y sale cuando todos los pasos están completos.
   */
  etiquetaActual?: string
  className?: string
}

export function ExpedienteProgressBar({
  expedienteId,
  estadoActual,
  estadoPreCancelacion,
  citaOmitida,
  sinInfoBuro,
  esProspecto,
  conCondicion,
  condicionObligatoria,
  condicionDecideAnalista,
  textoRevision,
  etapa,
  etiquetaActual,
  className,
}: ExpedienteProgressBarProps) {
  if (etapa !== undefined && !esProspecto) {
    return <BarraPorEtapa etapa={etapa} conCondicion={!!conCondicion} etiquetaActual={etiquetaActual} className={className} />
  }
  return (
    <BarraPorEstado
      expedienteId={expedienteId}
      estadoActual={estadoActual}
      estadoPreCancelacion={estadoPreCancelacion}
      citaOmitida={citaOmitida}
      sinInfoBuro={sinInfoBuro}
      esProspecto={esProspecto}
      conCondicion={conCondicion}
      condicionObligatoria={condicionObligatoria}
      condicionDecideAnalista={condicionDecideAnalista}
      textoRevision={textoRevision}
      className={className}
    />
  )
}

function BarraPorEtapa({
  etapa,
  conCondicion,
  etiquetaActual,
  className,
}: {
  etapa: EtapaEstudio | null
  /** Condición de coarrendatario (Adenda 3 §6): el resultado se rotula «Segundo firmante». */
  conCondicion: boolean
  etiquetaActual?: string
  className?: string
}) {
  // Mientras se lee la etapa: el espacio de la barra, sin pasos que luego cambien.
  if (etapa === null) return <div className={cn('h-14', className)} aria-hidden="true" />
  // «No habilitar» tras la visita: no hay paso en curso que pintar.
  if (etapa === 'cancelado' || etapa === 'no_habilitada') {
    return (
      <div className={cn('bg-red-50 border border-red-200 rounded-lg p-4', className)}>
        <p className="text-sm font-semibold text-red-700">
          {etapa === 'cancelado' ? 'Estudio cancelado' : 'Evaluación no habilitada'}
        </p>
        <p className="text-xs text-red-600 mt-0.5">
          {etapa === 'cancelado' ? 'Se cerró antes de terminar.' : 'Después de la visita se decidió no continuar.'}
        </p>
      </div>
    )
  }
  const actual = PASO_DE_ETAPA[etapa]
  // El no aprobable marca el resultado en rojo; el resultado vencido (o por vencer sin margen para
  // firmar) ya no sirve: su paso va en gris, como el chip. El nombre del paso no cambia.
  const tono = tonoDelPaso(etapa)
  const total = PASOS_DETALLE.length
  return (
    <div className={cn('w-full', className)}>
      <ol aria-label="Pasos del estudio" className="flex items-start">
        {PASOS_DETALLE.map((paso, idx) => {
          const label = rotuloPaso(idx, etapa, conCondicion)
          const isComplete = idx < actual
          const isCurrent = idx === actual
          const isFailed = isCurrent && tono === 'rojo'
          const isGris = isCurrent && tono === 'gris'
          return (
            <li key={paso} className="flex min-w-0 flex-1 items-start last:flex-none sm:last:flex-1">
              <div className="flex min-w-0 flex-1 flex-col items-center">
                <span
                  className={cn(
                    'flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold sm:h-9 sm:w-9',
                    isComplete && 'bg-primary-700 text-white',
                    isCurrent && !isFailed && !isGris && 'bg-amber-50 text-amber-800 ring-2 ring-amber-500',
                    isGris && 'bg-gray-100 text-gray-700 ring-2 ring-gray-400',
                    isFailed && 'bg-red-50 text-red-700 ring-2 ring-red-400',
                    !isComplete && !isCurrent && 'bg-gray-100 text-gray-500',
                  )}
                  aria-current={isCurrent ? 'step' : undefined}
                >
                  {isComplete ? <IconCheck size={16} /> : isFailed ? <IconX size={16} /> : idx + 1}
                </span>
                <span
                  className={cn(
                    // En el celular los rótulos van en la línea de abajo (el del paso actual).
                    'mt-2 hidden max-w-[7.5rem] text-center text-xs leading-snug sm:block',
                    isFailed ? 'font-semibold text-red-700'
                      : isGris ? 'font-semibold text-gray-700'
                      : isCurrent ? 'font-semibold text-amber-800'
                      : isComplete ? 'font-medium text-gray-700'
                      : 'text-gray-500',
                  )}
                >
                  {label}
                </span>
                <span className="sr-only sm:hidden">
                  {label}
                  {isComplete ? ' (completo)' : isCurrent ? (etiquetaActual ? ` (paso actual: ${etiquetaActual})` : ' (paso actual)') : ''}
                </span>
              </div>
              {idx < total - 1 && (
                <span
                  aria-hidden="true"
                  className={cn('mx-0.5 mt-4 h-0.5 flex-1 rounded sm:mx-1 sm:mt-[18px]', isComplete ? 'bg-primary-600' : 'bg-gray-200')}
                />
              )}
            </li>
          )
        })}
      </ol>
      {/* Celular: el paso actual en una sola línea legible, en vez de un rótulo partido en tres. */}
      <p aria-hidden="true" className="mt-3 text-sm sm:hidden">
        {actual < total ? (
          <>
            <span className="text-gray-500">Paso {actual + 1} de {total}: </span>
            <span className={cn('font-semibold', tono === 'rojo' ? 'text-red-700' : tono === 'gris' ? 'text-gray-700' : 'text-amber-800')}>
              {rotuloPaso(actual, etapa, conCondicion)}
            </span>
          </>
        ) : (
          <span className="font-semibold text-primary-800">{etiquetaActual ?? 'Todos los pasos completos'}</span>
        )}
      </p>
    </div>
  )
}

function BarraPorEstado({
  expedienteId,
  estadoActual,
  estadoPreCancelacion,
  citaOmitida,
  sinInfoBuro,
  esProspecto,
  conCondicion,
  condicionObligatoria,
  condicionDecideAnalista,
  textoRevision,
  className,
}: Omit<ExpedienteProgressBarProps, 'etapa'>) {
  // Refresco en sitio cuando el detalle del estudio recarga.
  const version = useRefrescoExpediente()
  const [citaRealizada, setCitaRealizada] = useState(false)
  // El paso "Firma"/"Listo" NO se refleja en expediente.estado: el expediente
  // sigue en 'aprobado' mientras el contrato se firma, y solo pasa a 'cerrado'
  // al final. Por eso, estando aprobado, miramos el estado del CONTRATO para
  // avanzar el stepper. null = sin override (no aplica / aún sin cargar).
  const [contratoStep, setContratoStep] = useState<number | null>(null)
  // Revisión UX del 2-dic: el contrato va a nombre del segundo firmante y el solicitante no forma parte (lo dice el
  // listado de contratos). Su camino termina en el resultado: la barra no lo deja esperando en «Contrato».
  const [fueraDelContrato, setFueraDelContrato] = useState(false)
  // Al prospecto con el estudio aprobado o cerrado no se le pinta la barra hasta leer el contrato: si no, veía
  // «Contrato» un instante antes de que la barra cambiara.
  const preguntaContrato = !!esProspecto && (estadoActual === 'aprobado' || (estadoActual === 'cerrado' && !estadoPreCancelacion))
  const [contratoLeido, setContratoLeido] = useState(false)

  useEffect(() => {
    let cancelled = false
    citaService.getCitasByExpediente(expedienteId)
      .then((citas) => {
        if (!cancelled) {
          setCitaRealizada(citas.some((c) => c.estado === 'realizada'))
        }
      })
      .catch(() => {})
    return () => { cancelled = true }
  }, [expedienteId, estadoActual, version])

  useEffect(() => {
    // Solo importa en 'aprobado': antes el contrato no existe; en 'cerrado' ya
    // está todo completo (paso 7). Evita fetches innecesarios en otros estados.
    // El prospecto con el estudio cerrado también: si quedó fuera del contrato, la barra termina en el resultado.
    if (estadoActual !== 'aprobado' && !preguntaContrato) {
      setContratoStep(null)
      setFueraDelContrato(false)
      return
    }
    let cancelled = false
    contratoService.getContratosForExpediente(expedienteId, { limit: 20 })
      .then(({ data, meta }) => {
        if (cancelled) return
        setContratoLeido(true)
        setFueraDelContrato(preguntaContrato && meta.fuera_del_contrato === true)
        if (estadoActual !== 'aprobado') {
          setContratoStep(null)
          return
        }
        const firmado = data.some((c) => ['firmado', 'vigente', 'finalizado'].includes(c.estado))
        // firma_incompleta (V3) sigue en la etapa de firma: falta reenviarla.
        const enFirma = data.some((c) => c.estado === 'pendiente_firma' || c.estado === 'firma_incompleta')
        // 6 = Listo, 5 = Firma (índices de PROCESS_STEPS).
        setContratoStep(firmado ? 6 : enFirma ? 5 : null)
      })
      .catch(() => {
        if (cancelled) return
        setContratoStep(null)
        setContratoLeido(true)
      })
    return () => { cancelled = true }
  }, [expedienteId, estadoActual, version, preguntaContrato])

  const isRejected = estadoActual === 'rechazado'
  const isConditioned = estadoActual === 'condicionado'
  const isCancelled = estadoActual === 'cerrado' && !!estadoPreCancelacion
  // "Cita previa" resuelta: cita realizada O cita omitida (3.2, visita
  // coordinada por fuera). Sin el OR, el stepper quedaba atascado en "Cita
  // previa" en la misma pantalla donde el gestor acababa de omitirla.
  const citaResuelta = citaRealizada || !!citaOmitida
  // Si fue cancelado, "currentStep" se calcula desde el estado pre-cancelacion
  // — los pasos completados son hasta ahi, no hasta el final.
  const baseStep = isCancelled
    ? getProcessStep(estadoPreCancelacion!, citaResuelta)
    : getProcessStep(estadoActual, citaResuelta)
  // El estado del contrato puede ADELANTAR el paso (Firma/Listo) cuando el
  // expediente sigue en 'aprobado'. No aplica si el expediente fue cancelado.
  const currentStep = !isCancelled && contratoStep !== null
    ? Math.max(baseStep, contratoStep)
    : baseStep
  // Fuera del contrato: solo los pasos hasta el resultado, todos completos.
  const pasos = fueraDelContrato ? PROCESS_STEPS.slice(0, PROCESS_STEPS.findIndex((p) => p.id === 'contrato')) : PROCESS_STEPS
  const pasoActual = fueraDelContrato ? pasos.length : currentStep

  // Al prospecto (§10/§13): nunca «no aprobado» ni «riesgo medio», ni culpar a
  // la evaluación crediticia (P34). Los textos de su ruta en rutas-resultado.ts
  // del API: 'no_aprobable' y 'en_revision'.
  if (esProspecto && (isRejected || isConditioned)) {
    return (
      <div
        className={cn(
          'rounded-lg p-4 border',
          isRejected ? 'bg-slate-50 border-slate-200 text-slate-700' : 'bg-amber-50 border-amber-200 text-amber-700',
          className,
        )}
      >
        <p className="text-sm font-semibold">
          {isRejected
            ? 'No aprobable por ahora'
            : textoRevision
              ? 'En revisión'
              : conCondicion
                ? condicionObligatoria ? 'Necesita un coarrendatario' : 'Está cerca'
                : 'Estamos revisando su estudio'}
        </p>
        <p className="text-xs mt-0.5">
          {isRejected
            ? 'Con la información disponible hoy no podemos respaldar este estudio. No es una decisión definitiva sobre usted.'
            : textoRevision
              ? textoRevision
              : conCondicion
                ? mensajeCondicionCoarrendatario({ obligatoria: condicionObligatoria, decide_analista: condicionDecideAnalista })
                : 'Una persona de nuestro equipo está revisando su caso. Le escribimos apenas tengamos la respuesta.'}
        </p>
      </div>
    )
  }

  if (isRejected) {
    return (
      <div className={cn('bg-red-50 border border-red-200 rounded-lg p-4', className)}>
        <p className="text-sm font-semibold text-red-700">No aprobado</p>
        {/* Neutro (P34): pudo decidirlo un analista, no solo la evaluación crediticia. */}
        <p className="text-xs text-red-600 mt-0.5">El estudio no quedó aprobado y termina sin contrato.</p>
      </div>
    )
  }

  if (preguntaContrato && !contratoLeido) return <div className={cn('h-14', className)} aria-hidden="true" />

  if (isConditioned) {
    return (
      <div className={cn('bg-amber-50 border border-amber-200 rounded-lg p-4', className)}>
        <p className="text-sm font-semibold text-amber-700">
          {conCondicion ? (condicionObligatoria ? 'Requiere coarrendatario' : 'Aprobado con condición') : 'En revisión'}
        </p>
        <p className="text-xs text-amber-600 mt-0.5">
          {/* Adenda 2 §5: decide solo un analista de Cofianza. */}
          {conCondicion ? 'Espera coarrendatario. En «Resumen» ve qué sigue y el plazo.' : <>{sinInfoBuro ? 'Las centrales de riesgo no tienen información de esta persona (no es un rechazo).' : 'No es un rechazo.'}{' '}
          Lo decide un analista de Cofianza. En «Resumen» ve qué sigue y qué se puede hacer mientras tanto.</>}
        </p>
      </div>
    )
  }

  return (
    <div className={cn('w-full', className)}>
      <div className="flex items-start gap-1">
        {pasos.map((step, idx) => {
          const isComplete = idx < pasoActual
          const isCurrent = idx === pasoActual
          // Si fue cancelado, los pasos no completados se marcan en rojo en
          // lugar de gris claro — comunica visualmente "este paso no se
          // alcanzo porque el expediente fue cancelado".
          const isFailed = isCancelled && !isComplete
          return (
            <div key={step.id} className="flex min-w-0 items-start flex-1">
              <div className="flex flex-col items-center flex-1">
                <div
                  aria-current={isCurrent ? 'step' : undefined}
                  className={cn(
                    'w-7 h-7 shrink-0 sm:w-9 sm:h-9 rounded-full flex items-center justify-center text-xs sm:text-sm font-bold transition-all',
                    isComplete && 'bg-primary-700 text-white',
                    isCurrent && !isFailed && 'bg-amber-100 text-amber-700 ring-2 ring-amber-500',
                    isFailed && 'bg-red-100 text-red-600 ring-2 ring-red-300',
                    !isComplete && !isCurrent && !isFailed && 'bg-gray-100 text-gray-500',
                  )}
                >
                  {isComplete ? (
                    <IconCheck size={18} />
                  ) : isFailed ? (
                    <IconX size={16} />
                  ) : (
                    idx + 1
                  )}
                </div>
                <span
                  className={cn(
                    'text-[10px] mt-1.5 text-center leading-tight max-w-16',
                    !isCurrent && 'max-sm:sr-only',
                    isCurrent && !isFailed ? 'text-amber-700 font-semibold'
                      : isFailed ? 'text-red-600 font-medium'
                      : isComplete ? 'text-primary-700 font-medium'
                      : 'text-gray-500',
                  )}
                >
                  {step.label}
                  {isComplete && <span className="sr-only"> (completo)</span>}
                </span>
              </div>
              {idx < pasos.length - 1 && (
                <div
                  className={cn(
                    'h-0.5 flex-1 mx-0.5 sm:mx-1 mt-[13px] sm:mt-[17px] rounded',
                    isComplete ? 'bg-primary-600'
                      : isFailed ? 'bg-red-200'
                      : 'bg-gray-200',
                  )}
                />
              )}
            </div>
          )
        })}
      </div>
      {/* Celular: con todos los pasos completos no queda ningún rótulo a la vista (solo se ve el del paso actual). */}
      {pasoActual >= pasos.length && (
        <p className="mt-3 text-sm font-semibold text-primary-800 sm:hidden">Todos los pasos completos</p>
      )}
    </div>
  )
}
