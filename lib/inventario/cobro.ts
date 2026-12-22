/** Textos de la compra de inventarios (módulo de inventario v1.1, numeral 11). La API decide; aquí solo se escribe. Pura. */

import { formatCurrency, formatDateTime } from '@/lib/constants'
import type { ICompraEnProceso } from '@/types/inventario'
import { plural } from './reglas'

/**
 * Antes de ofrecer otra compra: hay una iniciada sin confirmar. No se sabe si la persona ya la pagó, así que no se afirma
 * ni se impide comprar. null si no hay ninguna (o la API todavía no manda el campo).
 */
export function textoCompraEnProceso(c: ICompraEnProceso | null | undefined): string | null {
  if (!c) return null
  return `Hay una compra de ${plural(c.cantidad, 'inventario', 'inventarios')} por ${formatCurrency(c.total_cop)} iniciada el ${formatDateTime(c.creada_en)} que todavía no se confirma. Si ya la pagó, no compre de nuevo: se suma a «Inventarios disponibles» cuando el pago se confirme. Si no la terminó, puede comprar.`
}
