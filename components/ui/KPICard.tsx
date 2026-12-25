/**
 * KPICard — tarjeta de una cifra, una sola para toda la plataforma.
 *
 * El color va en la cifra (`tone`) o, para una alerta, en el fondo y el borde
 * (`accent`); nunca en una franja lateral. Sin el dato, `value={null}` pinta «—»
 * y `cargando` un esqueleto: un 0 que no se leyó es una cifra falsa y creíble.
 */

import { IconTrendingUp, IconTrendingDown } from '@/components/icons'
import type { IconProps } from '@/components/icons'
import { InfoTip } from '@/components/ui/InfoTip'
import { cn } from '@/lib/utils'

export type KPITone = 'green' | 'orange' | 'amber' | 'blue' | 'red' | 'purple' | 'gray'

const TONOS: Record<KPITone, { valor: string; icono: string }> = {
  green: { valor: 'text-primary-700', icono: 'bg-primary-50 text-primary-700' },
  orange: { valor: 'text-coral-700', icono: 'bg-coral-50 text-coral-700' },
  amber: { valor: 'text-amber-700', icono: 'bg-amber-50 text-amber-700' },
  blue: { valor: 'text-blue-700', icono: 'bg-blue-50 text-blue-700' },
  red: { valor: 'text-red-700', icono: 'bg-red-50 text-red-700' },
  purple: { valor: 'text-purple-700', icono: 'bg-purple-50 text-purple-700' },
  gray: { valor: 'text-gray-900', icono: 'bg-gray-100 text-gray-600' },
}

const ACENTOS = {
  none: 'border-gray-200 bg-white',
  danger: 'border-red-200 bg-red-50',
  warning: 'border-coral-200 bg-coral-50',
  risk: 'border-purple-200 bg-purple-50',
} as const

export interface KPIDelta {
  value: string
  dir: 'up' | 'down'
  tone?: 'good' | 'bad' | 'neutral'
}

export interface KPICardProps {
  label: string
  /** null = no se pudo leer: «—». */
  value: string | number | null
  sub?: React.ReactNode
  tone?: KPITone
  Icon?: React.ComponentType<IconProps>
  /** Fondo y borde tenues para resaltar una alerta. */
  accent?: keyof typeof ACENTOS
  /** Tendencia junto a la cifra. */
  delta?: KPIDelta
  /** Junto a la cifra (p. ej. «(4 cancelados)»). */
  nota?: React.ReactNode
  /** Mientras carga, el esqueleto en lugar de la cifra. */
  cargando?: boolean
  /** Métrica sin configurar: borde punteado y «sin datos», sin bajar el contraste del texto. */
  unavailable?: boolean
  /** Hace la tarjeta clicable. */
  onClick?: () => void
  /** Resalta la tarjeta como filtro activo. */
  active?: boolean
  /** Definición de una línea (tooltip nativo). */
  hint?: string
  /** El detalle al pasar el cursor o tocar (sirve en el celular). */
  ayuda?: string | null
  /** En un contenedor angosto, el nombre a la izquierda y la cifra a la derecha: ocupa menos alto en el celular. */
  enFila?: boolean
  className?: string
}

export function KPICard({
  label,
  value,
  sub,
  tone = 'gray',
  Icon,
  accent = 'none',
  delta,
  nota,
  cargando = false,
  unavailable = false,
  onClick,
  active,
  hint,
  ayuda,
  enFila = false,
  className,
}: KPICardProps) {
  const t = TONOS[tone]
  const Flecha = delta?.dir === 'down' ? IconTrendingDown : IconTrendingUp
  const clase = cn(
    'relative min-w-0 rounded-xl border p-3.5 text-left sm:p-4',
    unavailable ? 'border-dashed border-gray-300 bg-gray-50' : ACENTOS[accent],
    active && 'border-primary-600 ring-2 ring-primary-600/15',
    onClick && 'w-full cursor-pointer transition-colors hover:border-gray-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500',
    enFila && 'grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 @xl:block',
    className,
  )

  const contenido = (
    <>
      {/* La burbuja de `ayuda` se ancla a esta línea: a 390 px no se sale de la pantalla. */}
      <div className={cn('relative flex min-w-0 items-center gap-2', enFila && 'col-start-1 row-start-1')}>
        {Icon && (
          <span className={cn('inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg', t.icono)}>
            <Icon size={15} aria-hidden />
          </span>
        )}
        <span className="min-w-0 text-xs font-semibold text-gray-600">{label}</span>
        {ayuda && !cargando && <InfoTip texto={ayuda} etiqueta={`Detalle: ${label.toLowerCase()}`} anclada lado="derecha" />}
        {unavailable && (
          <span className="ml-auto shrink-0 rounded bg-gray-200 px-1.5 py-0.5 text-[10px] font-semibold text-gray-700">Sin datos</span>
        )}
      </div>
      <div
        className={cn(
          'flex flex-wrap items-baseline gap-x-2',
          enFila ? 'col-start-2 row-span-2 row-start-1 justify-end @xl:mt-1.5 @xl:justify-start' : 'mt-1.5',
        )}
      >
        {cargando ? (
          <>
            <span className="sr-only">Cargando…</span>
            <span aria-hidden="true" className="inline-block h-7 w-14 animate-pulse rounded bg-gray-200 sm:h-8" />
          </>
        ) : (
          <span className={cn('min-w-0 break-words text-xl font-bold tabular-nums sm:text-2xl', t.valor)}>
            {typeof value === 'number' ? value.toLocaleString('es-CO') : (value ?? '—')}
          </span>
        )}
        {delta && !cargando && (
          <span
            className={cn(
              'inline-flex items-center gap-0.5 text-xs font-semibold',
              delta.tone === 'good' ? 'text-primary-700' : delta.tone === 'bad' ? 'text-red-700' : 'text-gray-600',
            )}
          >
            <Flecha size={12} aria-hidden />
            <span className="sr-only">{delta.dir === 'down' ? 'Bajó' : 'Subió'}</span>
            {delta.value}
          </span>
        )}
        {nota}
      </div>
      {sub && <div className={cn('mt-0.5 text-xs text-gray-600', enFila && 'col-start-1 row-start-2')}>{sub}</div>}
    </>
  )

  if (onClick) {
    return (
      <button type="button" onClick={onClick} aria-pressed={active} className={clase} title={hint}>
        {contenido}
      </button>
    )
  }
  return (
    <div className={clase} title={hint} aria-busy={cargando || undefined}>
      {contenido}
    </div>
  )
}
