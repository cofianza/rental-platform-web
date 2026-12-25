'use client'

/**
 * La lista de inventarios de la cartera con filtros (módulo de inventario v1.1, numeral 10.2): tipo, estado, asesor y
 * fechas (el día en que se inició, hora de Colombia). Las versiones reemplazadas por una corrección no salen, salvo que
 * se filtre por ese estado. Cofianza ve las de todas las inmobiliarias y puede filtrar por una.
 */

import { useId, useState } from 'react'
import { IconChevronRight, IconDownload, IconLoader } from '@/components/icons'
import { buttonClasses } from '@/components/ui/Button'
import { Skeleton } from '@/components/ui/Skeleton'
import { useAbrirPdfInventario, useInmobiliariasFiltro, useListaInventarios } from '@/hooks/useTareasInventario'
import { formatDateTime } from '@/lib/constants'
import { NOMBRE_ESTADO_INVENTARIO, NOMBRE_TIPO_INVENTARIO, esComparativo, rutaCaptura } from '@/lib/inventario/reglas'
import { cn } from '@/lib/utils'
import type { EstadoInventario, IInventarioDeLista, TipoInventario } from '@/types/inventario'
import {
  CLASE_CAMPO,
  Campo,
  ErrorConReintento,
  GUIA_INVENTARIOS,
  NOMBRE_SALIDA_ESPERANDO_FIRMAS,
  Paginador,
  Vacio,
  VacioConGuia,
  direccionInmueble,
  salidaEsperandoFirmas,
} from './comunes'

const POR_PAGINA = 20
// INGRESO_TOTAL espera el documento de Cofianza Total: todavía no se puede iniciar ninguno.
/** Los tipos que ofrece el filtro (INGRESO_TOTAL espera el documento de Cofianza Total). */
export const TIPOS_FILTRO: TipoInventario[] = ['captacion', 'entrada', 'inspeccion', 'salida']

const COLOR_ESTADO: Partial<Record<EstadoInventario, string>> = {
  borrador: 'bg-amber-50 text-amber-800 ring-amber-200',
  en_firma: 'bg-sky-50 text-sky-800 ring-sky-200',
  en_observaciones: 'bg-sky-50 text-sky-800 ring-sky-200',
  en_firme: 'bg-primary-50 text-primary-800 ring-primary-200',
  sin_firma: 'bg-red-50 text-red-800 ring-red-200',
  cerrado: 'bg-primary-50 text-primary-800 ring-primary-200',
  reemplazado: 'bg-gray-50 text-gray-500 ring-gray-200',
}

export interface FiltrosListaUrl {
  tipo?: TipoInventario
  estado?: EstadoInventario
  asesor?: string
  desde?: string
  hasta?: string
  inmobiliaria_id?: string
  page: number
}

export function ListaInventarios({
  filtros,
  onCambiar,
  esCofianza,
}: {
  filtros: FiltrosListaUrl
  onCambiar: (f: FiltrosListaUrl) => void
  esCofianza: boolean
}) {
  // Con «desde» después de «hasta» no se pide nada: se avisa junto a las fechas.
  const fechasMal = !!filtros.desde && !!filtros.hasta && filtros.desde > filtros.hasta
  const consulta = fechasMal ? { ...filtros, desde: undefined, hasta: undefined } : filtros
  const { pagina, cargando, error, cargar, asesores, errorAsesores, cargarAsesores } = useListaInventarios({ ...consulta, limit: POR_PAGINA })
  const orgs = useInmobiliariasFiltro(esCofianza)
  const pdf = useAbrirPdfInventario()
  const [abiertos, setAbiertos] = useState(false)
  // La hora de la página: dice si una salida cerrada sigue esperando sus firmas.
  const [ahora] = useState(() => Date.now())
  const ids = { tipo: useId(), estado: useId(), asesor: useId(), desde: useId(), hasta: useId(), org: useId() }
  const cambiar = (f: Partial<FiltrosListaUrl>) => onCambiar({ ...filtros, ...f, page: f.page ?? 1 })
  const hayFiltros = !!(filtros.tipo || filtros.estado || filtros.asesor || filtros.desde || filtros.hasta || filtros.inmobiliaria_id)

  return (
    <div className="space-y-4">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 sm:hidden">
          <button
            type="button"
            aria-expanded={abiertos}
            aria-controls="filtros-inventarios"
            onClick={() => setAbiertos((v) => !v)}
            className={buttonClasses('secondary', 'sm', 'min-h-10')}
          >
            {abiertos ? 'Ocultar filtros' : hayFiltros ? 'Filtros (aplicados)' : 'Filtros'}
          </button>
        </div>
        <div id="filtros-inventarios" className={cn('grid gap-3 sm:grid-cols-3 lg:grid-cols-6', !abiertos && 'hidden sm:grid')}>
          <Campo id={ids.tipo} label="Tipo">
            <select
              id={ids.tipo}
              className={CLASE_CAMPO}
              value={filtros.tipo ?? ''}
              onChange={(e) => cambiar({ tipo: (e.target.value || undefined) as TipoInventario | undefined })}
            >
              <option value="">Todos</option>
              {TIPOS_FILTRO.map((t) => (
                <option key={t} value={t}>
                  {NOMBRE_TIPO_INVENTARIO[t]}
                </option>
              ))}
            </select>
          </Campo>
          <Campo id={ids.estado} label="Estado">
            <select
              id={ids.estado}
              className={CLASE_CAMPO}
              value={filtros.estado ?? ''}
              onChange={(e) => cambiar({ estado: (e.target.value || undefined) as EstadoInventario | undefined })}
            >
              <option value="">Todos (sin reemplazados)</option>
              {(Object.keys(NOMBRE_ESTADO_INVENTARIO) as EstadoInventario[]).map((s) => (
                <option key={s} value={s}>
                  {NOMBRE_ESTADO_INVENTARIO[s]}
                </option>
              ))}
            </select>
          </Campo>
          <Campo id={ids.asesor} label="Asesor">
            <select id={ids.asesor} className={CLASE_CAMPO} value={filtros.asesor ?? ''} onChange={(e) => cambiar({ asesor: e.target.value || undefined })}>
              <option value="">Todos</option>
              {asesores.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.nombre}
                </option>
              ))}
            </select>
            {errorAsesores && <SinOpciones onReintentar={() => void cargarAsesores()} />}
          </Campo>
          <Campo id={ids.desde} label="Iniciado desde">
            <input
              id={ids.desde}
              type="date"
              className={CLASE_CAMPO}
              value={filtros.desde ?? ''}
              max={filtros.hasta || undefined}
              aria-invalid={fechasMal || undefined}
              aria-describedby={fechasMal ? `${ids.desde}-error` : undefined}
              onChange={(e) => cambiar({ desde: e.target.value || undefined })}
            />
          </Campo>
          <Campo id={ids.hasta} label="Hasta">
            <input
              id={ids.hasta}
              type="date"
              className={CLASE_CAMPO}
              value={filtros.hasta ?? ''}
              min={filtros.desde || undefined}
              aria-invalid={fechasMal || undefined}
              aria-describedby={fechasMal ? `${ids.desde}-error` : undefined}
              onChange={(e) => cambiar({ hasta: e.target.value || undefined })}
            />
          </Campo>
          {esCofianza && (
            <Campo id={ids.org} label="Inmobiliaria">
              <select
                id={ids.org}
                className={CLASE_CAMPO}
                value={filtros.inmobiliaria_id ?? ''}
                onChange={(e) => cambiar({ inmobiliaria_id: e.target.value || undefined })}
              >
                <option value="">Todas</option>
                {orgs.inmobiliarias.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.nombre}
                    {o.cerrada ? ' (cerrada)' : ''}
                  </option>
                ))}
              </select>
              {orgs.error && <SinOpciones onReintentar={() => void orgs.cargar()} />}
            </Campo>
          )}
        </div>
        {fechasMal && (
          <p id={`${ids.desde}-error`} role="alert" className="text-sm text-red-700">
            La fecha «desde» va antes de «hasta»: mientras tanto, la lista no filtra por fechas.
          </p>
        )}
        {hayFiltros && (
          <button
            type="button"
            onClick={() => onCambiar({ page: 1 })}
            className="inline-flex min-h-10 items-center text-sm font-medium text-primary-700 underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
          >
            Quitar los filtros
          </button>
        )}
      </div>

      {cargando && !pagina ? (
        <div className="space-y-2">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : error && !pagina ? (
        <ErrorConReintento mensaje={error} onReintentar={() => void cargar()} />
      ) : !pagina || pagina.filas.length === 0 ? (
        hayFiltros || esCofianza ? (
          <Vacio>{hayFiltros ? 'Ningún inventario coincide con estos filtros.' : 'Todavía no hay inventarios.'}</Vacio>
        ) : (
          <VacioConGuia titulo="Todavía no hay inventarios." guia={GUIA_INVENTARIOS} />
        )
      ) : (
        <div className={cn('space-y-3', cargando && 'opacity-60')} aria-busy={cargando || undefined}>
          {error && <ErrorConReintento mensaje={error} onReintentar={() => void cargar()} />}
          <ul className="divide-y divide-gray-200 rounded-xl border border-gray-200 bg-white">
            {pagina.filas.map((i) => (
              <FilaInventario
                key={i.id}
                inv={i}
                esCofianza={esCofianza}
                esperandoFirmas={salidaEsperandoFirmas(i, ahora)}
                abriendo={pdf.abriendo === i.id}
                onPdf={() => void pdf.abrir(i.id)}
              />
            ))}
          </ul>
          <Paginador
            page={pagina.page}
            totalPages={pagina.totalPages}
            total={pagina.total}
            nombre={['inventario', 'inventarios']}
            onPage={(p) => cambiar({ page: p })}
          />
        </div>
      )}
    </div>
  )
}

function FilaInventario({
  inv,
  esCofianza,
  esperandoFirmas,
  abriendo,
  onPdf,
}: {
  inv: IInventarioDeLista
  esCofianza: boolean
  /** 7.6: salida cerrada cuyo PDF todavía espera las firmas. */
  esperandoFirmas: boolean
  abriendo: boolean
  onPdf: () => void
}) {
  const version = inv.version > 1 || inv.estado === 'reemplazado'
  const nombrePdf = esComparativo(inv.tipo) ? 'PDF del inventario' : 'PDF definitivo'
  return (
    <li>
      {/* Carga completa: la página del inventario funciona aparte del panel. */}
      <a
        href={rutaCaptura(inv.id)}
        className="flex min-h-14 items-center gap-3 px-4 py-3 hover:bg-gray-50 focus-visible:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500"
      >
        <span className="min-w-0 flex-1 space-y-1">
          <span className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-medium text-gray-900">
              {NOMBRE_TIPO_INVENTARIO[inv.tipo]}
              {version && <span className="font-normal text-gray-600"> · versión {inv.version}</span>}
            </span>
            <span
              className={cn(
                'rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset',
                COLOR_ESTADO[esperandoFirmas ? 'en_firma' : inv.estado] ?? 'bg-gray-50 text-gray-700 ring-gray-200',
              )}
            >
              {esperandoFirmas ? NOMBRE_SALIDA_ESPERANDO_FIRMAS : NOMBRE_ESTADO_INVENTARIO[inv.estado]}
            </span>
            {/* 6.7: solo Cofianza recibe el campo. */}
            {inv.entrada_tardia && (
              <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800 ring-1 ring-inset ring-amber-200">
                Inicio tardío
              </span>
            )}
          </span>
          <span className="block break-words text-sm text-gray-700">
            {direccionInmueble(inv.inmueble)}
            {esCofianza && inv.inmobiliaria && <span className="text-gray-500"> · {inv.inmobiliaria.nombre ?? 'Inmobiliaria sin nombre'}</span>}
          </span>
          <span className="block text-xs text-gray-600">
            Iniciado {formatDateTime(inv.created_at)}
            {inv.asesor ? ` por ${inv.asesor.nombre}` : ''}
            {inv.cerrado_en ? ` · cerrado ${formatDateTime(inv.cerrado_en)}` : ''}
          </span>
        </span>
        <IconChevronRight className="h-4 w-4 shrink-0 text-gray-400" aria-hidden />
      </a>
      {/* Fuera del enlace: un botón dentro de un <a> no es válido. */}
      {inv.pdf_listo && (
        <div className="-mt-2 px-4 pb-3">
          <button
            type="button"
            onClick={onPdf}
            disabled={abriendo}
            aria-label={`${nombrePdf}: ${NOMBRE_TIPO_INVENTARIO[inv.tipo]}, ${direccionInmueble(inv.inmueble)}${version ? `, versión ${inv.version}` : ''}`}
            className="inline-flex min-h-10 items-center gap-1.5 text-sm font-medium text-primary-700 underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 disabled:opacity-60"
          >
            {abriendo ? <IconLoader className="h-4 w-4 animate-spin" aria-hidden /> : <IconDownload className="h-4 w-4" aria-hidden />}
            {nombrePdf}
          </button>
        </div>
      )}
    </li>
  )
}

/** Las opciones de un filtro no se pudieron leer: el filtro queda solo con «Todos». */
function SinOpciones({ onReintentar }: { onReintentar: () => void }) {
  return (
    <p className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-gray-600">
      No pudimos cargar las opciones.
      <button
        type="button"
        onClick={onReintentar}
        className="inline-flex min-h-10 items-center font-medium text-primary-700 underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
      >
        Reintentar
      </button>
    </p>
  )
}
