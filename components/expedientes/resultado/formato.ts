import type { TonoResultado } from '@/types/resultado'

/** §7: el color de cada etiqueta (verde aprobado, naranja alcanza hasta, rojo no aprobado, gris en estudio). */
export const PASTILLA_TONO: Record<TonoResultado, string> = {
  verde: 'bg-primary-50 text-primary-800 ring-primary-200',
  naranja: 'bg-coral-50 text-coral-800 ring-coral-200',
  rojo: 'bg-red-50 text-red-800 ring-red-200',
  gris: 'bg-gray-100 text-gray-700 ring-gray-200',
}

/** Las tarjetas de la pantalla (diseño de Gerencia): blancas, borde suave, esquinas amplias. */
export const TARJETA = 'rounded-2xl border border-gray-200 bg-white p-5 sm:p-7'

/** «15 de enero de 2027», hora de Colombia. */
export function fechaLarga(iso: string | null | undefined): string | null {
  if (!iso) return null
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return null
  return d.toLocaleDateString('es-CO', { timeZone: 'America/Bogota', day: 'numeric', month: 'long', year: 'numeric' })
}

/** «$1.690.000», como la API escribe sus textos. */
export function pesos(n: number): string {
  return `$${new Intl.NumberFormat('es-CO', { maximumFractionDigits: 0 }).format(n)}`
}

/** «2,5%», como la API escribe sus textos. */
export function porcentaje(n: number): string {
  return `${new Intl.NumberFormat('es-CO', { maximumFractionDigits: 2 }).format(n)}%`
}
