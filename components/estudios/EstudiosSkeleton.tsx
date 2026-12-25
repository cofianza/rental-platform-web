/**
 * EstudiosSkeleton - HP-331
 * Skeleton loading para tabla y cards de estudios
 */

import { cn } from '@/lib/utils'

function Skeleton({ className }: { className?: string }) {
  return <div className={cn('bg-gray-200 animate-pulse rounded', className)} />
}

function TableRowSkeleton() {
  return (
    <tr className="border-b border-gray-100">
      <td className="py-3 pl-4 pr-3">
        <div className="space-y-1">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-3 w-28" />
        </div>
      </td>
      <td className="px-3 py-3">
        <div className="space-y-1">
          <Skeleton className="h-4 w-20" />
          <Skeleton className="h-3 w-16" />
        </div>
      </td>
      <td className="px-3 py-3">
        <Skeleton className="h-6 w-24 rounded-full" />
      </td>
      <td className="px-3 py-3">
        <Skeleton className="h-6 w-20 rounded-full" />
      </td>
      <td className="px-3 py-3">
        <Skeleton className="h-4 w-24" />
      </td>
      <td className="py-3 pl-3 pr-4">
        <Skeleton className="ml-auto h-4 w-6" />
      </td>
    </tr>
  )
}

function CardSkeleton() {
  return (
    <div className="bg-white border border-gray-200 rounded-xl p-4 space-y-3">
      <div className="flex items-center justify-between">
        <Skeleton className="h-5 w-32" />
        <Skeleton className="h-6 w-24 rounded-full" />
      </div>
      <div className="space-y-1">
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-3 w-2/3" />
      </div>
      <div className="flex items-center justify-between pt-2 border-t border-gray-100">
        <Skeleton className="h-6 w-20 rounded-full" />
        <Skeleton className="h-3 w-16" />
      </div>
      <div className="flex gap-2">
        <Skeleton className="h-10 flex-1 rounded-lg" />
        <Skeleton className="h-10 flex-1 rounded-lg" />
      </div>
    </div>
  )
}

/** La misma forma que EstudiosTable: tabla desde 56rem de ancho de la vista (container query de la página). */
export function EstudiosTableSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="hidden overflow-x-auto @4xl:block">
      <table className="w-full">
        <thead>
          <tr className="bg-gray-50 border-b border-gray-200">
            <th className="py-3 pl-4 pr-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-600">Solicitante</th>
            <th className="px-3 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-600">Proveedor · Fecha</th>
            <th className="px-3 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-600">Estado</th>
            <th className="px-3 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-600">Resultado</th>
            <th className="px-3 py-3 text-left w-36 text-xs font-semibold uppercase tracking-wide text-gray-600">Puntaje de la central</th>
            <th className="py-3 pl-3 pr-4 text-xs font-semibold uppercase tracking-wide text-gray-600">
              <span className="sr-only">Acciones</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: rows }).map((_, i) => (
            <TableRowSkeleton key={i} />
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function EstudiosCardsSkeleton({ count = 5 }: { count?: number }) {
  return (
    <div className="grid gap-3 @2xl:grid-cols-2 @4xl:hidden">
      {Array.from({ length: count }).map((_, i) => (
        <CardSkeleton key={i} />
      ))}
    </div>
  )
}

export function EstudiosSkeleton({ count = 5 }: { count?: number }) {
  return (
    <>
      <EstudiosTableSkeleton rows={count} />
      <EstudiosCardsSkeleton count={count} />
    </>
  )
}
