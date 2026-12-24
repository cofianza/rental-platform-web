'use client'

import { IconX } from '@/components/icons'
import { ErrorLectura } from '@/components/ui/ErrorLectura'
import { useOpcionesBitacora } from '@/hooks/useBitacora'
import { hayFiltros } from '@/lib/bitacora'
import type { IAuditLogFilters } from '@/types/bitacora'

interface BitacoraFiltersProps {
  filters: IAuditLogFilters
  onFilterChange: (filters: Partial<IAuditLogFilters>) => void
  onClearFilters: () => void
}

const CAMPO = 'block h-10 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm focus:border-transparent focus:outline-hidden focus:ring-2 focus:ring-primary-500 disabled:bg-gray-50 disabled:text-gray-500'

function Filtro({ id, etiqueta, children }: { id: string; etiqueta: string; children: React.ReactNode }) {
  return (
    <div className="min-w-[160px] flex-1">
      <label htmlFor={id} className="mb-1 block text-xs font-medium text-gray-500">
        {etiqueta}
      </label>
      {children}
    </div>
  )
}

/** El filtro que viene en la dirección mientras no se sabe cómo se llama: sin esto, el campo diría «Todos» con la lista filtrada. */
function SinNombre({ valor, opciones }: { valor: string; opciones: { valor: string }[] | undefined }) {
  if (!valor || opciones?.some((o) => o.valor === valor)) return null
  return <option value={valor}>Filtro aplicado</option>
}

export function BitacoraFilters({ filters, onFilterChange, onClearFilters }: BitacoraFiltersProps) {
  const { opciones, error, cargar } = useOpcionesBitacora()

  return (
    <div className="mb-6 rounded-lg border border-gray-200 bg-white p-4 shadow-sm">
      {error && <ErrorLectura texto="No pudimos cargar las opciones de los filtros." onReintentar={cargar} className="mb-4" />}
      <div className="flex flex-col gap-4 lg:flex-row lg:flex-wrap lg:items-end">
        <Filtro id="bitacora-usuario" etiqueta="Quién">
          <select id="bitacora-usuario" value={filters.userId} onChange={(e) => onFilterChange({ userId: e.target.value })} disabled={!opciones} className={CAMPO}>
            <option value="">Todos</option>
            <SinNombre valor={filters.userId} opciones={opciones?.usuarios} />
            {opciones?.usuarios.map((o) => (
              <option key={o.valor} value={o.valor}>
                {o.texto}
              </option>
            ))}
          </select>
        </Filtro>

        <Filtro id="bitacora-accion" etiqueta="Qué hizo">
          <select id="bitacora-accion" value={filters.action} onChange={(e) => onFilterChange({ action: e.target.value })} disabled={!opciones} className={CAMPO}>
            <option value="">Todas las acciones</option>
            <SinNombre valor={filters.action} opciones={opciones?.acciones.flatMap((g) => g.opciones)} />
            {opciones?.acciones.map((g) => (
              <optgroup key={g.grupo} label={g.grupo}>
                {g.opciones.map((o) => (
                  <option key={o.valor} value={o.valor}>
                    {o.texto}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </Filtro>

        <Filtro id="bitacora-entidad" etiqueta="Sobre qué">
          <select id="bitacora-entidad" value={filters.entityType} onChange={(e) => onFilterChange({ entityType: e.target.value })} disabled={!opciones} className={CAMPO}>
            <option value="">Todo</option>
            <SinNombre valor={filters.entityType} opciones={opciones?.entidades} />
            {opciones?.entidades.map((o) => (
              <option key={o.valor} value={o.valor}>
                {o.texto}
              </option>
            ))}
          </select>
        </Filtro>

        <Filtro id="bitacora-desde" etiqueta="Desde">
          <input id="bitacora-desde" type="date" value={filters.dateFrom} onChange={(e) => onFilterChange({ dateFrom: e.target.value })} className={CAMPO} />
        </Filtro>

        <Filtro id="bitacora-hasta" etiqueta="Hasta">
          <input id="bitacora-hasta" type="date" value={filters.dateTo} onChange={(e) => onFilterChange({ dateTo: e.target.value })} className={CAMPO} />
        </Filtro>

        {hayFiltros(filters) && (
          <button
            type="button"
            onClick={onClearFilters}
            className="inline-flex min-h-10 items-center justify-center gap-1 rounded-lg px-3 text-sm font-medium text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
          >
            <IconX size={16} />
            Limpiar
          </button>
        )}
      </div>
    </div>
  )
}
