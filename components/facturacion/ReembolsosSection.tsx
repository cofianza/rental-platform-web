/**
 * ReembolsosSection — P1: la plata por devolver o revisar. Evaluaciones de
 * estudios que terminaron sin consultar el buró (se devuelven a quien pagó, por
 * el mismo medio) y pagos que entraron sin un cobro que les corresponda. Solo
 * administradores: «Reembolsar en Mercado Pago» devuelve el pago completo por
 * la pasarela; «Marcar resuelto» cierra la fila con una nota (devolución hecha
 * a mano o desde el panel de Mercado Pago, pago conciliado, caso revisado).
 */

'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { MotivoDialog } from '@/components/ui/MotivoDialog'
import { pagoService, type IReembolsoPendiente } from '@/services/pagoService'
import { formatCurrency, formatDate } from '@/lib/constants'
import { IconAlertTriangle, IconCheck, IconClock, IconLoader, IconRefresh } from '@/components/icons'
import { cn, formatNumeroEstudio } from '@/lib/utils'
import { SkeletonTable } from '@/components/ui/Skeleton'

const ORIGEN: Record<string, string> = {
  manual: 'Pago registrado a mano: se devuelve por el mismo medio',
  credito: 'Pagado con un cupo del paquete',
}

/**
 * Lo que hace «Marcar resuelto» según la fila (igual que la API, resolverReembolso): solo la evaluación de un
 * estudio que no se consultó, o la devolución de un saldo a favor, deja el cobro reembolsado; un cobro que ya
 * pasó a saldo a favor no se toca.
 */
function descripcionResolver(fila: IReembolsoPendiente | null): string {
  // La parte de una devolución de saldo que se paga a mano (fila `manual`, `saldo:…`) no tiene cobro: ninguno cambia.
  if (fila?.motivo === 'saldo_a_favor_devolucion' && fila.proveedor !== 'manual') {
    return 'La fila sale de la lista sin llamar a Mercado Pago y el cobro queda como reembolsado.'
  }
  if (fila?.motivo === 'estudio_cerrado_sin_consulta') {
    return 'La fila sale de la lista sin llamar a Mercado Pago. Si la evaluación no se llegó a consultar, el cobro queda como reembolsado, salvo que ya haya pasado a saldo a favor: ese no se toca.'
  }
  return 'La fila sale de la lista sin llamar a Mercado Pago. El cobro no cambia.'
}

export function ReembolsosSection() {
  const [items, setItems] = useState<IReembolsoPendiente[]>([])
  const [loading, setLoading] = useState(true)
  const [errorCarga, setErrorCarga] = useState<string | null>(null)
  const [confirmar, setConfirmar] = useState<IReembolsoPendiente | null>(null)
  const [resolviendo, setResolviendo] = useState<IReembolsoPendiente | null>(null)
  const [reembolsando, setReembolsando] = useState<string | null>(null)

  const cargar = useCallback(async () => {
    setLoading(true)
    try {
      setItems(await pagoService.listReembolsos())
      setErrorCarga(null)
    } catch (err) {
      setErrorCarga(err instanceof Error ? err.message : 'No pudimos cargar los reembolsos')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    cargar()
  }, [cargar])

  const reembolsar = async (r: IReembolsoPendiente) => {
    setReembolsando(r.id)
    try {
      const res = await pagoService.reembolsar(r.id)
      if (res.estado === 'ya_reembolsado') toast.info('Mercado Pago ya lo tenía reembolsado.')
      else if (res.estado === 'en_proceso') toast.success('Reembolso solicitado: Mercado Pago lo está procesando.')
      else toast.success('Reembolso hecho en Mercado Pago.')
      if (res.factura_numero) toast.warning(`Falta la nota crédito de la factura ${res.factura_numero} en Factus.`)
      // En proceso sigue en la lista hasta que Mercado Pago lo apruebe.
      setItems((prev) =>
        res.estado === 'en_proceso'
          ? prev.map((x) => (x.id === r.id ? { ...x, en_proceso: true, puede_reembolsar: false } : x))
          : prev.filter((x) => x.id !== r.id),
      )
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo reembolsar en Mercado Pago')
    } finally {
      setReembolsando(null)
    }
  }

  const resolver = async (r: IReembolsoPendiente, nota: string) => {
    setReembolsando(r.id)
    try {
      const res = await pagoService.resolverReembolso(r.id, nota)
      toast.success('Marcado como resuelto.')
      if (res.factura_numero) toast.warning(`Falta la nota crédito de la factura ${res.factura_numero} en Factus.`)
      setItems((prev) => prev.filter((x) => x.id !== r.id))
      setResolviendo(null)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo marcar como resuelto')
      return false
    } finally {
      setReembolsando(null)
    }
  }

  if (loading && items.length === 0) {
    return <SkeletonTable filas={4} columnas={4} etiqueta="Cargando pagos por devolver…" />
  }

  if (errorCarga) {
    return (
      <div className="bg-white rounded-lg border border-red-200 p-6 text-center">
        <p className="text-sm text-red-700">{errorCarga}</p>
        <button
          onClick={cargar}
          className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-primary-700 hover:text-primary-800"
        >
          <IconRefresh size={14} />
          Reintentar
        </button>
      </div>
    )
  }

  if (items.length === 0) {
    return (
      <div className="bg-white rounded-xl border border-gray-200 p-8 text-center">
        <IconCheck size={32} className="mx-auto text-green-500 mb-3" />
        <h3 className="text-base font-semibold text-gray-900 mb-1">No hay pagos por devolver</h3>
        <p className="text-sm text-gray-500">
          Aquí aparecen los estudios de arrendamiento pagados que terminaron sin consultar las centrales de riesgo, los pagos que
          entraron sin un cobro que les corresponda, las devoluciones de saldo a favor que pidió una persona natural y los
          que hay que revisar a mano (reembolsos parciales, contracargos ganados).
        </p>
        <button
          onClick={cargar}
          className="mt-4 inline-flex items-center gap-1.5 text-xs font-medium text-primary-700 hover:text-primary-800"
        >
          <IconRefresh size={14} />
          Refrescar
        </button>
      </div>
    )
  }

  return (
    <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
      <ConfirmDialog
        isOpen={confirmar !== null}
        onClose={() => setConfirmar(null)}
        onConfirm={() => (confirmar ? reembolsar(confirmar) : undefined)}
        isLoading={reembolsando !== null}
        title="Reembolsar en Mercado Pago"
        message={
          confirmar
            ? `Mercado Pago le devuelve a quien pagó ${confirmar.monto === null ? 'el pago completo' : formatCurrency(confirmar.monto)} (pago ${confirmar.provider_payment_id}). No se puede deshacer.`
            : ''
        }
        confirmLabel="Reembolsar"
        variant="danger"
      />
      <MotivoDialog
        isOpen={resolviendo !== null}
        onClose={() => setResolviendo(null)}
        onConfirm={(nota) => (resolviendo ? resolver(resolviendo, nota) : undefined)}
        isLoading={reembolsando !== null}
        title="Marcar resuelto"
        descripcion={descripcionResolver(resolviendo)}
        label="Qué se hizo con el pago"
        placeholder="Ej.: transferencia devuelta el 24/09, comprobante 123…"
        confirmLabel="Marcar resuelto"
        minLength={3}
      />

      <div className="px-4 sm:px-6 py-4 border-b border-gray-200 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-base font-semibold text-gray-900">Pagos por devolver</h3>
          <p className="text-sm text-gray-500 mt-0.5">
            {items.length} {items.length === 1 ? 'pago' : 'pagos'} por devolver o revisar. El reembolso va al mismo
            medio con que se pagó.
          </p>
        </div>
        <button
          onClick={cargar}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-gray-700 bg-gray-50 border border-gray-200 rounded-lg hover:bg-gray-100 shrink-0 min-h-10 sm:min-h-8"
        >
          <IconRefresh size={14} className={loading ? 'animate-spin' : ''} />
          Refrescar
        </button>
      </div>

      <div className={cn('divide-y divide-gray-100 transition-opacity', loading && 'pointer-events-none opacity-60')} aria-busy={loading}>
        {items.map((r) => (
          <div key={r.id} className="px-4 sm:px-6 py-4 flex items-start sm:items-center gap-4 flex-col sm:flex-row">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-sm font-semibold text-gray-900">
                  {r.monto === null ? 'Monto desconocido' : formatCurrency(r.monto)}
                </span>
                {r.expediente ? (
                  <Link href={`/expedientes/${r.expediente.id}`} className="text-xs tabular-nums text-primary-700 hover:underline">
                    {formatNumeroEstudio(r.expediente.numero)}
                  </Link>
                ) : null}
                <span className="text-xs text-gray-500">{formatDate(r.created_at)}</span>
                {r.fecha_limite && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800 border border-amber-200">
                    <IconClock size={12} aria-hidden="true" />
                    Devolver a más tardar el {formatDate(r.fecha_limite)}
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs text-gray-600">
                {r.motivo_texto.charAt(0).toUpperCase() + r.motivo_texto.slice(1)}.
              </p>
              <p className="mt-0.5 text-xs text-gray-500 break-words">
                {r.motivo === 'saldo_a_favor_devolucion' && r.proveedor === 'manual'
                  ? 'Parte del saldo a favor que no se puede reembolsar por Mercado Pago: devuélvala a mano (transferencia) y márquela resuelta.'
                  : (ORIGEN[r.proveedor] ?? `Pago de Mercado Pago ${r.provider_payment_id}`)}
              </p>
              {r.notas && (
                <p className="mt-1 inline-flex items-start gap-1 text-xs text-amber-700">
                  <IconAlertTriangle size={12} className="mt-0.5 shrink-0" />
                  {r.notas}
                </p>
              )}
            </div>
            {r.en_proceso ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-amber-700 bg-amber-50 border border-amber-200 rounded-full shrink-0">
                <IconClock size={14} />
                Reembolso en proceso
              </span>
            ) : (
              <div className="flex flex-col sm:flex-row gap-2 shrink-0 w-full sm:w-auto">
                <button
                  onClick={() => setResolviendo(r)}
                  disabled={reembolsando !== null}
                  className="inline-flex items-center justify-center px-4 py-2 text-sm font-semibold text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors min-h-10"
                >
                  Marcar resuelto
                </button>
                {r.puede_reembolsar && (
                  <button
                    onClick={() => setConfirmar(r)}
                    disabled={reembolsando !== null}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-primary-700 rounded-lg hover:bg-primary-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors min-h-10"
                  >
                    {reembolsando === r.id ? (
                      <>
                        <IconLoader size={14} className="animate-spin" />
                        Reembolsando…
                      </>
                    ) : (
                      'Reembolsar en Mercado Pago'
                    )}
                  </button>
                )}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
