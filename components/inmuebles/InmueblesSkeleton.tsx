/**
 * Skeleton de Inmuebles - HP-174
 * Placeholder animado mientras cargan los datos, con la misma forma que la
 * lista: tabla desde 56rem del ancho disponible, tarjetas (de a una o dos) debajo.
 */

interface InmueblesSkeletonProps {
  rows?: number
}

function SkeletonRow() {
  return (
    <tr className="animate-pulse">
      <td className="px-4 py-3 whitespace-nowrap">
        <div className="h-4 bg-gray-200 rounded w-28" />
        <div className="mt-1.5 h-5 bg-gray-200 rounded-full w-20" />
      </td>
      <td className="w-full max-w-0 px-4 py-3">
        <div className="space-y-1.5">
          <div className="h-4 bg-gray-200 rounded w-3/4" />
          <div className="h-3 bg-gray-200 rounded w-1/2" />
        </div>
      </td>
      <td className="px-4 py-3 whitespace-nowrap text-center">
        <div className="h-5 bg-gray-200 rounded w-8 mx-auto" />
      </td>
      <td className="px-4 py-3 whitespace-nowrap text-right">
        <div className="h-4 bg-gray-200 rounded w-24 ml-auto" />
      </td>
      <td className="px-4 py-3 whitespace-nowrap text-center">
        <div className="h-5 bg-gray-200 rounded-full w-20 mx-auto" />
      </td>
      <td className="px-4 py-3 whitespace-nowrap text-right">
        <div className="flex items-center justify-end gap-1">
          <div className="h-10 w-10 bg-gray-200 rounded" />
          <div className="h-10 w-10 bg-gray-200 rounded" />
          <div className="h-10 w-10 bg-gray-200 rounded" />
        </div>
      </td>
    </tr>
  )
}

function SkeletonCard() {
  return (
    <li className="animate-pulse rounded-lg border border-gray-200 bg-white p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 space-y-2">
          <div className="h-4 bg-gray-200 rounded w-28" />
          <div className="h-4 bg-gray-200 rounded w-3/4" />
          <div className="h-3 bg-gray-200 rounded w-1/2" />
        </div>
        <div className="space-y-1.5">
          <div className="h-3 bg-gray-200 rounded w-14 ml-auto" />
          <div className="h-4 bg-gray-200 rounded w-24" />
        </div>
      </div>
      <div className="mt-3 flex items-center gap-1.5 pb-3">
        <div className="h-5 bg-gray-200 rounded-full w-20" />
        <div className="h-5 bg-gray-200 rounded-full w-24" />
        <div className="h-5 bg-gray-200 rounded w-8" />
      </div>
      <div className="flex items-center justify-between border-t border-gray-100 pt-3">
        <div className="h-10 bg-gray-200 rounded w-24" />
        <div className="flex gap-1">
          <div className="h-10 w-10 bg-gray-200 rounded" />
          <div className="h-10 w-10 bg-gray-200 rounded" />
        </div>
      </div>
    </li>
  )
}

export function InmueblesSkeleton({ rows = 10 }: InmueblesSkeletonProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="@container overflow-hidden rounded-xl border border-gray-200 bg-white"
    >
      <span className="sr-only">Cargando propiedades…</span>
      {/* Tabla */}
      <div className="hidden @4xl:block">
        <table className="w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-600">
                Código
              </th>
              <th className="w-full max-w-0 px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-600">
                Dirección
              </th>
              <th className="px-4 py-3 text-center text-xs font-semibold uppercase tracking-wide text-gray-600">
                Estrato
              </th>
              <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wide text-gray-600">
                Arriendo
              </th>
              <th className="px-4 py-3 text-center text-xs font-semibold uppercase tracking-wide text-gray-600">
                Estado
              </th>
              <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-gray-600">
                <span className="sr-only">Acciones</span>
              </th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {Array.from({ length: rows }).map((_, index) => (
              <SkeletonRow key={index} />
            ))}
          </tbody>
        </table>
      </div>

      {/* Tarjetas */}
      <ul className="grid grid-cols-1 gap-3 bg-gray-50 p-3 @2xl:grid-cols-2 @4xl:hidden">
        {Array.from({ length: Math.min(rows, 6) }).map((_, index) => (
          <SkeletonCard key={index} />
        ))}
      </ul>
    </div>
  )
}
