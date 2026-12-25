/**
 * CitaCard — tarjeta individual en el tablero de /citas.
 * Incluye acciones contextuales por estado + flujo de habilitar estudio.
 *
 * TODO: extraer handlers a useCitaActions() y reutilizar también en
 * CitasSection (detalle del expediente). Por ahora duplicamos la lógica
 * porque CitasSection tiene su propio shape de modales y refactorizarla
 * es fuera de scope.
 */

'use client'

import { useState } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/ui'
import { Modal, ModalAcciones, botonModal } from '@/components/ui/Modal'
import { IconLoader, IconCalendar, IconPhone, IconShieldCheck, IconMail, IconId, IconUser } from '@/components/icons'
import { citaService } from '@/services/citaService'
import { expedienteService } from '@/services/expedienteService'
import { useUsuarioVista } from '@/components/expedientes/VerComo'
import { usePuedeEditar } from '@/hooks/usePuedeEditar'
import { formatDateTime } from '@/lib/constants'
import type { ICita } from '@/types/cita'
import { ESTADO_CITA_CONFIG } from '@/types/cita'
import SlotSelector, {
  formatSlotHora,
  formatFechaCompleta,
} from '@/components/citas/SlotSelector'
import { formatNumeroEstudio } from '@/lib/utils'

interface CitaCardProps {
  cita: ICita
  onAction: () => void | Promise<void>
  /** Estado del pago del estudio para este expediente. Solo relevante cuando
   *  cita.estado === 'realizada' y expediente.estudio_habilitado === true.
   *  Pasa null si aún no se ha consultado; undefined si no aplica. */
  pagoEstudioEstado?: string | null
}

type ActionState = 'idle' | 'confirmar' | 'cancelar' | 'realizar' | 'no_asistio' | 'habilitar_estudio'

export function CitaCard({ cita, onAction, pagoEstudioEstado }: CitaCardProps) {
  const userRol = useUsuarioVista()?.rol
  // Gerencia y el miembro «Sólo lectura» ven la cita sin acciones (el API se las niega).
  const puedeEditar = usePuedeEditar()
  const [action, setAction] = useState<ActionState>('idle')
  const [isLoading, setIsLoading] = useState(false)

  // Modo del modal de confirmar: 'aceptar' usa la fecha propuesta tal cual,
  // 'reprogramar' deja al propietario elegir otro slot disponible.
  const [confirmMode, setConfirmMode] = useState<'aceptar' | 'reprogramar'>('aceptar')

  // Slot elegido cuando reprograma. ISO 8601 con offset (lo emite SlotSelector).
  const [slotElegido, setSlotElegido] = useState<string | null>(null)
  const [notasPropietario, setNotasPropietario] = useState('')
  const [motivoCancelacion, setMotivoCancelacion] = useState('')

  const closeModals = () => {
    setAction('idle')
    setConfirmMode('aceptar')
    setSlotElegido(null)
    setNotasPropietario('')
    setMotivoCancelacion('')
  }

  // Mientras se guarda, Escape / la X / «Cancelar» no cierran el diálogo.
  const cerrarSiLibre = () => {
    if (!isLoading) closeModals()
  }

  const runAction = async (fn: () => Promise<unknown>, successMsg: string) => {
    setIsLoading(true)
    try {
      await fn()
      toast.success(successMsg)
      closeModals()
      await onAction()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'No se pudo completar la acción'
      toast.error(msg)
    } finally {
      setIsLoading(false)
    }
  }

  const handleConfirmar = () => {
    // Aceptar: confirma con la fecha propuesta (sin fecha_confirmada — el
    // backend usa la propuesta). Reprogramar: usa endpoint dedicado que
    // valida disponibilidad y dispara aviso 'reprogramada' al solicitante.
    if (confirmMode === 'reprogramar' && !slotElegido) {
      toast.error('Seleccione un horario alternativo')
      return
    }
    return runAction(
      () =>
        confirmMode === 'reprogramar'
          ? citaService.reprogramarCita(cita.id, {
              fecha_confirmada: slotElegido as string,
              notas_propietario: notasPropietario || undefined,
            })
          : citaService.confirmarCita(cita.id, {
              notas_propietario: notasPropietario || undefined,
            }),
      confirmMode === 'reprogramar' ? 'Cita reprogramada' : 'Cita confirmada',
    )
  }

  const handleRealizar = () =>
    runAction(() => citaService.realizarCita(cita.id), 'Cita marcada como realizada')

  const handleNoAsistio = () =>
    runAction(() => citaService.marcarNoAsistio(cita.id), 'Cita marcada como no asistió')

  const handleCancelar = () =>
    runAction(
      () => citaService.cancelarCita(cita.id, { motivo_cancelacion: motivoCancelacion }),
      'Cita cancelada',
    )

  const expediente = cita.expediente
  const inmueble = expediente?.inmueble
  const solicitante = expediente?.solicitante
  const estadoConfig = ESTADO_CITA_CONFIG[cita.estado]
  const fechaRelevante = cita.fecha_confirmada || cita.fecha_propuesta

  // §6.3: habilitar ya no cobra. Al propietario individual se le manda al
  // solicitante el enlace de AUTORIZACION (el cobro se genera cuando firme);
  // a inmobiliaria/admin/operador no se le manda NADA hasta que elija el pago
  // desde el expediente. El texto viejo ("se le enviara el link de pago")
  // describia el orden anterior y dejaba al gestor esperando un cobro.
  const handleHabilitarEstudio = () => {
    if (!expediente) return
    return runAction(
      () => expedienteService.habilitarEstudio(expediente.id),
      userRol === 'propietario'
        ? 'Evaluación habilitada. Al prospecto le llega el enlace para autorizar la consulta'
        : 'Evaluación habilitada. Defina el pago desde el estudio',
    )
  }

  return (
    // El widget "Tus proximas acciones" enlaza a /citas#cita-<id>: sin el ancla
    // el usuario caia arriba del tablero a buscar la cita a ojo.
    <div id={`cita-${cita.id}`} className="scroll-mt-24 bg-white rounded-xl border border-gray-200 p-4 hover:shadow-md transition-shadow">
      {/* Header: número de expediente + estado */}
      <div className="flex items-start justify-between gap-2 mb-3">
        <div className="min-w-0">
          {expediente ? (
            <Link
              href={`/expedientes/${expediente.id}`}
              className="text-xs tabular-nums text-primary-700 hover:underline"
            >
              Estudio {formatNumeroEstudio(expediente.numero)}
            </Link>
          ) : (
            <span className="text-xs text-gray-500">Sin estudio</span>
          )}
          {inmueble && (
            <p className="text-sm font-medium text-gray-900 mt-0.5 truncate" title={inmueble.direccion}>
              {inmueble.direccion}
            </p>
          )}
          {inmueble && (
            <p className="text-xs text-gray-500 truncate">{inmueble.ciudad}</p>
          )}
        </div>
        <span
          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium border shrink-0 ${estadoConfig.color} ${estadoConfig.bgColor}`}
        >
          {estadoConfig.label}
        </span>
      </div>

      {/* Solicitante */}
      {solicitante && (
        <div className="mb-3 text-sm">
          <p className="text-gray-700 truncate font-medium">
            {solicitante.nombre} {solicitante.apellido}
          </p>
          <div className="mt-1 space-y-0.5 text-xs text-gray-500">
            {solicitante.telefono && (
              <p className="flex items-center gap-1">
                <IconPhone size={12} />
                <a href={`tel:${solicitante.telefono}`} className="hover:text-primary-600 hover:underline">
                  {solicitante.telefono}
                </a>
              </p>
            )}
            {solicitante.email && (
              <p className="flex items-center gap-1 truncate">
                <IconMail size={12} className="shrink-0" />
                <a href={`mailto:${solicitante.email}`} className="truncate hover:text-primary-600 hover:underline">
                  {solicitante.email}
                </a>
              </p>
            )}
            {solicitante.numero_documento && (
              <p className="flex items-center gap-1">
                <IconId size={12} className="shrink-0" />
                {(solicitante.tipo_documento ?? '').toUpperCase()} {solicitante.numero_documento}
              </p>
            )}
            {solicitante.ocupacion && (
              <p className="flex items-center gap-1 truncate">
                <IconUser size={12} className="shrink-0" />
                <span className="truncate">{solicitante.ocupacion}</span>
              </p>
            )}
          </div>
        </div>
      )}

      {/* Fecha */}
      {fechaRelevante && (
        <div className="flex items-center gap-1.5 text-xs text-gray-600 mb-3">
          <IconCalendar size={12} />
          {formatDateTime(fechaRelevante)}
        </div>
      )}

      {/* Notas del solicitante */}
      {cita.notas_solicitante && (
        <p className="text-xs text-gray-500 italic line-clamp-2 mb-3" title={cita.notas_solicitante}>
          &quot;{cita.notas_solicitante}&quot;
        </p>
      )}

      {/* Motivo de cancelación */}
      {cita.motivo_cancelacion && (
        <p className="text-xs text-red-600 mt-2 line-clamp-2" title={cita.motivo_cancelacion}>
          Cancelada: {cita.motivo_cancelacion}
        </p>
      )}

      {/* Acciones por estado. 40 px de alto: en el celular son para el dedo. */}
      <div className="flex flex-wrap gap-2 pt-3 border-t border-gray-100">
        {!puedeEditar && (cita.estado === 'solicitada' || cita.estado === 'confirmada') && (
          <span className="text-xs text-gray-500 italic">Solo consulta</span>
        )}
        {puedeEditar && cita.estado === 'solicitada' && (
          <>
            <button
              onClick={() => {
                setConfirmMode('aceptar')
                setAction('confirmar')
              }}
              className="inline-flex min-h-10 flex-1 items-center justify-center px-3 py-1.5 text-xs font-semibold text-white bg-primary-700 rounded-lg hover:bg-primary-800"
            >
              Confirmar
            </button>
            <button
              onClick={() => {
                setConfirmMode('reprogramar')
                setAction('confirmar')
              }}
              className="inline-flex min-h-10 items-center justify-center px-3 py-1.5 text-xs font-semibold text-amber-700 border border-amber-300 rounded-lg hover:bg-amber-50"
            >
              Proponer otro horario
            </button>
            <button
              onClick={() => setAction('cancelar')}
              className="inline-flex min-h-10 items-center justify-center px-3 py-1.5 text-xs font-semibold text-red-600 border border-red-300 rounded-lg hover:bg-red-50"
            >
              Cancelar
            </button>
          </>
        )}

        {puedeEditar && cita.estado === 'confirmada' && (
          <>
            <button
              onClick={() => setAction('realizar')}
              className="inline-flex min-h-10 flex-1 items-center justify-center px-3 py-1.5 text-xs font-semibold text-white bg-primary-700 rounded-lg hover:bg-primary-800"
            >
              Marcar realizada
            </button>
            <button
              onClick={() => setAction('no_asistio')}
              className="inline-flex min-h-10 items-center justify-center px-3 py-1.5 text-xs font-semibold text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50"
            >
              No asistió
            </button>
            <button
              onClick={() => setAction('cancelar')}
              className="inline-flex min-h-10 items-center justify-center px-3 py-1.5 text-xs font-semibold text-red-600 border border-red-300 rounded-lg hover:bg-red-50"
            >
              Cancelar
            </button>
          </>
        )}

        {cita.estado === 'realizada' && expediente && (
          <>
            {expediente.estudio_habilitado ? (
              <>
                <span className="inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-medium text-green-700 bg-green-50 border border-green-200">
                  <IconShieldCheck size={12} />
                  Evaluación habilitada
                </span>
                <PagoEstudioPill
                  estado={pagoEstudioEstado}
                  // Inmobiliaria/admin/operador: el pago lo define el gestor desde
                  // el estudio; «Aún sin pago» no decía que el paso le toca a él.
                  definirPagoHref={userRol !== 'propietario' ? `/expedientes/${expediente.id}` : undefined}
                />
              </>
            ) : expediente.estudio_rechazado ? (
              <span
                className="inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-medium text-gray-700 bg-gray-100 border border-gray-300"
                title={expediente.motivo_estudio_rechazado || 'El propietario decidió no habilitar la evaluación.'}
              >
                Evaluación no habilitada
              </span>
            ) : expediente && puedeEditar ? (
              <button
                onClick={() => setAction('habilitar_estudio')}
                className="flex min-h-10 flex-1 items-center justify-center gap-1 rounded-lg bg-primary-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-primary-800"
              >
                <IconShieldCheck size={12} />
                Habilitar evaluación
              </button>
            ) : null}
          </>
        )}

        {(cita.estado === 'cancelada' || cita.estado === 'no_asistio') && (
          <span className="text-xs text-gray-500 italic">Sin acciones disponibles</span>
        )}
      </div>

      {/* Modal: Confirmar / Reprogramar cita */}
      <Modal
        isOpen={action === 'confirmar'}
        onClose={cerrarSiLibre}
        title={confirmMode === 'reprogramar' ? 'Proponer otro horario' : 'Confirmar cita'}
        description={
          confirmMode === 'reprogramar'
            ? 'Elija un horario disponible. Al guardar, el prospecto recibe un aviso con la nueva fecha.'
            : 'Se confirma en la fecha que propuso el prospecto y se le avisa.'
        }
        size={confirmMode === 'reprogramar' ? 'lg' : 'sm'}
        footer={
          <ModalAcciones>
            <button type="button" onClick={cerrarSiLibre} disabled={isLoading} className={botonModal('secondary')}>
              Cancelar
            </button>
            <button
              type="submit"
              form={`cita-card-confirmar-${cita.id}`}
              disabled={isLoading || (confirmMode === 'reprogramar' && !slotElegido)}
              aria-busy={isLoading || undefined}
              className={botonModal('primary')}
            >
              {isLoading && <IconLoader size={16} className="animate-spin" />}
              {isLoading ? 'Guardando…' : confirmMode === 'reprogramar' ? 'Guardar nuevo horario' : 'Confirmar cita'}
            </button>
          </ModalAcciones>
        }
      >
        <form
          id={`cita-card-confirmar-${cita.id}`}
          noValidate
          onSubmit={(e) => {
            e.preventDefault()
            if (!isLoading) void handleConfirmar()
          }}
          className="space-y-4"
        >
          {/* Resumen del horario propuesto por el solicitante */}
          {cita.fecha_propuesta && (
            <div className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm">
              <p className="text-xs text-gray-600">El prospecto propuso</p>
              <p className="font-medium text-gray-900">
                {formatFechaCompleta(cita.fecha_propuesta)} a las {formatSlotHora(cita.fecha_propuesta)}
              </p>
            </div>
          )}

          {/* Aceptar / reprogramar */}
          <div role="group" aria-label="Qué hacer con el horario" className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {([
              ['aceptar', 'Aceptar este horario'],
              ['reprogramar', 'Proponer otro horario'],
            ] as const).map(([modo, texto]) => (
              <button
                key={modo}
                type="button"
                aria-pressed={confirmMode === modo}
                onClick={() => setConfirmMode(modo)}
                disabled={isLoading}
                className={`min-h-10 rounded-lg border px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 disabled:opacity-50 ${
                  confirmMode === modo
                    ? 'border-primary-600 bg-primary-50 text-primary-900'
                    : 'border-gray-300 bg-white text-gray-700 hover:bg-gray-50'
                }`}
              >
                {texto}
              </button>
            ))}
          </div>

          {/* Selector de slots — solo en modo reprogramar */}
          {confirmMode === 'reprogramar' && inmueble?.id && (
            <div>
              <SlotSelector
                inmuebleId={inmueble.id}
                value={slotElegido}
                onChange={setSlotElegido}
              />
              {slotElegido && (
                <p role="status" className="mt-2 text-sm text-gray-700">
                  Nuevo horario:{' '}
                  <strong>
                    {formatFechaCompleta(slotElegido)} a las {formatSlotHora(slotElegido)}
                  </strong>
                </p>
              )}
            </div>
          )}

          <div>
            <label htmlFor="cita-card-notas-para-el-solicitante-opcional" className="mb-1 block text-sm font-medium text-gray-700">
              Notas para el prospecto <span className="font-normal text-gray-500">(opcional)</span>
            </label>
            <textarea id="cita-card-notas-para-el-solicitante-opcional"
              value={notasPropietario}
              onChange={(e) => setNotasPropietario(e.target.value)}
              rows={3}
              maxLength={2000}
              disabled={isLoading}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 disabled:bg-gray-100"
              placeholder={
                confirmMode === 'reprogramar'
                  ? 'Cuéntele por qué cambia el horario.'
                  : 'Instrucciones, punto de encuentro…'
              }
            />
          </div>
        </form>
      </Modal>

      {/* Modal: Cancelar cita */}
      <Modal
        isOpen={action === 'cancelar'}
        onClose={cerrarSiLibre}
        title="Cancelar cita"
        description="El motivo se le envía a la otra parte y queda en el historial del estudio."
        size="sm"
        footer={
          <ModalAcciones>
            <button type="button" onClick={cerrarSiLibre} disabled={isLoading} className={botonModal('secondary')}>
              Volver
            </button>
            <button
              type="submit"
              form={`cita-card-cancelar-${cita.id}`}
              disabled={isLoading || !motivoCancelacion.trim()}
              aria-busy={isLoading || undefined}
              className={botonModal('danger')}
            >
              {isLoading && <IconLoader size={16} className="animate-spin" />}
              {isLoading ? 'Cancelando…' : 'Cancelar cita'}
            </button>
          </ModalAcciones>
        }
      >
        <form
          id={`cita-card-cancelar-${cita.id}`}
          noValidate
          onSubmit={(e) => {
            e.preventDefault()
            if (!isLoading && motivoCancelacion.trim()) void handleCancelar()
          }}
        >
          <label htmlFor="cita-card-motivo" className="mb-1 block text-sm font-medium text-gray-700">
            Motivo <span className="text-red-600" aria-hidden="true">*</span>
          </label>
          <textarea id="cita-card-motivo"
            value={motivoCancelacion}
            onChange={(e) => setMotivoCancelacion(e.target.value)}
            rows={3}
            maxLength={2000}
            required
            disabled={isLoading}
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 disabled:bg-gray-100"
            placeholder="Ejemplo: imprevisto del propietario; reprogramaremos la visita."
          />
        </form>
      </Modal>

      {/* ConfirmDialog: Realizar */}
      <ConfirmDialog
        isOpen={action === 'realizar'}
        onClose={closeModals}
        onConfirm={handleRealizar}
        title="Marcar cita como realizada"
        message="Confirme que la visita al inmueble se realizó. Después podrá habilitar la evaluación crediticia desde esta misma tarjeta, en el grupo «Realizada»."
        confirmLabel="Marcar realizada"
        isLoading={isLoading}
      />

      {/* ConfirmDialog: No asistió */}
      <ConfirmDialog
        isOpen={action === 'no_asistio'}
        onClose={closeModals}
        onConfirm={handleNoAsistio}
        title="Marcar no asistió"
        message="El prospecto no se presentó a la visita. El estudio quedará registrado y podrá agendar una nueva cita si lo desea."
        confirmLabel="Marcar no asistió"
        variant="danger"
        isLoading={isLoading}
      />

      {/* ConfirmDialog: Habilitar evaluación */}
      <ConfirmDialog
        isOpen={action === 'habilitar_estudio'}
        onClose={closeModals}
        onConfirm={handleHabilitarEstudio}
        title="Habilitar evaluación crediticia"
        message={
          userRol === 'propietario'
            ? 'Se habilitará la evaluación y al prospecto le llegará el enlace para autorizar la consulta en centrales; el cobro va después. ¿Continuar?'
            : 'Se habilitará la evaluación. Al prospecto no le llega nada todavía: después elija en el estudio quién paga (cupo, asumirlo o enviarle el enlace). ¿Continuar?'
        }
        confirmLabel="Habilitar evaluación"
        isLoading={isLoading}
      />
    </div>
  )
}

// ============================================================
// Pill del estado del pago del estudio (mini-badge en la card)
// ============================================================

function PagoEstudioPill({ estado, definirPagoHref }: { estado?: string | null; definirPagoHref?: string }) {
  // null → aún cargando. undefined → no aplica. Skip render.
  if (estado === undefined) return null
  if (estado === null) {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-medium text-gray-500 bg-gray-50 border border-gray-200">
        Pago: …
      </span>
    )
  }

  const config: Record<string, { label: string; className: string }> = {
    completado: {
      label: 'Pago recibido',
      className: 'text-green-700 bg-green-50 border-green-200',
    },
    asumido_inmobiliaria: {
      label: 'Pago: inmobiliaria',
      className: 'text-green-700 bg-green-50 border-green-200',
    },
    pendiente: {
      label: 'Pago pendiente',
      className: 'text-amber-700 bg-amber-50 border-amber-200',
    },
    procesando: {
      label: 'Procesando pago',
      className: 'text-blue-700 bg-blue-50 border-blue-200',
    },
    fallido: {
      label: 'Pago fallido',
      className: 'text-red-700 bg-red-50 border-red-200',
    },
    cancelado: {
      label: 'Pago cancelado',
      className: 'text-gray-600 bg-gray-50 border-gray-200',
    },
    // §6.3: el gestor ya eligió "enviar link al arrendatario", pero el cobro
    // se crea recién cuando el prospecto firma. Sin esta entrada caía en
    // 'Aún sin pago' — idéntico a "nadie ha decidido nada".
    esperando_autorizacion: {
      label: 'Esperando autorización',
      className: 'text-blue-700 bg-blue-50 border-blue-200',
    },
    sin_definir: {
      label: 'Aún sin pago',
      className: 'text-gray-600 bg-gray-50 border-gray-200',
    },
  }

  const pill = config[estado] || config.sin_definir
  if (pill === config.sin_definir && definirPagoHref) {
    return (
      <Link
        href={definirPagoHref}
        className="inline-flex min-h-10 items-center gap-1 px-2 py-1 rounded text-xs font-medium border text-amber-700 bg-amber-50 border-amber-200 hover:underline"
      >
        Falta definir el pago
      </Link>
    )
  }
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-medium border ${pill.className}`}>
      {pill.label}
    </span>
  )
}
