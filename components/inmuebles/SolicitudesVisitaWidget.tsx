/**
 * Widget "Solicitudes de visita recibidas" para la pantalla Propiedades y
 * Vitrina (mockup 13_v2). Tabla con las visitas recibidas (citas en estado
 * solicitada/confirmada): solicitante, celular, propiedad, comentario, fecha,
 * estado y acción («Confirmar visita» para las pendientes, «Ver visita» para el
 * resto) — cada una enlaza a su tarjeta en /citas, donde están Confirmar y
 * Proponer otro horario. Reutiliza citaService.listMisCitas.
 *
 * Si no hay solicitudes activas, no renderiza nada (no ensucia la pantalla).
 *
 * Sin scroll lateral: se adapta al ancho que le queda. Tabla desde 56rem (el
 * celular y el comentario van con el solicitante; la fecha bajo el estado),
 * tarjetas debajo.
 */

'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { IconArrowRight, IconPhone, IconRefresh } from '@/components/icons'
import { Skeleton } from '@/components/ui/Skeleton'
import { formatDate, formatDateTime } from '@/lib/constants'
import { citaService } from '@/services/citaService'
import { usePuedeEditar } from '@/hooks/usePuedeEditar'
import { ESTADO_CITA_CONFIG, type ICita } from '@/types/cita'

// Estados "recibidos" y aún relevantes que mostramos en la tabla.
const ESTADOS_VISIBLES = new Set(['solicitada', 'confirmada'])

function formatFecha(iso: string | null): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  const hoy = new Date()
  const ayer = new Date(hoy.getTime() - 86_400_000)
  // El día también en hora de Colombia, como la hora: fuera del país no coincide con el del navegador.
  const mismoDia = (a: Date, b: Date) => formatDate(a) === formatDate(b)
  const hora = d.toLocaleTimeString('es-CO', { timeZone: 'America/Bogota', hour: 'numeric', minute: '2-digit' })
  if (mismoDia(d, hoy)) return `Hoy, ${hora}`
  if (mismoDia(d, ayer)) return `Ayer, ${hora}`
  return formatDateTime(d)
}

export function SolicitudesVisitaWidget() {
  const [citas, setCitas] = useState<ICita[]>([])
  const [loading, setLoading] = useState(true)
  // Si falla la carga se dice: antes el widget desaparecía en silencio.
  const [error, setError] = useState(false)
  const [intento, setIntento] = useState(0)
  const puedeEditar = usePuedeEditar()

  useEffect(() => {
    // Se piden solo las activas: con las 20 más recientes de cualquier estado,
    // una solicitud pendiente vieja quedaba por fuera si detrás había 20
    // visitas ya realizadas o canceladas.
    Promise.all(
      (['solicitada', 'confirmada'] as const).map((estado) =>
        citaService.listMisCitas({ estado, limit: 100, page: 1 }),
      ),
    )
      .then((rs) => {
        setError(false)
        setCitas(
          rs
            .flatMap((r) => r.data)
            .filter((c) => ESTADOS_VISIBLES.has(c.estado))
            .sort((a, b) => b.created_at.localeCompare(a.created_at)),
        )
      })
      .catch(() => {
        setCitas([])
        setError(true)
      })
      .finally(() => setLoading(false))
  }, [intento])

  if (loading) {
    return (
      <div role="status" aria-live="polite" className="bg-white border border-gray-200 rounded-xl p-4 space-y-2">
        <span className="sr-only">Cargando solicitudes de visita…</span>
        <Skeleton className="h-4 w-1/2 max-w-xs" />
        <Skeleton className="h-3 w-3/4 max-w-md" />
      </div>
    )
  }

  if (error) {
    return (
      <div className="bg-white border border-gray-200 rounded-xl p-4 flex flex-wrap items-center gap-2 text-sm text-gray-600" role="alert">
        No pudimos cargar las solicitudes de visita.
        <button
          type="button"
          onClick={() => {
            setLoading(true)
            setIntento((n) => n + 1)
          }}
          className="inline-flex min-h-10 items-center gap-1 font-semibold text-primary-700 hover:text-primary-900"
        >
          <IconRefresh size={14} />
          Reintentar
        </button>
      </div>
    )
  }

  if (citas.length === 0) return null

  const filas = citas.map((c) => {
    const sol = c.expediente?.solicitante
    const inm = c.expediente?.inmueble
    return {
      c,
      sol,
      inm,
      nombre: sol ? `${sol.nombre} ${sol.apellido}`.trim() : 'Sin solicitante',
      cfg: ESTADO_CITA_CONFIG[c.estado],
      accion: c.estado === 'solicitada' && puedeEditar ? 'Confirmar visita' : 'Ver visita',
    }
  })

  return (
    <div className="@container overflow-hidden rounded-lg border border-coral-200 bg-white">
      {/* Header */}
      <div className="px-4 py-3 bg-coral-50 border-b border-coral-200 flex items-center justify-between gap-2 @xl:px-5">
        <div className="flex min-w-0 items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-coral-500 shrink-0" />
          <h2 className="text-sm font-semibold text-coral-900">Solicitudes de visita recibidas</h2>
          <span className="inline-flex items-center justify-center min-w-[1.5rem] h-6 px-2 rounded-full bg-coral-600 text-ink-900 text-xs font-bold">
            {citas.length}
            <span className="sr-only"> {citas.length === 1 ? 'solicitud' : 'solicitudes'}</span>
          </span>
        </div>
        <span className="hidden @2xl:inline-flex items-center gap-1.5 text-xs text-gray-500 whitespace-nowrap">
          <IconPhone size={13} className="shrink-0" />
          Cada solicitud genera un WhatsApp al asesor
        </span>
      </div>

      {/* Tabla: solo con ancho suficiente para que no haya que correrla de lado. */}
      <div className="hidden @4xl:block">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-gray-50 border-b border-gray-200 text-left text-xs font-semibold uppercase tracking-wide text-gray-600">
              {/* w-full + max-w-0: el solicitante toma el ancho que sobra y el comentario se corta con «…». */}
              <th className="w-full max-w-0 px-4 py-2.5">Solicitante</th>
              <th className="px-4 py-2.5">Propiedad</th>
              <th className="px-4 py-2.5 whitespace-nowrap">Estado y fecha</th>
              <th className="px-4 py-2.5">
                <span className="sr-only">Acción</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {filas.map(({ c, sol, inm, nombre, cfg, accion }) => (
              <tr key={c.id} className="hover:bg-gray-50">
                <td className="w-full max-w-0 px-4 py-3">
                  <p className="truncate font-semibold text-gray-900" title={nombre}>{nombre}</p>
                  {sol?.telefono && (
                    <a
                      href={`tel:${sol.telefono}`}
                      className="inline-flex items-center gap-1 text-gray-600 hover:text-primary-600"
                    >
                      <IconPhone size={13} /> {sol.telefono}
                    </a>
                  )}
                  {c.notas_solicitante && (
                    <p className="truncate text-xs italic text-gray-500" title={c.notas_solicitante}>
                      «{c.notas_solicitante}»
                    </p>
                  )}
                </td>
                <td className="px-4 py-3">
                  <p className="max-w-[14rem] truncate text-gray-900" title={inm?.direccion ?? undefined}>
                    {inm?.direccion ?? '—'}
                  </p>
                  {inm?.ciudad && <p className="text-xs text-gray-500">{inm.ciudad}</p>}
                </td>
                <td className="px-4 py-3 whitespace-nowrap">
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-xs font-semibold ${cfg.bgColor} ${cfg.color}`}
                  >
                    {cfg.label}
                  </span>
                  <p className="mt-1 text-xs text-gray-500">{formatFecha(c.fecha_propuesta)}</p>
                </td>
                <td className="px-4 py-3 text-right whitespace-nowrap">
                  <Link
                    href={`/citas#cita-${c.id}`}
                    className="inline-flex min-h-10 items-center gap-1 text-xs font-semibold text-primary-700 hover:text-primary-900"
                  >
                    {accion}
                    <IconArrowRight size={13} />
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Tarjetas: pantallas angostas, zoom alto o celular. */}
      {/* De a dos: líneas entre tarjetas (sin hueco gris si queda una sola en la última fila). */}
      <ul className="grid grid-cols-1 @2xl:grid-cols-2 @4xl:hidden">
        {filas.map(({ c, sol, inm, nombre, cfg, accion }) => (
          <li
            key={c.id}
            className="flex min-w-0 flex-col gap-1.5 border-t border-gray-100 p-4 first:border-t-0 @2xl:odd:border-r @2xl:[&:nth-child(2)]:border-t-0"
          >
            <div className="flex items-start justify-between gap-2">
              <p className="min-w-0 truncate font-semibold text-gray-900" title={nombre}>{nombre}</p>
              <span
                className={`inline-flex shrink-0 items-center px-2 py-0.5 rounded-md border text-xs font-semibold ${cfg.bgColor} ${cfg.color}`}
              >
                {cfg.label}
              </span>
            </div>
            <p className="truncate text-sm text-gray-700" title={inm?.direccion ?? undefined}>
              {inm?.direccion ?? '—'}
              {inm?.ciudad && <span className="text-gray-500"> · {inm.ciudad}</span>}
            </p>
            {c.notas_solicitante && (
              <p className="line-clamp-2 text-xs italic text-gray-500">«{c.notas_solicitante}»</p>
            )}
            <p className="text-xs text-gray-500">{formatFecha(c.fecha_propuesta)}</p>
            <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-1">
              {sol?.telefono ? (
                <a
                  href={`tel:${sol.telefono}`}
                  className="inline-flex min-h-10 items-center gap-1 text-sm text-gray-600 hover:text-primary-600"
                >
                  <IconPhone size={14} /> {sol.telefono}
                </a>
              ) : (
                <span />
              )}
              <Link
                href={`/citas#cita-${c.id}`}
                className="inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-primary-700 hover:text-primary-900"
              >
                {accion}
                <IconArrowRight size={14} />
              </Link>
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}
