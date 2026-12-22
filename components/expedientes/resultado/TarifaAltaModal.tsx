'use client'

/**
 * Adenda 7 §3.2-§3.3: aprobar el estudio por el canon del inmueble sin segundo
 * firmante, con la tarifa mensual alta. Muestra lo que paga el inquilino con
 * una y otra tarifa (cifras de la API) y pide que quien gestiona confirme que
 * el arrendatario la conoce y la acepta; la API vuelve a comprobar las cifras.
 */

import { useId, useState } from 'react'
import { Modal, ModalAcciones, botonModal } from '@/components/ui/Modal'
import { buttonClasses } from '@/components/ui/Button'
import { IconLoader } from '@/components/icons'
import { formatNumeroEstudio } from '@/lib/utils'
import type { IResultadoEstudio } from '@/types/resultado'
import { pesos, porcentaje } from './formato'

type Opcion = NonNullable<NonNullable<IResultadoEstudio['tarifa_alta']>['opcion']>

interface Props {
  isOpen: boolean
  onClose: () => void
  opcion: Opcion
  numero: string | null
  arrendatario: string
  ocupado: boolean
  onConfirmar: () => Promise<boolean>
}

const valor = (n: number | null) => (n === null ? '—' : pesos(n))

export function TarifaAltaModal({ isOpen, onClose, opcion, numero, arrendatario, ocupado, onConfirmar }: Props) {
  const [acepta, setAcepta] = useState(false)
  const idCasilla = useId()
  const alta = porcentaje(opcion.tarifa_mensual_pct)
  const cerrar = () => {
    // Mientras se guarda, ni Escape ni la X cierran: la respuesta decide.
    if (ocupado) return
    setAcepta(false)
    onClose()
  }
  const filas: Array<{ etiqueta: string; normal: string; alta: string; destaca?: boolean }> = [
    {
      etiqueta: `Al firmar (${porcentaje(opcion.vinculacion_pct)})`,
      normal: valor(opcion.vinculacion_con_iva_cop),
      alta: valor(opcion.vinculacion_con_iva_cop),
    },
    { etiqueta: 'Cada mes', normal: valor(opcion.tarifa_normal_con_iva_cop), alta: valor(opcion.tarifa_mensual_con_iva_cop), destaca: true },
    { etiqueta: 'Devolución al terminar sin incumplir', normal: `${porcentaje(opcion.devolucion_pct)} de lo mensual`, alta: `${porcentaje(opcion.devolucion_pct)} de lo mensual` },
  ]

  return (
    <Modal
      isOpen={isOpen}
      onClose={cerrar}
      title={`Aprobar por ${pesos(opcion.canon_cop)} sin segundo firmante`}
      description={`Solo firma ${arrendatario}. A cambio, la tarifa mensual sube de ${porcentaje(opcion.tarifa_normal_pct)} a ${alta} + IVA durante todo el contrato.`}
      size="lg"
      footer={
        <ModalAcciones>
          <button type="button" onClick={cerrar} className={botonModal('secondary')} disabled={ocupado}>
            Volver
          </button>
          <button
            type="button"
            onClick={async () => {
              if (await onConfirmar()) cerrar()
            }}
            disabled={!acepta || ocupado}
            aria-busy={ocupado || undefined}
            className={buttonClasses('accent', 'md', 'min-h-10 disabled:cursor-not-allowed disabled:opacity-50')}
          >
            {ocupado && <IconLoader size={16} className="animate-spin" aria-hidden="true" />}
            Aprobar con tarifa del {alta}
          </button>
        </ModalAcciones>
      }
    >
      <div className="space-y-4 text-sm">
        {numero && (
          <p className="text-xs text-gray-500">
            Estudio {formatNumeroEstudio(numero)} · {arrendatario}
          </p>
        )}
        <div className="overflow-x-auto rounded-xl border border-gray-200">
          <table className="w-full min-w-[18rem] text-left">
            <caption className="sr-only">Lo que paga el inquilino con cada tarifa, con IVA</caption>
            <thead>
              <tr className="border-b border-gray-200 text-xs font-semibold uppercase tracking-wide">
                <th scope="col" className="bg-gray-50 px-3 py-2.5 text-gray-600">
                  Con IVA
                </th>
                <th scope="col" className="bg-gray-50 px-3 py-2.5 text-gray-600">
                  Tarifa normal
                </th>
                <th scope="col" className="bg-coral-50 px-3 py-2.5 text-coral-800">
                  Sin segundo firmante, con {alta}
                </th>
              </tr>
            </thead>
            <tbody>
              {filas.map((f) => (
                <tr key={f.etiqueta} className="border-b border-gray-100 last:border-0">
                  <th scope="row" className="px-3 py-2.5 font-medium text-gray-900">
                    {f.etiqueta}
                  </th>
                  <td className="px-3 py-2.5 tabular-nums text-gray-700">{f.normal}</td>
                  <td className={`bg-coral-50/50 px-3 py-2.5 tabular-nums ${f.destaca ? 'font-semibold text-gray-900' : 'text-gray-700'}`}>{f.alta}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-gray-600">El valor queda en el certificado de fianza y en el contrato.</p>
        <div className="flex items-start gap-3 rounded-xl bg-gray-50 p-3">
          <input
            id={idCasilla}
            type="checkbox"
            checked={acepta}
            onChange={(e) => setAcepta(e.target.checked)}
            className="mt-0.5 h-5 w-5 shrink-0 rounded border-gray-300 text-primary-700 focus:ring-primary-500"
          />
          <label htmlFor={idCasilla} className="text-gray-800">
            {arrendatario} conoce y acepta pagar la tarifa mensual del {alta} + IVA.
          </label>
        </div>
      </div>
    </Modal>
  )
}
