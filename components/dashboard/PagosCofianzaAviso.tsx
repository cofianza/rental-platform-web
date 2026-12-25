/**
 * Inicio de la inmobiliaria: aviso de lo que el titular le debe a Cofianza por la tarifa mensual, con el camino
 * directo a «Cuentas de cobro Cofianza» (donde están la cuenta en PDF, la referencia y cómo pagar).
 * Solo el titular (la API le responde 403 al resto); si no se puede leer, no se muestra (los avisos y
 * recordatorios de la API siguen llegando).
 */

'use client'

import Link from 'next/link'
import { IconAlertTriangle, IconBank, IconChevronRight } from '@/components/icons'
import { hoyBogota } from '@/hooks/useContratoV3'
import { useDatosPagoTarifa, usePagosCofianzaPendientes } from '@/hooks/useTarifaCobro'
import { formatCurrency, formatDate } from '@/lib/constants'
import { pagosPendientesCofianza, RUTA_PAGOS_COFIANZA } from '@/lib/pagosCofianza'
import { useAuthStore } from '@/stores/auth.store'
import { cn } from '@/lib/utils'

const mesTexto = (periodo: string) =>
  new Date(`${periodo.slice(0, 10)}T12:00:00`).toLocaleDateString('es-CO', { month: 'long', year: 'numeric' })

export function PagosCofianzaAviso() {
  const titular = useAuthStore((s) => s.user?.rol === 'inmobiliaria' && s.user?.rol_miembro === 'owner')
  const cuentas = usePagosCofianzaPendientes(titular)
  // Sin la cuenta bancaria configurada, la pestaña no muestra los pasos para pagar: el botón no lo promete.
  const conDatosDePago = !!useDatosPagoTarifa(titular)
  const p = cuentas ? pagosPendientesCofianza(cuentas, hoyBogota()) : null
  if (!p) return null

  const vencido = p.vencidas > 0
  const titulo = p.n === 1 ? 'Tiene una cuenta de cobro de Cofianza por pagar' : `Tiene ${p.n} cuentas de cobro de Cofianza por pagar`
  const detalle =
    p.n === 1
      ? `La cuenta de cobro de la tarifa mensual de ${mesTexto(p.primera.periodo)} tiene un saldo de ${formatCurrency(p.total)} y ` +
        `${p.primera.vencida ? 'venció' : 'vence'} el ${formatDate(p.primera.vence_en)}.`
      : `Sus cuentas de cobro de la tarifa mensual tienen un saldo de ${formatCurrency(p.total)}` +
        (p.vencidas === 0
          ? `; la primera vence el ${formatDate(p.primera.vence_en)}.`
          : p.vencidas === 1
            ? '; una ya venció.'
            : `; ${p.vencidas} ya vencieron.`)

  return (
    <section
      aria-labelledby="inicio-pagos-cofianza"
      className={cn(
        'flex flex-col gap-3 rounded-lg border p-4 sm:flex-row sm:items-center sm:justify-between sm:px-6',
        vencido ? 'border-red-200 bg-red-50' : 'border-gray-200 bg-white',
      )}
    >
      <div className="flex items-start gap-3">
        <span
          className={cn('shrink-0 rounded-lg p-2', vencido ? 'bg-red-100 text-red-700' : 'bg-primary-50 text-primary-700')}
          aria-hidden="true"
        >
          {vencido ? <IconAlertTriangle size={18} /> : <IconBank size={18} />}
        </span>
        <div className="min-w-0 text-sm">
          <h2 id="inicio-pagos-cofianza" className="font-semibold text-gray-900">
            {titulo}
          </h2>
          <p className="mt-0.5 text-gray-700">{detalle}</p>
        </div>
      </div>
      <Link
        href={RUTA_PAGOS_COFIANZA}
        className="inline-flex min-h-10 shrink-0 items-center justify-center gap-1 rounded-lg bg-primary-700 px-4 text-sm font-semibold text-white hover:bg-primary-800"
      >
        {conDatosDePago ? 'Ver cómo pagar' : 'Ver sus cuentas de cobro'}
        <IconChevronRight size={16} />
      </Link>
    </section>
  )
}
