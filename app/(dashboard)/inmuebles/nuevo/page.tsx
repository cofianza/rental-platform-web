'use client'

/**
 * Página de Nuevo Inmueble - HP-174
 *
 * Antes de mostrar el formulario, verifica que el propietario/inmobiliaria
 * tenga su perfil de arrendador completo. Si no, muestra un banner y
 * bloquea la creación — sin esos datos los contratos generados despues
 * saldrian con campos vacios.
 */

import { Suspense } from 'react'
// Un import por archivo, no el barril '@/components/inmuebles': arrastraba la vista del listado.
import { InmuebleForm } from '@/components/inmuebles/InmuebleForm'
import { PerfilIncompletoBanner } from '@/components/inmuebles/PerfilIncompletoBanner'
import { PageHeader } from '@/components/ui'
import { SkeletonDetail } from '@/components/ui/Skeleton'
import { useAuth } from '@/hooks/useAuth'
import { usePerfilCompletitud } from '@/hooks/usePerfilCompletitud'

function LoadingFallback() {
  return (
    <div className="space-y-6">
      <PageHeader title="Nuevo inmueble" />
      <SkeletonDetail bloques={2} etiqueta="Cargando formulario…" />
    </div>
  )
}

function NuevoInmuebleContenido() {
  const { user } = useAuth()
  const { completitud, loading } = usePerfilCompletitud()

  const aplica = user?.rol === 'propietario' || user?.rol === 'inmobiliaria'
  const incompleto = aplica && completitud !== null && !completitud.completo

  if (loading) return <LoadingFallback />

  if (incompleto) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Nuevo inmueble"
          subtitle={`Antes de continuar, complete ${user?.rol === 'propietario' ? 'sus datos de propietario' : 'los datos de su inmobiliaria'}`}
        />
        <PerfilIncompletoBanner completitud={completitud} />
      </div>
    )
  }

  return <InmuebleForm mode="create" />
}

export default function NuevoInmueblePage() {
  return (
    <Suspense fallback={<LoadingFallback />}>
      <NuevoInmuebleContenido />
    </Suspense>
  )
}
