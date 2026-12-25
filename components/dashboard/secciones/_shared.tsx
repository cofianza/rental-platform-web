/**
 * Helpers compartidos para las secciones del Centro de Control.
 * Estilo alineado al mockup htmls/15_*: tablas con header gris, chips de
 * estado, KPIs compactos. Todas las secciones los reutilizan para mantener
 * consistencia visual. Son la única fuente de verdad del lenguaje visual del
 * dashboard interno — las props nuevas son opcionales y retrocompatibles.
 */

'use client'

import { formatCurrency, formatMontoCompacto, formatDate } from '@/lib/constants'
import { titulosApilables } from '@/lib/tablaApilable'
import { Children, useCallback, useEffect, useState } from 'react'
import type { IconProps } from '@/components/icons'
import type { TotalesPorOrigen } from '@/services/dashboardService'
import { IconRefresh, IconX } from '@/components/icons'

// ── Formatters ───────────────────────────────────────────────

export const money = (n: number | null | undefined) => formatCurrency(Number(n ?? 0))

/** Moneda compacta para valores grandes en tarjetas angostas: $2,1 M / $850 mil. */
export const moneyCompact = (n: number | null | undefined) => formatMontoCompacto(Number(n ?? 0))

/** Porcentaje con coma decimal y un decimal: «12,5 %» (espacio duro: no se parte en dos líneas). */
export const pct = (n: number | null | undefined) =>
  `${Number(n ?? 0).toLocaleString('es-CO', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}\u00a0%`

export const fechaCorta = (iso: string | null | undefined) => (iso ? formatDate(iso) : '—')

/** Tiempo relativo en español ("hace 3 h", "hace 2 d"). Cae a fechaCorta si es viejo. */
export const fechaRelativa = (iso: string | null | undefined) => {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  const segs = (Date.now() - d.getTime()) / 1000
  if (segs < 60) return 'hace un momento'
  if (segs < 3600) return `hace ${Math.floor(segs / 60)} min`
  if (segs < 86400) return `hace ${Math.floor(segs / 3600)} h`
  if (segs < 604800) return `hace ${Math.floor(segs / 86400)} d`
  return fechaCorta(iso)
}

// ── Hook de carga de sección ─────────────────────────────────

export function useSeccion<T>(loader: () => Promise<T>): {
  data: T | null
  loading: boolean
  error: string | null
  reload: () => void
} {
  const [data, setData] = useState<T | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const run = useCallback(() => {
    setLoading(true)
    setError(null)
    loader()
      .then((d) => setData(d))
      .catch((e) => setError(e instanceof Error ? e.message : 'Error al cargar los datos'))
      .finally(() => setLoading(false))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    run()
  }, [run])

  return { data, loading, error, reload: run }
}

// ── Skeleton de carga (mejor perceived-performance que un spinner) ──

function SkeletonBar({ className = '' }: { className?: string }) {
  return <div className={`animate-pulse rounded bg-ink-100 ${className}`} />
}

/** Placeholder con forma de tabla mientras carga la sección. */
function TablaSkeleton() {
  return (
    <div aria-hidden="true" className="overflow-hidden rounded-xl border border-ink-200 bg-white">
      <div className="flex items-center gap-4 border-b border-ink-200 bg-ink-50 px-3 py-3">
        <SkeletonBar className="h-2.5 w-28" />
        <SkeletonBar className="h-2.5 w-20" />
        <SkeletonBar className="ml-auto h-2.5 w-16" />
      </div>
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="flex items-center gap-4 border-b border-ink-100 px-3 py-3.5">
          <SkeletonBar className="h-3 flex-1" />
          <SkeletonBar className="hidden h-3 w-24 sm:block" />
          <SkeletonBar className="h-3 w-16" />
          <SkeletonBar className="h-3 w-20" />
        </div>
      ))}
    </div>
  )
}

// ── Estado de sección (loading / error / vacío) ──────────────

/** Estado vacío enriquecido: ícono + título + descripción + acción (CTA). */
export interface EmptyState {
  icon?: React.ComponentType<IconProps>
  titulo?: string
  descripcion?: string
  action?: React.ReactNode
}

export function SeccionEstado({
  loading,
  error,
  onRetry,
  vacio,
  datos,
  children,
}: {
  loading: boolean
  error: string | null
  onRetry: () => void
  vacio?: boolean | EmptyState
  /** Ya hay datos en pantalla: una recarga los deja visibles (atenuados) en vez de volver al esqueleto. */
  datos?: boolean
  children: React.ReactNode
}) {
  if (loading && datos && !error && !vacio) {
    return (
      <div aria-busy="true" className="pointer-events-none opacity-60 transition-opacity">
        {children}
      </div>
    )
  }
  if (loading) {
    return (
      <div role="status" aria-live="polite">
        <span className="sr-only">Cargando…</span>
        <TablaSkeleton />
      </div>
    )
  }
  if (error) {
    return (
      <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-8 text-center">
        <p className="text-sm font-semibold text-red-700">No pudimos cargar esta sección</p>
        <p className="mt-1 text-xs text-red-600">{error}</p>
        <button
          onClick={onRetry}
          className="mt-4 inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 min-h-10"
        >
          <IconRefresh size={14} /> Reintentar
        </button>
      </div>
    )
  }
  if (vacio) {
    const e: EmptyState = typeof vacio === 'object' ? vacio : {}
    const EmptyIcon = e.icon
    return (
      <div className="rounded-xl border border-ink-200 bg-white py-16 text-center">
        {EmptyIcon && (
          <span className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-ink-100 text-ink-400">
            <EmptyIcon size={24} />
          </span>
        )}
        <p className="text-sm font-semibold text-ink-700">{e.titulo ?? 'Sin registros'}</p>
        {e.descripcion ? (
          <p className="mt-1 text-xs text-ink-500">{e.descripcion}</p>
        ) : (
          !e.titulo && <p className="text-sm text-ink-500">No hay registros para mostrar.</p>
        )}
        {e.action && <div className="mt-4 flex justify-center">{e.action}</div>}
      </div>
    )
  }
  return <>{children}</>
}

// ── Encabezado de sección (título + subtítulo + acción) ──────

export function SeccionHeader({
  title,
  subtitle,
  right,
}: {
  title: string
  subtitle?: string
  right?: React.ReactNode
}) {
  return (
    <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 className="text-lg font-extrabold tracking-tight text-ink-900">{title}</h2>
        {subtitle && <p className="mt-0.5 text-xs text-ink-500">{subtitle}</p>}
      </div>
      {right && <div className="shrink-0">{right}</div>}
    </div>
  )
}

// ── KPIs compactos ───────────────────────────────────────────

/** La tarjeta de cifra de toda la plataforma. */
export { KPICard as Kpi } from '@/components/ui/KPICard'

/**
 * `loading`/`error`: el estado de la carga de la sección. Sin datos, los KPIs
 * salían en $0 y 0 (cifras falsas y creíbles) encima del esqueleto o del
 * «No pudimos cargar esta sección»: cargando se pinta un esqueleto y con error
 * no se pinta la fila (el error ya se muestra debajo).
 */
export function KpiRow({
  children,
  cols = 4,
  loading = false,
  error = null,
}: {
  children: React.ReactNode
  cols?: 2 | 3 | 4 | 5
  loading?: boolean
  error?: string | null
}) {
  if (error) return null
  // En `sm` las columnas siguen al número de tarjetas: con 4 en una grilla de 3 quedaba una huérfana.
  const grid = {
    2: 'sm:grid-cols-2 lg:grid-cols-2',
    3: 'sm:grid-cols-3 lg:grid-cols-3',
    4: 'sm:grid-cols-2 lg:grid-cols-4',
    5: 'sm:grid-cols-3 lg:grid-cols-5',
  }[cols]
  return (
    <div className={`dash-reveal mb-4 grid grid-cols-2 gap-3 ${grid}`} aria-busy={loading || undefined}>
      {loading
        ? Children.toArray(children).map((_, i) => (
            <div key={i} aria-hidden="true" className="rounded-xl border border-gray-200 bg-white p-3.5 sm:p-4">
              <SkeletonBar className="h-3 w-20" />
              <SkeletonBar className="mt-2.5 h-6 w-16" />
            </div>
          ))
        : children}
    </div>
  )
}

// ── Chip / badge ─────────────────────────────────────────────

export type ChipTone = 'green' | 'orange' | 'red' | 'blue' | 'purple' | 'gray' | 'yellow' | 'risk'

const CHIP_TONE: Record<ChipTone, string> = {
  green: 'bg-primary-50 text-primary-700',
  orange: 'bg-coral-50 text-coral-700',
  red: 'bg-red-50 text-red-700',
  blue: 'bg-blue-50 text-blue-700',
  purple: 'bg-purple-50 text-purple-700',
  gray: 'bg-ink-100 text-ink-600',
  yellow: 'bg-amber-100 text-amber-700',
  // Variante sólida para marcar zona de riesgo M8-14.
  risk: 'bg-purple-600 text-white',
}

export function Chip({ tone = 'gray', children }: { tone?: ChipTone; children: React.ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold ${CHIP_TONE[tone]}`}>
      {children}
    </span>
  )
}

// ── Tabla estilizada ─────────────────────────────────────────

export function Tabla({
  head,
  children,
  zebra = false,
  sticky = false,
  density = 'normal',
}: {
  /** Texto de cada columna; un nodo sirve para un encabezado solo para lector de pantalla. */
  head: React.ReactNode[]
  children: React.ReactNode
  /** Filas alternas con fondo tenue (mejora legibilidad en tablas anchas). */
  zebra?: boolean
  /** Header pegajoso al hacer scroll. */
  sticky?: boolean
  /** Densidad de filas. */
  density?: 'normal' | 'compact'
}) {
  const dens = density === 'compact' ? '[&_th]:py-1.5 [&_td]:py-1.5' : ''
  const zeb = zebra ? '[&_tbody_tr:nth-child(even)]:bg-ink-50/50' : ''
  return (
    <div className="overflow-x-auto rounded-xl border border-ink-200 bg-white">
      <table
        className={`${head.length <= 16 ? 'tabla-apilable' : ''} w-full border-collapse text-left [&_tbody_tr]:transition-colors [&_tbody_tr:hover]:bg-ink-50 ${zeb} ${dens}`}
        style={titulosApilables(head)}
      >
        <thead className={sticky ? 'sticky top-0 z-10' : ''}>
          <tr className="bg-gray-50">
            {head.map((h, i) => (
              <th
                key={i}
                scope="col"
                className="border-b border-ink-200 px-3 py-2.5 text-xs font-semibold uppercase tracking-wide text-gray-600"
              >
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  )
}

export function Td({
  children,
  className = '',
  conRotulo,
}: {
  children?: React.ReactNode
  className?: string
  /** Primera columna que no sirve de título en el celular (el número de fila): lleva su rótulo, como las demás. */
  conRotulo?: boolean
}) {
  return <td data-dato={conRotulo || undefined} className={`border-b border-ink-100 px-3 py-2.5 text-xs text-ink-800 ${className}`}>{children}</td>
}

// ── Cartera por origen (spec migración §4.1) ────────────────

/** Originada en la plataforma y migrada, nunca sumadas. Sin migrados no se muestra. */
export function TotalesPorOrigenTabla({ porOrigen }: { porOrigen?: TotalesPorOrigen }) {
  if (!porOrigen || porOrigen.migracion.contratos === 0) return null
  const filas: Array<[string, TotalesPorOrigen['plataforma']]> = [
    ['Originada en la plataforma', porOrigen.plataforma],
    ['Migrada', porOrigen.migracion],
  ]
  return (
    <div className="mb-4">
      <Tabla
        head={['Cartera', 'Contratos activos', 'Canon', 'Tarifa del mes', 'IVA', 'Mora activa', 'Siniestralidad', 'Canon en riesgo']}
        density="compact"
      >
        {filas.map(([label, t]) => (
          <tr key={label}>
            <Td className="font-semibold text-ink-900">{label}</Td>
            <Td>{t.contratos}</Td>
            <Td>{money(t.canon)}</Td>
            <Td>{money(t.tarifa)}</Td>
            <Td>{money(t.iva)}</Td>
            {/* §9.5: el riesgo de cada cartera por separado. */}
            <Td>{t.moraActivaCount != null ? `${t.moraActivaCount} · ${money(t.moraActivaMonto ?? 0)}` : '—'}</Td>
            <Td>{t.siniestralidad != null ? pct(t.siniestralidad) : '—'}</Td>
            <Td>{t.exposicionMaxima != null ? money(t.exposicionMaxima) : '—'}</Td>
          </tr>
        ))}
      </Tabla>
    </div>
  )
}

// ── Barra de filtros (selects) ───────────────────────────────

export function FiltroSelect({
  value,
  onChange,
  options,
  label,
}: {
  value: string
  onChange: (v: string) => void
  options: Array<{ value: string; label: string }>
  label: string
}) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="rounded-lg border border-ink-200 bg-white px-2.5 py-1.5 text-xs text-ink-700 focus:border-primary-600 focus:outline-none focus:ring-[3px] focus:ring-primary-600/10"
    >
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  )
}

export function FiltroBar({
  children,
  count,
  onClear,
}: {
  children: React.ReactNode
  count?: string
  /** Si se pasa, muestra un botón "Limpiar" (úsalo solo cuando haya filtro activo). */
  onClear?: () => void
}) {
  return (
    <div className="mb-3 flex flex-wrap items-center gap-2">
      {children}
      {onClear && (
        <button
          onClick={onClear}
          className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary-600 hover:underline"
        >
          <IconX size={12} /> Limpiar
        </button>
      )}
      {count && <span className="ml-auto text-[11px] text-ink-500">{count}</span>}
    </div>
  )
}
