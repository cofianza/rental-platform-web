'use client'

/**
 * Indicador de daños por inmobiliaria (módulo de inventario v1.1, numeral 10.3), solo para Cofianza: de las salidas
 * cerradas de cada inmobiliaria, cuántas tuvieron diferencias frente a la entrada (daño, faltante o suciedad en algún
 * elemento, o llaves sin devolver), comparado con el de todas. Con menos salidas que el mínimo del panel, la comparación
 * no es representativa y se marca. El valor promedio solicitado y la alerta llegan con Cofianza Total.
 */

import { IconAlertTriangle, IconInfo } from '@/components/icons'
import { Skeleton } from '@/components/ui/Skeleton'
import { useIndicadorInventarios } from '@/hooks/useTareasInventario'
import { porcentaje, textoDiferenciaPromedio } from '@/lib/inventario/tareas'
import { cn } from '@/lib/utils'
import type { IIndicadorInmobiliaria } from '@/types/inventario'
import { ErrorConReintento, Vacio } from './comunes'

const miles = (n: number) => n.toLocaleString('es-CO')

export function IndicadorDanos() {
  const { indicador, cargando, error, cargar } = useIndicadorInventarios(true)

  if (cargando && !indicador) return <Skeleton className="h-40 w-full" />
  if (error && !indicador) return <ErrorConReintento mensaje={error} onReintentar={() => void cargar()} />
  if (!indicador) return null
  const g = indicador.general

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-gray-200 bg-white p-4">
        <p className="text-sm text-gray-600">Todas las inmobiliarias</p>
        <p className="mt-1 font-display text-2xl font-semibold text-gray-900 tabular-nums">{g.salidas === 0 ? '—' : porcentaje(g.porcentaje)}</p>
        <p className="mt-1 text-sm text-gray-700">
          {g.salidas === 0
            ? 'Todavía no hay salidas cerradas.'
            : `${miles(g.con_diferencias)} de ${miles(g.salidas)} ${g.salidas === 1 ? 'salida cerrada tuvo' : 'salidas cerradas tuvieron'} diferencias frente a la entrada.`}
        </p>
        <p className="mt-3 flex items-start gap-2 text-xs text-gray-600">
          <IconInfo className="mt-0.5 h-4 w-4 shrink-0 text-gray-500" aria-hidden />
          <span>
            Cuenta como diferencia un daño, un faltante o suciedad en algún elemento, o llaves que no se devolvieron. Cada
            salida pesa igual. Una inmobiliaria con menos de {miles(indicador.minimo_salidas)} salidas cerradas no se
            compara con el promedio. El valor promedio solicitado por salida se mostrará cuando exista la solicitud de pago
            de Cofianza Total.
          </span>
        </p>
      </div>

      {indicador.inmobiliarias.length === 0 ? (
        <Vacio>Ninguna inmobiliaria tiene salidas cerradas todavía.</Vacio>
      ) : (
        <ul className="divide-y divide-gray-200 rounded-lg border border-gray-200 bg-white" aria-label="Indicador por inmobiliaria">
          {indicador.inmobiliarias.map((i) => (
            <FilaIndicador key={i.inmobiliaria.id} fila={i} minimo={indicador.minimo_salidas} />
          ))}
        </ul>
      )}
    </div>
  )
}

function FilaIndicador({ fila, minimo }: { fila: IIndicadorInmobiliaria; minimo: number }) {
  const sobre = fila.muestra_suficiente && fila.diferencia_puntos > 0
  return (
    <li className="flex flex-wrap items-start gap-x-4 gap-y-2 px-4 py-3">
      <div className="min-w-0 flex-1 basis-48">
        <p className="break-words text-sm font-medium text-gray-900">{fila.inmobiliaria.nombre ?? 'Inmobiliaria sin nombre'}</p>
        <p className="mt-0.5 text-xs text-gray-600">
          {miles(fila.con_diferencias)} de {miles(fila.salidas)} {fila.salidas === 1 ? 'salida' : 'salidas'} con diferencias
        </p>
      </div>
      <div className="text-right">
        <p className="text-sm font-semibold text-gray-900 tabular-nums">{porcentaje(fila.porcentaje)}</p>
        {fila.muestra_suficiente ? (
          <p className={cn('mt-0.5 flex items-center justify-end gap-1 text-xs', sobre ? 'font-medium text-red-700' : 'text-gray-600')}>
            {sobre && <IconAlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden />}
            {textoDiferenciaPromedio(fila.diferencia_puntos)}
          </p>
        ) : (
          <p className="mt-0.5 text-xs text-gray-500">Muestra insuficiente (menos de {miles(minimo)} salidas)</p>
        )}
      </div>
    </li>
  )
}
