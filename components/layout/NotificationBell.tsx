/**
 * NotificationBell — Campana con contador y panel de notificaciones.
 *
 * El panel muestra una fila por ASUNTO (el estudio, el contrato o el inmueble al que lleva el aviso), con el
 * aviso más reciente al frente y los demás resumidos: un estudio con cinco avisos ocupa una fila, no cinco.
 * Dos pestañas: «Sin leer» (lo pendiente, con el total real) y «Todas» (las últimas, leídas o no). Abrir una fila
 * marca como leídos todos los avisos de ese asunto; el punto de la derecha los marca sin salir de la pantalla.
 *
 * Los datos y el canal en vivo viven en useNotificationStore (useNotificationsRealtime se monta una vez en el
 * layout del panel); las acciones, en hooks/useNotificaciones. El historial completo está en /notificaciones.
 */

'use client'

import React, { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import {
  marcarLeidas,
  marcarTodasLeidas,
  refrescarNoLeidas,
  refrescarRecientes,
  useNotificaciones,
} from '@/hooks/useNotificaciones'
import { Tabs } from '@/components/ui/Tabs'
import { IconBell, IconCheckCircle } from '@/components/icons'
import { BotonMarcarLeida, NotificacionIcono, NotificacionesCargando } from '@/components/notificaciones/NotificacionPiezas'
import {
  agruparPorAsunto,
  conteoDeHilo,
  resumenDeOtros,
  textoContador,
  tiempoRelativo,
  type HiloNotificaciones,
} from '@/lib/notificaciones'
import { cn, sinReferenciasInternas } from '@/lib/utils'

type Pestana = 'sin-leer' | 'todas'

// Los ids de las pestañas llevan prefijo: en /notificaciones conviven con las de la página.
const ID_PESTANA: Record<Pestana, string> = { 'sin-leer': 'campana-sin-leer', todas: 'campana-todas' }
const pestanaDeId = (id: string): Pestana => (id === ID_PESTANA.todas ? 'todas' : 'sin-leer')

const fechaCompleta = (iso: string) =>
  new Date(iso).toLocaleString('es-CO', { day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit' })

function FilaHilo({ hilo, ahora, filaSeVa, onAbrir }: {
  hilo: HiloNotificaciones
  ahora: Date
  filaSeVa: boolean
  onAbrir: (hilo: HiloNotificaciones) => void
}) {
  const n = hilo.cabeza
  const sinLeer = hilo.idsSinLeer.length > 0
  const conteo = conteoDeHilo(hilo)
  const tambien = resumenDeOtros(hilo)
  const clasesEnlace = cn(
    'flex min-w-0 flex-1 gap-3 py-3 pl-4 pr-1 text-left',
    // El anillo de foco global (globals.css) por dentro: por fuera lo corta el borde de la lista.
    'focus-visible:-outline-offset-2!',
  )

  const contenido = (
    <>
      <NotificacionIcono tipo={n.tipo} className="mt-0.5" />
      <span className="block min-w-0 flex-1">
        <span className={cn('block text-sm leading-snug line-clamp-3', sinLeer ? 'font-semibold text-gray-900' : 'text-gray-700')}>
          {n.titulo}
        </span>
        <span className={cn('mt-0.5 block text-[13px] leading-snug line-clamp-2', hilo.prioritaria ? 'text-red-950/80' : 'text-gray-600')}>
          {sinReferenciasInternas(n.mensaje)}
        </span>
        {tambien && (
          <span className={cn('mt-1 block truncate text-xs', hilo.prioritaria ? 'text-red-900/80' : 'text-gray-500')}>
            También: {tambien}
          </span>
        )}
        <span className={cn('mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs', hilo.prioritaria ? 'text-red-900/80' : 'text-gray-500')}>
          <time dateTime={n.created_at} title={fechaCompleta(n.created_at)}>
            {tiempoRelativo(n.created_at, ahora)}
          </time>
          {conteo && (
            <span className="rounded-full bg-gray-100 px-2 py-0.5 font-medium text-gray-700">{conteo}</span>
          )}
          {hilo.prioritaria && (
            <span className="rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
              Prioritaria
            </span>
          )}
        </span>
      </span>
    </>
  )

  return (
    <li
      className={cn(
        'flex items-start transition-colors',
        hilo.prioritaria ? 'bg-red-50/70 hover:bg-red-50' : 'hover:bg-gray-50',
      )}
    >
      {n.link ? (
        <Link href={n.link} onClick={() => onAbrir(hilo)} className={clasesEnlace}>
          {contenido}
        </Link>
      ) : (
        <button type="button" onClick={() => onAbrir(hilo)} className={clasesEnlace}>
          {contenido}
        </button>
      )}
      {sinLeer ? (
        <BotonMarcarLeida
          className="mr-1 mt-2"
          filaSeVa={filaSeVa}
          etiqueta={
            hilo.idsSinLeer.length > 1
              ? `Marcar como leídos los ${hilo.idsSinLeer.length} avisos de: ${n.titulo}`
              : `Marcar como leída: ${n.titulo}`
          }
          onClick={() => marcarLeidas(hilo.idsSinLeer)}
        />
      ) : (
        <span aria-hidden className="mr-1 w-10 shrink-0" />
      )}
    </li>
  )
}

function Aviso({ titulo, detalle, icono, children }: { titulo: string; detalle?: string; icono?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-10 text-center">
      {icono}
      <p className="text-sm font-medium text-gray-900">{titulo}</p>
      {detalle && <p className="mt-1 text-[13px] text-gray-600">{detalle}</p>}
      {children}
    </div>
  )
}

export function NotificationBell() {
  const { sinLeer, recientes, unreadCount, isLoading, error, ultimaEntrante } = useNotificaciones()

  const [open, setOpen] = useState(false)
  const [pestana, setPestana] = useState<Pestana>('sin-leer')
  // «Ahora» se fija al abrir: los «hace 5 min» no cambian mientras se lee el panel.
  const [ahora, setAhora] = useState(() => new Date())
  const [falloRecientes, setFalloRecientes] = useState(false)
  const [reintentando, setReintentando] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const botonRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)

  const hilosSinLeer = useMemo(() => agruparPorAsunto(sinLeer), [sinLeer])
  const hilosTodas = useMemo(() => agruparPorAsunto(recientes ?? []), [recientes])

  const cargarRecientes = () => {
    setFalloRecientes(false)
    return refrescarRecientes().catch(() => setFalloRecientes(true))
  }

  const mostrar = (cual: Pestana) => {
    setPestana(cual)
    // «Todas» se pide al verla (y se refresca cada vez): quien solo mira lo pendiente no la paga.
    if (cual === 'todas') cargarRecientes()
  }

  const alternar = () => {
    if (open) {
      setOpen(false)
      return
    }
    setAhora(new Date())
    // Sin nada pendiente, abrir en «Sin leer» sería abrir en un panel vacío.
    mostrar(unreadCount > 0 ? 'sin-leer' : 'todas')
    setOpen(true)
  }

  const reintentar = async () => {
    setReintentando(true)
    try {
      if (pestana === 'todas') await cargarRecientes()
      else await refrescarNoLeidas()
    } catch {
      // Sigue el aviso de error; el sondeo periódico vuelve a intentarlo.
    } finally {
      setReintentando(false)
    }
  }

  const abrirHilo = (hilo: HiloNotificaciones) => {
    setOpen(false)
    // Al abrir el asunto la persona ve todo lo que pasó en él: se leen todos sus avisos, no solo el de arriba.
    marcarLeidas(hilo.idsSinLeer)
  }

  // Al abrir, el foco entra al panel (el teclado y el lector de pantalla siguen ahí).
  useEffect(() => {
    if (open) panelRef.current?.focus()
  }, [open])

  // Clic fuera cierra; Escape cierra y devuelve el foco a la campana.
  useEffect(() => {
    if (!open) return
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setOpen(false)
      botonRef.current?.focus()
    }
    document.addEventListener('mousedown', onDocClick)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDocClick)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const hilos = pestana === 'sin-leer' ? hilosSinLeer : hilosTodas
  const cargando = pestana === 'sin-leer' ? isLoading && sinLeer.length === 0 : recientes === null && !falloRecientes
  const fallo = pestana === 'sin-leer' ? error && sinLeer.length === 0 : falloRecientes && recientes === null
  // La campana trae las más recientes; si hay más pendientes que esas, se dice.
  const ocultas = pestana === 'sin-leer' ? unreadCount - sinLeer.length : 0

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={botonRef}
        type="button"
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={alternar}
        className={cn(
          'relative rounded-lg p-2 transition-colors hover:bg-gray-100',
          open && 'bg-gray-100',
        )}
        aria-label={`Notificaciones${unreadCount > 0 ? ` (${unreadCount} sin leer)` : ''}`}
      >
        {/* La clave cambia con cada aviso que llega en vivo: el ícono se vuelve a montar y repite su gesto. */}
        <span key={ultimaEntrante?.id ?? 'quieta'} className={cn('block', ultimaEntrante && 'campana-llega')}>
          <IconBell size={20} className="text-gray-700" />
        </span>
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-red-600 px-1 text-[11px] font-semibold leading-none tabular-nums text-white ring-2 ring-white">
            {textoContador(unreadCount)}
          </span>
        )}
      </button>
      <span className="sr-only" aria-live="polite">
        {ultimaEntrante ? `Nueva notificación: ${ultimaEntrante.titulo}` : ''}
      </span>

      {open && (
        <div
          ref={panelRef}
          role="dialog"
          aria-label="Notificaciones"
          tabIndex={-1}
          className={cn(
            // En celular se ubica respecto a la ventana, bajo el header (h-16): anclado a la
            // campana, con avatar y botones a su derecha, se salía por la izquierda.
            'fixed inset-x-3 top-16 sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-[26rem]',
            'z-50 flex max-h-[min(36rem,calc(100dvh-5rem))] flex-col overflow-hidden',
            'rounded-xl border border-gray-200 bg-white shadow-lg outline-none!',
          )}
        >
          <div className="flex items-center justify-between gap-3 px-4 pt-3">
            <h2 className="text-sm font-semibold text-gray-900">Notificaciones</h2>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => marcarTodasLeidas()}
                className="-my-2 -mr-2 min-h-10 rounded-md px-2 text-xs font-medium text-primary-700 hover:bg-primary-50 hover:text-primary-800"
              >
                Marcar todas como leídas
              </button>
            )}
          </div>

          <Tabs
            className="px-4"
            tabs={[
              { id: ID_PESTANA['sin-leer'], label: 'Sin leer', count: unreadCount > 0 ? unreadCount : undefined },
              { id: ID_PESTANA.todas, label: 'Todas' },
            ]}
            activeTab={ID_PESTANA[pestana]}
            onChange={(id) => mostrar(pestanaDeId(id))}
          />

          <div
            role="tabpanel"
            id={`panel-${ID_PESTANA[pestana]}`}
            aria-labelledby={`tab-${ID_PESTANA[pestana]}`}
            className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
          >
            {cargando ? (
              <NotificacionesCargando />
            ) : fallo ? (
              <div role="alert">
                <Aviso titulo="No pudimos cargar sus notificaciones" detalle="Esto no significa que no tenga avisos.">
                  <button
                    type="button"
                    onClick={reintentar}
                    disabled={reintentando}
                    className="mt-4 inline-flex items-center rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-60"
                  >
                    {reintentando ? 'Reintentando…' : 'Reintentar'}
                  </button>
                </Aviso>
              </div>
            ) : hilos.length === 0 ? (
              ocultas > 0 ? (
                // Se leyeron las cargadas y quedan más en el servidor (hooks/useNotificaciones ya pidió otra tanda).
                <Aviso titulo={`Tiene ${ocultas} sin leer en el historial`}>
                  <Link
                    href="/notificaciones?filtro=sin-leer"
                    onClick={() => setOpen(false)}
                    className="mt-4 inline-flex min-h-10 items-center rounded-lg border border-gray-300 px-3 text-sm font-medium text-gray-700 hover:bg-gray-50"
                  >
                    Verlas
                  </Link>
                </Aviso>
              ) : pestana === 'sin-leer' ? (
                <Aviso
                  icono={<IconCheckCircle size={28} className="mb-3 text-primary-600" />}
                  titulo="Está al día"
                  detalle="No tiene notificaciones sin leer."
                />
              ) : (
                <Aviso titulo="Sin notificaciones" detalle="Le avisaremos aquí cuando haya novedades." />
              )
            ) : (
              <>
                <ul className="divide-y divide-gray-100">
                  {hilos.map((hilo) => (
                    <FilaHilo key={hilo.clave} hilo={hilo} ahora={ahora} filaSeVa={pestana === 'sin-leer'} onAbrir={abrirHilo} />
                  ))}
                </ul>
                {ocultas > 0 && (
                  <p className="border-t border-gray-100 px-4 py-3 text-xs text-gray-600">
                    Aquí están las más recientes.{' '}
                    <Link
                      href="/notificaciones?filtro=sin-leer"
                      onClick={() => setOpen(false)}
                      className="font-medium text-primary-700 underline underline-offset-2 hover:text-primary-800"
                    >
                      {ocultas === 1 ? 'Ver la otra sin leer' : `Ver las otras ${ocultas} sin leer`}
                    </Link>
                  </p>
                )}
              </>
            )}
          </div>

          <div className="border-t border-gray-100 p-1.5">
            <Link
              href="/notificaciones"
              onClick={() => setOpen(false)}
              className="block rounded-lg px-3 py-2 text-center text-[13px] font-medium text-gray-700 hover:bg-gray-50 hover:text-gray-900 focus-visible:-outline-offset-2!"
            >
              Ver todo el historial
            </Link>
          </div>
        </div>
      )}
    </div>
  )
}
