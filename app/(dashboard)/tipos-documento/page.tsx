'use client'

import { useState, useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from '@dnd-kit/core'
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  useSortable,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { toast } from 'sonner'
import { ChipFiltro } from '@/components/ui/ChipFiltro'
import { PageHeader, ConfirmDialog, SearchInput } from '@/components/ui'
import { IconPlus, IconEdit, IconMenu, IconLock, IconChevronLeft, IconChevronRight } from '@/components/icons'
import { useAuth } from '@/hooks/useAuth'
import { tipoDocumentoAdminService } from '@/services/tipoDocumentoAdminService'
import type { ITipoDocumento } from '@/types/documento'
import { cn } from '@/lib/utils'
import { titulosApilables } from '@/lib/tablaApilable'
import { SkeletonPage, SkeletonTable } from '@/components/ui/Skeleton'

type FilterActivo = 'todos' | 'activos' | 'inactivos'

// Mime type → human label
const MIME_LABELS: Record<string, string> = {
  'application/pdf': 'PDF',
  'image/jpeg': 'JPG',
  'image/png': 'PNG',
  'image/webp': 'WEBP',
}

function formatMime(mime: string): string {
  return MIME_LABELS[mime] || mime
}

// ============================================
// SortableRow
// ============================================

interface SortableRowProps {
  tipo: ITipoDocumento
  onEdit: (id: string) => void
  onToggle: (tipo: ITipoDocumento) => void
}

function SortableRow({ tipo, onEdit, onToggle }: SortableRowProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: tipo.id })

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  }

  return (
    <tr
      ref={setNodeRef}
      style={style}
      className={cn(
        'border-b border-gray-100 hover:bg-gray-50 transition-colors',
        isDragging && 'opacity-50 bg-primary-50',
      )}
    >
      {/* Drag handle */}
      <td className="px-3 py-3 w-10">
        <button
          {...attributes}
          {...listeners}
          className="cursor-grab active:cursor-grabbing text-gray-500 hover:text-gray-600 touch-none"
          aria-label="Arrastrar para reordenar"
        >
          <IconMenu size={16} />
        </button>
      </td>
      {/* Orden */}
      <td className="px-3 py-3 text-sm text-gray-500 w-16 text-center">{tipo.orden}</td>
      {/* Código */}
      <td className="px-3 py-3 text-sm font-mono text-gray-700">{tipo.codigo}</td>
      {/* Nombre */}
      <td className="px-3 py-3 text-sm font-medium text-gray-900">{tipo.nombre}</td>
      {/* Obligatorio */}
      <td className="px-3 py-3 w-28">
        <span
          className={cn(
            'inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium',
            tipo.es_obligatorio
              ? 'bg-green-100 text-green-700'
              : 'bg-gray-100 text-gray-600',
          )}
        >
          {tipo.es_obligatorio ? 'Sí' : 'No'}
        </span>
      </td>
      {/* Formatos */}
      <td className="px-3 py-3">
        <div className="flex flex-wrap gap-1">
          {tipo.formatos_aceptados.map((f) => (
            <span
              key={f}
              className="inline-flex px-1.5 py-0.5 rounded text-xs bg-blue-50 text-blue-700"
            >
              {formatMime(f)}
            </span>
          ))}
        </div>
      </td>
      {/* Tamano max */}
      <td className="px-3 py-3 text-sm text-gray-600 w-20 text-center">
        {tipo.tamano_maximo_mb} MB
      </td>
      {/* Activo */}
      <td className="px-3 py-3 w-24">
        <div className="flex items-center gap-1.5">
          <span
            className={cn(
              'inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium',
              tipo.activo
                ? 'bg-green-100 text-green-700'
                : 'bg-red-100 text-red-700',
            )}
          >
            {tipo.activo ? 'Activo' : 'Inactivo'}
          </span>
          {tipo.es_protegido && (
            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-xs font-medium bg-amber-50 text-amber-700" title="Tipo base del sistema">
              <IconLock size={10} />
              Base
            </span>
          )}
        </div>
      </td>
      {/* Acciones */}
      <td className="px-3 py-3 w-28">
        <div className="flex items-center gap-1">
          <button
            onClick={() => onEdit(tipo.id)}
            className="p-1.5 text-gray-500 hover:text-primary-600 hover:bg-primary-50 rounded-lg transition-colors"
            title="Editar"
          >
            <IconEdit size={16} />
          </button>
          <button
            onClick={() => onToggle(tipo)}
            disabled={tipo.es_protegido && tipo.activo}
            className={cn(
              'px-2 py-1 text-xs rounded-lg transition-colors',
              tipo.es_protegido && tipo.activo
                ? 'text-gray-400 cursor-not-allowed'
                : tipo.activo
                  ? 'text-red-600 hover:bg-red-50'
                  : 'text-green-600 hover:bg-green-50',
            )}
            title={tipo.es_protegido && tipo.activo ? 'Tipo base del sistema - no se puede desactivar' : undefined}
          >
            {tipo.activo ? 'Desactivar' : 'Activar'}
          </button>
        </div>
      </td>
    </tr>
  )
}

// ============================================
// Main page
// ============================================

function TiposDocumentoContent() {
  const router = useRouter()
  const { user, isInitialized } = useAuth()
  const isAdmin = user?.rol === 'administrador'

  const [tipos, setTipos] = useState<ITipoDocumento[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isReordering, setIsReordering] = useState(false)
  const [filterActivo, setFilterActivo] = useState<FilterActivo>('todos')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [pagination, setPagination] = useState<{
    total: number; page: number; limit: number; totalPages: number
  } | null>(null)
  const ITEMS_PER_PAGE = 20
  const [toggleDialog, setToggleDialog] = useState<{
    isOpen: boolean
    tipo: ITipoDocumento | null
  }>({ isOpen: false, tipo: null })
  const [isToggling, setIsToggling] = useState(false)

  // Redirect non-admin
  useEffect(() => {
    if (isInitialized && !isAdmin) {
      router.replace('/dashboard')
    }
  }, [isInitialized, isAdmin, router])

  // DnD sensors
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 8 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  )

  // Fetch
  const fetchTipos = useCallback(async () => {
    setIsLoading(true)
    try {
      const activoParam =
        filterActivo === 'activos' ? 'true' : filterActivo === 'inactivos' ? 'false' : undefined
      const response = await tipoDocumentoAdminService.list({
        page,
        limit: ITEMS_PER_PAGE,
        activo: activoParam,
        search: search || undefined,
      })
      setTipos(response.data)
      setPagination(response.pagination)
    } catch {
      toast.error('Error al cargar tipos de documento')
    } finally {
      setIsLoading(false)
    }
  }, [filterActivo, search, page])

  useEffect(() => {
    if (isAdmin) fetchTipos()
  }, [fetchTipos, isAdmin])

  // DnD handler
  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event
    if (!over || active.id === over.id) return

    const oldIndex = tipos.findIndex((t) => t.id === active.id)
    const newIndex = tipos.findIndex((t) => t.id === over.id)
    if (oldIndex === -1 || newIndex === -1) return

    // Las filas visibles se reparten los `orden` que ya tenían: con filtro,
    // búsqueda o página 2 no chocan con las ocultas. Un empate se desempata.
    const ordenes = tipos.map((t) => t.orden).sort((a, b) => a - b)
    for (let i = 1; i < ordenes.length; i++) ordenes[i] = Math.max(ordenes[i], ordenes[i - 1] + 1)
    const reordered = arrayMove(tipos, oldIndex, newIndex).map((t, i) => ({ ...t, orden: ordenes[i] }))
    setTipos(reordered)

    setIsReordering(true)
    try {
      const items = reordered.map((t) => ({ id: t.id, orden: t.orden }))
      await tipoDocumentoAdminService.reordenar(items)
      toast.success('Orden actualizado')
    } catch {
      toast.error('Error al reordenar')
      fetchTipos()
    } finally {
      setIsReordering(false)
    }
  }

  // Toggle activo
  const handleToggleConfirm = async () => {
    if (!toggleDialog.tipo) return
    setIsToggling(true)
    try {
      const updated = await tipoDocumentoAdminService.toggleActivo(toggleDialog.tipo.id)
      setTipos((prev) => prev.map((t) => (t.id === updated.id ? updated : t)))
      toast.success(updated.activo ? 'Tipo activado' : 'Tipo desactivado')
      setToggleDialog({ isOpen: false, tipo: null })
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Error al cambiar estado'
      toast.error(message)
    } finally {
      setIsToggling(false)
    }
  }

  if (!isAdmin) {
    return <SkeletonPage etiqueta="Cargando tipos de documento…" />
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Tipos de Documento"
        subtitle={pagination ? `${pagination.total} tipos configurados` : 'Cargando...'}
      />

      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
        <div role="group" aria-label="Filtrar tipos de documento" className="flex flex-wrap items-center gap-2">
          {/* Filter pills */}
          {(['todos', 'activos', 'inactivos'] as const).map((filter) => (
            <ChipFiltro
              key={filter}
              activo={filterActivo === filter}
              onClick={() => { setFilterActivo(filter); setPage(1) }}
            >
              {filter.charAt(0).toUpperCase() + filter.slice(1)}
            </ChipFiltro>
          ))}

          {/* Search */}
          <SearchInput
            placeholder="Buscar..."
            onSearch={(value) => {
              setSearch(value)
              setPage(1)
            }}
            className="w-full sm:ml-2 sm:w-48"
          />
        </div>

        <Link
          href="/tipos-documento/nuevo"
          className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-primary-700 rounded-lg hover:bg-primary-800 transition-colors min-h-10"
        >
          <IconPlus size={16} />
          Nuevo tipo
        </Link>
      </div>

      {/* Table */}
      {isLoading && tipos.length === 0 ? (
        <SkeletonTable filas={6} columnas={7} etiqueta="Cargando tipos de documento…" />
      ) : tipos.length === 0 ? (
        <div className="text-center py-12 text-gray-500">
          <p className="text-sm">No se encontraron tipos de documento</p>
        </div>
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={handleDragEnd}
        >
          <div
            className={cn('bg-white rounded-xl border border-gray-200 overflow-hidden transition-opacity', isLoading && 'pointer-events-none opacity-60')}
            aria-busy={isLoading}
          >
            {isReordering && (
              <div className="px-4 py-2 bg-primary-50 text-primary-700 text-xs font-medium">
                Guardando orden...
              </div>
            )}
            <div className="overflow-x-auto">
              <table className="tabla-apilable w-full" style={titulosApilables(['', 'Orden', 'Código', 'Nombre', 'Obligatorio', 'Formatos', 'Tamaño máximo', 'Estado', ''])}>
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-200">
                    <th className="px-3 py-2.5 w-10 text-xs font-semibold uppercase tracking-wide text-gray-600" />
                    <th className="px-3 py-2.5 text-center w-16 text-xs font-semibold uppercase tracking-wide text-gray-600">
                      Orden
                    </th>
                    <th className="px-3 py-2.5 text-left text-xs font-semibold uppercase tracking-wide text-gray-600">
                      Código
                    </th>
                    <th className="px-3 py-2.5 text-left text-xs font-semibold uppercase tracking-wide text-gray-600">
                      Nombre
                    </th>
                    <th className="px-3 py-2.5 text-left w-28 text-xs font-semibold uppercase tracking-wide text-gray-600">
                      Obligatorio
                    </th>
                    <th className="px-3 py-2.5 text-left text-xs font-semibold uppercase tracking-wide text-gray-600">
                      Formatos
                    </th>
                    <th className="px-3 py-2.5 text-center w-20 text-xs font-semibold uppercase tracking-wide text-gray-600">
                      Máx.
                    </th>
                    <th className="px-3 py-2.5 text-left w-24 text-xs font-semibold uppercase tracking-wide text-gray-600">
                      Estado
                    </th>
                    <th className="px-3 py-2.5 text-left w-28 text-xs font-semibold uppercase tracking-wide text-gray-600">
                      Acciones
                    </th>
                  </tr>
                </thead>
                <SortableContext
                  items={tipos.map((t) => t.id)}
                  strategy={verticalListSortingStrategy}
                >
                  <tbody>
                    {tipos.map((tipo) => (
                      <SortableRow
                        key={tipo.id}
                        tipo={tipo}
                        onEdit={(id) => router.push(`/tipos-documento/${id}/editar`)}
                        onToggle={(t) =>
                          setToggleDialog({ isOpen: true, tipo: t })
                        }
                      />
                    ))}
                  </tbody>
                </SortableContext>
              </table>
            </div>
          </div>
        </DndContext>
      )}

      {/* Pagination */}
      {pagination && pagination.totalPages > 1 && (
        <div className="bg-white rounded-xl border border-gray-200 px-4 py-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="text-sm text-gray-500">
              Mostrando {(pagination.page - 1) * pagination.limit + 1} -{' '}
              {Math.min(pagination.page * pagination.limit, pagination.total)} de{' '}
              {pagination.total} tipos
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={pagination.page <= 1}
                aria-label="Página anterior"
                title="Página anterior"
                className="inline-flex min-h-10 min-w-10 items-center justify-center p-2 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                <IconChevronLeft size={20} />
              </button>
              <span className="px-3 text-sm text-gray-700">
                {pagination.page} / {pagination.totalPages}
              </span>
              <button
                type="button"
                onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                disabled={pagination.page >= pagination.totalPages}
                aria-label="Página siguiente"
                title="Página siguiente"
                className="inline-flex min-h-10 min-w-10 items-center justify-center p-2 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                <IconChevronRight size={20} />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toggle confirm dialog */}
      <ConfirmDialog
        isOpen={toggleDialog.isOpen}
        onClose={() => setToggleDialog({ isOpen: false, tipo: null })}
        onConfirm={handleToggleConfirm}
        title={
          toggleDialog.tipo?.activo ? 'Desactivar tipo' : 'Activar tipo'
        }
        message={
          toggleDialog.tipo?.activo
            ? `¿Desactivar "${toggleDialog.tipo?.nombre}"? No aparecerá como opción al subir documentos.`
            : `¿Activar "${toggleDialog.tipo?.nombre}"? Estará disponible al subir documentos.`
        }
        confirmLabel={toggleDialog.tipo?.activo ? 'Desactivar' : 'Activar'}
        variant={toggleDialog.tipo?.activo ? 'danger' : 'default'}
        isLoading={isToggling}
      />
    </div>
  )
}

export default function TiposDocumentoPage() {
  return <TiposDocumentoContent />
}
