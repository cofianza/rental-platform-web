'use client'

/**
 * Las tareas de inventario de la cartera (módulo de inventario v1.1, numerales 9.4 y 9.5), con su filtro. Cada fila
 * lleva al inmueble, donde se asigna el responsable o se marca «No aplica». Cofianza ve las de todas las inmobiliarias.
 */

import Link from 'next/link'
import { useId } from 'react'
import { IconCalendar, IconChevronRight, IconUser } from '@/components/icons'
import { Skeleton } from '@/components/ui/Skeleton'
import { useTareasCartera } from '@/hooks/useTareasInventario'
import {
  COLOR_SITUACION_TAREA,
  FILTROS_TAREAS,
  NOMBRE_SITUACION_TAREA,
  NOMBRE_TIPO_TAREA,
  textoOrigen,
  textoPlazo,
  tituloTarea,
} from '@/lib/inventario/tareas'
import { cn } from '@/lib/utils'
import type { FiltroTareasInventario, ITareaInventario, TipoTareaInventario } from '@/types/inventario'
import {
  CLASE_CAMPO,
  Campo,
  ErrorConReintento,
  GUIA_TAREAS,
  Paginador,
  Vacio,
  VacioConGuia,
  direccionInmueble,
  rutaInventariosDelInmueble,
} from './comunes'

const POR_PAGINA = 20

const VACIO: Record<FiltroTareasInventario, string> = {
  abiertas: 'No hay tareas de inventario por hacer.',
  vencidas: 'No hay tareas de inventario vencidas.',
  hechas: 'Todavía no hay tareas hechas.',
  no_aplica: 'No hay tareas marcadas «No aplica».',
  todas: 'Todavía no hay tareas de inventario.',
}

export interface FiltrosTareasUrl {
  filtro: FiltroTareasInventario
  tipo?: TipoTareaInventario
  responsable?: string
  page: number
}

export function TareasCartera({
  filtros,
  onCambiar,
  usuarioId,
  esCofianza,
}: {
  filtros: FiltrosTareasUrl
  onCambiar: (f: FiltrosTareasUrl) => void
  usuarioId: string | undefined
  esCofianza: boolean
}) {
  const { pagina, cargando, error, cargar } = useTareasCartera({ ...filtros, limit: POR_PAGINA })
  const idTipo = useId()
  const idResp = useId()
  const cambiar = (f: Partial<FiltrosTareasUrl>) => onCambiar({ ...filtros, ...f, page: f.page ?? 1 })
  const hayFiltros = !!filtros.tipo || !!filtros.responsable

  return (
    <div className="space-y-4">
      <div role="group" aria-label="Estado de las tareas" className="flex flex-wrap gap-2">
        {FILTROS_TAREAS.map((f) => (
          <button
            key={f.id}
            type="button"
            aria-pressed={filtros.filtro === f.id}
            onClick={() => cambiar({ filtro: f.id })}
            className={cn(
              'inline-flex min-h-10 items-center rounded-full border px-4 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500',
              filtros.filtro === f.id ? 'border-primary-600 bg-primary-50 text-primary-800' : 'border-gray-300 bg-white text-gray-700 hover:bg-gray-50',
            )}
          >
            {f.nombre}
          </button>
        ))}
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:max-w-xl">
        <Campo id={idTipo} label="Tipo">
          <select
            id={idTipo}
            className={CLASE_CAMPO}
            value={filtros.tipo ?? ''}
            onChange={(e) => cambiar({ tipo: (e.target.value || undefined) as TipoTareaInventario | undefined })}
          >
            <option value="">Todos</option>
            {(Object.keys(NOMBRE_TIPO_TAREA) as TipoTareaInventario[]).map((t) => (
              <option key={t} value={t}>
                {NOMBRE_TIPO_TAREA[t]}
              </option>
            ))}
          </select>
        </Campo>
        <Campo id={idResp} label="Responsable">
          <select
            id={idResp}
            className={CLASE_CAMPO}
            value={filtros.responsable ?? ''}
            onChange={(e) => cambiar({ responsable: e.target.value || undefined })}
          >
            <option value="">Todos</option>
            {!esCofianza && usuarioId && <option value={usuarioId}>Asignadas a mí</option>}
            <option value="sin">Sin responsable</option>
          </select>
        </Campo>
      </div>
      {hayFiltros && (
        <button
          type="button"
          onClick={() => cambiar({ tipo: undefined, responsable: undefined })}
          className="inline-flex min-h-10 items-center text-sm font-medium text-primary-700 underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
        >
          Quitar los filtros
        </button>
      )}

      {cargando && !pagina ? (
        <div className="space-y-2">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
        </div>
      ) : error && !pagina ? (
        <ErrorConReintento mensaje={error} onReintentar={() => void cargar()} />
      ) : !pagina || pagina.filas.length === 0 ? (
        // Sin filtros y en «Por hacer» o «Todas», la inmobiliaria sin tareas ve cómo salen y por dónde empezar.
        !hayFiltros && !esCofianza && (filtros.filtro === 'abiertas' || filtros.filtro === 'todas') ? (
          <VacioConGuia titulo={VACIO[filtros.filtro]} guia={GUIA_TAREAS} />
        ) : (
          <Vacio>{hayFiltros ? 'Ninguna tarea coincide con estos filtros.' : VACIO[filtros.filtro]}</Vacio>
        )
      ) : (
        <div className={cn('space-y-3', cargando && 'opacity-60')} aria-busy={cargando || undefined}>
          {error && <ErrorConReintento mensaje={error} onReintentar={() => void cargar()} />}
          <ul className="divide-y divide-gray-200 rounded-lg border border-gray-200 bg-white">
            {pagina.filas.map((t) => (
              <FilaTareaCartera key={t.id} tarea={t} esCofianza={esCofianza} />
            ))}
          </ul>
          <Paginador
            page={pagina.page}
            totalPages={pagina.totalPages}
            total={pagina.total}
            nombre={['tarea', 'tareas']}
            onPage={(p) => cambiar({ page: p })}
          />
        </div>
      )}
    </div>
  )
}

function FilaTareaCartera({ tarea, esCofianza }: { tarea: ITareaInventario; esCofianza: boolean }) {
  const pendiente = tarea.estado === 'pendiente'
  return (
    <li>
      <Link
        href={rutaInventariosDelInmueble(tarea.inmueble.id)}
        className="flex min-h-14 items-center gap-3 px-4 py-3 hover:bg-gray-50 focus-visible:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500"
      >
        <span className="min-w-0 flex-1 space-y-1">
          <span className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-medium text-gray-900">{tituloTarea(tarea)}</span>
            <span className={cn('rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset', COLOR_SITUACION_TAREA[tarea.situacion])}>
              {NOMBRE_SITUACION_TAREA[tarea.situacion]}
            </span>
            {pendiente && tarea.en_curso && (
              <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800 ring-1 ring-inset ring-amber-200">
                En captura
              </span>
            )}
          </span>
          <span className="block break-words text-sm text-gray-700">
            {direccionInmueble(tarea.inmueble)}
            {esCofianza && tarea.inmobiliaria && <span className="text-gray-500"> · {tarea.inmobiliaria.nombre ?? 'Inmobiliaria sin nombre'}</span>}
          </span>
          <span className="flex items-start gap-1.5 text-xs text-gray-600">
            <IconCalendar className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
            <span>
              {textoOrigen(tarea)} · {textoPlazo(tarea)}
            </span>
          </span>
          <span className="flex items-center gap-1.5 text-xs text-gray-600">
            <IconUser className="h-3.5 w-3.5 shrink-0" aria-hidden />
            {tarea.responsable ? `Responsable: ${tarea.responsable.nombre}` : 'Sin responsable'}
          </span>
          {tarea.estado === 'no_aplica' && tarea.motivo_no_aplica && (
            <span className="block break-words text-xs text-gray-600">Motivo: {tarea.motivo_no_aplica}</span>
          )}
        </span>
        <IconChevronRight className="h-4 w-4 shrink-0 text-gray-400" aria-hidden />
      </Link>
    </li>
  )
}
