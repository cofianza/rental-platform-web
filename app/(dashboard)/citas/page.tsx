/**
 * Panel /citas — tablero de visitas para propietario/inmobiliaria (columnas con mucho ancho, secciones apiladas sin él).
 * Mismo backend endpoint sirve a admin/operador sin discriminación.
 * Solicitante NO accede: queda filtrado desde NAV_ITEMS.requiredRoles en Sidebar.
 */

'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { PageHeader, EmptyState } from '@/components/ui'
import { IconCalendar, IconRefresh, IconX } from '@/components/icons'
import { Skeleton } from '@/components/ui/Skeleton'
import { usePermissions } from '@/hooks/usePermissions'
import { useAuthStore } from '@/stores/auth.store'
import { useMisCitas } from '@/hooks/useMisCitas'
import { CitaCard } from '@/components/citas/CitaCard'
import { inmuebleService } from '@/services/inmuebleService'
import { pagoEstudioService } from '@/services/pagoEstudioService'
import type { EstadoCita } from '@/types/cita'

/**
 * Columnas del tablero. 'sin_estudio' es virtual (no es un EstadoCita real):
 * agrupa citas realizadas cuyo expediente quedo con estudio_rechazado=true
 * tras la decision del propietario de no proceder.
 */
type ColumnaKey = EstadoCita | 'sin_estudio'
const COLUMNAS: ColumnaKey[] = ['solicitada', 'confirmada', 'realizada', 'sin_estudio', 'cancelada', 'no_asistio']

const COLUMNA_LABELS: Record<ColumnaKey, { label: string; color: string; bgColor: string }> = {
  solicitada: { label: 'Solicitada', color: 'text-blue-700', bgColor: 'bg-blue-50 border-blue-200' },
  confirmada: { label: 'Confirmada', color: 'text-amber-700', bgColor: 'bg-amber-50 border-amber-200' },
  realizada: { label: 'Realizada', color: 'text-green-700', bgColor: 'bg-green-50 border-green-200' },
  sin_estudio: { label: 'Sin evaluación', color: 'text-gray-700', bgColor: 'bg-gray-100 border-gray-200' },
  cancelada: { label: 'Cancelada', color: 'text-red-700', bgColor: 'bg-red-50 border-red-200' },
  no_asistio: { label: 'No asistió', color: 'text-gray-700', bgColor: 'bg-gray-50 border-gray-200' },
}
const ALLOWED_ROLES = ['administrador', 'operador_analista', 'propietario', 'inmobiliaria', 'gerencia_consulta'] as const

interface InmuebleOption {
  id: string
  codigo: string
  direccion: string
}

export default function CitasPage() {
  const router = useRouter()
  const { hasRole } = usePermissions()
  const isInitialized = useAuthStore((s) => s.isInitialized)
  const { citas, meta, filters, isLoading, error, refetch, setFilters, resetFilters } = useMisCitas()
  const [inmuebles, setInmuebles] = useState<InmuebleOption[]>([])
  // Estado del pago del estudio por expediente. Solo se consulta para citas
  // realizadas con estudio_habilitado — ahí es donde la card muestra la pill.
  // null = cargando, undefined = no aplica.
  const [pagoEstudioByExp, setPagoEstudioByExp] = useState<Record<string, string | null>>({})
  // Estudios cuyo pago ya se pidió: cada confirmar/cancelar refresca la lista y
  // antes volvía a pedir el pago de TODAS las realizadas (hasta 50 peticiones
  // por clic). «Actualizar» lo vacía para traer el estado al día.
  const pagoPedidoRef = useRef<Set<string>>(new Set())

  // Llega desde el widget con #cita-<id>: el navegador no puede saltar solo
  // porque las tarjetas se pintan despues del fetch.
  useEffect(() => {
    if (isLoading || citas.length === 0) return
    const id = window.location.hash.slice(1)
    if (!id.startsWith('cita-')) return
    const t = setTimeout(() => {
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }, 150)
    return () => clearTimeout(t)
  }, [isLoading, citas.length])

  // Guard de rol: redirige a 403 si no tiene acceso.
  useEffect(() => {
    if (isInitialized && !hasRole([...ALLOWED_ROLES])) {
      router.replace('/dashboard/403')
    }
  }, [isInitialized, hasRole, router])

  // Cargar inmuebles para el dropdown de filtro.
  useEffect(() => {
    if (!isInitialized) return
    if (!hasRole(['propietario', 'inmobiliaria', 'administrador', 'operador_analista'])) return
    inmuebleService
      .getInmuebles({ limit: 100 })
      .then((res) => {
        setInmuebles(
          res.data.map((i) => ({ id: i.id, codigo: i.codigo, direccion: i.direccion })),
        )
      })
      .catch(() => {
        // Fallar silencioso — el filtro es opcional.
      })
  }, [isInitialized, hasRole])

  // Cuando cargan las citas, fetcheamos en paralelo el estado del pago de
  // estudio para expedientes cuyas citas ya están realizadas Y con estudio
  // habilitado. N requests pero limitado al subset relevante.
  useEffect(() => {
    const expedienteIds = Array.from(
      new Set(
        citas
          .filter(
            (c) =>
              c.estado === 'realizada' &&
              c.expediente?.id &&
              c.expediente?.estudio_habilitado === true,
          )
          .map((c) => c.expediente!.id),
      ),
    ).filter((id) => !pagoPedidoRef.current.has(id))
    if (expedienteIds.length === 0) return
    for (const id of expedienteIds) pagoPedidoRef.current.add(id)

    // Marcar como cargando los que aún no tenemos.
    setPagoEstudioByExp((prev) => {
      const next = { ...prev }
      for (const id of expedienteIds) {
        if (!(id in next)) next[id] = null
      }
      return next
    })

    Promise.all(
      expedienteIds.map(async (id) => {
        try {
          const res = await pagoEstudioService.getEstado(id)
          return [id, res.estado] as const
        } catch {
          return [id, 'sin_definir'] as const
        }
      }),
    ).then((entries) => {
      setPagoEstudioByExp((prev) => {
        const next = { ...prev }
        for (const [id, estado] of entries) next[id] = estado
        return next
      })
    })
  }, [citas])

  // Agrupar citas por columna (los filtros de fecha/inmueble se aplican server-side).
  // 'sin_estudio' es virtual: realizadas con expediente.estudio_rechazado=true
  // se separan en su propia columna para que el propietario las distinga de las
  // pendientes de habilitar.
  const citasPorEstado = useMemo(() => {
    const grupos: Record<ColumnaKey, typeof citas> = {
      solicitada: [],
      confirmada: [],
      realizada: [],
      sin_estudio: [],
      cancelada: [],
      no_asistio: [],
    }
    for (const c of citas) {
      if (c.estado === 'realizada' && c.expediente?.estudio_rechazado) {
        grupos.sin_estudio.push(c)
      } else {
        grupos[c.estado].push(c)
      }
    }
    return grupos
  }, [citas])

  const totalCitas = citas.length
  const estadosVacios = COLUMNAS.filter((e) => citasPorEstado[e].length === 0)
  const hasActiveFilters = Boolean(
    filters.estado || filters.fecha_desde || filters.fecha_hasta || filters.inmueble_id,
  )

  if (!isInitialized) {
    return (
      <div className="@container space-y-6">
        <PageHeader title="Visitas" subtitle="Gestione las visitas a sus inmuebles" />
        <Skeleton className="h-20 w-full rounded-lg" />
        <TableroSkeleton />
      </div>
    )
  }

  const actualizar = () => {
    pagoPedidoRef.current.clear()
    refetch()
  }

  return (
    // @container: los filtros y el tablero se acomodan al ancho que le queda a la vista (con el menú lateral abierto o
    // con zoom), no al de la ventana.
    <div className="@container space-y-6">
      <PageHeader
        title="Visitas"
        subtitle="Gestione las visitas a sus inmuebles"
        // Antes era un ícono suelto al final de los filtros (en el celular, solo en su propia fila).
        actions={
          <button
            type="button"
            onClick={actualizar}
            disabled={isLoading}
            className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-60"
          >
            <IconRefresh size={16} className={isLoading ? 'animate-spin' : undefined} />
            Actualizar
          </button>
        }
      />

      {/* Filtros: angosta, el inmueble a todo el ancho y las fechas juntas; con ancho, en una fila. */}
      <div className="bg-white rounded-xl border border-gray-200 p-4">
        <div className="grid grid-cols-2 items-end gap-3 @3xl:flex @3xl:flex-wrap">
          <div className="col-span-2 min-w-0 @3xl:min-w-[16rem] @3xl:flex-1">
            <label htmlFor="citas-inmueble" className="block text-xs font-medium text-gray-700 mb-1">Inmueble</label>
            <select id="citas-inmueble"
              value={filters.inmueble_id || ''}
              onChange={(e) => setFilters({ inmueble_id: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
            >
              <option value="">Todos los inmuebles</option>
              {inmuebles.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.codigo} — {i.direccion}
                </option>
              ))}
            </select>
          </div>
          <div className="min-w-0 @3xl:w-44">
            <label htmlFor="citas-desde" className="block text-xs font-medium text-gray-700 mb-1">Desde</label>
            <input id="citas-desde"
              type="date"
              value={filters.fecha_desde || ''}
              onChange={(e) => setFilters({ fecha_desde: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
            />
          </div>
          <div className="min-w-0 @3xl:w-44">
            <label htmlFor="citas-hasta" className="block text-xs font-medium text-gray-700 mb-1">Hasta</label>
            <input id="citas-hasta"
              type="date"
              value={filters.fecha_hasta || ''}
              onChange={(e) => setFilters({ fecha_hasta: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
            />
          </div>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="col-span-2 inline-flex min-h-10 items-center justify-self-start gap-1.5 rounded-lg px-3 text-sm font-medium text-gray-600 hover:bg-gray-100"
            >
              <IconX size={14} />
              Limpiar filtros
            </button>
          )}
        </div>
      </div>

      {/* Error (con reintento). Un fallo NO es "aún no tienes citas": antes
          salían los dos a la vez y el vacío invitaba a ir a los inmuebles. */}
      {error && !isLoading && (
        <div className="flex flex-wrap items-center justify-between gap-3 bg-red-50 border border-red-200 rounded-lg p-4">
          <p className="text-sm text-red-800">No pudimos cargar las citas. {error}</p>
          <button
            type="button"
            onClick={() => refetch()}
            className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-red-300 bg-white px-4 py-2 text-sm font-semibold text-red-700 hover:bg-red-100"
          >
            <IconRefresh size={16} /> Reintentar
          </button>
        </div>
      )}

      {/* Primera carga (o sin citas en pantalla): esqueleto del tablero. Con
          citas visibles, la recarga las deja y solo las atenúa. */}
      {isLoading && totalCitas === 0 && <TableroSkeleton />}

      {/* Empty state global */}
      {!isLoading && !error && totalCitas === 0 && (
        <EmptyState
          icon={IconCalendar}
          title={hasActiveFilters ? 'Sin resultados' : 'Aún no tiene citas'}
          description={
            hasActiveFilters
              ? 'Ajuste los filtros para ver otras citas.'
              : 'Cuando un prospecto pida una visita a uno de sus inmuebles, aparecerá aquí.'
          }
          action={
            !hasActiveFilters
              ? {
                  label: 'Ver mis inmuebles',
                  onClick: () => router.push('/inmuebles'),
                }
              : undefined
          }
        />
      )}

      {/* La lista trae las citas más recientes; pasado el límite, las viejas
          desaparecían del tablero sin aviso. */}
      {!isLoading && meta && meta.total > totalCitas && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-800">
          Mostrando las {totalCitas} citas más recientes de {meta.total}. Use los filtros de fecha o de
          inmueble para ver las anteriores.
        </p>
      )}

      {/* Tablero sin scroll lateral. Con mucho ancho de vista (100rem), las seis columnas de siempre, repartidas en
          el ancho. Más angosto, una sección por estado, en orden, con sus visitas de a una, dos o tres por fila; los
          estados sin visitas van juntos en una línea al final. Antes eran seis columnas fijas de 288 px que obligaban
          a correr el tablero de lado (en el celular se veía una columna y media). Cada tarjeta se pinta una sola vez:
          el enlace #cita-<id> del widget sigue funcionando. */}
      {totalCitas > 0 && (
        <div
          className={`transition-opacity ${isLoading ? 'pointer-events-none opacity-60' : ''}`}
          aria-busy={isLoading}
        >
          <div className="grid grid-cols-1 gap-6 @[100rem]:grid-cols-6 @[100rem]:gap-4">
            {COLUMNAS.map((estado) => {
              const items = citasPorEstado[estado]
              const config = COLUMNA_LABELS[estado]
              return (
                <section
                  key={estado}
                  // Sin visitas: en el tablero ancho, su columna vacía; más angosto, solo en la línea del final.
                  className={`min-w-0 ${items.length === 0 ? 'hidden @[100rem]:block' : ''}`}
                >
                  {/* Sin sticky: la barra superior de la página lo tapaba. El conteo va en el encabezado (lo lee el
                      lector de pantalla) y junto al nombre; en las columnas, al otro extremo como antes. */}
                  <div className={`mb-3 rounded-lg border px-3 py-2 ${config.bgColor}`}>
                    <h2 className={`flex items-center gap-2 text-sm font-semibold @[100rem]:justify-between ${config.color}`}>
                      {config.label}
                      <span className={`text-xs font-medium px-2 py-0.5 rounded-full bg-white border border-current/25 ${config.color}`}>
                        {items.length}
                        <span className="sr-only"> {items.length === 1 ? 'cita' : 'citas'}</span>
                      </span>
                    </h2>
                  </div>
                  {items.length === 0 ? (
                    <p className="text-xs text-gray-500 text-center py-6 italic">
                      Sin citas en este estado
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 items-start gap-3 @xl:grid-cols-2 @4xl:grid-cols-3 @[100rem]:grid-cols-1 @[100rem]:gap-2">
                      {items.map((c) => {
                        const expId = c.expediente?.id
                        const mostrarPago =
                          c.estado === 'realizada' && c.expediente?.estudio_habilitado === true
                        const pagoEstudioEstado =
                          mostrarPago && expId ? pagoEstudioByExp[expId] ?? null : undefined
                        return (
                          <CitaCard
                            key={c.id}
                            cita={c}
                            onAction={refetch}
                            pagoEstudioEstado={pagoEstudioEstado}
                          />
                        )
                      })}
                    </div>
                  )}
                </section>
              )
            })}
          </div>
          {estadosVacios.length > 0 && (
            <p className="mt-6 rounded-lg border border-dashed border-gray-200 px-4 py-3 text-sm text-gray-500 @[100rem]:hidden">
              {/* Con el aviso de «las N más recientes», puede haber citas anteriores en esos estados. */}
              {meta && meta.total > totalCitas ? 'Sin citas recientes en: ' : 'Estados sin citas: '}
              {estadosVacios.map((e) => COLUMNA_LABELS[e].label).join(' · ')}
            </p>
          )}
        </div>
      )}
    </div>
  )
}

/** Esqueleto del tablero, con la misma forma: secciones apiladas (de a una, dos o tres tarjetas) o, con mucho ancho, las seis columnas. */
function TableroSkeleton() {
  return (
    <div role="status" aria-live="polite" className="grid grid-cols-1 gap-6 @[100rem]:grid-cols-6 @[100rem]:gap-4">
      <span className="sr-only">Cargando citas…</span>
      {[0, 1, 2, 3, 4, 5].map((col) => (
        <div key={col} className={col > 1 ? 'hidden @[100rem]:block' : undefined}>
          <Skeleton className="mb-3 h-9 w-full rounded-lg" />
          <div className="grid grid-cols-1 items-start gap-3 @xl:grid-cols-2 @4xl:grid-cols-3 @[100rem]:grid-cols-1 @[100rem]:gap-2">
            {[0, 1].map((card) => (
              <div key={card} className="space-y-2 rounded-xl border border-gray-200 bg-white p-4">
                <Skeleton className="h-3 w-1/3" />
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-3 w-1/4" />
                <div className="space-y-1.5 pt-2">
                  <Skeleton className="h-4 w-1/2" />
                  <Skeleton className="h-3 w-2/3" />
                  <Skeleton className="h-3 w-1/2" />
                </div>
                <div className="border-t border-gray-100 pt-3">
                  <Skeleton className="h-10 w-full rounded" />
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}
