'use client'

import Link from 'next/link'
import { IconChevronLeft, IconChevronRight } from '@/components/icons'
import { SkeletonTable } from '@/components/ui/Skeleton'
import { hayFiltros } from '@/lib/bitacora'
import { cn } from '@/lib/utils'
import { ActionBadge } from './ActionBadge'
import { ITEMS_PER_PAGE_OPTIONS } from './constants'
import type { IAuditLog, IAuditLogFilters, IAuditLogsMeta } from '@/types/bitacora'

interface BitacoraTableProps {
  logs: IAuditLog[]
  meta: IAuditLogsMeta | null
  filters: IAuditLogFilters
  onFilterChange: (filters: Partial<IAuditLogFilters>) => void
  onViewDetail: (log: IAuditLog) => void
  isLoading?: boolean
}

const EN_COLOMBIA = { timeZone: 'America/Bogota' } as const
const dia = (iso: string) => new Date(iso).toLocaleDateString('es-CO', { ...EN_COLOMBIA, day: 'numeric', month: 'short', year: 'numeric' })
const hora = (iso: string) => new Date(iso).toLocaleTimeString('es-CO', { ...EN_COLOMBIA, hour: 'numeric', minute: '2-digit' })

const TH = 'px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500'
const BOTON_PAGINA =
  'flex h-10 w-10 items-center justify-center rounded-lg text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 disabled:cursor-not-allowed disabled:opacity-50'

/** Qué se hizo y lo esencial en una línea; abre el detalle también con el teclado. */
function Accion({ log, onVer }: { log: IAuditLog; onVer: () => void }) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation()
        onVer()
      }}
      className="block min-h-10 w-full min-w-0 rounded text-left md:min-h-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
    >
      <ActionBadge action={log.accion} label={log.accion_texto} />
      {log.resumen && <span className="mt-1 block break-words text-sm text-gray-600">{log.resumen}</span>}
      <span className="mt-1 block text-xs font-medium text-primary-700 md:sr-only">Ver detalle</span>
    </button>
  )
}

/** De qué registro es («Estudio N.° 2026-0001» y, debajo, de quién), con el enlace a su pantalla si la tiene. */
function SobreQue({ log }: { log: IAuditLog }) {
  if (!log.registro) return <span className="text-gray-500">{log.entidad_texto}</span>
  const { texto, ruta } = log.registro
  const [principal, ...resto] = texto.split(' · ')
  // Un número («Contrato CTO-2026-0001») no se parte por sus guiones.
  const entero = principal.length <= 24 && 'whitespace-nowrap'
  const debajo = resto.length > 0 && <span className="block text-xs text-gray-500">{resto.join(' · ')}</span>
  if (!ruta) {
    return (
      <span className="block break-words text-gray-700">
        <span className={cn(entero)}>{principal}</span>
        {debajo}
      </span>
    )
  }
  return (
    <Link
      href={ruta}
      onClick={(e) => e.stopPropagation()}
      className="group block min-h-10 break-words rounded py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 md:min-h-0 md:py-0"
    >
      <span className={cn('font-medium text-primary-700 group-hover:underline', entero)}>{principal}</span>
      {debajo}
    </Link>
  )
}

export function BitacoraTable({ logs, meta, filters, onFilterChange, onViewDetail, isLoading = false }: BitacoraTableProps) {
  // Sin `meta` todavía no ha llegado la primera respuesta: no se sabe si hay registros.
  if (logs.length === 0 && (isLoading || !meta)) {
    return <SkeletonTable filas={8} columnas={4} etiqueta="Cargando la bitácora…" />
  }

  if (logs.length === 0) {
    return (
      <div className="rounded-lg border border-gray-200 bg-white p-8 text-center shadow-sm">
        <p className="text-gray-500">{hayFiltros(filters) ? 'No hay registros con esos filtros.' : 'Todavía no hay registros.'}</p>
      </div>
    )
  }

  return (
    <div
      className={cn('relative overflow-hidden rounded-lg border border-gray-200 bg-white shadow-sm transition-opacity', isLoading && 'pointer-events-none opacity-60')}
      aria-busy={isLoading}
    >
      {/* Escritorio */}
      <div className="hidden overflow-x-auto md:block">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th scope="col" className={TH}>Fecha</th>
              <th scope="col" className={TH}>Quién</th>
              <th scope="col" className={TH}>Qué hizo</th>
              <th scope="col" className={TH}>Sobre qué</th>
              <th scope="col" className={cn(TH, 'hidden xl:table-cell')}>IP</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200 bg-white">
            {logs.map((log) => (
              <tr key={log.id} onClick={() => onViewDetail(log)} className="cursor-pointer align-top text-sm transition-colors hover:bg-gray-50">
                <td className="whitespace-nowrap px-4 py-3 text-gray-700">
                  {dia(log.created_at)}
                  <span className="block text-xs text-gray-500">{hora(log.created_at)}</span>
                </td>
                <td className="max-w-[12rem] break-words px-4 py-3 text-gray-900">
                  {log.actor.texto}
                  {log.actor.detalle && <span className="block text-xs text-gray-500">{log.actor.detalle}</span>}
                </td>
                <td className="min-w-[16rem] px-4 py-3">
                  <Accion log={log} onVer={() => onViewDetail(log)} />
                </td>
                <td className="min-w-[11.5rem] max-w-[16rem] px-4 py-3">
                  <SobreQue log={log} />
                </td>
                <td className="hidden w-[9.5rem] min-w-[9.5rem] max-w-[9.5rem] break-all px-4 py-3 font-mono text-xs text-gray-500 xl:table-cell">{log.ip || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Celular */}
      <ul className="divide-y divide-gray-200 md:hidden">
        {logs.map((log) => (
          <li key={log.id} className="space-y-1 p-4 text-sm">
            <p className="break-words text-xs text-gray-500">
              <span className="font-medium text-gray-900">{log.actor.texto}</span>
              {log.actor.detalle && ` · ${log.actor.detalle}`}
              <span className="block">
                {dia(log.created_at)}, {hora(log.created_at)}
              </span>
            </p>
            <Accion log={log} onVer={() => onViewDetail(log)} />
            <SobreQue log={log} />
          </li>
        ))}
      </ul>

      {/* Paginación */}
      {meta && meta.totalPages > 0 && (
        <div className="flex flex-col gap-3 border-t border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-600 sm:flex-row sm:items-center sm:justify-between">
          <p>
            {(meta.page - 1) * meta.limit + 1} a {Math.min(meta.page * meta.limit, meta.total)} de {meta.total.toLocaleString('es-CO')} registros
          </p>
          <div className="flex flex-wrap items-center gap-4">
            <label className="flex items-center gap-2">
              Mostrar
              <select
                value={filters.limit}
                onChange={(e) => onFilterChange({ limit: Number(e.target.value), page: 1 })}
                className="h-10 rounded-lg border border-gray-300 bg-white px-2 focus:outline-hidden focus:ring-2 focus:ring-primary-500"
              >
                {ITEMS_PER_PAGE_OPTIONS.map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex items-center gap-1">
              <button type="button" aria-label="Página anterior" onClick={() => onFilterChange({ page: meta.page - 1 })} disabled={meta.page <= 1} className={BOTON_PAGINA}>
                <IconChevronLeft size={20} />
              </button>
              <span className="px-2 text-gray-700">
                {meta.page} / {meta.totalPages}
              </span>
              <button
                type="button"
                aria-label="Página siguiente"
                onClick={() => onFilterChange({ page: meta.page + 1 })}
                disabled={meta.page >= meta.totalPages}
                className={BOTON_PAGINA}
              >
                <IconChevronRight size={20} />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
