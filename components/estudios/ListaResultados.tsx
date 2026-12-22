/**
 * ListaResultados — la lista de estudios de quien los gestiona con la Adenda 7
 * (§7): abre en «Requieren su acción»; filtros con su conteo; por fila el
 * arrendatario, el inmueble y su canon, el resultado (con el monto y lo que
 * falta), «Qué hacer» (dos o tres palabras con enlace) y «Vence». Los que
 * esperan la autorización van aparte, con «Reenviar enlace» (§7.4).
 *
 * La API decide si rige: con la adenda apagada (o una API anterior, o si la
 * primera lectura falla) se muestra la lista de siempre (EstudiosExpedientesFusion).
 */

'use client'

import Link from 'next/link'
import { useState } from 'react'
import { buttonClasses } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { Skeleton } from '@/components/ui/Skeleton'
import { IconAlertTriangle, IconArrowRight, IconCheckCircle, IconLoader, IconMail, IconPlus, IconRefresh, IconSearch, IconX } from '@/components/icons'
import { Paginacion } from '@/components/expedientes/ExpedientesTable'
import { PASTILLA_TONO, pesos } from '@/components/expedientes/resultado/formato'
import { EstudiosExpedientesFusion } from '@/components/estudios/EstudiosExpedientesFusion'
import { useCuposDisponibles, useListaResultados } from '@/hooks/useListaResultados'
import { usePuedeEditar } from '@/hooks/usePuedeEditar'
import { useAuthStore } from '@/stores/auth.store'
import { busquedaSinResultados, fechaCorta, quienVa, rutaQueHacer, textoEspera } from '@/lib/listaResultado'
import { RUTA_CUPOS } from '@/lib/constants'
import { cn, formatNumeroEstudio } from '@/lib/utils'
import type { FiltroLista, IFilaEspera, IFilaListaResultado, IListaResultado } from '@/types/listaResultado'

/** §7.1: los filtros, en el orden de la adenda. Quien solo ve (solo lectura, Gerencia) lee «del equipo». */
const FILTROS: ReadonlyArray<{ id: FiltroLista; texto: string; textoEquipo?: string }> = [
  { id: 'requiere_accion', texto: 'Requieren su acción', textoEquipo: 'Requieren acción del equipo' },
  { id: 'en_estudio', texto: 'En estudio' },
  { id: 'con_contrato', texto: 'Con contrato' },
  { id: 'todos', texto: 'Todos' },
]

const VACIO: Record<FiltroLista, string> = {
  requiere_accion: 'Ningún estudio necesita algo de usted ahora.',
  // (quien solo ve: VACIO_EQUIPO)
  en_estudio: 'No hay estudios en curso.',
  con_contrato: 'Todavía no hay estudios con contrato.',
  todos: 'Todavía no tiene estudios.',
}
const VACIO_EQUIPO = 'Ningún estudio necesita algo del equipo ahora.'

/** La página de Estudios de la inmobiliaria y del propietario: la lista de la adenda o la de siempre. */
export function EstudiosDelGestor() {
  const l = useListaResultados()
  if (l.estado === 'apagada') return <EstudiosExpedientesFusion />
  // Mientras se sabe cuál lista va (con la adenda apagada es la de siempre), nada de la nueva: un esqueleto neutro.
  if (l.estado === 'cargando' || !l.lista) return <EstudiosCargando />
  return <ListaResultados l={l} lista={l.lista} />
}

function ListaResultados({ l, lista }: { l: ReturnType<typeof useListaResultados>; lista: IListaResultado }) {
  const puedeEditar = usePuedeEditar()
  // El propietario no tiene cupos ni paquetes.
  const esPropietario = useAuthStore((s) => s.user?.rol) === 'propietario'
  const cupos = useCuposDisponibles(!esPropietario)
  const [confirmar, setConfirmar] = useState<IFilaEspera | null>(null)
  const nombreFiltro = (f: (typeof FILTROS)[number]) => (!puedeEditar && f.textoEquipo ? f.textoEquipo : f.texto)
  const abierto = FILTROS.find((f) => f.id === l.filtro) ?? FILTROS[0]
  // La búsqueda mira el filtro abierto: si la persona está en otro, se dice en vez de «ningún estudio coincide».
  const sinResultados = busquedaSinResultados(l.buscado, { id: abierto.id, texto: nombreFiltro(abierto) }, lista.conteos.todos)
  const vacio = l.buscando
    ? sinResultados.texto
    : lista.conteos.todos === 0
      ? VACIO.todos
      : l.filtro === 'requiere_accion' && !puedeEditar
        ? VACIO_EQUIPO
        : VACIO[l.filtro]

  return (
    <div className="space-y-5">
      {/* Encabezado (diseño de la adenda): qué es la lista, los cupos y «Nuevo estudio». */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-display text-3xl font-bold tracking-tight text-gray-900">Estudios</h1>
          <p className="mt-1 text-sm text-gray-600">{puedeEditar ? 'Lo que necesita de usted, primero.' : 'Lo que necesita el equipo, primero.'}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Los cupos se gestionan en Pagos › Cupos de estudios; aquí solo el saldo, con el enlace. */}
          {!esPropietario && (
            <Link
              href={RUTA_CUPOS}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2 text-sm text-gray-700 hover:bg-gray-100 hover:text-gray-900"
            >
              <IconCheckCircle size={14} className="text-primary-700" />
              {cupos.disponibles !== null
                ? `${cupos.disponibles.toLocaleString('es-CO')} ${cupos.disponibles === 1 ? 'cupo disponible' : 'cupos disponibles'}`
                : cupos.fallo
                  ? 'Cupos: no se pudo cargar'
                  : 'Cupos: cargando…'}
              <span className="font-medium text-primary-700">· Ver en Pagos</span>
            </Link>
          )}
          {puedeEditar && (
            <Link href="/expedientes/nuevo" className={buttonClasses('accent', 'md', 'min-h-10')}>
              <IconPlus size={16} />
              Nuevo estudio
            </Link>
          )}
        </div>
      </div>

      {/* §7.1: los filtros con su conteo y la búsqueda. En el celular los filtros se deslizan y la búsqueda va debajo. */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [mask-image:linear-gradient(to_right,black_calc(100%-2rem),transparent)] sm:mx-0 sm:px-0 sm:[mask-image:none]">
          <div role="group" aria-label="Filtrar estudios" className="flex min-w-max gap-2 pr-6 sm:pr-0">
            {FILTROS.map((f) => {
              const activo = l.filtro === f.id
              const n = lista.conteos[f.id]
              return (
                <button
                  key={f.id}
                  type="button"
                  aria-pressed={activo}
                  onClick={() => l.setFiltro(f.id)}
                  className={cn(
                    'inline-flex h-10 shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-4 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600',
                    activo ? 'border-ink-900 bg-ink-900 text-white' : 'border-gray-200 bg-white text-gray-700 hover:border-gray-300 hover:text-gray-900',
                  )}
                >
                  {nombreFiltro(f)}
                  <span className={cn('tabular-nums', activo ? 'text-white/80' : 'text-gray-500')}>
                    · {n}
                    {/* Con la lista recortada (más de 500 estudios) el número es «al menos». */}
                    {lista.recortada && '+'}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
        <div className="relative min-w-0 lg:flex-1">
          <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5">
            {l.actualizando && l.buscando ? <IconLoader size={16} className="animate-spin text-gray-500" /> : <IconSearch size={16} className="text-gray-500" />}
          </span>
          <input
            type="search"
            aria-label="Buscar estudios"
            placeholder="Buscar por nombre, cédula, dirección o número"
            value={l.busqueda}
            onChange={(e) => l.setBusqueda(e.target.value)}
            className="h-10 w-full rounded-full border border-gray-200 bg-white pl-10 pr-10 text-sm text-gray-900 placeholder:text-gray-500 hover:border-gray-300 focus:border-transparent focus:outline-none focus:ring-2 focus:ring-primary-500 [&::-webkit-search-cancel-button]:appearance-none"
          />
          {l.busqueda && (
            <button
              type="button"
              aria-label="Borrar la búsqueda"
              onClick={() => l.setBusqueda('')}
              className="absolute inset-y-0 right-0 flex w-10 items-center justify-center rounded-r-full text-gray-500 hover:text-gray-700"
            >
              <IconX size={14} />
            </button>
          )}
        </div>
      </div>

      {l.error && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5">
          <p className="flex items-center gap-2 text-sm text-red-800">
            <IconAlertTriangle size={16} className="shrink-0" />
            {l.error}
          </p>
          <button type="button" onClick={l.recargar} className="-my-1 inline-flex h-10 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold text-red-800 hover:bg-red-100">
            <IconRefresh size={14} />
            Reintentar
          </button>
        </div>
      )}

      <div className={cn('relative space-y-6', l.desfasada && 'opacity-60', l.actualizando && 'pointer-events-none')} aria-busy={l.actualizando}>
        {l.actualizando && (
          <span role="status" className="absolute right-3 top-3 z-10 inline-flex items-center gap-1 rounded-full bg-white/90 px-2.5 py-1 text-xs text-gray-600 shadow-sm">
            <IconLoader size={12} className="animate-spin" /> Actualizando…
          </span>
        )}

        {lista.filas.length > 0 ? (
          <section aria-label="Estudios" className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
            <TablaResultados filas={lista.filas} puedeEditar={puedeEditar} />
            <TarjetasResultados filas={lista.filas} puedeEditar={puedeEditar} />
            {lista.pagination.totalPages > 1 && (
              <div className="px-4 pb-4">
                <Paginacion meta={lista.pagination} limit={l.limit} onPageChange={l.setPage} onLimitChange={l.setLimit} />
              </div>
            )}
          </section>
        ) : (
          lista.esperando.length === 0 && (
            <div className="rounded-2xl border border-gray-200 bg-white px-6 py-10 text-center">
              <p className="text-sm text-gray-700">
                {/* Mientras llega lo pedido (o si falló) los conteos son de la búsqueda anterior: no se dice que hay ni que no. */}
                {l.desfasada ? (l.actualizando ? 'Cargando…' : 'No se pudo cargar esta parte de la lista.') : vacio}
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                {!l.desfasada && l.buscando && sinResultados.enTodos > 0 && (
                  <button type="button" onClick={() => l.setFiltro('todos')} className={buttonClasses('primary', 'md', 'min-h-10')}>
                    Ver en «Todos»
                  </button>
                )}
                {l.buscando ? (
                  <button type="button" onClick={() => l.setBusqueda('')} className={buttonClasses('secondary', 'md', 'min-h-10')}>
                    Borrar la búsqueda
                  </button>
                ) : l.filtro !== 'todos' && lista.conteos.todos > 0 ? (
                  <button type="button" onClick={() => l.setFiltro('todos')} className={buttonClasses('secondary', 'md', 'min-h-10')}>
                    Ver todos
                  </button>
                ) : (
                  puedeEditar && (
                    <Link href="/expedientes/nuevo" className={buttonClasses('accent', 'md', 'min-h-10')}>
                      <IconPlus size={16} />
                      Nuevo estudio
                    </Link>
                  )
                )}
              </div>
            </div>
          )
        )}

        {lista.recortada && (
          <p className="text-xs text-gray-600">La lista muestra los estudios más recientes. Para uno anterior, búsquelo por nombre, cédula o número.</p>
        )}

        {/* §7.4: los que esperan la autorización, aparte. */}
        {lista.esperando.length > 0 && (
          <section aria-labelledby="titulo-esperando" className="space-y-3">
            <h2 id="titulo-esperando" className="font-display text-lg font-semibold text-gray-900">
              Esperando autorización
            </h2>
            <ul className="space-y-3">
              {lista.esperando.map((f) => (
                <li key={f.expediente_id} className="flex flex-col gap-3 rounded-2xl border border-gray-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                  <div className="min-w-0">
                    <p className="text-sm">
                      <Link href={`/expedientes/${f.expediente_id}`} className="font-semibold text-gray-900 hover:underline">
                        {f.nombre}
                      </Link>
                      {f.numero && <span className="text-gray-500"> · {formatNumeroEstudio(f.numero)}</span>}
                    </p>
                    <p className="mt-0.5 text-sm text-gray-600">{textoEspera(f)}</p>
                  </div>
                  {f.puede_reenviar && puedeEditar ? (
                    <button
                      type="button"
                      onClick={() => setConfirmar(f)}
                      disabled={l.reenviando === f.expediente_id}
                      className={buttonClasses('secondary', 'md', 'min-h-11 shrink-0 self-start sm:self-auto')}
                    >
                      {l.reenviando === f.expediente_id ? <IconLoader size={16} className="animate-spin" /> : <IconMail size={16} />}
                      Reenviar enlace
                    </button>
                  ) : (
                    <Link href={`/expedientes/${f.expediente_id}`} className="inline-flex min-h-11 shrink-0 items-center gap-1 self-start text-sm font-semibold text-primary-700 underline underline-offset-4 hover:text-primary-800 sm:self-auto">
                      Ver estudio
                      <IconArrowRight size={14} />
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      <ConfirmDialog
        isOpen={!!confirmar}
        onClose={() => setConfirmar(null)}
        onConfirm={async () => {
          if (confirmar && (await l.reenviar(confirmar))) setConfirmar(null)
        }}
        title="Reenviar el enlace"
        message={
          confirmar
            ? `Le enviaremos a ${confirmar.nombre} un enlace nuevo para autorizar la consulta, por correo y, si tiene celular registrado, por WhatsApp. El enlace anterior dejará de servir. ${
                confirmar.reenvios_restantes === 1 ? 'Es el último reenvío que le queda en este estudio.' : `Le quedan ${confirmar.reenvios_restantes} reenvíos en este estudio.`
              } Si el correo o el celular de ${confirmar.nombre} cambiaron, corríjalos desde el estudio antes de reenviar.`
            : ''
        }
        confirmLabel="Reenviar enlace"
        isLoading={!!confirmar && l.reenviando === confirmar.expediente_id}
      />
    </div>
  )
}

/** §7.3: la etiqueta con su color, el monto si aplica y lo que falta debajo. */
function Resultado({ r }: { r: IFilaListaResultado['resultado'] }) {
  return (
    <div>
      <span className={cn('inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset', PASTILLA_TONO[r.tono])}>
        {r.etiqueta}
        {r.monto_cop !== null && ` ${pesos(r.monto_cop)}`}
      </span>
      {r.falta_cop !== null && r.falta_cop > 0 && <p className="mt-1 text-xs text-gray-600">Faltan {pesos(r.falta_cop)}</p>}
    </div>
  )
}

function QueHacer({ fila, puedeEditar }: { fila: IFilaListaResultado; puedeEditar: boolean }) {
  const { href, texto } = rutaQueHacer(fila, puedeEditar)
  return (
    <Link href={href} className="inline-flex min-h-10 items-center gap-1 whitespace-nowrap text-sm font-semibold text-primary-700 underline underline-offset-4 hover:text-primary-800">
      {texto}
      <IconArrowRight size={14} className="shrink-0" />
    </Link>
  )
}

const lugar = (f: IFilaListaResultado) => [f.inmueble?.ciudad, f.canon_cop ? `canon ${pesos(f.canon_cop)}` : null].filter(Boolean).join(' · ')

/** §7.2, en pantalla ancha. */
function TablaResultados({ filas, puedeEditar }: { filas: IFilaListaResultado[]; puedeEditar: boolean }) {
  return (
    // Desde lg; si aun así no cabe (el propietario tiene barra lateral), se desplaza en vez de cortarse.
    <div className="hidden overflow-x-auto lg:block">
    <table className="w-full text-left">
      <thead className="border-b border-gray-200 bg-gray-50/60 text-xs font-semibold uppercase tracking-wide text-gray-600">
        <tr>
          <th scope="col" className="px-4 py-3">Arrendatario</th>
          <th scope="col" className="px-4 py-3">Inmueble y canon</th>
          <th scope="col" className="px-4 py-3">Resultado</th>
          <th scope="col" className="px-4 py-3">Qué hacer</th>
          <th scope="col" className="px-4 py-3">Vence</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-gray-100">
        {filas.map((f) => (
          <tr key={f.expediente_id} className="align-middle">
            <td className="px-4 py-4">
              <Link href={`/expedientes/${f.expediente_id}`} className="text-sm font-semibold text-gray-900 hover:underline">
                {f.arrendatario.nombre}
              </Link>
              <p className="mt-0.5 text-xs text-gray-600">
                {f.numero && `${formatNumeroEstudio(f.numero)} · `}
                {quienVa(f.arrendatario)}
              </p>
            </td>
            <td className="px-4 py-4">
              <p className="text-sm text-gray-900">{f.inmueble?.direccion ?? 'Sin inmueble'}</p>
              {lugar(f) && <p className="mt-0.5 text-xs text-gray-600">{lugar(f)}</p>}
            </td>
            <td className="px-4 py-4">
              <Resultado r={f.resultado} />
            </td>
            <td className="px-4 py-4">
              <QueHacer fila={f} puedeEditar={puedeEditar} />
            </td>
            <td className="whitespace-nowrap px-4 py-4 text-sm tabular-nums text-gray-700">{fechaCorta(f.vence) ?? '—'}</td>
          </tr>
        ))}
      </tbody>
    </table>
    </div>
  )
}

/** §7.2 en el celular y la tableta: una tarjeta por estudio, con las mismas cinco cosas. */
function TarjetasResultados({ filas, puedeEditar }: { filas: IFilaListaResultado[]; puedeEditar: boolean }) {
  return (
    <ul className="divide-y divide-gray-100 lg:hidden">
      {filas.map((f) => {
        const vence = fechaCorta(f.vence)
        return (
          <li key={f.expediente_id} className="space-y-2 p-4">
            <div>
              <Link href={`/expedientes/${f.expediente_id}`} className="text-sm font-semibold text-gray-900 hover:underline">
                {f.arrendatario.nombre}
              </Link>
              <p className="mt-0.5 text-xs text-gray-600">
                {f.numero && `${formatNumeroEstudio(f.numero)} · `}
                {quienVa(f.arrendatario)}
              </p>
            </div>
            <Resultado r={f.resultado} />
            <div className="text-xs text-gray-600">
              <p className="text-sm text-gray-900">{f.inmueble?.direccion ?? 'Sin inmueble'}</p>
              {lugar(f) && <p className="mt-0.5">{lugar(f)}</p>}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-x-3">
              <QueHacer fila={f} puedeEditar={puedeEditar} />
              {vence && <span className="text-xs tabular-nums text-gray-600">Vence {vence}</span>}
            </div>
          </li>
        )
      })}
    </ul>
  )
}

/** Mientras se sabe qué lista va: sin el encabezado ni los filtros de ninguna de las dos. */
function EstudiosCargando() {
  return (
    <div role="status" className="space-y-5">
      <span className="sr-only">Cargando estudios…</span>
      <div className="space-y-2">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-4 w-64" />
      </div>
      <ListaSkeleton />
    </div>
  )
}

function ListaSkeleton() {
  return (
    <div aria-hidden="true" className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
      {Array.from({ length: 5 }).map((_, i) => (
        <div key={i} className="flex flex-col gap-2 border-b border-gray-100 p-4 last:border-b-0 lg:flex-row lg:items-center lg:gap-6 lg:px-5">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-4 w-48" />
          <Skeleton className="h-5 w-28 rounded-full" />
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-4 w-20" />
        </div>
      ))}
    </div>
  )
}
