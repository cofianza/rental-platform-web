/**
 * Pagina de listado global de estudios - HP-331
 * Listado con bandejas por estado, filtros, ordenamiento y paginacion
 */

'use client'

import { Suspense, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { PageHeader } from '@/components/ui'
import { IconAlertTriangle, IconLoader, IconRefresh } from '@/components/icons'
import { useEstudiosList } from '@/hooks/useEstudiosList'
import { useAuthStore } from '@/stores/auth.store'
import {
  EstudiosBandejaTabs,
  EstudiosFilters,
  EstudiosTable,
  EstudiosSkeleton,
  ESTUDIO_UI_MESSAGES,
} from '@/components/estudios'
import { EstudiosDelGestor } from '@/components/estudios/ListaResultados'

function EstudiosContent() {
  const router = useRouter()
  const userRol = useAuthStore((s) => s.user?.rol)
  const isInitialized = useAuthStore((s) => s.isInitialized)

  // El solicitante no debe entrar a este listado operativo — ve su estudio
  // en el detalle del expediente. Si llega por URL directa, lo redirigimos.
  // El propietario tiene su lista en /expedientes (la misma de la inmobiliaria);
  // aquí veía otra («Evaluar candidato») con chips y conteos distintos.
  useEffect(() => {
    if (!isInitialized) return
    if (userRol === 'solicitante') {
      router.replace('/dashboard')
    } else if (userRol === 'propietario') {
      router.replace('/expedientes')
    }
  }, [isInitialized, userRol, router])

  // La inmobiliaria ve la vista UNIFICADA: una sola lista de expedientes con el
  // estado del estudio embebido (badge) por fila. Admin/operador conservan su
  // bandeja/tabla operativa de estudios. Con la Adenda 7 (§7) es la lista de
  // resultados; con ella apagada, la vista unificada de siempre.
  if (userRol === 'inmobiliaria') {
    return <EstudiosDelGestor />
  }

  // Mientras redirige.
  if (userRol === 'propietario') return null

  return <EstudiosAdminView />
}

function EstudiosAdminView() {
  const {
    estudios,
    filasDeLaPestana,
    meta,
    filters,
    isLoading,
    error,
    activeBandeja,
    setActiveBandeja,
    setFilters,
    clearFilters,
    handleSort,
    hasActiveFilters,
    fetchEstudios,
  } = useEstudiosList()

  if (error) {
    return (
      <div className="bg-white rounded-lg border border-gray-200 p-8 text-center">
        <IconAlertTriangle size={48} className="mx-auto text-red-400 mb-4" />
        <h3 className="text-lg font-medium text-gray-900 mb-2">No se pudieron cargar las evaluaciones</h3>
        <p className="text-sm text-gray-500 mb-4">{error}</p>
        <button
          onClick={() => fetchEstudios()}
          className="inline-flex items-center gap-2 px-4 py-2 bg-primary-700 text-white rounded-lg hover:bg-primary-800 transition-colors"
        >
          <IconRefresh size={18} />
          {ESTUDIO_UI_MESSAGES.ERROR_RETRY}
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Evaluaciones crediticias"
        // Mientras carga otra bandeja, no la cifra de la anterior.
        subtitle={meta && filasDeLaPestana ? `${meta.total} evaluaciones` : 'Cargando...'}
      />

      <EstudiosBandejaTabs
        activeBandeja={activeBandeja}
        meta={meta}
        onBandejaChange={setActiveBandeja}
      />

      <div className="bg-white rounded-lg border border-gray-200 p-4">
        <EstudiosFilters
          filters={filters}
          isLoading={isLoading}
          onFilterChange={setFilters}
          onClearFilters={clearFilters}
          hasActiveFilters={hasActiveFilters()}
        />
      </div>

      {/* Al buscar, ordenar o paginar se siguen viendo las filas de antes mientras llegan las nuevas. Al
          cambiar de bandeja no: serían de otro estado (reporte de Gerencia, punto 12). */}
      <div
        className={`relative bg-white rounded-lg border border-gray-200 p-4${isLoading && estudios.length > 0 && filasDeLaPestana ? ' opacity-60 pointer-events-none' : ''}`}
        aria-busy={isLoading}
      >
        {isLoading && estudios.length > 0 && filasDeLaPestana && (
          <span role="status" className="absolute right-3 top-3 z-10 inline-flex items-center gap-1 rounded-full bg-white/90 px-2.5 py-1 text-xs text-gray-600 shadow-sm">
            <IconLoader size={12} className="animate-spin" /> Actualizando…
          </span>
        )}
        {(isLoading && estudios.length === 0) || !filasDeLaPestana ? (
          <>
            <span role="status" className="sr-only">Cargando evaluaciones…</span>
            <EstudiosSkeleton count={filters.limit} />
          </>
        ) : (
          <EstudiosTable
            estudios={estudios}
            meta={meta}
            filters={filters}
            onSort={handleSort}
            onPageChange={(page) => setFilters({ page })}
            onLimitChange={(limit) => setFilters({ limit, page: 1 })}
            onClearFilters={hasActiveFilters() ? clearFilters : undefined}
            onDetalleCambiado={() => void fetchEstudios()}
          />
        )}
      </div>
    </div>
  )
}

export default function EstudiosPage() {
  return (
    <Suspense fallback={<EstudiosPageSkeleton />}>
      <EstudiosContent />
    </Suspense>
  )
}

function EstudiosPageSkeleton() {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <div className="h-8 w-40 bg-gray-200 rounded animate-pulse mb-2" />
          <div className="h-4 w-24 bg-gray-200 rounded animate-pulse" />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[1, 2, 3].map((i) => (
          <div key={i} className="bg-white rounded-lg border border-gray-200 p-4">
            <div className="h-3 w-24 bg-gray-200 rounded animate-pulse mb-2" />
            <div className="h-8 w-16 bg-gray-200 rounded animate-pulse" />
          </div>
        ))}
      </div>

      <div className="flex gap-2 overflow-hidden">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="h-9 w-28 shrink-0 bg-gray-200 rounded-lg animate-pulse" />
        ))}
      </div>

      <div className="bg-white rounded-lg border border-gray-200 p-4">
        <div className="flex flex-col lg:flex-row gap-4">
          <div className="flex-1 h-10 bg-gray-200 rounded animate-pulse" />
          <div className="lg:w-44 h-10 bg-gray-200 rounded animate-pulse" />
          <div className="lg:w-44 h-10 bg-gray-200 rounded animate-pulse" />
          <div className="flex gap-2">
            <div className="flex-1 lg:w-40 h-10 bg-gray-200 rounded animate-pulse" />
            <div className="flex-1 lg:w-40 h-10 bg-gray-200 rounded animate-pulse" />
          </div>
        </div>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 p-4">
        <EstudiosSkeleton count={10} />
      </div>
    </div>
  )
}
