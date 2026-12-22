'use client'

/**
 * Página de gestión de inmuebles - HP-174
 * Listado con filtros, paginación y ordenamiento
 */

import { usePuedeEditar } from '@/hooks/usePuedeEditar'
import { useState, useCallback, Suspense } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { ApiClientError } from '@/lib/api'
import { PageHeader, ExportButton } from '@/components/ui'
import { SkeletonPage } from '@/components/ui/Skeleton'
// Imports directos, no del barrel: '@/components/inmuebles' arrastra el
// formulario y la galería (dnd-kit) a la lista.
import { InmueblesFilters } from '@/components/inmuebles/InmueblesFilters'
import { InmueblesTable } from '@/components/inmuebles/InmueblesTable'
import { InmueblesSkeleton } from '@/components/inmuebles/InmueblesSkeleton'
import { SolicitudesVisitaWidget } from '@/components/inmuebles/SolicitudesVisitaWidget'
import { PropiedadesInmobiliariaView } from '@/components/inmuebles/PropiedadesInmobiliariaView'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { useInmuebles } from '@/hooks/useInmuebles'
import { useAuth } from '@/hooks/useAuth'
import { usePerfilCompletitud } from '@/hooks/usePerfilCompletitud'
import { PerfilIncompletoBanner } from '@/components/inmuebles/PerfilIncompletoBanner'
import { MisInmueblesPropietario } from '@/components/dashboard/MisInmueblesPropietario'
import { inmuebleService } from '@/services/inmuebleService'
import type { IInmueble } from '@/types/inmueble'
import { useInmueblesStore } from '@/stores/inmuebles.store'
import { rutaDatosConRegreso } from '@/lib/datosArrendador'

/** El rechazo de la API al publicar o pausar (p. ej. sin foto de fachada) ya dice qué hacer; si no, el genérico. */
function mensajeVitrina(err: unknown): string {
  return err instanceof ApiClientError && err.statusCode >= 400 && err.statusCode < 500 && err.message
    ? err.message
    : 'Error al actualizar la visibilidad en vitrina'
}


/**
 * Cada rol monta solo la vista que usa. Antes los hooks de datos corrían para
 * todos arriba de las ramas por rol: el propietario pedía 3 cosas que no se
 * mostraban y la inmobiliaria las pedía dos veces (aquí y en su vista).
 */
function InmueblesContent() {
  const { user } = useAuth()
  // Propietario: misma vista "Mis inmuebles" del /dashboard (mockup 14), para
  // que no caiga a la tabla operativa de admin si entra a /inmuebles.
  if (user?.rol === 'propietario') return <MisInmueblesPropietario />
  // Inmobiliaria: vista re-skineada (mockup 13_v2). El resto de roles
  // (admin/operador) conserva el render compartido (InmueblesTable).
  if (user?.rol === 'inmobiliaria') return <InmueblesInmobiliaria />
  return <InmueblesGestion />
}

/** Encabezado de la inmobiliaria: lee el store sin disparar cargas (las hace PropiedadesInmobiliariaView). */
function InmueblesInmobiliaria() {
  const meta = useInmueblesStore((s) => s.meta)
  const error = useInmueblesStore((s) => s.error)
  // El error (con «Reintentar») lo pinta la vista, en el lugar de la lista.
  return (
    <div className="space-y-6">
      <PageHeader
        title="Propiedades y Vitrina"
        subtitle={
          meta
            ? `${meta.total} ${meta.total === 1 ? 'propiedad' : 'propiedades'} · gestione el catálogo y publique en la vitrina`
            : error
              ? 'Gestione el catálogo y publique en la vitrina'
              : 'Cargando...'
        }
      />
      <PropiedadesInmobiliariaView />
    </div>
  )
}

function InmueblesGestion() {
  const router = useRouter()
  const { user } = useAuth()
  const {
    inmuebles,
    meta,
    filters,
    filterOptions,
    isLoading,
    error,
    setFilters,
    clearFilters,
    handleSort,
    deleteInmueble,
    fetchInmuebles,
    updateInmuebleInList,
  } = useInmuebles()

  // Estado local para diálogo de confirmación de eliminación
  const [deleteDialog, setDeleteDialog] = useState<{
    isOpen: boolean
    inmueble: IInmueble | null
  }>({
    isOpen: false,
    inmueble: null,
  })
  const [isDeleteLoading, setIsDeleteLoading] = useState(false)

  // Permisos según rol
  const isAdmin = user?.rol === 'administrador'
  const isOperador = user?.rol === 'operador_analista'
  const isPropietario = user?.rol === 'propietario'
  const isInmobiliaria = user?.rol === 'inmobiliaria'

  // Completitud del perfil de arrendador (bloquea crear inmueble si falta).
  // Admin/operador siempre pueden crear (no requiere perfil propio).
  const { completitud } = usePerfilCompletitud()
  const perfilIncompleto =
    (isPropietario || isInmobiliaria) && completitud !== null && !completitud.completo

  // Permisos de CRUD
  // Solo lectura (miembro 'solo_lectura'): el API le niega crear y editar.
  const puedeEditar = usePuedeEditar()
  const canCreateRol = (isAdmin || isOperador || isPropietario || isInmobiliaria) && puedeEditar
  const canCreate = canCreateRol && !perfilIncompleto
  const canEdit = (isAdmin || isOperador || isPropietario || isInmobiliaria) && puedeEditar
  const canDelete = isAdmin // Solo admin puede eliminar

  // Handlers
  const handleCreateClick = () => {
    if (perfilIncompleto) {
      // returnTo=/inmuebles/nuevo asi al terminar de completar el perfil
      // el usuario aterriza en el form de nuevo inmueble.
      router.push(rutaDatosConRegreso('/inmuebles/nuevo'))
      return
    }
    router.push('/inmuebles/nuevo')
  }

  const handleView = (inmueble: IInmueble) => {
    router.push(`/inmuebles/${inmueble.id}`)
  }

  const handleEdit = (inmueble: IInmueble) => {
    router.push(`/inmuebles/${inmueble.id}/editar`)
  }

  /**
   * Toggle visibilidad en vitrina - HP-369
   * Optimistic update: actualiza UI inmediatamente, revierte si falla
   */
  const handleToggleVitrina = useCallback(
    async (id: string, value: boolean) => {
      const inmueble = inmuebles.find((i) => i.id === id)
      if (!inmueble) return

      // Optimistic update
      updateInmuebleInList({ ...inmueble, visible_vitrina: value })

      try {
        await inmuebleService.toggleVisibleVitrina(id, value)
        toast.success(
          value
            ? 'Inmueble publicado en la vitrina'
            : 'Inmueble retirado de la vitrina'
        )
      } catch (err) {
        // Revert on failure
        updateInmuebleInList({ ...inmueble, visible_vitrina: !value })
        // Un rechazo de la API (p. ej. sin foto de fachada) ya trae qué hacer.
        toast.error(mensajeVitrina(err))
      }
    },
    [inmuebles, updateInmuebleInList]
  )

  const handleDeleteClick = (inmueble: IInmueble) => {
    setDeleteDialog({ isOpen: true, inmueble })
  }

  const closeDeleteDialog = () => {
    setDeleteDialog({ isOpen: false, inmueble: null })
  }

  const handleConfirmDelete = async () => {
    if (!deleteDialog.inmueble) return

    setIsDeleteLoading(true)
    const success = await deleteInmueble(deleteDialog.inmueble)
    setIsDeleteLoading(false)

    if (success) {
      closeDeleteDialog()
    }
  }

  return (
    <div className="@container space-y-6">

      {/* Header */}
      <PageHeader
        title="Propiedades y Vitrina"
        subtitle={
          meta
            ? `${meta.total} ${meta.total === 1 ? 'propiedad' : 'propiedades'} · gestione el catálogo y publique en la vitrina`
            : error
              ? 'Gestione el catálogo y publique en la vitrina'
              : 'Cargando...'
        }
        actions={
          <ExportButton
            endpoint="/export/inmuebles"
            params={{
              ...(filters.search ? { search: filters.search } : {}),
              ...(filters.tipo ? { tipo: filters.tipo } : {}),
              ...(filters.ciudad ? { ciudad: filters.ciudad } : {}),
              ...(filters.estado ? { estado: filters.estado } : {}),
              ...(filters.estrato ? { estrato: String(filters.estrato) } : {}),
            }}
            entityName="Inmuebles"
          />
        }
      />

      {/* El error de carga lo muestra la lista, con «Reintentar» (antes salía también aquí, repetido). */}

      {/* Banner: perfil de arrendador incompleto */}
      {perfilIncompleto && <PerfilIncompletoBanner completitud={completitud} />}

      {/* Widget de solicitudes de visita pendientes — arriba para que el
          propietario/inmobiliaria vea las decisiones que tiene que tomar
          antes de scrollear sus inmuebles. Solo aparece si hay >=1. */}
      {(isPropietario || isInmobiliaria || isAdmin || isOperador) && (
        <SolicitudesVisitaWidget />
      )}

      {/* Filter-chips de la nueva propuesta UI (Gerencia 12-may-2026): la
          inmobiliaria/propietario filtra rapidamente entre Todas / En
          vitrina / Pausadas / Sin publicar sin abrir el panel completo
          de filtros. Cada chip dispara setFilters con la combinacion
          correspondiente. */}
      <VitrinaFilterChips
        filters={filters}
        onSelect={(patch) => setFilters({ ...filters, ...patch, page: 1 })}
      />

      {/* Filtros */}
      <InmueblesFilters
        filters={filters}
        filterOptions={filterOptions}
        onFilterChange={setFilters}
        onClearFilters={clearFilters}
        onCreateClick={handleCreateClick}
        isLoading={isLoading}
        canCreate={canCreate}
      />

      {/* Tabla o Skeleton */}
      {isLoading && inmuebles.length === 0 ? (
        <InmueblesSkeleton rows={filters.limit} />
      ) : (
        <InmueblesTable
          inmuebles={inmuebles}
          meta={meta}
          filters={filters}
          onFilterChange={setFilters}
          onSort={handleSort}
          onView={handleView}
          onEdit={handleEdit}
          onDelete={handleDeleteClick}
          isLoading={isLoading}
          canEdit={canEdit}
          canDelete={canDelete}
          canCreate={canCreate}
          isAdmin={isAdmin}
          onToggleVitrina={isAdmin || isOperador ? handleToggleVitrina : undefined}
          error={error}
          onRetry={fetchInmuebles}
          onCreateNew={handleCreateClick}
        />
      )}

      {/* Diálogo de confirmación de eliminación */}
      <ConfirmDialog
        isOpen={deleteDialog.isOpen}
        onClose={closeDeleteDialog}
        onConfirm={handleConfirmDelete}
        title="Desactivar inmueble"
        message={`¿Desea desactivar el inmueble ${deleteDialog.inmueble?.codigo ?? ''}? Quedará inactivo y saldrá de la vitrina. Podrá reactivarlo desde su ficha.`}
        confirmLabel="Desactivar"
        variant="danger"
        isLoading={isDeleteLoading}
      />
    </div>
  )
}

// ============================================================
// Filter-chips: Todas / En vitrina / Pausadas / Sin publicar
// ============================================================

type ChipKey = 'todas' | 'vitrina' | 'pausadas' | 'inactivas'

interface VitrinaFilterChipsProps {
  filters: { visible_vitrina: boolean | ''; estado: '' | 'disponible' | 'en_estudio' | 'ocupado' | 'inactivo' }
  onSelect: (patch: Partial<{ visible_vitrina: boolean | ''; estado: '' | 'disponible' | 'en_estudio' | 'ocupado' | 'inactivo' }>) => void
}

function VitrinaFilterChips({ filters, onSelect }: VitrinaFilterChipsProps) {
  // Determinar cual chip esta activo basado en el filter actual. Si hay
  // otros filtros aplicados encima (search, tipo, ciudad), igual marcamos
  // el chip principal — los chips son solo de "modo de vista".
  const active: ChipKey = (() => {
    // Detección endurecida: los chips vitrina/pausadas setean flag + estado
    // 'disponible'. Si el usuario cambia el select de estado con el chip
    // activo (combinación mixta), no resaltamos un chip que ya no aplica.
    if (filters.visible_vitrina === true && filters.estado === 'disponible') return 'vitrina'
    if (filters.visible_vitrina === false && filters.estado === 'disponible') return 'pausadas'
    if (filters.visible_vitrina === '' && filters.estado === 'inactivo') return 'inactivas'
    return 'todas'
  })()

  const chips: Array<{ key: ChipKey; label: string; patch: VitrinaFilterChipsProps['filters'] }> = [
    { key: 'todas',     label: 'Todas',      patch: { visible_vitrina: '', estado: '' } },
    // Publicado real = flag + disponible (un ocupado con flag residual no está en la vitrina pública).
    { key: 'vitrina',   label: 'En vitrina', patch: { visible_vitrina: true, estado: 'disponible' } },
    // 2.5: "Pausadas" = disponible fuera de vitrina (lo que produce el boton Pausar);
    // 'inactivo' es el soft-delete y va aparte como "Inactivas".
    { key: 'pausadas',  label: 'Pausadas',   patch: { visible_vitrina: false, estado: 'disponible' } },
    { key: 'inactivas', label: 'Inactivas',  patch: { visible_vitrina: '', estado: 'inactivo' } },
  ]

  return (
    // Se acomodan en dos filas si no caben (antes se corrían de lado con barra de scroll).
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Ver propiedades">
      {chips.map((c) => {
        const isActive = active === c.key
        return (
          <button
            key={c.key}
            type="button"
            aria-pressed={isActive}
            onClick={() => onSelect(c.patch)}
            className={`inline-flex min-h-10 items-center whitespace-nowrap px-4 rounded-full text-sm font-medium transition-colors border ${
              isActive
                ? 'bg-primary-700 text-white border-primary-700 shadow-sm'
                : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
            }`}
          >
            {c.label}
          </button>
        )
      })}
    </div>
  )
}

// Loading fallback
function LoadingFallback() {
  return (
    <div className="space-y-6">
      <SkeletonPage etiqueta="Cargando propiedades…" />
    </div>
  )
}

export default function InmueblesPage() {
  return (
    <Suspense fallback={<LoadingFallback />}>
      <InmueblesContent />
    </Suspense>
  )
}
