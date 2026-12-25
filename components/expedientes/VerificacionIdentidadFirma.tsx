'use client'

/**
 * Verificación de identidad previa a la firma (Adenda 2 §9), dentro del panel
 * de firmantes del contrato.
 *
 * - El gestor (inmobiliaria/propietario) solo ve si el arrendatario la tiene
 *   pendiente o ya la completó, y puede reenviarle el enlace. El resultado del
 *   cotejo no se le muestra: §9.2 "no se comparte con la inmobiliaria".
 * - El analista de Cofianza ve el resultado y, cuando no quedó limpio, registra
 *   cómo verificó la identidad por otro medio. "Suplantación" cancela el
 *   contrato (el contrato nunca espera a esta revisión).
 */

import { useUsuarioVista } from '@/components/expedientes/VerComo'
import { esRolInterno } from '@/components/expedientes/textoVisible'
import { useState } from 'react'
import { toast } from 'sonner'
import { Modal, ModalAcciones, botonModal } from '@/components/ui/Modal'
import { IconAlertTriangle, IconCheck, IconClock, IconLoader, IconMail, IconShieldCheck } from '@/components/icons'
import { useAuth } from '@/hooks/useAuth'
import { contratoService } from '@/services/contratoService'
import { firmaService } from '@/services/firmaService'
import { formatDateTime } from '@/lib/constants'
import type { IVerificacionIdentidad } from '@/types/firma'
import { useTextoA7 } from '@/components/expedientes/VocabularioA7'

/** Adenda 6.1 §3: cómo terminó el cotejo al firmar (solo Cofianza). Sin revisión del analista: o firma digital o notaría. */
function detalleCotejoFirma(v: IVerificacionIdentidad): { texto: string; tono: 'ok' | 'alerta' | 'error' | 'neutro' } {
  const heredado = v.heredado ? ' (de otro contrato de este estudio: el cotejo se hace una sola vez)' : ''
  switch (v.desenlace) {
    case 'aprobado':
      return { texto: `Cotejo aprobado${heredado}: firma digital.`, tono: 'ok' }
    case 'sin_autorizacion_4a':
      return { texto: `No autorizó el cotejo biométrico (numeral 4A)${heredado}: firma en notaría.`, tono: 'alerta' }
    case 'intentos_agotados':
      return { texto: `Usó ${v.intentos ?? 0} intentos sin un cotejo aprobado${heredado}: firma en notaría.`, tono: 'alerta' }
    case 'no_cotejable':
      return { texto: 'Su tipo de documento no se puede cotejar: firma en notaría.', tono: 'alerta' }
    default:
      return { texto: 'Cotejo terminado.', tono: 'neutro' }
  }
}

function detalleCofianza(v: IVerificacionIdentidad): { texto: string; tono: 'ok' | 'alerta' | 'error' | 'neutro' } {
  if (v.regla === 'adenda61') return detalleCotejoFirma(v)
  if (v.revision === 'suplantacion') return { texto: `Suplantación detectada: ${v.revision_nota ?? ''}`, tono: 'error' }
  if (v.revision === 'confirmada') return { texto: `Identidad confirmada por un analista: ${v.revision_nota ?? ''}`, tono: 'ok' }
  if (v.requiere_analista) {
    const causa = v.estado === 'omitida' ? 'Prefirió que un analista verifique su identidad por otro medio.' : v.motivo ?? 'Sin cotejo biométrico.'
    return { texto: `${causa} Verifique su identidad por otro medio y registre el resultado.`, tono: 'alerta' }
  }
  return { texto: `Identidad verificada con foto${v.similitud != null ? ` (similitud ${v.similitud} %)` : ''}.`, tono: 'ok' }
}

const TONO = {
  ok: 'border-green-200 bg-green-50 text-green-800',
  alerta: 'border-amber-200 bg-amber-50 text-amber-800',
  error: 'border-red-200 bg-red-50 text-red-800',
  neutro: 'border-gray-200 bg-gray-50 text-gray-600',
}

export function VerificacionIdentidadFirma({
  contratoId,
  verificaciones,
  hayFirmantes,
  canManage,
  onChange,
}: {
  contratoId: string
  verificaciones: IVerificacionIdentidad[]
  /** false = aún no hay sobre de Auco (la verificación va primero, o el envío falló). */
  hayFirmantes: boolean
  canManage: boolean
  onChange: () => void
}) {
  const vocab = useTextoA7()
  const { user } = useAuth()
  const esAnalista = user?.rol === 'administrador' || user?.rol === 'operador_analista'
  const esCofianza = esAnalista || user?.rol === 'gerencia_consulta'
  // Con «ver como», el rol simulado decide si se nombra al proveedor de firma.
  const esCofianzaVista = esRolInterno(useUsuarioVista()?.rol)

  const [enviando, setEnviando] = useState(false)
  const [revision, setRevision] = useState<{ v: IVerificacionIdentidad; resultado: 'confirmada' | 'suplantacion' } | null>(null)
  const [nota, setNota] = useState('')
  const [guardando, setGuardando] = useState(false)

  // Decisión del 30-nov-2026: un cotejo que ya no se pide (sin margen para la firma digital) no cuenta como pendiente:
  // no se ofrece «Reenviar enlace» (la API respondería que el contrato va a notaría).
  const pendiente = verificaciones.some((v) => v.estado === 'pendiente' && !v.no_requerida)
  // Adenda 6.1 §3: el cotejo de identidad al firmar (reemplaza la verificación de la Adenda 2 §9).
  const cotejo61 = verificaciones.some((v) => v.regla === 'adenda61')

  // Reenviar el enlace o, si la verificación ya terminó y el sobre no salió
  // (Auco falló), volver a enviarlo: el mismo "Enviar a firma" decide.
  const handleEnviar = async () => {
    setEnviando(true)
    try {
      const res = await contratoService.enviarAFirma(contratoId)
      toast.success(res.message)
      onChange()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo enviar')
    } finally {
      setEnviando(false)
    }
  }

  const handleRevisar = async () => {
    if (!revision) return
    setGuardando(true)
    try {
      const r = await firmaService.revisarIdentidad(contratoId, revision.v.id, { resultado: revision.resultado, nota: nota.trim() })
      toast.success(
        revision.resultado !== 'suplantacion'
          ? 'Identidad confirmada.'
          : r.cancelado
            ? 'Suplantación registrada. El contrato quedó cancelado.'
            : 'Suplantación registrada. El contrato no se canceló porque ya tiene la fianza activa: los administradores decidirán.',
      )
      setRevision(null)
      setNota('')
      onChange()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo guardar la revisión')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <div className="mb-3 rounded-lg border border-gray-200 p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-sm font-semibold text-gray-900">
          <IconShieldCheck size={15} className="text-primary-600" /> {cotejo61 ? 'Cotejo de identidad' : 'Verificación de identidad'}
        </p>
        {canManage && (pendiente || (!hayFirmantes && !verificaciones.some((v) => v.no_requerida))) && (
          <button
            onClick={handleEnviar}
            disabled={enviando}
            className="inline-flex items-center gap-1 rounded-md bg-primary-50 px-2.5 py-1 text-xs font-medium text-primary-700 hover:bg-primary-100 disabled:opacity-50"
          >
            {enviando ? <IconLoader size={12} className="animate-spin" /> : <IconMail size={12} />}
            {pendiente ? 'Reenviar enlace' : 'Enviar a firma'}
          </button>
        )}
      </div>

      <ul className="space-y-2">
        {verificaciones.map((v) => {
          const det = esCofianza && v.estado !== 'pendiente' ? detalleCofianza(v) : null
          return (
            <li key={v.id} className="text-sm">
              <p className="font-medium text-gray-900">
                {v.rol === 'cotitular' ? vocab('Coarrendatario') : 'Arrendatario'} <span className="font-normal text-gray-500">· {v.nombre}</span>
              </p>
              {v.estado === 'pendiente' && v.no_requerida ? (
                // Decisión del 30-nov-2026: sin margen para la firma digital el cotejo ya no se pide (en notaría la
                // identidad la verifica el notario). La notaría la paga el arrendatario (Gerencia, 10-dic-2026).
                <p className="flex items-center gap-1 text-xs text-gray-600">
                  <IconCheck size={11} /> Ya no hace falta: el contrato se firma con firma autenticada en notaría, a costo del arrendatario.
                </p>
              ) : v.estado === 'pendiente' ? (
                <p className="flex items-center gap-1 text-xs text-gray-500">
                  <IconClock size={11} />
                  {v.regla === 'adenda61'
                    ? ` Le enviamos el enlace del cotejo de identidad a ${v.email}. El contrato sale a firma digital cuando todas las personas arrendatarias lo aprueben.`
                    : ` Le enviamos el enlace a ${v.email}. El contrato sale a firma cuando confirme su identidad.`}
                  {v.token_expiracion && ` Vence el ${formatDateTime(v.token_expiracion)}`}
                </p>
              ) : det ? (
                <p className={`mt-1 rounded-md border px-2 py-1.5 text-xs ${TONO[det.tono]}`}>{det.texto}</p>
              ) : v.regla === 'adenda61' ? (
                // A quien tramita no se le dice el resultado del cotejo de nadie (6.1): solo que terminó su paso.
                <p className="flex items-center gap-1 text-xs text-gray-600">
                  <IconCheck size={11} /> Terminó su paso del cotejo de identidad.
                </p>
              ) : (
                <p className="flex items-center gap-1 text-xs text-green-700">
                  <IconCheck size={11} /> Completó la verificación de identidad.
                </p>
              )}
              {!hayFirmantes && v.estado !== 'pendiente' && v.regla !== 'adenda61' && (
                <p className="mt-1 flex items-center gap-1 text-xs text-amber-700">
                  <IconAlertTriangle size={11} /> El contrato no salió a firma{esCofianzaVista ? ' en Auco' : ' electrónica'}. Vuelva a enviarlo.
                </p>
              )}
              {esAnalista && v.requiere_analista && !v.revision && (
                <div className="mt-2 flex flex-wrap gap-2">
                  <button
                    onClick={() => setRevision({ v, resultado: 'confirmada' })}
                    className="inline-flex items-center justify-center rounded-lg min-h-10 bg-primary-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-primary-800"
                  >
                    Identidad confirmada
                  </button>
                  <button
                    onClick={() => setRevision({ v, resultado: 'suplantacion' })}
                    className="rounded-lg border border-red-300 bg-white px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-50 min-h-10 sm:min-h-8"
                  >
                    Suplantación
                  </button>
                </div>
              )}
            </li>
          )
        })}
      </ul>

      <Modal
        isOpen={!!revision}
        onClose={() => { if (!guardando) setRevision(null) }}
        title={revision?.resultado === 'suplantacion' ? 'Registrar suplantación' : 'Confirmar identidad'}
        description={
          revision?.resultado === 'suplantacion'
            ? 'Si el contrato aún no tiene la fianza activa, se cancela; si ya la tiene, se avisa a los administradores para que decidan. Queda registrado quién lo decidió y por qué.'
            : 'Queda registrado quién confirmó la identidad, cuándo y cómo.'
        }
        size="md"
        footer={
          <ModalAcciones>
            <button
              type="button"
              onClick={() => setRevision(null)}
              disabled={guardando}
              className={botonModal('secondary')}
            >
              Cancelar
            </button>
            <button
              type="submit"
              form="revision-identidad-form"
              disabled={guardando || nota.trim().length < 10}
              aria-busy={guardando || undefined}
              className={botonModal(revision?.resultado === 'suplantacion' ? 'danger' : 'primary')}
            >
              {guardando && <IconLoader size={16} className="animate-spin" />}
              {guardando ? 'Guardando…' : revision?.resultado === 'suplantacion' ? 'Registrar suplantación' : 'Confirmar identidad'}
            </button>
          </ModalAcciones>
        }
      >
        <form
          id="revision-identidad-form"
          noValidate
          onSubmit={(e) => {
            e.preventDefault()
            if (!guardando && nota.trim().length >= 10) void handleRevisar()
          }}
        >
          <label htmlFor="nota-identidad" className="mb-1 block text-sm font-medium text-gray-700">
            Cómo verificó la identidad <span className="text-red-600" aria-hidden="true">*</span>
          </label>
          <textarea
            id="nota-identidad"
            value={nota}
            onChange={(e) => setNota(e.target.value)}
            rows={3}
            required
            disabled={guardando}
            aria-describedby="nota-identidad-ayuda"
            placeholder="Por ejemplo: videollamada con la cédula en mano"
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 disabled:bg-gray-100"
          />
          <p id="nota-identidad-ayuda" className="mt-1 text-xs text-gray-500 tabular-nums">
            Mínimo 10 caracteres ({nota.trim().length}/10).
          </p>
        </form>
      </Modal>
    </div>
  )
}
