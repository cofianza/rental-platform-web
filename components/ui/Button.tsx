/**
 * Button — botón de acción con una sola forma para toda la app.
 *
 * La variante decide el color; la forma (radio, peso, relleno) es la misma.
 * La acción principal es verde en toda la plataforma: el coral queda para
 * avisos, contadores y etiquetas.
 * Para un Link que se ve como botón, usar `buttonClasses()`.
 */

import { cn } from '@/lib/utils'

type Variante = 'primary' | 'secondary' | 'danger'
type Tamano = 'sm' | 'md' | 'lg'

const VARIANTES: Record<Variante, string> = {
  // Contraste AA (P29): el blanco va sobre verde 700 (5,5:1; sobre 600 da 3,8:1).
  primary: 'bg-primary-700 text-white hover:bg-primary-800',
  secondary: 'bg-white text-gray-700 border border-gray-300 hover:bg-gray-50',
  danger: 'bg-red-600 text-white hover:bg-red-700',
}

const TAMANOS: Record<Tamano, string> = {
  // 40 px en el celular (dedo); compacto en tablas y tarjetas de escritorio.
  sm: 'min-h-10 px-3 py-1.5 text-xs sm:min-h-8',
  md: 'min-h-10 px-4 py-2 text-sm',
  // Acción principal de pantallas públicas en el celular (≥44 px de alto).
  lg: 'min-h-11 px-6 py-3 text-base',
}

export function buttonClasses(variante: Variante = 'primary', tamano: Tamano = 'md', className?: string) {
  return cn(
    'inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition-colors',
    'disabled:opacity-50 disabled:cursor-not-allowed',
    VARIANTES[variante],
    TAMANOS[tamano],
    className,
  )
}

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variante?: Variante
  tamano?: Tamano
}

export function Button({ variante = 'primary', tamano = 'md', className, type = 'button', ...props }: ButtonProps) {
  return <button type={type} className={buttonClasses(variante, tamano, className)} {...props} />
}
