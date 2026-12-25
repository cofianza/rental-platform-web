/**
 * ChipFiltro — filtro en forma de pastilla, uno solo para toda la plataforma.
 *
 * El elegido va con borde y fondo verdes suaves (el verde lleno es de los
 * botones de acción). `tono="aviso"` es para el que cuenta algo que espera a la
 * persona. El grupo lo arma quien lo usa: `role="group"` con su `aria-label`.
 */

import { cn } from '@/lib/utils'

export interface ChipFiltroProps extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'type' | 'aria-pressed'> {
  activo: boolean
  /** Número junto al nombre. 'cargando' pinta un esqueleto y 'sin_dato' un guion: nunca un 0 que no se contó. */
  conteo?: number | string | null
  tono?: 'verde' | 'aviso'
}

export function ChipFiltro({ activo, conteo, tono = 'verde', className, children, ...props }: ChipFiltroProps) {
  const aviso = tono === 'aviso'
  return (
    <button
      type="button"
      aria-pressed={activo}
      className={cn(
        'inline-flex min-h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 text-sm font-medium transition-colors',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-1',
        'disabled:cursor-not-allowed disabled:opacity-50',
        !activo && 'border-gray-200 bg-white text-gray-700 hover:border-gray-300 hover:text-gray-900',
        activo && (aviso ? 'border-coral-500 bg-coral-50 text-coral-800' : 'border-primary-600 bg-primary-50 text-primary-800'),
        className,
      )}
      {...props}
    >
      {children}
      {conteo === 'cargando' ? (
        <span aria-hidden="true" className="inline-block h-4 w-5 animate-pulse rounded-full bg-gray-200" />
      ) : conteo === 'sin_dato' ? (
        <span title="No se pudo contar" className="text-xs text-gray-500">
          <span aria-hidden="true">—</span>
          <span className="sr-only">no se pudo contar</span>
        </span>
      ) : (
        conteo != null && (
          <span
            className={cn(
              'inline-flex min-w-5 items-center justify-center rounded-full px-1.5 py-0.5 text-xs font-semibold tabular-nums',
              aviso ? 'bg-coral-100 text-coral-800' : activo ? 'bg-white text-primary-800' : 'bg-gray-100 text-gray-600',
            )}
          >
            {conteo}
          </span>
        )
      )}
    </button>
  )
}
