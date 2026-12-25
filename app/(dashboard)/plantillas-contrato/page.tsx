'use client'

import { useState, useEffect, useCallback } from 'react'
import { toast } from 'sonner'
import { IconPlus, IconLoader } from '@/components/icons'
import dynamic from 'next/dynamic'
import { PlantillasFilters } from '@/components/plantillas-contrato/PlantillasFilters'
import { PlantillasTable } from '@/components/plantillas-contrato/PlantillasTable'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { SkeletonTable } from '@/components/ui/Skeleton'
import { plantillaContratoService } from '@/services/plantillaContratoService'
import { useAuth } from '@/hooks/useAuth'
import type {
  IPlantillaContrato,
  IPlantillaContratoMeta,
  IPlantillaContratoFormData,
} from '@/types/plantilla-contrato'


// TipTap (editor del modal) pesa: se carga solo en el cliente y al abrir,
// como react-pdf.
const PlantillaFormModal = dynamic(
  () => import('@/components/plantillas-contrato/PlantillaFormModal').then((m) => ({ default: m.PlantillaFormModal })),
  {
    ssr: false,
    // Primera apertura: el bloque del editor tarda en bajar; algo que diga que viene.
    loading: () => (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30" role="status" aria-label="Cargando el editor">
        <IconLoader size={28} className="animate-spin text-white" />
      </div>
    ),
  },
)

export default function PlantillasContratoPage() {
  const { user } = useAuth()

  // Data
  const [plantillas, setPlantillas] = useState<IPlantillaContrato[]>([])
  const [meta, setMeta] = useState<IPlantillaContratoMeta | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Filters
  const [search, setSearch] = useState('')
  const [activa, setActiva] = useState<'true' | 'false' | ''>('')
  const [page, setPage] = useState(1)
  const [sortBy, setSortBy] = useState<'created_at' | 'nombre' | 'version'>('created_at')
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc')

  // Modals
  const [formModal, setFormModal] = useState<{
    isOpen: boolean
    plantilla: IPlantillaContrato | null
  }>({ isOpen: false, plantilla: null })
  const [isSubmitting, setIsSubmitting] = useState(false)

  const [deactivateDialog, setDeactivateDialog] = useState<{
    isOpen: boolean
    plantilla: IPlantillaContrato | null
  }>({ isOpen: false, plantilla: null })
  const [isDeactivating, setIsDeactivating] = useState(false)

  // Permissions
  const isAdmin = user?.rol === 'administrador'
  const canCreate = isAdmin
  const canEdit = isAdmin
  const canDelete = isAdmin

  // Fetch
  const fetchPlantillas = useCallback(async () => {
    setIsLoading(true)
    setError(null)
    try {
      const result = await plantillaContratoService.getPlantillas({
        search: search || undefined,
        activa: activa || undefined,
        page,
        limit: 10,
        sortBy,
        sortDir,
      })
      setPlantillas(result.data)
      setMeta(result.meta)
    } catch {
      setError('Error al cargar las plantillas')
    } finally {
      setIsLoading(false)
    }
  }, [search, activa, page, sortBy, sortDir])

  useEffect(() => {
    fetchPlantillas()
  }, [fetchPlantillas])

  // Debounce search
  const [searchInput, setSearchInput] = useState('')
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput)
      setPage(1)
    }, 400)
    return () => clearTimeout(timer)
  }, [searchInput])

  // Handlers
  function handleSort(field: 'created_at' | 'nombre' | 'version') {
    if (sortBy === field) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortBy(field)
      setSortDir('asc')
    }
    setPage(1)
  }

  function handleActivaChange(value: 'true' | 'false' | '') {
    setActiva(value)
    setPage(1)
  }

  async function handleFormSubmit(data: IPlantillaContratoFormData) {
    setIsSubmitting(true)
    try {
      if (formModal.plantilla) {
        await plantillaContratoService.updatePlantilla(formModal.plantilla.id, data)
        toast.success('Plantilla actualizada correctamente')
      } else {
        await plantillaContratoService.createPlantilla(data)
        toast.success('Plantilla creada correctamente')
      }
      setFormModal({ isOpen: false, plantilla: null })
      fetchPlantillas()
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Error al guardar la plantilla'
      toast.error(message)
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleConfirmDeactivate() {
    if (!deactivateDialog.plantilla) return
    setIsDeactivating(true)
    try {
      await plantillaContratoService.deletePlantilla(deactivateDialog.plantilla.id)
      toast.success('Plantilla desactivada correctamente')
      setDeactivateDialog({ isOpen: false, plantilla: null })
      fetchPlantillas()
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Error al desactivar la plantilla'
      toast.error(message)
    } finally {
      setIsDeactivating(false)
    }
  }

  return (
    <div>
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold text-gray-900 md:text-3xl">Plantillas de Contrato</h1>
          <p className="mt-1 text-sm text-gray-600">
            Gestione las plantillas de los contratos de arrendamiento
          </p>
        </div>
        {canCreate && (
          <button
            onClick={() => setFormModal({ isOpen: true, plantilla: null })}
            className="flex w-full items-center justify-center gap-2 px-4 py-2 sm:w-auto sm:py-2 bg-primary-700 text-white text-sm font-semibold rounded-lg hover:bg-primary-800 min-h-10"
          >
            <IconPlus size={18} />
            Nueva plantilla
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="mb-4">
        <PlantillasFilters
          search={searchInput}
          activa={activa}
          onSearchChange={setSearchInput}
          onActivaChange={handleActivaChange}
        />
      </div>

      {/* Content */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        {isLoading && plantillas.length === 0 ? (
          <SkeletonTable filas={5} columnas={6} etiqueta="Cargando plantillas…" className="rounded-none border-0" />
        ) : error && !isLoading ? (
          <div className="text-center py-12">
            <p className="text-red-600 mb-2">{error}</p>
            <button
              onClick={fetchPlantillas}
              className="text-sm text-primary-600 hover:underline"
            >
              Reintentar
            </button>
          </div>
        ) : (
          <div className={isLoading ? 'pointer-events-none opacity-60' : undefined} aria-busy={isLoading}>
          <PlantillasTable
            plantillas={plantillas}
            meta={meta}
            sortBy={sortBy}
            sortDir={sortDir}
            canEdit={canEdit}
            canDelete={canDelete}
            onSort={handleSort}
            onPageChange={setPage}
            onEdit={(p) => setFormModal({ isOpen: true, plantilla: p })}
            onDeactivate={(p) => setDeactivateDialog({ isOpen: true, plantilla: p })}
          />
          </div>
        )}
      </div>

      {/* Form Modal */}
      {formModal.isOpen && (
        <PlantillaFormModal
          // Se remonta por plantilla: arranca con sus datos (o vacío si es nueva).
          key={formModal.plantilla?.id ?? 'nueva'}
          isOpen={formModal.isOpen}
          plantilla={formModal.plantilla}
          isSubmitting={isSubmitting}
          onClose={() => setFormModal({ isOpen: false, plantilla: null })}
          onSubmit={handleFormSubmit}
        />
      )}

      {/* Deactivate Confirm */}
      <ConfirmDialog
        isOpen={deactivateDialog.isOpen}
        title="Desactivar plantilla"
        message={`¿Está seguro de desactivar la plantilla "${deactivateDialog.plantilla?.nombre}"? No se podrá usar para nuevos contratos.`}
        confirmLabel="Desactivar"
        variant="danger"
        isLoading={isDeactivating}
        onConfirm={handleConfirmDeactivate}
        onClose={() => setDeactivateDialog({ isOpen: false, plantilla: null })}
      />
    </div>
  )
}
