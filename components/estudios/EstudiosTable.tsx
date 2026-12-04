/**
 * EstudiosTable - HP-331
 * Tabla responsive de estudios con score bar visual, badges y paginacion
 */

'use client'

import { toast } from 'sonner'

import Link from 'next/link'
import { useRef, useState } from 'react'
import { Badge } from '@/components/ui/Badge'
import { etiquetaCondicionado } from '@/lib/etapaEstudio'
import { ITEMS_PER_PAGE_OPTIONS, SORTABLE_COLUMNS, PROVEEDOR_LABELS, ESTUDIO_UI_MESSAGES } from './constants'
import { formatDate } from '@/lib/constants'
import {
  IconChevronUp,
  IconChevronDown,
  IconChevronLeft,
  IconChevronRight,
  IconShield,
  IconExternalLink,
} from '@/components/icons'
import { cn, formatNumeroEstudio } from '@/lib/utils'
import type { IEstudioListItem, IEstudioFilters, IEstudiosMeta } from '@/types/estudio'
import { EstudioDetailModal } from '@/components/expedientes/EstudioDetailModal'
import { estudioService } from '@/services/estudioService'
import { useAuthStore } from '@/stores/auth.store'
import type { IEstudio } from '@/types/estudio'

const AYUDA_SCORE =
  'Puntaje: el de la central de riesgo (0 a 999), no el de Cofianza. Es una entrada más: por debajo del mínimo se rechaza y en la franja media va a revisión.'

// ============================================
// Score Bar component
// ============================================

function ScoreBar({ score }: { score?: number | null }) {
  if (score == null) return <span className="text-sm text-gray-500">-</span>

  const pct = Math.min(100, Math.max(0, (score / 999) * 100))

  // Neutro: el puntaje de la central no es el veredicto. Sin cortes escritos
  // a mano (U15): son calibrables y la Política los reserva.
  // Qué es el puntaje: nota visible al pie de la lista (antes, solo un title). Una burbuja en el
  // encabezado quedaba dentro del overflow-x-auto de la tabla y se recortaba.
  return (
    <div className="flex items-center gap-2">
      <div className="flex-1 h-2 bg-gray-100 rounded-full overflow-hidden min-w-15">
        <div className="h-full rounded-full transition-all bg-primary-600" style={{ width: `${pct}%` }} />
      </div>
      <span className="text-xs font-semibold tabular-nums text-gray-700">{score}</span>
    </div>
  )
}

// ============================================
// Sortable header
// ============================================

interface SortableHeaderProps {
  column: IEstudioFilters['sortBy']
  label: string
  currentSortBy: IEstudioFilters['sortBy']
  currentSortOrder: 'asc' | 'desc'
  onSort: (column: IEstudioFilters['sortBy']) => void
}

function SortableHeader({ column, label, currentSortBy, currentSortOrder, onSort }: SortableHeaderProps) {
  const isActive = currentSortBy === column

  return (
    // U7: el botón no hereda el uppercase del encabezado.
    <button type="button" onClick={() => onSort(column)} className="flex items-center gap-1 group text-left uppercase tracking-wider">
      <span>{label}</span>
      <span className={cn('transition-opacity', isActive ? 'opacity-100' : 'opacity-0 group-hover:opacity-50')}>
        {isActive && currentSortOrder === 'asc' ? <IconChevronUp size={14} /> : <IconChevronDown size={14} />}
      </span>
    </button>
  )
}

// ============================================
// Helper
// ============================================

function getTitularName(estudio: IEstudioListItem): string | null {
  const sol = estudio.expedientes?.solicitantes
  return sol ? `${sol.nombre} ${sol.apellido}`.trim() : null
}

/**
 * U5: la evaluación del coarrendatario lleva el nombre del coarrendatario (el
 * del formulario, que la API manda como nombre_evaluado), no el del titular.
 */
function getSolicitanteName(estudio: IEstudioListItem): string {
  if (estudio.tipo === 'con_coarrendatario') return estudio.nombre_evaluado?.trim() || 'Coarrendatario'
  return getTitularName(estudio) ?? 'Sin solicitante'
}

/** Debajo del nombre del coarrendatario: de quién es coarrendatario. */
function getCoarrendatarioDe(estudio: IEstudioListItem): string | null {
  if (estudio.tipo !== 'con_coarrendatario') return null
  const titular = getTitularName(estudio)
  return titular ? `Coarrendatario de ${titular}` : null
}

/** Cancelada sin resultado (p. ej. el coarrendatario que ya no se consultó): no se dice «Pendiente», no hay nada por esperar. */
function canceladaSinResultado(estudio: IEstudioListItem): boolean {
  return estudio.estado === 'cancelado' && estudio.resultado === 'pendiente'
}

function getExpedienteNumero(estudio: IEstudioListItem): string {
  return formatNumeroEstudio(estudio.expedientes?.numero) || '-'
}

// ============================================
// Table
// ============================================

export interface EstudiosTableProps {
  estudios: IEstudioListItem[]
  meta: IEstudiosMeta | null
  filters: IEstudioFilters
  onSort: (column: IEstudioFilters['sortBy']) => void
  onPageChange: (page: number) => void
  onLimitChange: (limit: number) => void
  onClearFilters?: () => void
  /** Una acción del detalle cambió la evaluación (p. ej. la verificación del segundo firmante): se relee la lista. */
  onDetalleCambiado?: () => void
}

export function EstudiosTable({
  estudios,
  meta,
  filters,
  onSort,
  onPageChange,
  onLimitChange,
  onClearFilters,
  onDetalleCambiado,
}: EstudiosTableProps) {
  const [selectedEstudio, setSelectedEstudio] = useState<IEstudio | null>(null)
  // Cambió algo desde el detalle: al cerrarlo se relee la lista.
  const detalleCambio = useRef(false)
  const [loadingDetail, setLoadingDetail] = useState(false)
  // Gerencia también llega a /estudios, pero solo lee: el API le da 403 en
  // soportes, re-evaluación y certificado. Mismo criterio que EstudiosSection.
  const rol = useAuthStore((s) => s.user?.rol)
  const canManage = rol === 'administrador' || rol === 'operador_analista'

  const handleRowClick = async (estudioId: string) => {
    setLoadingDetail(true)
    try {
      const detail = await estudioService.getEstudioById(estudioId)
      setSelectedEstudio(detail)
    } catch {
      // La fila entera es clicable: sin aviso, el clic simplemente no hace nada.
      toast.error('No se pudo abrir el detalle de la evaluación. Intente de nuevo.')
    } finally {
      setLoadingDetail(false)
    }
  }

  // Empty state
  if (estudios.length === 0) {
    return (
      <div className="text-center py-12">
        <IconShield size={48} className="mx-auto text-gray-300 mb-4" />
        <h3 className="text-lg font-medium text-gray-900 mb-1">
          {ESTUDIO_UI_MESSAGES.EMPTY_STATE}
        </h3>
        <p className="text-sm text-gray-500 mb-4">
          {ESTUDIO_UI_MESSAGES.EMPTY_STATE_FILTERED}
        </p>
        {onClearFilters && (
          <button
            onClick={onClearFilters}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-primary-700 bg-primary-50 border border-primary-200 rounded-lg hover:bg-primary-100"
          >
            {ESTUDIO_UI_MESSAGES.CLEAR_FILTERS}
          </button>
        )}
      </div>
    )
  }

  return (
    <>
      {/* Desktop table */}
      <div className="hidden lg:block overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className="bg-gray-50 border-b border-gray-200">
              <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">
                Solicitante
              </th>
              <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">
                Tipo
              </th>
              <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">
                Proveedor
              </th>
              <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">
                <SortableHeader
                  column="estado"
                  label={SORTABLE_COLUMNS.estado.label}
                  currentSortBy={filters.sortBy}
                  currentSortOrder={filters.sortOrder}
                  onSort={onSort}
                />
              </th>
              <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">
                <SortableHeader
                  column="resultado"
                  label={SORTABLE_COLUMNS.resultado.label}
                  currentSortBy={filters.sortBy}
                  currentSortOrder={filters.sortOrder}
                  onSort={onSort}
                />
              </th>
              <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider w-32">
                <SortableHeader
                  column="score"
                  label={SORTABLE_COLUMNS.score.label}
                  currentSortBy={filters.sortBy}
                  currentSortOrder={filters.sortOrder}
                  onSort={onSort}
                />
              </th>
              <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">
                <SortableHeader
                  column="created_at"
                  label={SORTABLE_COLUMNS.created_at.label}
                  currentSortBy={filters.sortBy}
                  currentSortOrder={filters.sortOrder}
                  onSort={onSort}
                />
              </th>
              <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">
                Acciones
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {estudios.map((estudio) => (
              <tr
                key={estudio.id}
                onClick={() => handleRowClick(estudio.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  // Solo la fila: Enter sobre un botón o enlace interno
                  // («Tomar», «Abrir estudio») hace lo suyo, no abre la fila.
                  if (e.target !== e.currentTarget) return
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    e.currentTarget.click()
                  }
                }}
                className={cn(
                  'hover:bg-gray-50 cursor-pointer transition-colors',
                  loadingDetail && 'pointer-events-none opacity-60'
                )}
              >
                <td className="px-4 py-3">
                  <div>
                    <p className="text-sm font-medium text-gray-900 truncate max-w-50">
                      {getSolicitanteName(estudio)}
                    </p>
                    {getCoarrendatarioDe(estudio) && (
                      <p className="text-xs text-gray-500 truncate max-w-50">{getCoarrendatarioDe(estudio)}</p>
                    )}
                    <p className="text-xs text-gray-500 font-mono">
                      {getExpedienteNumero(estudio)}
                    </p>
                  </div>
                </td>
                <td className="px-4 py-3">
                  <span className="text-sm text-gray-700">
                    {estudio.tipo === 'con_coarrendatario' ? 'Coarrendatario' : 'Titular'}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <span className="text-sm text-gray-700">
                    {PROVEEDOR_LABELS[estudio.proveedor] || estudio.proveedor}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <Badge estado={estudio.estado} />
                </td>
                <td className="px-4 py-3">
                  {canceladaSinResultado(estudio) ? (
                    <span className="text-sm text-gray-500">Sin resultado</span>
                  ) : (
                    <Badge estado={estudio.resultado} label={estudio.resultado === 'condicionado' ? etiquetaCondicionado(estudio) : undefined} />
                  )}
                </td>
                <td className="px-4 py-3">
                  <ScoreBar score={estudio.score} />
                </td>
                <td className="px-4 py-3">
                  <span className="text-sm text-gray-500">
                    {formatDate(estudio.created_at)}
                  </span>
                </td>
                <td className="px-4 py-3">
                  {/* Abrir el estudio completo: el modal solo muestra la
                      evaluacion y dejaba al analista sin a donde seguir. */}
                  {estudio.expediente_id ? (
                    <Link
                      href={`/expedientes/${estudio.expediente_id}`}
                      onClick={(e) => e.stopPropagation()}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-primary-600 hover:text-primary-700"
                    >
                      <IconExternalLink size={14} />
                      Abrir estudio
                    </Link>
                  ) : (
                    <button
                      onClick={(e) => {
                        e.stopPropagation()
                        handleRowClick(estudio.id)
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-primary-600 hover:text-primary-700"
                    >
                      <IconExternalLink size={14} />
                      Ver
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile cards */}
      <div className="lg:hidden space-y-3">
        {estudios.map((estudio) => (
          <div
            key={estudio.id}
            onClick={() => handleRowClick(estudio.id)}
            // La vista angosta (y el zoom de 150 %) usa estas tarjetas: sin foco
            // ni teclado, la lista no se abría sin mouse.
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.target !== e.currentTarget) return
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                e.currentTarget.click()
              }
            }}
            className="bg-white border border-gray-200 rounded-lg p-4 cursor-pointer hover:border-primary-300 hover:shadow-sm transition-all"
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="min-w-0">
                <p className="text-sm font-medium text-gray-900 break-words">{getSolicitanteName(estudio)}</p>
                {getCoarrendatarioDe(estudio) && <p className="text-xs text-gray-500">{getCoarrendatarioDe(estudio)}</p>}
              </div>
              <Badge estado={estudio.estado} />
            </div>

            {/* Info row */}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mb-2 text-xs text-gray-500">
              <span className="font-mono">{getExpedienteNumero(estudio)}</span>
              <span>{PROVEEDOR_LABELS[estudio.proveedor] || estudio.proveedor}</span>
              <span>{estudio.tipo === 'con_coarrendatario' ? 'Coarrendatario' : 'Titular'}</span>
            </div>

            {/* Score bar */}
            {/* Sin burbuja: la tarjeta entera es un botón y no admite otro adentro. */}
            {estudio.score != null && (
              <div className="mb-3">
                <p className="mb-1 text-xs text-gray-500">Puntaje de la central</p>
                <ScoreBar score={estudio.score} />
              </div>
            )}

            {/* Footer */}
            <div className="flex items-center justify-between pt-3 border-t border-gray-100">
              {canceladaSinResultado(estudio) ? (
                <span className="text-xs text-gray-500">Sin resultado</span>
              ) : (
                <Badge estado={estudio.resultado} label={estudio.resultado === 'condicionado' ? etiquetaCondicionado(estudio) : undefined} />
              )}
              <span className="text-xs text-gray-500">
                {formatDate(estudio.created_at)}
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* Qué es el puntaje, a la vista y una sola vez (fuera del overflow de la tabla). */}
      {estudios.some((e) => e.score != null) && <p className="pt-3 text-xs text-gray-500">{AYUDA_SCORE}</p>}

      {/* Pagination */}
      {meta && meta.totalPages > 1 && (
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-4 border-t border-gray-100">
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-sm text-gray-600">
            <span>
              Mostrando {(meta.page - 1) * meta.limit + 1} -{' '}
              {Math.min(meta.page * meta.limit, meta.total)} de {meta.total}
            </span>
            <select
              value={filters.limit}
              onChange={(e) => onLimitChange(Number(e.target.value))}
              className="px-2 py-1 border border-gray-200 rounded text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
            >
              {ITEMS_PER_PAGE_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {option} por página
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label="Página anterior"
              onClick={() => onPageChange(meta.page - 1)}
              disabled={meta.page <= 1}
              className="inline-flex min-h-10 min-w-10 items-center justify-center p-2 border border-gray-200 rounded hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              <IconChevronLeft size={18} />
            </button>

            <div className="flex items-center gap-1">
              {Array.from({ length: Math.min(5, meta.totalPages) }, (_, i) => {
                let pageNum: number
                if (meta.totalPages <= 5) {
                  pageNum = i + 1
                } else if (meta.page <= 3) {
                  pageNum = i + 1
                } else if (meta.page >= meta.totalPages - 2) {
                  pageNum = meta.totalPages - 4 + i
                } else {
                  pageNum = meta.page - 2 + i
                }

                return (
                  <button
                    key={pageNum}
                    type="button"
                    onClick={() => onPageChange(pageNum)}
                    className={cn(
                      'min-h-10 min-w-10 rounded text-sm font-medium transition-colors',
                      pageNum === meta.page
                        ? 'bg-primary-700 text-white'
                        : 'hover:bg-gray-100 text-gray-600'
                    )}
                  >
                    {pageNum}
                  </button>
                )
              })}
            </div>

            <button
              type="button"
              aria-label="Página siguiente"
              onClick={() => onPageChange(meta.page + 1)}
              disabled={meta.page >= meta.totalPages}
              className="inline-flex min-h-10 min-w-10 items-center justify-center p-2 border border-gray-200 rounded hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              <IconChevronRight size={18} />
            </button>
          </div>
        </div>
      )}

      {/* Detail Modal */}
      {selectedEstudio && (
        <EstudioDetailModal
          estudio={selectedEstudio}
          isOpen={!!selectedEstudio}
          onClose={() => {
            setSelectedEstudio(null)
            if (detalleCambio.current) {
              detalleCambio.current = false
              onDetalleCambiado?.()
            }
          }}
          onApelacionCambiada={() => {
            detalleCambio.current = true
          }}
          readOnly={!canManage}
        />
      )}
    </>
  )
}
