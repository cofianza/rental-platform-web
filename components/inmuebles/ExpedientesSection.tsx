/**
 * Sección de Expedientes Asociados - HP-180
 * Lista los expedientes/estudios vinculados al inmueble
 */

'use client'

import Link from 'next/link'
import { IconFolderOpen, IconPlus, IconExternalLink } from '@/components/icons'
import { SkeletonTable } from '@/components/ui/Skeleton'
import { ExpedienteBadge } from '@/components/expedientes/ExpedienteBadges'
import { formatDate } from '@/lib/constants'
import type { IExpediente } from '@/types/expediente'
import { formatNumeroEstudio } from '@/lib/utils'

interface ExpedientesSectionProps {
  expedientes: IExpediente[]
  inmuebleId: string
  isLoading?: boolean
  canCreate?: boolean
  /** La carga falló: no se muestra «No hay estudios» ni el botón de crear. */
  error?: boolean
  onRetry?: () => void
}

export function ExpedientesSection({
  expedientes,
  inmuebleId,
  isLoading = false,
  canCreate = true,
  error = false,
  onRetry,
}: ExpedientesSectionProps) {
  if (isLoading) {
    return (
      <SkeletonTable filas={3} columnas={4} etiqueta="Cargando estudios…" />
    )
  }

  if (error) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-8 text-center">
        <p className="font-semibold text-amber-900">No pudimos cargar los estudios</p>
        <p className="text-sm text-amber-800 mt-1">
          Esto no significa que el inmueble no tenga estudios.
        </p>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="mt-4 rounded-lg border border-amber-300 bg-white px-3 py-2 text-sm font-semibold text-amber-900 hover:bg-amber-100 min-h-10"
          >
            Reintentar
          </button>
        )}
      </div>
    )
  }

  if (expedientes.length === 0) {
    return (
      <div className="text-center py-8">
        <div className="w-12 h-12 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-3">
          <IconFolderOpen size={24} className="text-gray-500" />
        </div>
        <p className="text-gray-600 mb-4">No hay estudios asociados a este inmueble</p>
        {canCreate && (
          <Link
            href={`/expedientes/nuevo?inmueble_id=${inmuebleId}`}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-primary-700 rounded-lg hover:bg-primary-800 transition-colors min-h-10"
          >
            <IconPlus size={16} />
            Crear estudio
          </Link>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between mb-4">
        <span className="text-sm text-gray-500">
          {expedientes.length} estudio{expedientes.length !== 1 ? 's' : ''} encontrado{expedientes.length !== 1 ? 's' : ''}
        </span>
        {canCreate && (
          <Link
            href={`/expedientes/nuevo?inmueble_id=${inmuebleId}`}
            className="inline-flex items-center gap-1 text-sm text-primary-600 hover:text-primary-700"
          >
            <IconPlus size={14} />
            Nuevo
          </Link>
        )}
      </div>

      <div className="divide-y divide-gray-100">
        {expedientes.map((expediente) => {
          const solicitanteNombre = expediente.solicitante
            ? `${expediente.solicitante.nombre}`
            : 'Sin solicitante'

          return (
            <Link
              key={expediente.id}
              href={`/expedientes/${expediente.id}`}
              className="flex items-center justify-between py-3 hover:bg-gray-50 -mx-2 px-2 rounded transition-colors group"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium text-primary-600 group-hover:text-primary-700">
                    {formatNumeroEstudio(expediente.numero_expediente)}
                  </span>
                  <ExpedienteBadge
                    estado={expediente.estado}
                    cancelado={!!expediente.cancelado_at}
                  />
                </div>
                <p className="text-sm text-gray-500 truncate mt-0.5">
                  {solicitanteNombre}
                </p>
              </div>
              <div className="ml-3 flex shrink-0 items-center gap-3 text-sm text-gray-500">
                <span>{formatDate(expediente.created_at)}</span>
                <IconExternalLink size={14} className="opacity-0 group-hover:opacity-100 transition-opacity" />
              </div>
            </Link>
          )
        })}
      </div>
    </div>
  )
}
