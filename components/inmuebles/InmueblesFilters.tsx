'use client'

/**
 * Filtros de Inmuebles - HP-174
 * Panel de filtros con búsqueda, tipo, ciudad, estado, estrato y rango de arriendo
 */

import { IconSearch, IconPlus, IconX, IconLoader, IconChevronRight } from '@/components/icons'
import { TIPO_OPTIONS, ESTADO_OPTIONS, ESTRATO_OPTIONS } from './constants'
import type { IInmuebleFilters, IFilterOptions } from '@/types/inmueble'

interface InmueblesFiltersProps {
  filters: IInmuebleFilters
  filterOptions: IFilterOptions | null
  onFilterChange: (filters: Partial<IInmuebleFilters>) => void
  onClearFilters: () => void
  onCreateClick: () => void
  isLoading?: boolean
  canCreate?: boolean
}

export function InmueblesFilters({
  filters,
  filterOptions,
  onFilterChange,
  onClearFilters,
  onCreateClick,
  isLoading = false,
  canCreate = true,
}: InmueblesFiltersProps) {
  // Verificar si hay filtros activos
  const hasActiveFilters =
    filters.search ||
    filters.tipo ||
    filters.ciudad ||
    filters.estado ||
    filters.estrato !== '' ||
    filters.rent_min !== '' ||
    filters.rent_max !== ''

  // Ciudades disponibles (del backend o de filterOptions)
  const ciudadOptions = filterOptions?.ciudades || []

  const SELECT = 'block min-h-10 w-full min-w-0 px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-hidden focus:ring-2 focus:ring-primary-500 bg-white'

  // Se adapta al ancho que le queda (menú abierto, zoom o celular), no al de la pantalla.
  return (
    <div className="@container rounded-lg border border-gray-200 bg-white p-4 shadow-sm">
      <div className="space-y-3">
        {/* Primera fila: búsqueda y botón crear */}
        <div className="flex flex-col gap-3 @xl:flex-row @xl:items-center @xl:justify-between">
          <div className="relative min-w-0 flex-1 @xl:max-w-md">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              {isLoading ? (
                <IconLoader size={18} className="text-gray-500 animate-spin" />
              ) : (
                <IconSearch size={18} className="text-gray-500" />
              )}
            </div>
            <input
              type="search"
              aria-label="Buscar inmuebles"
              placeholder="Buscar por código, dirección..."
              value={filters.search}
              onChange={(e) => onFilterChange({ search: e.target.value })}
              className="block min-h-10 w-full pl-10 pr-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-hidden focus:ring-2 focus:ring-primary-500 focus:border-transparent"
            />
          </div>

          {canCreate && (
            <button
              type="button"
              onClick={onCreateClick}
              className="inline-flex min-h-10 w-full shrink-0 items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white bg-primary-700 rounded-lg hover:bg-primary-800 focus:outline-hidden focus:ring-2 focus:ring-offset-2 focus:ring-primary-500 transition-colors @xl:w-auto"
            >
              <IconPlus size={18} />
              Nuevo inmueble
            </button>
          )}
        </div>

        {/* Segunda fila: filtros (de a uno, de a dos o los cuatro en fila) */}
        <div className="grid grid-cols-1 gap-3 @md:grid-cols-2 @4xl:grid-cols-4">
          <select
            aria-label="Tipo de inmueble"
            value={filters.tipo}
            onChange={(e) => onFilterChange({ tipo: e.target.value as IInmuebleFilters['tipo'] })}
            className={SELECT}
          >
            {TIPO_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Ciudad"
            value={filters.ciudad}
            onChange={(e) => onFilterChange({ ciudad: e.target.value })}
            className={SELECT}
          >
            <option value="">Todas las ciudades</option>
            {ciudadOptions.map((ciudad) => (
              <option key={ciudad} value={ciudad}>
                {ciudad}
              </option>
            ))}
          </select>

          <select
            aria-label="Estado"
            value={filters.estado}
            onChange={(e) => onFilterChange({ estado: e.target.value as IInmuebleFilters['estado'] })}
            className={SELECT}
          >
            {ESTADO_OPTIONS.filter(opt => opt.value !== 'inactivo').map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Estrato"
            value={filters.estrato}
            onChange={(e) => {
              const value = e.target.value
              onFilterChange({ estrato: value === '' ? '' : parseInt(value, 10) })
            }}
            className={SELECT}
          >
            {ESTRATO_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>

        {/* Tercera fila: rango de arriendo (colapsable) y limpiar. «Limpiar filtros» va encima de la
            fila del resumen: así no angosta los campos de arriendo cuando aparece al escribir. */}
        <div className="relative">
          <details className="group">
            <summary className="inline-flex min-h-10 cursor-pointer list-none items-center gap-1 text-sm text-gray-600 hover:text-gray-900 [&::-webkit-details-marker]:hidden">
              <IconChevronRight size={16} className="transition-transform group-open:rotate-90" />
              Filtros avanzados
            </summary>
            <div className="mt-2 grid grid-cols-1 gap-3 @md:grid-cols-2 @4xl:grid-cols-4">
              <div>
                <label htmlFor="inmuebles-filters-arriendo-minimo" className="block text-xs text-gray-500 mb-1">Arriendo mínimo</label>
                <input id="inmuebles-filters-arriendo-minimo"
                  type="number"
                  inputMode="numeric"
                  placeholder="$ Mínimo"
                  value={filters.rent_min}
                  onChange={(e) => {
                    const value = e.target.value
                    onFilterChange({ rent_min: value === '' ? '' : parseInt(value, 10) })
                  }}
                  className="block min-h-10 w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-hidden focus:ring-2 focus:ring-primary-500"
                />
              </div>

              <div>
                <label htmlFor="inmuebles-filters-arriendo-maximo" className="block text-xs text-gray-500 mb-1">Arriendo máximo</label>
                <input id="inmuebles-filters-arriendo-maximo"
                  type="number"
                  inputMode="numeric"
                  placeholder="$ Máximo"
                  value={filters.rent_max}
                  onChange={(e) => {
                    const value = e.target.value
                    onFilterChange({ rent_max: value === '' ? '' : parseInt(value, 10) })
                  }}
                  className="block min-h-10 w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-hidden focus:ring-2 focus:ring-primary-500"
                />
              </div>
            </div>
          </details>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={onClearFilters}
              className="absolute right-0 top-0 inline-flex min-h-10 shrink-0 items-center justify-center gap-1 px-3 py-2 text-sm text-gray-600 hover:text-gray-900 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
            >
              <IconX size={16} />
              Limpiar filtros
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
