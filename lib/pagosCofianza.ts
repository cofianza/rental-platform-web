/**
 * Aviso del Inicio de la inmobiliaria: lo que el titular le debe a Cofianza por la tarifa mensual
 * (pedido de Gerencia, 18-dic-2026: «que sepan y los lleve directo»). Puro, sin React.
 * Cuenta solo las cuentas emitidas con saldo: las borrador, en sombra o pagadas no se cobran (la API ni
 * siquiera le manda al titular las de sombra). El saldo es el que calcula la API (`saldo_cop`).
 */

import type { ICuentaCobro } from '@/types/tarifaCobro'

export interface PagosPendientesCofianza {
  /** Cuentas con saldo. */
  n: number
  /** Suma de los saldos, en pesos. */
  total: number
  /** Cuántas ya vencieron. */
  vencidas: number
  /** La cuenta que vence primero (la que hay que pagar antes). */
  primera: { periodo: string; vence_en: string; saldo: number; vencida: boolean }
}

/** La cuenta le cobra algo hoy al titular (la misma regla en el Inicio y en la pestaña de pagos). */
export const tieneSaldoPorPagar = (c: Pick<ICuentaCobro, 'estado' | 'saldo_cop'>) =>
  c.estado === 'emitida' && Number(c.saldo_cop ?? 0) > 0

/** null = nada por pagar. `hoy` en AAAA-MM-DD (Bogotá). */
export function pagosPendientesCofianza(
  cuentas: ReadonlyArray<Pick<ICuentaCobro, 'estado' | 'saldo_cop' | 'periodo' | 'vence_en' | 'situacion'>>,
  hoy: string,
): PagosPendientesCofianza | null {
  const conSaldo = cuentas
    .filter(tieneSaldoPorPagar)
    .map((c) => ({
      periodo: c.periodo,
      vence_en: c.vence_en,
      saldo: Math.round(Number(c.saldo_cop)),
      vencida: c.situacion === 'vencida' || c.vence_en < hoy,
    }))
    .sort((a, b) => a.vence_en.localeCompare(b.vence_en))
  if (!conSaldo.length) return null
  return {
    n: conSaldo.length,
    total: conSaldo.reduce((s, c) => s + c.saldo, 0),
    vencidas: conSaldo.filter((c) => c.vencida).length,
    primera: conSaldo[0],
  }
}

/** Ruta de la pestaña «Cuentas de cobro Cofianza» (la misma a la que enlazan los avisos de la API). */
export const RUTA_PAGOS_COFIANZA = '/facturacion?tab=tarifa'
