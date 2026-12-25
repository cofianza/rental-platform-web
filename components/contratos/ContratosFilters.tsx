'use client'

import { IconSearch, IconLoader, IconX } from '@/components/icons'
import { ESTADOS_CONTRATO, etiquetaContrato } from '@/lib/constants'
import type { IContratoListFilters } from '@/types/contrato'

interface ContratosFiltersProps {
  filters: IContratoListFilters
  isLoading: boolean
  onFilterChange: (filters: Partial<IContratoListFilters>) => void
  onClearFilters: () => void
  hasActiveFilters: boolean
}

// Los contratos del asistente V3 nombran algunos estados distinto ("En firma", "Fianza activa"):
// el filtro muestra los dos nombres para que el gestor encuentre lo que ve en las listas.
const ESTADO_OPTIONS = Object.entries(ESTADOS_CONTRATO).map(([key, config]) => {
  const v3 = etiquetaContrato(key, true)
  return { value: key, label: v3 === config.label ? config.label : `${config.label} / ${v3}` }
})

export function ContratosFilters({
  filters,
  isLoading,
  onFilterChange,
  onClearFilters,
  hasActiveFilters,
}: ContratosFiltersProps) {
  return (
    // En fila según el ancho de la vista que los contiene (container query de ContratosInmobiliariaView), no el de la
    // ventana: con el menú lateral abierto o con zoom, «lg» ponía todo en una fila donde la búsqueda no cabía.
    <div className="flex flex-col gap-3 @5xl:flex-row @5xl:items-end @5xl:gap-4">
      {/* Search */}
      <div className="relative flex-1 min-w-0">
        <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
          {isLoading ? (
            <IconLoader size={16} className="animate-spin text-gray-500" />
          ) : (
            <IconSearch size={16} className="text-gray-500" />
          )}
        </div>
        <input
          type="text"
          value={filters.search || ''}
          onChange={(e) => onFilterChange({ search: e.target.value || undefined })}
          placeholder="Nombre, cédula, dirección o contrato…"
          aria-label="Buscar contratos por nombre, cédula, dirección o contrato (N.º o código)"
          className="w-full pl-9 pr-10 py-2.5 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
        />
        {filters.search && (
          <button
            type="button"
            onClick={() => onFilterChange({ search: undefined })}
            aria-label="Limpiar búsqueda"
            title="Limpiar búsqueda"
            className="absolute inset-y-0 right-0 flex min-w-10 items-center justify-center"
          >
            <IconX size={14} className="text-gray-500 hover:text-gray-600" />
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 items-end gap-3 @2xl:flex @2xl:flex-wrap @5xl:flex-nowrap @5xl:gap-4">
      {/* Estado select */}
      <select
        value={filters.estado || ''}
        onChange={(e) => onFilterChange({ estado: e.target.value || undefined })}
        aria-label="Estado del contrato"
        className="col-span-2 px-3 py-2.5 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent @2xl:min-w-[180px]"
      >
        <option value="">Todos los estados</option>
        {ESTADO_OPTIONS.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>

      {/* Fechas de generación (la API filtra por fecha_generacion), con su nombre a la vista: un campo de fecha no
          muestra el placeholder y antes no se sabía qué fecha filtraban. */}
      {(
        [
          ['fecha_desde', 'Generados desde'],
          ['fecha_hasta', 'Generados hasta'],
        ] as const
      ).map(([campo, etiqueta]) => (
        <label key={campo} className="block min-w-0">
          <span className="mb-1 block text-xs font-medium text-gray-500">{etiqueta}</span>
          <input
            type="date"
            value={filters[campo] || ''}
            onChange={(e) => onFilterChange({ [campo]: e.target.value || undefined })}
            className="w-full min-w-0 px-3 py-2.5 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent @2xl:w-auto"
          />
        </label>
      ))}

      {/* Clear */}
      {hasActiveFilters && (
        <button
          onClick={onClearFilters}
          className="col-span-2 min-h-10 justify-self-start px-3 py-2 text-xs font-medium text-gray-600 hover:text-gray-800 hover:bg-gray-100 rounded-full transition-colors whitespace-nowrap"
        >
          Limpiar filtros
        </button>
      )}
      </div>
    </div>
  )
}
