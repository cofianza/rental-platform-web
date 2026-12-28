'use client'

import type { IParametroCalibracion } from '@/services/calibracionService'
import { IconChevronRight, IconLock } from '@/components/icons'
import { cn } from '@/lib/utils'
import { adendaPendiente, conUnidad, humanizar, metaDe, rigeHoy, verboParametro, type Valores } from './parametros'

interface Props {
  p: IParametroCalibracion
  valores: Valores
  onAbrir: (clave: string) => void
  /** Dice «No aplica hoy» en la fila: en la búsqueda, donde no están plegados aparte. */
  marcarInactivos?: boolean
}

/**
 * Un valor en la lista: su nombre, una línea que dice para qué sirve y el valor
 * de hoy. Toda la fila abre el diálogo, donde están la explicación completa, el
 * ejemplo y el cambio. El candado solo sale si esta persona no puede cambiarlo.
 */
export function ParametroFila({ p, valores, onAbrir, marcarInactivos }: Props) {
  const meta = metaDe(p.clave, valores)
  const valor = conUnidad(p.valor, p)
  const pendiente = adendaPendiente(meta, valores)
  const verbo = verboParametro(p)
  const Icono = verbo === 'Ver' ? IconLock : IconChevronRight

  return (
    // En el celular la explicación ocupa todo el ancho, debajo del nombre y el valor.
    <li className="relative grid grid-cols-[minmax(0,1fr)_auto_auto] items-start gap-x-3 px-4 py-3 hover:bg-gray-50 has-[button:focus-visible]:bg-primary-50 sm:items-center sm:gap-x-4 sm:px-5">
      <button
        type="button"
        onClick={() => onAbrir(p.clave)}
        // El nombre es el botón y su área cubre la fila entera.
        className="min-w-0 text-left text-sm font-semibold text-gray-900 after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:rounded-lg focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-primary-600"
      >
        <span className="sr-only">{verbo}: </span>
        {meta.nombre}
        <span className="sr-only">, {valor}</span>
      </button>
      <span
        aria-hidden
        className={cn(
          'max-w-[9.5rem] text-right font-semibold tabular-nums text-gray-900 sm:row-span-2 sm:max-w-none',
          meta.unidad === 'onoff' ? 'inline-flex items-center gap-1.5 text-sm' : 'text-base leading-5',
        )}
      >
        {meta.unidad === 'onoff' && <span className={cn('h-2 w-2 rounded-full', p.valor === 1 ? 'bg-primary-600' : 'bg-gray-400')} />}
        {valor}
      </span>
      <Icono size={16} className="mt-0.5 shrink-0 text-gray-500 sm:row-span-2 sm:mt-0" />
      <div className="col-span-3 mt-0.5 min-w-0 text-sm text-gray-600 sm:col-span-1 sm:col-start-1">
        <p className="max-w-prose">{meta.corto || humanizar(p.descripcion, valores)}</p>
        {pendiente ? (
          <p className="mt-1 text-xs font-medium text-primary-800">Aplica al encender la {pendiente}</p>
        ) : (
          marcarInactivos && !rigeHoy(meta, valores) && <p className="mt-1 text-xs font-medium text-gray-700">No aplica hoy</p>
        )}
      </div>
    </li>
  )
}

/** Una lista de valores: el mismo marco en las secciones, el resumen y la búsqueda. */
export function ListaParametros({
  items,
  className,
  ...fila
}: Omit<Props, 'p'> & { items: IParametroCalibracion[]; className?: string }) {
  return (
    <ul className={cn('divide-y divide-gray-100 overflow-hidden rounded-xl border border-gray-200 bg-white', className)}>
      {items.map((p) => (
        <ParametroFila key={p.clave} p={p} {...fila} />
      ))}
    </ul>
  )
}
