'use client'

import { Suspense } from 'react'
import { PageHeader } from '@/components/ui'
import { ErrorLectura } from '@/components/ui/ErrorLectura'
import { SkeletonPage } from '@/components/ui/Skeleton'
import { BitacoraFilters } from '@/components/bitacora/BitacoraFilters'
import { BitacoraTable } from '@/components/bitacora/BitacoraTable'
import { BitacoraDetailModal } from '@/components/bitacora/BitacoraDetailModal'
import { useBitacora } from '@/hooks/useBitacora'
import { useAuth } from '@/hooks/useAuth'
import { hayFiltros } from '@/lib/bitacora'

const SUBTITULO = 'Todo lo que se hace en la plataforma'

function BitacoraContent() {
  const { user } = useAuth()
  const {
    logs,
    meta,
    filters,
    isLoading,
    error,
    selectedLog,
    setFilters,
    clearFilters,
    fetchLogs,
    viewDetail,
    clearSelectedLog,
  } = useBitacora()

  const isAdmin = user?.rol === 'administrador'

  if (!isAdmin) {
    return (
      <div className="space-y-6">
        <PageHeader title="Bitácora" subtitle={SUBTITULO} />
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-8 text-center">
          <div className="text-red-600 mb-2">Acceso denegado</div>
          <p className="text-gray-500">
            Solo los administradores pueden acceder a esta sección.
          </p>
        </div>
      </div>
    )
  }

  // Mientras carga, el total es todavía el del filtro anterior.
  const total =
    meta && !error
      ? ` · ${meta.total.toLocaleString('es-CO')} ${meta.total === 1 ? 'registro' : 'registros'}${hayFiltros(filters) && !isLoading ? ' con estos filtros' : ''}`
      : ''

  return (
    <div className="space-y-6">
      <PageHeader title="Bitácora" subtitle={`${SUBTITULO}${total}`} />

      {error && <ErrorLectura texto={error} onReintentar={fetchLogs} />}

      <BitacoraFilters filters={filters} onFilterChange={setFilters} onClearFilters={clearFilters} />

      {/* Tras un fallo, lo que quedó es de la búsqueda anterior: no se muestra como si fuera de esta. */}
      {!error && (
        <BitacoraTable
          logs={logs}
          meta={meta}
          filters={filters}
          onFilterChange={setFilters}
          onViewDetail={viewDetail}
          isLoading={isLoading}
        />
      )}

      <BitacoraDetailModal log={selectedLog} onClose={clearSelectedLog} />
    </div>
  )
}

function LoadingFallback() {
  return (
    <SkeletonPage etiqueta="Cargando la bitácora…" />
  )
}

export default function BitacoraPage() {
  return (
    <Suspense fallback={<LoadingFallback />}>
      <BitacoraContent />
    </Suspense>
  )
}
