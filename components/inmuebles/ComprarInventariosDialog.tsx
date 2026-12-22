'use client'

/**
 * Compra de inventarios (módulo de inventario v1.1, numeral 11.2 y caso 14): uno suelto o el paquete mínimo, con los
 * precios que manda la API (los fija Gerencia en el panel de calibración, 11.3). Sin saldo, se abre antes de iniciar.
 */

import { useState } from 'react'
import { toast } from 'sonner'
import { IconInfo, IconLoader } from '@/components/icons'
import { Modal, ModalAcciones, botonModal } from '@/components/ui/Modal'
import { formatCurrency } from '@/lib/constants'
import { cn } from '@/lib/utils'
import { textoCompraEnProceso } from '@/lib/inventario/cobro'
import type { ICompraEnProceso, ICotizacionInventarios, ISaldoInventarios } from '@/types/inventario'

interface Props {
  isOpen: boolean
  onClose: () => void
  oferta: ISaldoInventarios['oferta']
  /** Una compra iniciada que todavía no se confirma: se avisa, no impide comprar. */
  enProceso?: ICompraEnProceso | null
  /** Se abrió al intentar iniciar un inventario sin saldo. */
  sinSaldo: boolean
  comprando: boolean
  /** `total`: lo que se le mostró (si la API cotiza otro, no se abre el pago). */
  onComprar: (cantidad: number, total: number) => Promise<void>
}

export function ComprarInventariosDialog({ isOpen, onClose, oferta, enProceso, sinSaldo, comprando, onComprar }: Props) {
  const [eleccion, setEleccion] = useState<'suelto' | 'paquete'>('suelto')
  const opciones: { id: 'suelto' | 'paquete'; nombre: string; precio: string; cot: ICotizacionInventarios }[] = [
    {
      id: 'suelto',
      nombre: '1 inventario',
      precio: `${formatCurrency(oferta.suelto.precio_unitario_cop)} + IVA`,
      cot: oferta.suelto,
    },
    {
      id: 'paquete',
      nombre: `Paquete de ${oferta.tamano_minimo_paquete} inventarios`,
      precio: `${formatCurrency(oferta.paquete.precio_unitario_cop)} + IVA cada uno`,
      cot: oferta.paquete,
    },
  ]
  const avisoEnProceso = textoCompraEnProceso(enProceso)
  const elegida = opciones.find((o) => o.id === eleccion) ?? opciones[0]

  const pagar = async () => {
    try {
      await onComprar(elegida.cot.cantidad, elegida.cot.total_cop)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo abrir el pago. Intente de nuevo.')
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={comprando ? () => {} : onClose}
      title="Comprar inventarios"
      description={
        sinSaldo
          ? 'No tiene inventarios disponibles. Compre uno o un paquete; al volver del pago, inicie el inventario con «Nuevo inventario».'
          : 'Los inventarios comprados son de toda la inmobiliaria.'
      }
      size="md"
      footer={
        <ModalAcciones>
          <button type="button" onClick={onClose} disabled={comprando} className={botonModal('secondary')}>
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => void pagar()}
            disabled={comprando}
            aria-busy={comprando || undefined}
            className={botonModal('primary')}
          >
            {comprando && <IconLoader size={16} className="animate-spin" />}
            {comprando ? 'Abriendo el pago…' : `Ir a pagar ${formatCurrency(elegida.cot.total_cop)}`}
          </button>
        </ModalAcciones>
      }
    >
      <div className="space-y-4 text-sm text-gray-800">
        {avisoEnProceso && (
          <p role="status" className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-amber-900">
            <IconInfo className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            <span className="min-w-0">{avisoEnProceso}</span>
          </p>
        )}
        <fieldset>
          <legend className="sr-only">¿Cuántos inventarios va a comprar?</legend>
          <div className="grid gap-2">
            {opciones.map((o) => (
              <label
                key={o.id}
                className={cn(
                  'flex cursor-pointer items-start justify-between gap-3 rounded-lg border px-4 py-3 transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary-500',
                  eleccion === o.id ? 'border-primary-600 bg-primary-50' : 'border-gray-300 bg-white hover:bg-gray-50',
                )}
              >
                <input
                  type="radio"
                  name="compra-inventarios"
                  value={o.id}
                  checked={eleccion === o.id}
                  onChange={() => setEleccion(o.id)}
                  disabled={comprando}
                  className="sr-only"
                />
                {/* La opción elegida no se distingue solo por el color. */}
                <span
                  aria-hidden
                  className={cn(
                    'mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border',
                    eleccion === o.id ? 'border-primary-600' : 'border-gray-400',
                  )}
                >
                  {eleccion === o.id && <span className="h-2 w-2 rounded-full bg-primary-600" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-medium text-gray-900">{o.nombre}</span>
                  <span className="mt-0.5 block text-xs text-gray-600">{o.precio}</span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="block font-semibold tabular-nums text-gray-900">{formatCurrency(o.cot.total_cop)}</span>
                  <span className="block text-xs text-gray-600">IVA incluido</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <p className="text-xs leading-relaxed text-gray-600">
          El precio incluye la firma electrónica de los inventarios que se firman. Cada inventario que se inicia descuenta uno; si se
          descarta antes de cerrarlo, se devuelve. El pago se hace en línea y, al confirmarse, los inventarios quedan
          disponibles.
        </p>
      </div>
    </Modal>
  )
}
