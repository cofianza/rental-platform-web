/**
 * EstudiosFilters - HP-331
 * Panel de filtros para listado global de estudios
 */

'use client'

import { IconSearch, IconX, IconLoader } from '@/components/icons'
import { cn } from '@/lib/utils'
import { ESTUDIO_UI_MESSAGES, PROVEEDOR_LABELS } from './constants'
import type { IEstudioFilters } from '@/types/estudio'

export interface EstudiosFiltersProps {
  filters: IEstudioFilters
  isLoading: boolean
  onFilterChange: (filters: Partial<IEstudioFilters>) => void
  onClearFilters: () => void
  hasActiveFilters: boolean
}

export function EstudiosFilters({
  filters,
  isLoading,
  onFilterChange,
  onClearFilters,
  hasActiveFilters,
}: EstudiosFiltersProps) {
  const campo =
    'w-full px-3 py-2.5 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent bg-white'
  return (
    <div className="space-y-3">
      {/* Según el ancho de la vista (container query de la página), no el de la ventana: con el menú lateral abierto
          o con zoom, «lg» ponía todo en una fila y la búsqueda quedaba reducida a la lupa. En una fila solo desde 72rem:
          más angosta, la búsqueda no tendría lugar para su texto. */}
      <div className="flex flex-col gap-3 @6xl:flex-row @6xl:items-end @6xl:gap-4">
        {/* Search */}
        <div className="relative min-w-0 flex-1">
          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
            {isLoading ? (
              <IconLoader size={18} className="text-gray-500 animate-spin" />
            ) : (
              <IconSearch size={18} className="text-gray-500" />
            )}
          </div>
          <input
            type="text"
            placeholder={ESTUDIO_UI_MESSAGES.SEARCH_PLACEHOLDER}
            aria-label="Buscar evaluaciones por número, nombre o cédula"
            value={filters.search}
            onChange={(e) => onFilterChange({ search: e.target.value })}
            className="w-full pl-10 pr-10 py-2.5 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
          />
          {filters.search && (
            <button
              type="button"
              onClick={() => onFilterChange({ search: '' })}
              aria-label="Limpiar búsqueda"
              title="Limpiar búsqueda"
              className="absolute inset-y-0 right-0 flex min-w-10 items-center justify-center text-gray-500 hover:text-gray-600"
            >
              <IconX size={16} />
            </button>
          )}
        </div>

        {/* Angosta: cada lista en su fila y las dos fechas juntas; media: de a dos; ancha: todo en la fila. */}
        <div className="grid grid-cols-2 items-end gap-3 @3xl:grid-cols-[minmax(0,6fr)_minmax(0,6fr)_minmax(0,5fr)_minmax(0,5fr)] @6xl:flex @6xl:gap-4">
          <select
            value={filters.resultado}
            onChange={(e) => onFilterChange({ resultado: e.target.value })}
            aria-label="Resultado"
            className={cn(campo, 'col-span-2 @xl:col-span-1 @6xl:w-48')}
          >
            <option value="">Todos los resultados</option>
            <option value="aprobado">Aprobado</option>
            <option value="rechazado">No aprobado</option>
            {/* Lo que trae este filtro: los estudios que revisa Cofianza (el segundo firmante y el bloqueo tienen su chip). */}
            <option value="condicionado">En revisión de Cofianza</option>
            <option value="pendiente">Pendiente</option>
          </select>

          <select
            value={filters.proveedor}
            onChange={(e) => onFilterChange({ proveedor: e.target.value })}
            aria-label="Proveedor"
            className={cn(campo, 'col-span-2 @xl:col-span-1 @6xl:w-48')}
          >
            <option value="">Todos los proveedores</option>
            {Object.entries(PROVEEDOR_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>

          {/* La API filtra por la fecha en que se creó la evaluación (la columna «Fecha»): la etiqueta lo dice. */}
          {(
            [
              ['fecha_desde', 'Creadas desde'],
              ['fecha_hasta', 'Creadas hasta'],
            ] as const
          ).map(([clave, etiqueta]) => (
            <label key={clave} className="min-w-0 @6xl:w-40">
              <span className="mb-1 block text-xs font-medium text-gray-600">{etiqueta}</span>
              <input
                type="date"
                value={filters[clave]}
                onChange={(e) => onFilterChange({ [clave]: e.target.value })}
                className={campo}
              />
            </label>
          ))}
        </div>
      </div>

      {/* Clear filters button */}
      {hasActiveFilters && (
        <div className="flex justify-end">
          <button
            onClick={onClearFilters}
            type="button"
            className="flex min-h-10 items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-gray-600 hover:text-gray-800 hover:bg-gray-100 rounded-full transition-colors"
          >
            <IconX size={14} />
            {ESTUDIO_UI_MESSAGES.CLEAR_FILTERS}
          </button>
        </div>
      )}
    </div>
  )
}
