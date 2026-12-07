/**
 * CoarrendatarioCard — visible para el SOLICITANTE cuando su expediente
 * está en estado 'condicionado' o, desde la Decisión 2 (2026-09-25), aprobado
 * y todavía sin contrato (lo que eso cambia en la prima lo dice la API). La
 * ventana la decide el API (en revisión o aprobado antes del contrato, canal de
 * inmobiliaria: Decisión 4).
 *
 * Gerencia (5-may-2026): nuevo paradigma. Cuando el estudio queda condicionado,
 * en vez de pedir documentos, ofrecemos invitar a un coarrendatario.
 * Cofianza no pide fiador — pide que pongas a la persona con quien vas
 * a vivir y juntos los respaldamos como un solo arrendatario.
 *
 * El formulario de invitación es compartido (CoarrendatarioInviteForm); aquí
 * decidimos visibilidad y mostramos el estado actual de la invitación.
 */

'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { coarrendatarioService, type ICoarrendatario, type IVentanaCoarrendatario } from '@/services/coarrendatarioService'
import { autorizacionService } from '@/services/autorizacionService'
import type { IPerfilProspecto } from '@/types/autorizacion'
import type { ICondicionCoarrendatario } from '@/types/estudio'
import { CoarrendatarioInviteForm } from './CoarrendatarioInviteForm'
import { textoEvaluacionTerminadaSobreAprobado, textoEvaluandoSobreAprobado, type BeneficioPrima } from '@/lib/textosPrima'
import { CoarrendatarioReenviarInvitacion } from './CoarrendatarioReenviarInvitacion'
import { useRefrescoExpediente } from '@/components/expedientes/ExpedienteRefresco'
import { IconRefresh, IconUsers } from '@/components/icons'
import { fechaCondicion, noSeSabeSiCierraAlVencer, seCierraSiVence, siNoAceptaATiempo, textoPlazoInvitadoVencido } from './textoVisible'

/** Antes de que se decida al titular (Adenda 3 V2 §6.1), como CoarrendatarioPropietarioCard. */
const PREVIOS = ['borrador', 'en_revision', 'informacion_incompleta']

interface CoarrendatarioCardProps {
  expedienteId: string
  expedienteEstado: string
  userRol?: string
  onUpdate?: () => void
  /** Adenda 3 §6: la condición del estudio del titular (null = sin condición). */
  condicion?: ICondicionCoarrendatario | null
}

export function CoarrendatarioCard({
  expedienteId,
  expedienteEstado,
  userRol,
  onUpdate,
  condicion = null,
}: CoarrendatarioCardProps) {
  // Refresco en sitio cuando el detalle del estudio recarga.
  const version = useRefrescoExpediente()
  const [coa, setCoa] = useState<ICoarrendatario | null>(null)
  const [loading, setLoading] = useState(true)
  const [errorCarga, setErrorCarga] = useState(false)

  const coaLoadedRef = useRef(false)
  const fetchCoa = useCallback(async () => {
    try {
      const data = await coarrendatarioService.getDelExpediente(expedienteId)
      setCoa(data)
      coaLoadedRef.current = true
      setErrorCarga(false)
    } catch {
      // No borrar la card por un error transitorio del polling: solo dejamos
      // null si nunca llegó a cargar.
      if (!coaLoadedRef.current) {
        setCoa(null)
        setErrorCarga(true)
      }
    } finally {
      setLoading(false)
    }
  }, [expedienteId])

  useEffect(() => { fetchCoa() }, [fetchCoa, version])

  // Si se puede invitar y si la invitación sigue en pie. undefined = cargando;
  // null = no se pudo leer (se cae a la regla de antes: solo en revisión).
  const aprobado = expedienteEstado === 'aprobado'
  // Con el coarrendatario desde el inicio la invitación sigue en pie antes de
  // decidir al titular: sin la ventana salía «sin efecto» o no salía.
  const antesDeLaDecision = PREVIOS.includes(expedienteEstado)
  const [ventana, setVentana] = useState<IVentanaCoarrendatario | null | undefined>(undefined)
  const fetchVentana = useCallback(() => {
    coarrendatarioService.getVentana(expedienteId).then(setVentana, () => setVentana(null))
  }, [expedienteId])
  useEffect(() => {
    if (expedienteEstado === 'condicionado' || aprobado || antesDeLaDecision) fetchVentana()
    else setVentana(null)
  }, [fetchVentana, version, expedienteEstado, aprobado, antesDeLaDecision])
  const vigente = ventana?.vigente ?? expedienteEstado === 'condicionado'
  // Antes de la decisión el prospecto no invita desde aquí (lo hace al autorizar):
  // el texto del formulario es el de un estudio ya evaluado.
  const puedeInvitar = !antesDeLaDecision && (ventana?.puede_invitar ?? expedienteEstado === 'condicionado')

  // Al autorizar, el prospecto ya escribió nombre/apellido/correo/WhatsApp de
  // la persona con quien va a vivir, y ahí le prometimos que "no tenía que
  // repetir nada". Sin esto la card llegaba en blanco y le tocaba teclearlo
  // todo de nuevo justo cuando acaba de recibir una mala noticia.
  const [intencion, setIntencion] = useState<IPerfilProspecto['coarrendatario_intencion']>(null)
  const [intencionLista, setIntencionLista] = useState(false)
  const intencionPedidaRef = useRef(false)
  useEffect(() => {
    const aplica = !coa && !loading && ventana !== undefined && puedeInvitar && userRol === 'solicitante'
    if (!aplica) { setIntencionLista(true); return }
    if (intencionPedidaRef.current) return
    intencionPedidaRef.current = true
    autorizacionService
      .getStatus(expedienteId)
      .then((a) => setIntencion(a?.perfil_prospecto?.coarrendatario_intencion ?? null))
      .catch(() => setIntencion(null))
      .finally(() => setIntencionLista(true))
  }, [coa, loading, ventana, puedeInvitar, userRol, expedienteId])

  // Polling sutil mientras está pendiente_aceptacion o aceptado (sin resultado)
  // para que el solicitante vea el cambio sin recargar. Una invitación vencida
  // ya no cambia sola (reenviarla llama a fetchCoa) y con la pestaña oculta no
  // se consulta.
  useEffect(() => {
    if (!coa || !vigente) return
    const enEspera =
      (coa.estado === 'pendiente_aceptacion' && !invitacionVencida(coa)) || coa.estado === 'aceptado'
    if (!enEspera) return
    const id = setInterval(() => { if (!document.hidden) fetchCoa() }, 6000)
    return () => clearInterval(id)
  }, [coa, fetchCoa, vigente])

  // Visibilidad: solicitante con la invitación en pie (en revisión, o aprobado
  // antes del contrato). Ya resuelto, solo para decir que su invitación
  // pendiente quedó sin efecto (P3).
  if (loading || ventana === undefined) return null
  if (userRol !== 'solicitante') return null
  // El contrato va a nombre de su segundo firmante y él no forma parte: la tarjeta no tiene nada que decirle (no se
  // muestra ni el nombre de esa persona ni «le contamos por correo»). La tarjeta de su estudio ya le explica la situación.
  if (ventana?.fuera_del_contrato) return null
  if (!vigente && coa?.estado !== 'pendiente_aceptacion') return null

  // Sin leer la invitación no se ofrece invitar a otro: podría ya tener una.
  if (!coa && errorCarga) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 p-4">
        <p className="text-sm text-red-700">No pudimos cargar la información de su coarrendatario.</p>
        <button
          type="button"
          onClick={() => void fetchCoa()}
          className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-red-300 bg-white px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-100"
        >
          <IconRefresh size={16} /> Reintentar
        </button>
      </div>
    )
  }

  // ── Sin coarrendatario: invitar ────────────────────────────────────
  if (!coa) {
    // La API indica que cargar a otra persona pasa por quien gestiona el estudio: aquí no se ofrece.
    if (ventana?.cobra_consulta_adicional) return null
    if (!puedeInvitar) return null
    // Esperamos la intención antes de montar el form: sus campos se
    // inicializan una sola vez y llegar tarde equivale a no traerla.
    if (!intencionLista) return null
    // `id`: el aviso de «aprobado» de la evaluación trae un enlace hasta aquí.
    return (
      <div id="coarrendatario" className="scroll-mt-4">
        <CoarrendatarioInviteForm
          invitar={(input) => coarrendatarioService.invitar(expedienteId, input)}
          audience="solicitante"
          initial={intencion}
          aprobado={aprobado}
          beneficioPrima={ventana?.beneficio_prima?.completo}
          condicion={condicion}
          onInvited={() => { fetchCoa(); fetchVentana(); onUpdate?.() }}
        />
      </div>
    )
  }

  // ── Con coarrendatario invitado: estado actual ─────────────────────
  return (
    <div id="coarrendatario" className="scroll-mt-4 border-2 border-amber-300 bg-amber-50/60 rounded-lg p-5">
      <div className="flex items-start gap-3 mb-3">
        <div className="w-10 h-10 rounded-full bg-amber-100 flex items-center justify-center shrink-0">
          <IconUsers size={20} className="text-amber-700" />
        </div>
        <div className="flex-1 min-w-0">
          <h3 className="text-base font-semibold text-gray-900 mb-0.5">Coarrendatario invitado</h3>
          <p className="text-sm text-gray-700 truncate">
            <strong>{coa.nombre} {coa.apellido}</strong>{coa.email ? ` · ${coa.email}` : ''}
          </p>
        </div>
      </div>

      <EstadoBadge coa={coa} sinEfecto={!vigente} aprobado={aprobado} antesDeLaDecision={antesDeLaDecision} condicion={condicion} beneficioPrima={ventana?.beneficio_prima} />

      {/* Invitación pendiente: el solicitante puede corregirla y reenviarla, o
          cancelarla para invitar a otra persona (P4); con el estudio ya
          resuelto no (P3). El key remonta el form cuando los datos cambian. */}
      {/* Con el plazo de la condición vencido no se ofrece: la API ya no invita (409 CONDICION_COARRENDATARIO_VENCIDA). */}
      {coa.estado === 'pendiente_aceptacion' && vigente && !(!aprobado && condicion && plazoCondicionVencido(condicion)) && (
        <CoarrendatarioReenviarInvitacion
          key={coa.updated_at}
          expedienteId={expedienteId}
          coa={coa}
          onCambio={fetchCoa}
        />
      )}
    </div>
  )
}

// ── Subcomponentes ─────────────────────────────────────────────────

/** El plazo de la condición ya pasó (la API lo marca; entre lecturas, también si la fecha ya llegó). */
function plazoCondicionVencido(c: ICondicionCoarrendatario): boolean {
  return c.vencida || new Date(c.vence_en) <= new Date()
}

/** El enlace de la invitación expira (7 días); reenviarla renueva la fecha. */
function invitacionVencida(coa: ICoarrendatario): boolean {
  return coa.estado === 'pendiente_aceptacion' && new Date(coa.token_expiracion) < new Date()
}

function EstadoBadge({
  coa,
  sinEfecto,
  aprobado,
  antesDeLaDecision,
  condicion,
  beneficioPrima,
}: {
  coa: ICoarrendatario
  sinEfecto: boolean
  aprobado: boolean
  antesDeLaDecision: boolean
  condicion: ICondicionCoarrendatario | null
  /** Lo que la API dice de la prima con coarrendatario (ver lib/textosPrima). */
  beneficioPrima: BeneficioPrima
}) {
  // Con condición no decide un analista: se pondera contra el puntaje objetivo.
  const conCondicion = !aprobado && !!condicion
  const cfg: Record<ICoarrendatario['estado'], { color: string; label: string; mensaje: string }> = {
    pendiente_aceptacion: sinEfecto
      ? {
          color: 'bg-gray-50 border-gray-200 text-gray-900',
          label: 'Invitación sin efecto',
          mensaje: 'Su estudio ya se resolvió, así que esta invitación ya no se puede aceptar.',
        }
      : conCondicion && condicion && plazoCondicionVencido(condicion)
      ? {
          // Antes que «Invitación vencida»: el enlace vence con la condición y reenviarla ya da 409.
          color: 'bg-blue-50 border-blue-200 text-blue-900',
          label: 'Esperando respuesta',
          mensaje: textoPlazoInvitadoVencido(coa.nombre),
        }
      : invitacionVencida(coa)
      ? {
          color: 'bg-amber-50 border-amber-200 text-amber-900',
          label: 'Invitación vencida',
          mensaje: `Venció el ${new Date(coa.token_expiracion).toLocaleDateString('es-CO', { day: 'numeric', month: 'long' })} sin respuesta y el enlace ya no sirve. Reenvíela abajo para que le llegue uno nuevo.`,
        }
      : antesDeLaDecision
      ? {
          color: 'bg-blue-50 border-blue-200 text-blue-900',
          label: 'Esperando que autorice',
          mensaje: `Enviamos la invitación a ${coa.nombre}. Su estudio se decide con los dos apenas autorice; si no lo hace a tiempo, lo decidimos con su información.`,
        }
      : {
          color: 'bg-blue-50 border-blue-200 text-blue-900',
          label: 'Esperando respuesta',
          mensaje:
            conCondicion && condicion
              ? // La consecuencia va con el plazo de la condición: si el enlace vence antes, se reenvía hasta esa fecha
                // (la tarjeta dice «vencida» y ofrece reenviarla).
                `Enviamos la invitación por correo a ${coa.nombre}, que debe aceptarla antes del ${fechaCondicion(
                  condicion.vence_en,
                )}${siNoAceptaATiempo(noSeSabeSiCierraAlVencer(condicion) ? null : seCierraSiVence(condicion) ? 'rechazo' : 'revision')}`
              : `Enviamos la invitación por correo a ${coa.nombre}. Le avisaremos cuando responda.`,
        },
    // Salió del estudio (cambio de persona): la API no la vuelve a mostrar; si llega, se dice sin motivo.
    retirado: {
      color: 'bg-gray-50 border-gray-200 text-gray-900',
      label: 'Ya no hace parte del estudio',
      mensaje: 'Esta persona ya no hace parte de su estudio.',
    },
    aceptado: {
      color: 'bg-blue-50 border-blue-200 text-blue-900',
      label: 'Aceptó la invitación',
      mensaje: aprobado
        ? textoEvaluandoSobreAprobado(beneficioPrima)
        : antesDeLaDecision
          ? 'Estamos haciendo su evaluación crediticia. Su estudio se decide con los resultados de los dos y le avisamos por correo.'
          : conCondicion
          ? 'Estamos procesando su evaluación crediticia. Cuando termine le avisamos el resultado.'
          : 'Estamos procesando su evaluación crediticia. Cuando termine, un analista de Cofianza decide su caso con los dos resultados y le avisamos.',
    },
    rechazado_invitacion: {
      color: 'bg-red-50 border-red-200 text-red-900',
      label: 'Declinó la invitación',
      mensaje: 'La persona declinó. Puede invitar a alguien más.',
    },
    estudio_completado: {
      color: 'bg-green-50 border-green-200 text-green-900',
      label: 'Evaluación completada',
      // Adenda 2 §5: no hay resultado combinado automático; decide un analista.
      // Sobre un aprobado (Decisión 2) su resultado no es del titular (Ley 1266):
      // solo si quedó vinculado, y eso va por correo.
      mensaje: aprobado
        ? textoEvaluacionTerminadaSobreAprobado(beneficioPrima)
        : antesDeLaDecision
          ? 'La evaluación de su coarrendatario terminó. Su estudio se decide con los resultados de los dos y le avisamos por correo.'
          : conCondicion
          ? 'La evaluación de su coarrendatario terminó. Le avisamos el resultado por notificación y correo.'
          : 'La evaluación de su coarrendatario terminó. Un analista de Cofianza decide su caso con los resultados de los dos; le avisamos por notificación y correo.',
    },
  }
  // La aceptación todavía se registra: ni «aceptó» ni evaluación en curso (si no termina, la API la reabre).
  const c = coa.estado === 'aceptado' && coa.aceptacion_en_curso
    ? {
        color: 'bg-blue-50 border-blue-200 text-blue-900',
        label: 'Aceptación en curso',
        mensaje: 'Su coarrendatario respondió la invitación y estamos registrando su aceptación. Puede tardar unos minutos; si no se completa, la invitación vuelve a quedar sin responder.',
      }
    : cfg[coa.estado]
  return (
    // role="status": la tarjeta se actualiza sola (cada pocos segundos) y el cambio de estado se anuncia.
    <div role="status" className={`border rounded-md p-3 ${c.color}`}>
      <p className="text-sm font-medium">{c.label}</p>
      <p className="text-xs mt-1 opacity-90">{c.mensaje}</p>
    </div>
  )
}
