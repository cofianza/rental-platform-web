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
  IconEye,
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
    <button type="button" onClick={() => onSort(column)} className="flex items-center gap-1 group text-left uppercase tracking-wide">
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

const tipoTexto = (estudio: IEstudioListItem) => (estudio.tipo === 'con_coarrendatario' ? 'Coarrendatario' : 'Titular')
const proveedorTexto = (estudio: IEstudioListItem) => PROVEEDOR_LABELS[estudio.proveedor] || estudio.proveedor

function Resultado({ estudio }: { estudio: IEstudioListItem }) {
  if (canceladaSinResultado(estudio)) return <span className="text-sm text-gray-500">Sin resultado</span>
  return <Badge estado={estudio.resultado} label={estudio.resultado === 'condicionado' ? etiquetaCondicionado(estudio) : undefined} />
}

const TH = 'px-3 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-600'
const BTN_TARJETA =
  'inline-flex min-h-10 grow basis-36 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border px-3 text-sm font-medium transition-colors'

/**
 * La acción de la fila: el estudio completo (el modal solo muestra la evaluación y dejaba al analista sin a dónde
 * seguir) o, sin estudio, el detalle de la evaluación (otro ícono: no lleva a otra página). El texto desde 64rem; más angosto, solo el ícono (con su nombre accesible).
 */
function AccionFila({ estudio, onVer }: { estudio: IEstudioListItem; onVer: () => void }) {
  const clase =
    'inline-flex min-h-10 min-w-10 items-center justify-center gap-1 rounded-md px-2 text-xs font-medium text-primary-600 hover:bg-primary-50 hover:text-primary-700'
  if (estudio.expediente_id) {
    return (
      <Link
        href={`/expedientes/${estudio.expediente_id}`}
        onClick={(e) => e.stopPropagation()}
        aria-label={`Abrir estudio ${getExpedienteNumero(estudio)}`}
        title="Abrir estudio"
        className={clase}
      >
        <IconExternalLink size={14} />
        <span className="hidden whitespace-nowrap @5xl:inline">Abrir estudio</span>
      </Link>
    )
  }
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation()
        onVer()
      }}
      aria-label={`Ver evaluación de ${getSolicitanteName(estudio)}`}
      title="Ver evaluación"
      className={clase}
    >
      <IconEye size={14} />
      <span className="hidden whitespace-nowrap @5xl:inline">Ver evaluación</span>
    </button>
  )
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
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-primary-700 bg-primary-50 border border-primary-200 rounded-lg hover:bg-primary-100 min-h-10"
          >
            {ESTUDIO_UI_MESSAGES.CLEAR_FILTERS}
          </button>
        )}
      </div>
    )
  }

  return (
    <>
      {/* Tabla desde 56rem de ancho de la vista (container query de la página), no de la ventana: con el menú
          lateral abierto o con zoom, ocho columnas desde «lg» obligaban a correr la tabla de lado para llegar a la
          fecha y a «Abrir estudio». Seis columnas: el tipo va con el número y el proveedor con la fecha. */}
      <div className="hidden overflow-x-auto @4xl:block">
        <table className="w-full">
          <thead>
            <tr className="bg-gray-50 border-b border-gray-200">
              <th className={cn(TH, 'pl-4')}>Solicitante</th>
              <th className={TH}>
                <span className="flex items-center gap-2">
                  Proveedor
                  <span aria-hidden="true" className="text-gray-300">·</span>
                  <SortableHeader
                    column="created_at"
                    label={SORTABLE_COLUMNS.created_at.label}
                    currentSortBy={filters.sortBy}
                    currentSortOrder={filters.sortOrder}
                    onSort={onSort}
                  />
                </span>
              </th>
              <th className={TH}>
                <SortableHeader
                  column="estado"
                  label={SORTABLE_COLUMNS.estado.label}
                  currentSortBy={filters.sortBy}
                  currentSortOrder={filters.sortOrder}
                  onSort={onSort}
                />
              </th>
              <th className={TH}>
                <SortableHeader
                  column="resultado"
                  label={SORTABLE_COLUMNS.resultado.label}
                  currentSortBy={filters.sortBy}
                  currentSortOrder={filters.sortOrder}
                  onSort={onSort}
                />
              </th>
              <th className={cn(TH, 'w-36')}>
                <SortableHeader
                  column="score"
                  label={SORTABLE_COLUMNS.score.label}
                  currentSortBy={filters.sortBy}
                  currentSortOrder={filters.sortOrder}
                  onSort={onSort}
                />
              </th>
              <th className={cn(TH, 'pr-4')}>
                <span className="sr-only">Acciones</span>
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
                <td className="py-3 pl-4 pr-3">
                  <div className="min-w-0">
                    <p title={getSolicitanteName(estudio)} className="text-sm font-medium text-gray-900 truncate max-w-56">
                      {getSolicitanteName(estudio)}
                    </p>
                    {getCoarrendatarioDe(estudio) && (
                      <p title={getCoarrendatarioDe(estudio) ?? undefined} className="text-xs text-gray-500 truncate max-w-56">
                        {getCoarrendatarioDe(estudio)}
                      </p>
                    )}
                    <p className="text-xs text-gray-500">
                      <span className="whitespace-nowrap tabular-nums">{getExpedienteNumero(estudio)}</span>
                      <span className="whitespace-nowrap"> · {tipoTexto(estudio)}</span>
                    </p>
                  </div>
                </td>
                <td className="px-3 py-3">
                  <p className="text-sm text-gray-700">{proveedorTexto(estudio)}</p>
                  <p className="whitespace-nowrap text-xs text-gray-500">{formatDate(estudio.created_at)}</p>
                </td>
                <td className="px-3 py-3">
                  <Badge estado={estudio.estado} />
                </td>
                {/* Las insignias pueden ir en dos líneas: «En revisión o con segundo firmante» sin partirse volvía a
                    correr la tabla de lado con el menú abierto. */}
                <td className="px-3 py-3">
                  <Resultado estudio={estudio} />
                </td>
                <td className="px-3 py-3">
                  <ScoreBar score={estudio.score} />
                </td>
                <td className="py-3 pl-3 pr-4 text-right">
                  <AccionFila estudio={estudio} onVer={() => handleRowClick(estudio.id)} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Debajo de 56rem, una tarjeta por evaluación (de a dos desde 42rem). La tarjeta se abre con el mouse; con
          teclado y lector de pantalla, sus dos botones: antes la tarjeta entera era un botón y no dejaba llegar al
          estudio (no tenía «Abrir estudio»). */}
      <ul className="grid gap-3 @2xl:grid-cols-2 @4xl:hidden">
        {estudios.map((estudio) => (
          <li
            key={estudio.id}
            onClick={() => handleRowClick(estudio.id)}
            className={cn(
              'flex cursor-pointer flex-col rounded-xl border border-gray-200 bg-white p-4 transition-all hover:border-primary-300 ',
              loadingDetail && 'pointer-events-none opacity-60'
            )}
          >
            {/* Header */}
            <div className="mb-3 flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-sm font-medium text-gray-900 break-words">{getSolicitanteName(estudio)}</p>
                {getCoarrendatarioDe(estudio) && <p className="text-xs text-gray-500">{getCoarrendatarioDe(estudio)}</p>}
              </div>
              <span className="shrink-0 whitespace-nowrap">
                <Badge estado={estudio.estado} />
              </span>
            </div>

            {/* Info row */}
            <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-500">
              <span className="tabular-nums">{getExpedienteNumero(estudio)}</span>
              <span>{proveedorTexto(estudio)}</span>
              <span>{tipoTexto(estudio)}</span>
            </div>

            {/* Score bar */}
            {estudio.score != null && (
              <div className="mb-3">
                <p className="mb-1 text-xs text-gray-500">Puntaje de la central</p>
                <ScoreBar score={estudio.score} />
              </div>
            )}

            {/* Footer */}
            <div className="mt-auto flex items-center justify-between gap-2 border-t border-gray-100 pt-3">
              <Resultado estudio={estudio} />
              <span className="whitespace-nowrap text-xs text-gray-500">{formatDate(estudio.created_at)}</span>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  handleRowClick(estudio.id)
                }}
                aria-label={`Ver evaluación de ${getSolicitanteName(estudio)}`}
                className={cn(BTN_TARJETA, 'border-gray-200 text-gray-700 hover:bg-gray-50')}
              >
                Ver evaluación
              </button>
              {estudio.expediente_id && (
                <Link
                  href={`/expedientes/${estudio.expediente_id}`}
                  onClick={(e) => e.stopPropagation()}
                  aria-label={`Abrir estudio ${getExpedienteNumero(estudio)}`}
                  className={cn(BTN_TARJETA, 'border-primary-200 text-primary-700 hover:bg-primary-50')}
                >
                  <IconExternalLink size={14} />
                  Abrir estudio
                </Link>
              )}
            </div>
          </li>
        ))}
      </ul>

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
              aria-label="Evaluaciones por página"
              className="min-h-10 px-2 py-1 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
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
