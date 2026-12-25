'use client'

/**
 * Página de Editar Inmueble - HP-174
 * Formulario para editar un inmueble existente
 */

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams, useSearchParams } from 'next/navigation'
import { toast } from 'sonner'
// Import directo, no el barril '@/components/inmuebles': arrastraba la vista del listado.
import { InmuebleForm } from '@/components/inmuebles/InmuebleForm'
import { PageHeader } from '@/components/ui'
import { SkeletonDetail } from '@/components/ui/Skeleton'
import { inmuebleService } from '@/services/inmuebleService'
import { rutaInterna } from '@/lib/utils'
import type { IInmueble } from '@/types/inmueble'

export default function EditarInmueblePage() {
  const params = useParams()
  const id = params.id as string
  // Desde el asistente de contratos: al guardar (o cancelar) se vuelve allá. Solo rutas internas.
  const returnToParam = useSearchParams()?.get('returnTo')
  const returnTo = rutaInterna(returnToParam) ?? undefined

  const [inmueble, setInmueble] = useState<IInmueble | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    async function fetchInmueble() {
      if (!id) return

      setIsLoading(true)
      setError(null)

      try {
        const data = await inmuebleService.getInmuebleById(id)
        setInmueble(data)
      } catch (err) {
        console.error('Error fetching inmueble:', err)
        setError('No se pudo cargar el inmueble')
        toast.error('Error al cargar el inmueble')
      } finally {
        setIsLoading(false)
      }
    }

    fetchInmueble()
  }, [id])

  if (isLoading) {
    return (
      <div className="space-y-6">
        <PageHeader title="Editar inmueble" />
        <SkeletonDetail bloques={2} etiqueta="Cargando inmueble…" />
      </div>
    )
  }

  if (error || !inmueble) {
    return (
      <div className="space-y-6">
        <PageHeader title="Editar inmueble" subtitle="Error al cargar" />
        <div className="bg-white rounded-xl border border-gray-200 p-8 text-center">
          <p className="text-gray-600 mb-4">{error || 'Inmueble no encontrado'}</p>
          <Link
            href="/inmuebles"
            className="inline-flex items-center justify-center px-4 py-2 text-sm font-semibold text-white bg-primary-700 rounded-lg hover:bg-primary-800 transition-colors min-h-10"
          >
            Volver al listado
          </Link>
        </div>
      </div>
    )
  }

  return <InmuebleForm mode="edit" inmueble={inmueble} returnTo={returnTo} />
}
