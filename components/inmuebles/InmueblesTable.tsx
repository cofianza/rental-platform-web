'use client'

/**
 * Tabla de Inmuebles - HP-174
 * Lista con paginación y ordenamiento, sin scroll lateral: se adapta al ancho
 * que le queda (menú abierto, zoom o celular), no al de la pantalla.
 * - Desde 56rem: tabla compacta (el tipo va con el código, la ciudad con la
 *   dirección y la vitrina con el estado).
 * - Desde 88rem: tabla completa, una columna por dato.
 * - Más angosto: tarjetas, de a una o de a dos.
 */

import { useState } from 'react'
import {
  IconEdit,
  IconPower,
  IconEye,
  IconEyeOff,
  IconChevronLeft,
  IconChevronRight,
  IconLoader,
  IconChevronUp,
  IconChevronDown,
  IconPlus,
  IconRefresh,
} from '@/components/icons'
import { EstadoBadge, EstudiosActivosBadge, TipoBadge, EstratoBadge } from './InmuebleBadges'
import { ITEMS_PER_PAGE_OPTIONS, INMUEBLE_MESSAGES } from './constants'
import type { IInmueble, IInmuebleFilters, IInmueblesMeta } from '@/types/inmueble'
import { departamentoSiDistinto, etiquetaMunicipio } from '@/lib/municipios'

/**
 * Toggle de visibilidad en vitrina - HP-369
 */
/** Mismas palabras que los chips de arriba: «En vitrina» / «Pausado»; «Sin vitrina» si no está disponible. */
function VitrinaToggle({
  inmueble,
  onToggle,
}: {
  inmueble: IInmueble
  onToggle: (id: string, value: boolean) => Promise<void>
}) {
  const [loading, setLoading] = useState(false)
  const disabled = inmueble.estado !== 'disponible'

  const handleClick = async () => {
    if (disabled || loading) return
    setLoading(true)
    try {
      await onToggle(inmueble.id, !inmueble.visible_vitrina)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div
      className="flex items-center"
      title={
        disabled
          ? 'Solo los inmuebles disponibles pueden publicarse en la vitrina'
          : inmueble.visible_vitrina
            ? 'Publicado en la vitrina'
            : 'Pausado: no se ve en la vitrina'
      }
    >
      {disabled ? (
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-gray-100 px-2 py-1 text-xs text-gray-600">
          <IconEyeOff size={13} />
          Sin vitrina
        </span>
      ) : inmueble.visible_vitrina ? (
        <button
          type="button"
          onClick={handleClick}
          disabled={loading}
          aria-label={`En vitrina. Pausar ${inmueble.codigo}`}
          className={`inline-flex min-h-10 items-center gap-1.5 whitespace-nowrap rounded-md bg-green-50 px-2.5 text-xs font-medium text-green-700 transition-colors hover:bg-green-100 disabled:opacity-50`}
        >
          {loading ? <IconLoader size={13} className="animate-spin" /> : <IconEye size={13} />}
          En vitrina
        </button>
      ) : (
        <button
          type="button"
          onClick={handleClick}
          disabled={loading}
          aria-label={`Pausado. Publicar ${inmueble.codigo} en la vitrina`}
          className={`inline-flex min-h-10 items-center gap-1.5 whitespace-nowrap rounded-md bg-gray-100 px-2.5 text-xs font-medium text-gray-600 transition-colors hover:bg-gray-200 disabled:opacity-50`}
        >
          {loading ? <IconLoader size={13} className="animate-spin" /> : <IconEyeOff size={13} />}
          Pausado
        </button>
      )}
    </div>
  )
}

interface InmueblesTableProps {
  inmuebles: IInmueble[]
  meta: IInmueblesMeta | null
  filters: IInmuebleFilters
  onFilterChange: (filters: Partial<IInmuebleFilters>) => void
  onSort: (column: IInmuebleFilters['sortBy']) => void
  onView: (inmueble: IInmueble) => void
  onEdit: (inmueble: IInmueble) => void
  onDelete: (inmueble: IInmueble) => void
  isLoading?: boolean
  canEdit?: boolean
  canDelete?: boolean
  canCreate?: boolean
  isAdmin?: boolean
  onToggleVitrina?: (id: string, value: boolean) => Promise<void>
  error?: string | null
  onRetry?: () => void
  onCreateNew?: () => void
}

/**
 * Formatea valor en pesos colombianos
 */
function formatCOP(value: number): string {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(value)
}

/** «1–10 de 23 propiedades», «11 de 11 propiedades», «1 de 1 propiedad» (la palabra del subtítulo de la página). */
function rangoPagina(meta: IInmueblesMeta): string {
  const desde = (meta.page - 1) * meta.limit + 1
  const hasta = Math.min(meta.page * meta.limit, meta.total)
  const rango = desde >= hasta ? `${hasta}` : `${desde}–${hasta}`
  return `${rango} de ${meta.total} ${meta.total === 1 ? 'propiedad' : 'propiedades'}`
}

/**
 * Componente de encabezado ordenable
 */
function SortableHeader({
  label,
  column,
  currentSort,
  currentOrder,
  onSort,
}: {
  label: string
  column: IInmuebleFilters['sortBy']
  currentSort: string
  currentOrder: 'asc' | 'desc'
  onSort: (column: IInmuebleFilters['sortBy']) => void
}) {
  const isActive = currentSort === column
  const Icon = isActive && currentOrder === 'asc' ? IconChevronUp : IconChevronDown

  return (
    <button
      type="button"
      onClick={() => onSort(column)}
      className="group inline-flex items-center gap-1 whitespace-nowrap text-left text-xs font-semibold uppercase tracking-wide text-gray-600 hover:text-gray-900"
    >
      {label}
      <Icon
        size={14}
        className={`transition-colors ${
          isActive ? 'text-primary-600' : 'text-gray-500 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100'
        }`}
      />
    </button>
  )
}

export function InmueblesTable({
  inmuebles,
  meta,
  filters,
  onFilterChange,
  onSort,
  onView,
  onEdit,
  onDelete,
  isLoading = false,
  canEdit = true,
  canDelete = false,
  canCreate = true,
  onToggleVitrina,
  error = null,
  onRetry,
  onCreateNew,
}: InmueblesTableProps) {
  const handlePageChange = (newPage: number) => {
    onFilterChange({ page: newPage })
  }

  const handleLimitChange = (newLimit: number) => {
    onFilterChange({ limit: newLimit, page: 1 })
  }

  // Estado de error
  if (error && !isLoading) {
    return (
      <div className="bg-white rounded-xl border border-red-200 p-8 text-center" role="alert">
        <p className="text-red-600 mb-4">{error}</p>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex min-h-10 items-center gap-2 px-4 py-2 bg-primary-700 text-white rounded-lg hover:bg-primary-800 transition-colors font-semibold text-sm"
          >
            <IconRefresh size={18} />
            Reintentar
          </button>
        )}
      </div>
    )
  }

  // Estado vacío: con filtros, no invita a crear (el inmueble puede existir y no coincidir).
  const hayFiltros =
    !!filters.search ||
    !!filters.tipo ||
    !!filters.ciudad ||
    !!filters.estado ||
    filters.estrato !== '' ||
    filters.rent_min !== '' ||
    filters.rent_max !== '' ||
    filters.visible_vitrina !== ''
  if (!isLoading && inmuebles.length === 0 && meta && meta.total > 0 && meta.page > 1) {
    // P. ej. se desactivó la única fila de la última página: hay propiedades, solo que no en esta.
    return (
      <div className="bg-white rounded-xl border border-gray-200 p-8 text-center">
        <p className="text-gray-500 mb-4">No hay propiedades en esta página.</p>
        <button
          type="button"
          onClick={() => handlePageChange(1)}
          className="inline-flex min-h-10 items-center gap-2 px-4 py-2 border border-gray-300 rounded-lg text-sm font-semibold text-gray-700 hover:bg-gray-50 transition-colors"
        >
          <IconChevronLeft size={18} />
          Ir a la primera página
        </button>
      </div>
    )
  }
  if (!isLoading && inmuebles.length === 0) {
    return (
      <div className="bg-white rounded-xl border border-gray-200 p-8 text-center">
        <p className="text-gray-500 mb-4">
          {hayFiltros ? INMUEBLE_MESSAGES.NO_RESULTS : INMUEBLE_MESSAGES.EMPTY_STATE}
        </p>
        {!hayFiltros && canCreate && onCreateNew && (
          <button
            type="button"
            onClick={onCreateNew}
            className="inline-flex min-h-10 items-center gap-2 px-4 py-2 bg-primary-700 text-white rounded-lg hover:bg-primary-800 transition-colors font-semibold text-sm"
          >
            <IconPlus size={18} />
            Nuevo inmueble
          </button>
        )}
      </div>
    )
  }

  const sortProps = { currentSort: filters.sortBy, currentOrder: filters.sortOrder, onSort }
  // aria-sort en la columna por la que está ordenada la lista.
  const orden = (column: IInmuebleFilters['sortBy']) =>
    filters.sortBy === column ? (filters.sortOrder === 'asc' ? 'ascending' : 'descending') : undefined

  return (
    <div className="@container relative overflow-hidden rounded-xl border border-gray-200 bg-white">
      {/* Loading overlay */}
      {isLoading && inmuebles.length > 0 && (
        <div className="absolute inset-0 z-10 flex items-start justify-end bg-white/40 p-3" role="status" aria-label="Actualizando">
          <IconLoader size={18} className="text-primary-600 animate-spin" />
        </div>
      )}

      {/* Tabla: solo con ancho suficiente para que no haya que correrla de lado. */}
      {/* overflow-x-auto: solo red de seguridad (p. ej. un departamento muy largo); el diseño no lo necesita. */}
      <div className="hidden overflow-x-auto @4xl:block">
        <table className="w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-600" aria-sort={orden('codigo')}>
                <SortableHeader label="Código" column="codigo" {...sortProps} />
              </th>
              <th className="hidden px-4 py-3 text-left @[88rem]:table-cell text-xs font-semibold uppercase tracking-wide text-gray-600" aria-sort={orden('tipo')}>
                <SortableHeader label="Tipo" column="tipo" {...sortProps} />
              </th>
              {/* w-full + max-w-0: la dirección toma el ancho que sobra y se corta con «…». */}
              <th className="w-full max-w-0 px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-600">
                Dirección
              </th>
              <th className="hidden px-4 py-3 text-left @[88rem]:table-cell text-xs font-semibold uppercase tracking-wide text-gray-600" aria-sort={orden('ciudad')}>
                <SortableHeader label="Ciudad" column="ciudad" {...sortProps} />
              </th>
              <th className="px-4 py-3 text-center text-xs font-semibold uppercase tracking-wide text-gray-600" aria-sort={orden('estrato')}>
                <SortableHeader label="Estrato" column="estrato" {...sortProps} />
              </th>
              <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wide text-gray-600" aria-sort={orden('valor_arriendo')}>
                <SortableHeader label="Arriendo" column="valor_arriendo" {...sortProps} />
              </th>
              <th className="px-4 py-3 text-center text-xs font-semibold uppercase tracking-wide text-gray-600" aria-sort={orden('estado')}>
                <SortableHeader label="Estado" column="estado" {...sortProps} />
              </th>
              {onToggleVitrina && (
                <th className="hidden px-4 py-3 text-center @[88rem]:table-cell text-xs font-semibold uppercase tracking-wide text-gray-600">
                  Vitrina
                </th>
              )}
              <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wide text-gray-600">
                <span className="sr-only">Acciones</span>
              </th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {inmuebles.map((inmueble) => {
              const municipio = etiquetaMunicipio(inmueble.ciudad, inmueble.departamento)
              return (
                <tr
                  key={inmueble.id}
                  onClick={() => onView(inmueble)}
                  className="hover:bg-gray-50 transition-colors cursor-pointer"
                >
                  <td className="px-4 py-3 whitespace-nowrap">
                    <span className="text-sm font-medium text-primary-600">{inmueble.codigo}</span>
                    {/* Tabla compacta: el tipo va debajo del código. */}
                    <div className="mt-1 @[88rem]:hidden">
                      <TipoBadge tipo={inmueble.tipo} />
                    </div>
                  </td>
                  <td className="hidden px-4 py-3 whitespace-nowrap @[88rem]:table-cell">
                    <TipoBadge tipo={inmueble.tipo} />
                  </td>
                  <td className="w-full max-w-0 px-4 py-3">
                    <div className="truncate text-sm text-gray-900" title={inmueble.direccion}>
                      {inmueble.direccion}
                    </div>
                    {/* Tabla compacta: barrio y ciudad debajo; completa: solo el barrio (la ciudad tiene su columna). */}
                    <div className="truncate text-xs text-gray-500 @[88rem]:hidden">
                      {[inmueble.barrio, municipio].filter(Boolean).join(' · ')}
                    </div>
                    {inmueble.barrio && (
                      <div className="hidden truncate text-xs text-gray-500 @[88rem]:block">{inmueble.barrio}</div>
                    )}
                  </td>
                  <td className="hidden px-4 py-3 @[88rem]:table-cell">
                    <div className="max-w-[12rem] truncate text-sm text-gray-900" title={inmueble.ciudad}>{inmueble.ciudad}</div>
                    <div className="max-w-[12rem] truncate text-xs text-gray-500" title={departamentoSiDistinto(inmueble.ciudad, inmueble.departamento) ?? undefined}>
                      {departamentoSiDistinto(inmueble.ciudad, inmueble.departamento)}
                    </div>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-center">
                    <EstratoBadge estrato={inmueble.estrato} />
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-right">
                    <span className="text-sm font-medium text-gray-900">
                      {formatCOP(inmueble.valor_arriendo)}
                    </span>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-center">
                    {/* Indicador §4.2: cuantos candidatos se evaluan en paralelo. */}
                    <div className="flex flex-col items-center gap-1">
                      <EstadoBadge estado={inmueble.estado} />
                      <EstudiosActivosBadge count={inmueble.expedientes_activos} reservado={inmueble.reservado} arrendado={inmueble.arrendado} />
                      {/* Tabla compacta: la vitrina va debajo del estado. */}
                      {onToggleVitrina && (
                        <div className="@[88rem]:hidden" onClick={(e) => e.stopPropagation()}>
                          <VitrinaToggle inmueble={inmueble} onToggle={onToggleVitrina} />
                        </div>
                      )}
                    </div>
                  </td>
                  {onToggleVitrina && (
                    <td
                      className="hidden px-4 py-3 whitespace-nowrap text-center @[88rem]:table-cell"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="flex justify-center">
                        <VitrinaToggle inmueble={inmueble} onToggle={onToggleVitrina} />
                      </div>
                    </td>
                  )}
                  <td
                    className="px-4 py-3 whitespace-nowrap text-right"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <AccionesInmueble
                      inmueble={inmueble}
                      onView={onView}
                      onEdit={onEdit}
                      onDelete={onDelete}
                      canEdit={canEdit}
                      canDelete={canDelete}
                    />
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {/* Tarjetas: pantallas angostas, zoom alto o celular. */}
      <ul className="grid grid-cols-1 gap-3 bg-gray-50 p-3 @2xl:grid-cols-2 @4xl:hidden">
        {inmuebles.map((inmueble) => (
          <li
            key={inmueble.id}
            onClick={() => onView(inmueble)}
            className="flex min-w-0 cursor-pointer flex-col rounded-lg border border-gray-200 bg-white p-4 transition-colors hover:border-primary-300"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-primary-600">{inmueble.codigo}</p>
                <p className="truncate text-sm text-gray-900" title={inmueble.direccion}>
                  {inmueble.direccion}
                </p>
                <p className="truncate text-xs text-gray-500">
                  {[inmueble.barrio, etiquetaMunicipio(inmueble.ciudad, inmueble.departamento)].filter(Boolean).join(' · ')}
                </p>
              </div>
              <div className="shrink-0 text-right">
                <p className="text-xs text-gray-500">Arriendo</p>
                <p className="text-sm font-semibold text-gray-900">{formatCOP(inmueble.valor_arriendo)}</p>
              </div>
            </div>
            {/* flex-1: en la rejilla de dos, la barra de acciones queda abajo en las dos tarjetas. */}
            <div className="mt-3 flex flex-1 flex-wrap content-start items-center gap-1.5 pb-3">
              <EstadoBadge estado={inmueble.estado} />
              <EstudiosActivosBadge count={inmueble.expedientes_activos} reservado={inmueble.reservado} arrendado={inmueble.arrendado} />
              <TipoBadge tipo={inmueble.tipo} />
              <EstratoBadge estrato={inmueble.estrato} />
            </div>
            <div
              className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 pt-3"
              onClick={(e) => e.stopPropagation()}
            >
              {onToggleVitrina ? <VitrinaToggle inmueble={inmueble} onToggle={onToggleVitrina} /> : <span />}
              <AccionesInmueble
                inmueble={inmueble}
                onView={onView}
                onEdit={onEdit}
                onDelete={onDelete}
                canEdit={canEdit}
                canDelete={canDelete}
              />
            </div>
          </li>
        ))}
      </ul>

      {/* Paginación */}
      {meta && meta.totalPages > 0 && (
        <div className="px-4 py-3 border-t border-gray-200 bg-gray-50">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            {/* Info */}
            <div className="text-sm text-gray-500">
              {rangoPagina(meta)}
            </div>

            {/* Controles */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              {/* Items por página */}
              <div className="flex items-center gap-2">
                <label htmlFor="inmuebles-por-pagina" className="text-sm text-gray-500">Mostrar</label>
                <select
                  id="inmuebles-por-pagina"
                  value={filters.limit}
                  onChange={(e) => handleLimitChange(Number(e.target.value))}
                  className="min-h-10 px-2 py-1 text-sm border border-gray-300 rounded-lg bg-white focus:outline-hidden focus:ring-2 focus:ring-primary-500"
                >
                  {ITEMS_PER_PAGE_OPTIONS.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </div>

              {/* Navegación de páginas */}
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label="Página anterior"
                  onClick={() => handlePageChange(meta.page - 1)}
                  disabled={meta.page <= 1}
                  className="inline-flex min-h-10 min-w-10 items-center justify-center text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  <IconChevronLeft size={20} />
                </button>
                <span className="px-2 text-sm text-gray-700 whitespace-nowrap">
                  Página {meta.page} de {meta.totalPages}
                </span>
                <button
                  type="button"
                  aria-label="Página siguiente"
                  onClick={() => handlePageChange(meta.page + 1)}
                  disabled={meta.page >= meta.totalPages}
                  className="inline-flex min-h-10 min-w-10 items-center justify-center text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  <IconChevronRight size={20} />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

/** Ver / Editar / Desactivar: íconos de 40 px con nombre accesible (en la tabla y en las tarjetas). */
function AccionesInmueble({
  inmueble,
  onView,
  onEdit,
  onDelete,
  canEdit,
  canDelete,
}: {
  inmueble: IInmueble
  onView: (inmueble: IInmueble) => void
  onEdit: (inmueble: IInmueble) => void
  onDelete: (inmueble: IInmueble) => void
  canEdit: boolean
  canDelete: boolean
}) {
  const btn =
    'inline-flex min-h-10 min-w-10 items-center justify-center rounded text-gray-500 transition-colors'
  return (
    <div className="flex items-center justify-end gap-1">
      <button
        type="button"
        onClick={() => onView(inmueble)}
        aria-label={`Ver inmueble ${inmueble.codigo}`}
        title="Ver inmueble"
        className={`${btn} hover:bg-primary-50 hover:text-primary-600`}
      >
        <IconEye size={18} />
      </button>
      {canEdit && (
        <button
          type="button"
          onClick={() => onEdit(inmueble)}
          aria-label={`Editar inmueble ${inmueble.codigo}`}
          title="Editar inmueble"
          className={`${btn} hover:bg-primary-50 hover:text-primary-600`}
        >
          <IconEdit size={18} />
        </button>
      )}
      {/* Como la ficha: solo se desactiva un inmueble disponible o en estudio (inactivo da error; ocupado no se ofrece). */}
      {canDelete && (inmueble.estado === 'disponible' || inmueble.estado === 'en_estudio') && (
        <button
          type="button"
          onClick={() => onDelete(inmueble)}
          aria-label={`Desactivar inmueble ${inmueble.codigo}`}
          title="Desactivar inmueble"
          className={`${btn} hover:bg-red-50 hover:text-red-600`}
        >
          <IconPower size={18} />
        </button>
      )}
      {/* Hueco del mismo ancho: los íconos de todas las filas quedan alineados. */}
      {canDelete && inmueble.estado !== 'disponible' && inmueble.estado !== 'en_estudio' && (
        <span className="inline-block min-w-10" aria-hidden="true" />
      )}
    </div>
  )
}
