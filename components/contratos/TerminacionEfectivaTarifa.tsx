/**
 * TerminacionEfectivaTarifa — plan cobro-tarifa-mensual A5. Cofianza
 * (administrador u operador) registra la fecha real en que terminó el contrato
 * cuando el registro en la plataforma quedó en otra fecha (p. ej. se terminó
 * días después, ya en el mes siguiente). Prevalece sobre la fecha de
 * terminación para el cobro: la API anula las líneas de la tarifa de los meses
 * posteriores (las facturadas quedan para nota crédito). Los avisos «Registre
 * la fecha efectiva de terminación» enlazan aquí.
 */

'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { Modal, ModalAcciones, botonModal } from '@/components/ui/Modal'
import { IconCalendar, IconLoader } from '@/components/icons'
import { formatDate, fechaCompleta } from '@/lib/constants'
import { mesTexto, primerDiaMesSiguiente } from '@/lib/tarifaCobro'
import { tarifaCobroService } from '@/services/tarifaCobroService'

export function TerminacionEfectivaTarifa({
  contratoId,
  actual,
  fechaInicio,
  vigente,
  onRegistrada,
}: {
  contratoId: string
  /** AAAA-MM-DD ya registrada, o null. */
  actual: string | null
  /** AAAA-MM-DD: el contrato no puede terminar antes de empezar. */
  fechaInicio?: string | null
  /** Sigue vigente en la plataforma: la efectiva igual corta la tarifa (terminó en la realidad). */
  vigente: boolean
  onRegistrada: () => void
}) {
  const [abierto, setAbierto] = useState(false)
  const [fecha, setFecha] = useState(actual ?? '')
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const cerrar = () => {
    if (enviando) return
    setError(null)
    setAbierto(false)
  }

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!fechaCompleta(fecha)) return setError('Indique una fecha efectiva de terminación válida.')
    if (fechaInicio && fecha < fechaInicio.slice(0, 10))
      return setError(`La fecha no puede ser anterior al inicio del contrato (${formatDate(fechaInicio.slice(0, 10))}).`)
    setError(null)
    setEnviando(true)
    try {
      const { lineas_anuladas } = await tarifaCobroService.registrarTerminacionEfectiva(contratoId, fecha)
      toast.success(
        lineas_anuladas
          ? `Fecha registrada. Se anuló la tarifa de ${lineas_anuladas} ${lineas_anuladas === 1 ? 'mes posterior' : 'meses posteriores'}.`
          : 'Fecha efectiva de terminación registrada.',
      )
      setAbierto(false)
      onRegistrada()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo registrar la fecha. Intente de nuevo.')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-5">
      <p className="flex items-center gap-1.5 text-sm font-semibold text-gray-900">
        <IconCalendar size={15} className="text-gray-500" />
        Terminación efectiva (tarifa mensual)
      </p>
      <p className="mt-1 text-sm text-gray-600">
        {actual
          ? `Registrada: ${formatDate(actual)}. La tarifa mensual se cobra hasta ese mes, completo.`
          : vigente
            ? 'Si el contrato ya terminó en la realidad aunque aquí siga vigente, registre la fecha: la tarifa mensual se cobra hasta ese mes, completo, y deja de cobrarse después, aunque el contrato siga vigente.'
            : 'Si el contrato terminó en una fecha distinta a la del registro en la plataforma, regístrela: la tarifa mensual se cobra hasta ese mes, completo, y se anula la de los meses siguientes.'}
      </p>
      <button
        type="button"
        onClick={() => {
          setFecha(actual ?? '')
          setAbierto(true)
        }}
        className="mt-3 px-3 py-1.5 text-xs font-semibold text-primary-700 bg-white border border-primary-200 rounded-lg hover:bg-primary-50 min-h-10 sm:min-h-8"
      >
        {actual ? 'Corregir fecha efectiva' : 'Registrar fecha efectiva'}
      </button>

      <Modal
        isOpen={abierto}
        onClose={cerrar}
        title="Fecha efectiva de terminación"
        description="Para el cobro de la tarifa mensual, prevalece sobre la fecha de terminación registrada."
        size="md"
        closeOnBackdrop={false}
        footer={
          <div className="space-y-2">
            {error && (
              <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
                {error}
              </p>
            )}
            <ModalAcciones>
              <button type="button" onClick={cerrar} disabled={enviando} className={botonModal('secondary')}>
                Cancelar
              </button>
              <button type="submit" form="terminacion-efectiva-form" disabled={enviando} aria-busy={enviando || undefined} className={botonModal('primary')}>
                {enviando && <IconLoader size={16} className="animate-spin" aria-hidden="true" />}
                {enviando ? 'Registrando…' : 'Registrar fecha'}
              </button>
            </ModalAcciones>
          </div>
        }
      >
        <form id="terminacion-efectiva-form" onSubmit={enviar} noValidate className="space-y-4">
          <p className="text-sm text-gray-600">
            Las líneas de la tarifa de los meses posteriores se anulan; si ya salieron en una factura, quedan marcadas para
            nota crédito.
          </p>
          <div>
            <label htmlFor="terminacion-efectiva" className="block text-sm font-medium text-gray-700 mb-1">
              Fecha efectiva de terminación <span className="text-red-600" aria-hidden="true">*</span>
            </label>
            <input
              id="terminacion-efectiva"
              type="date"
              value={fecha}
              required
              min={fechaInicio?.slice(0, 10) || undefined}
              onChange={(e) => {
                setFecha(e.target.value)
                setError(null)
              }}
              disabled={enviando}
              aria-describedby={fecha ? 'terminacion-efectiva-efecto' : undefined}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-primary-500 focus:ring-1 focus:ring-primary-500"
            />
            {fecha && (
              <p id="terminacion-efectiva-efecto" className="mt-1 text-xs text-gray-600">
                La tarifa se cobra hasta {mesTexto(fecha)}, completo, y se anula desde {mesTexto(primerDiaMesSiguiente(fecha))}.
              </p>
            )}
          </div>
        </form>
      </Modal>
    </div>
  )
}
