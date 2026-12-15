/**
 * Pagina de notificaciones — historial completo paginado.
 *
 * El campanario del header muestra solo las mas recientes; aqui el usuario
 * puede revisar todo lo que paso: la lista carga de 50 en 50 con "Cargar mas"
 * hasta agotar el total que reporta el backend.
 *
 * La lista se guarda en estado local (`todas`) y NO en el store: el store
 * trunca a 50 (MAX_KEEP) porque alimenta la campana. Aun asi se usa el store
 * como fuente de verdad del estado de lectura de esas 50 primeras, para que
 * marcar-leida y el realtime se reflejen aqui al instante.
 */

'use client'

import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { PageHeader } from '@/components/ui/PageHeader'
import { Skeleton } from '@/components/ui/Skeleton'
import { useNotificationStore } from '@/stores/notification.store'
import { notificacionService, type INotificacion } from '@/services/notificacionService'
import {
  IconLoader,
  IconBell,
  IconCalendar,
  IconCheckCircle,
  IconRefresh,
  IconX,
  IconUserCheck,
  IconUserX,
  IconShield,
  IconShieldCheck,
  IconAlertTriangle,
  IconCreditCard,
  IconReceipt,
  IconPencil,
  IconFileCheck,
  IconPaperclip,
  IconFolderOpen,
  IconHome,
  IconMail,
  IconUsers,
  IconClock,
  IconTrendingUp,
  type IconProps,
} from '@/components/icons'
import { cn, sinReferenciasInternas } from '@/lib/utils'

type NotifIconEntry = { icon: React.ComponentType<IconProps>; badge: string }

/**
 * Mapa tipo de notificacion -> { componente de icono, clases de color del badge }.
 * Debe mantenerse identico al de components/layout/NotificationBell.tsx.
 */
const TIPO_ICON: Record<string, NotifIconEntry> = {
  'cita.solicitada': { icon: IconCalendar, badge: 'bg-sky-50 text-sky-600' },
  'cita.confirmada': { icon: IconCheckCircle, badge: 'bg-emerald-50 text-emerald-600' },
  'cita.reprogramada': { icon: IconRefresh, badge: 'bg-sky-50 text-sky-600' },
  'cita.cancelada': { icon: IconX, badge: 'bg-red-50 text-red-600' },
  'cita.acuse_solicitante': { icon: IconUserCheck, badge: 'bg-emerald-50 text-emerald-600' },
  'cita.confirmacion_asistencia': { icon: IconUserCheck, badge: 'bg-emerald-50 text-emerald-600' },
  'estudio.habilitado': { icon: IconShield, badge: 'bg-primary-50 text-primary-600' },
  'estudio.aprobado': { icon: IconShieldCheck, badge: 'bg-emerald-50 text-emerald-600' },
  'estudio.aprobado.propietario': { icon: IconShieldCheck, badge: 'bg-emerald-50 text-emerald-600' },
  'estudio.rechazado': { icon: IconAlertTriangle, badge: 'bg-amber-50 text-amber-600' },
  'whatsapp.no_entregado': { icon: IconAlertTriangle, badge: 'bg-red-50 text-red-600' },
  'correo.no_entregado': { icon: IconAlertTriangle, badge: 'bg-red-50 text-red-600' },
  'estudio.rechazado.propietario': { icon: IconAlertTriangle, badge: 'bg-amber-50 text-amber-600' },
  'estudio.condicionado': { icon: IconAlertTriangle, badge: 'bg-amber-50 text-amber-600' },
  'estudio.condicionado.propietario': { icon: IconAlertTriangle, badge: 'bg-amber-50 text-amber-600' },
  'pago.disponible': { icon: IconCreditCard, badge: 'bg-indigo-50 text-indigo-600' },
  'pago.confirmado': { icon: IconReceipt, badge: 'bg-indigo-50 text-indigo-600' },
  'pago.no_conciliado': { icon: IconAlertTriangle, badge: 'bg-red-50 text-red-600' },
  // P1 y P22: evaluación por devolver y contracargo de una compra de créditos.
  'pago.reembolso_pendiente': { icon: IconAlertTriangle, badge: 'bg-red-50 text-red-600' },
  'creditos.contracargo': { icon: IconAlertTriangle, badge: 'bg-red-50 text-red-600' },
  'inventarios.contracargo': { icon: IconAlertTriangle, badge: 'bg-red-50 text-red-600' },
  // P1/P22: contracargo ganado — restituir a mano la compra o el cobro.
  'pago.contracargo_ganado': { icon: IconAlertTriangle, badge: 'bg-amber-50 text-amber-600' },
  // P1: cobro reembolsado que ya tenía factura: falta su nota crédito en Factus.
  'factura.nota_credito': { icon: IconReceipt, badge: 'bg-amber-50 text-amber-600' },
  'contrato.pendiente_firma': { icon: IconPencil, badge: 'bg-violet-50 text-violet-600' },
  'contrato.vigente': { icon: IconFileCheck, badge: 'bg-emerald-50 text-emerald-600' },
  'contrato.prorrogado': { icon: IconRefresh, badge: 'bg-emerald-50 text-emerald-600' },
  'contrato.fianza_activa': { icon: IconShieldCheck, badge: 'bg-emerald-50 text-emerald-600' },
  'contrato.firma_incompleta': { icon: IconAlertTriangle, badge: 'bg-red-50 text-red-600' },
  // Adenda 1 contratos: reserva del inmueble vencida (respuesta 15) y canon sobre el tope escalado a la Gerencia (§2.4).
  'contrato.reserva_vencida': { icon: IconClock, badge: 'bg-amber-50 text-amber-600' },
  'contrato.tope_canon': { icon: IconTrendingUp, badge: 'bg-red-50 text-red-600' },
  // Firma completa: la prima de vinculación queda causada (cuenta por cobrar).
  'contrato.prima_por_cobrar': { icon: IconReceipt, badge: 'bg-amber-50 text-amber-600' },
  'firma.bloqueada': { icon: IconAlertTriangle, badge: 'bg-amber-50 text-amber-600' },
  // BLQ §2.1: prioritaria (payload.prioridad='alta'); el banner de la oficina virtual la repite.
  'autorizacion.bloqueo_documento': { icon: IconUserX, badge: 'bg-red-100 text-red-700' },
  'estudio.limite_correcciones_documento': { icon: IconAlertTriangle, badge: 'bg-red-50 text-red-600' },
  'soporte.subido': { icon: IconPaperclip, badge: 'bg-slate-50 text-slate-600' },
  'expediente_asignado': { icon: IconFolderOpen, badge: 'bg-slate-50 text-slate-600' },
  'inmueble_asignado': { icon: IconHome, badge: 'bg-slate-50 text-slate-600' },
  'coarrendatario.invitado': { icon: IconMail, badge: 'bg-slate-50 text-slate-600' },
  'coarrendatario.acepto': { icon: IconUserCheck, badge: 'bg-emerald-50 text-emerald-600' },
  'coarrendatario.rechazo': { icon: IconUserX, badge: 'bg-amber-50 text-amber-600' },
  'inmobiliaria.rol_cambiado': { icon: IconUsers, badge: 'bg-slate-50 text-slate-600' },
  'inmobiliaria.miembro_salio': { icon: IconUserX, badge: 'bg-amber-50 text-amber-600' },
  'inmobiliaria.miembro_acepto': { icon: IconUsers, badge: 'bg-emerald-50 text-emerald-600' },
  'solicitud.vitrina': { icon: IconHome, badge: 'bg-sky-50 text-sky-600' },
  // Firma del inventario (módulo de inventario v1.1, 6.2 a 6.5).
  'inventario.firma_fallida': { icon: IconAlertTriangle, badge: 'bg-red-50 text-red-600' },
  'inventario.firma_incompleta': { icon: IconAlertTriangle, badge: 'bg-red-50 text-red-600' },
  'inventario.sin_firma': { icon: IconAlertTriangle, badge: 'bg-amber-50 text-amber-600' },
  'inventario.firma_asesor': { icon: IconPencil, badge: 'bg-violet-50 text-violet-600' },
  'inventario.firmado': { icon: IconCheckCircle, badge: 'bg-emerald-50 text-emerald-600' },
  'inventario.en_firme': { icon: IconFileCheck, badge: 'bg-emerald-50 text-emerald-600' },
}

const FALLBACK_ICON: NotifIconEntry = { icon: IconBell, badge: 'bg-slate-50 text-slate-500' }

/** Notificaciones por peticion. Coincide con el cap del store (MAX_KEEP). */
const PAGE_SIZE = 50

/** Badge redondeado con el icono semantico de la notificacion. */
function NotificationIcon({ tipo, titulo }: { tipo: string; titulo: string }) {
  const { icon: Icon, badge } = TIPO_ICON[tipo] ?? FALLBACK_ICON
  return (
    <span
      className={cn('h-9 w-9 shrink-0 grid place-items-center rounded-lg', badge)}
      role="img"
      aria-label={titulo}
    >
      <Icon size={18} aria-hidden />
    </span>
  )
}

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString('es-CO', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export default function NotificacionesPage() {
  const router = useRouter()
  const items = useNotificationStore((s) => s.items)
  const setItems = useNotificationStore((s) => s.setItems)
  const markRead = useNotificationStore((s) => s.markRead)
  const markAllRead = useNotificationStore((s) => s.markAllRead)
  const unreadCount = useNotificationStore((s) => s.unreadCount)

  const [loading, setLoading] = useState(true)
  // Historial acumulado (todas las paginas cargadas), independiente del store.
  const [todas, setTodas] = useState<INotificacion[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [loadingMore, setLoadingMore] = useState(false)
  // Sin esto, el fallo se iba con el toast y quedaba "Sin notificaciones" — que
  // encima puede convivir con un subtitulo "N sin leer" del store global.
  const [fallo, setFallo] = useState(false)

  const cargar = useCallback(() => {
    setLoading(true)
    notificacionService
      .list({ limit: PAGE_SIZE })
      .then((res) => {
        setItems(res.data)
        setTodas(res.data)
        setTotal(res.total)
        setFallo(false)
      })
      .catch((err) => {
        setFallo(true)
        toast.error(err instanceof Error ? err.message : 'Error al cargar notificaciones')
      })
      .finally(() => setLoading(false))
  }, [setItems])

  useEffect(() => { cargar() }, [cargar])

  // Estado de lectura vigente de las 50 primeras (store: realtime + acciones).
  const leidasStore = useMemo(() => new Map(items.map((n) => [n.id, n.leida_at])), [items])
  const estaLeida = (n: INotificacion) => Boolean(leidasStore.get(n.id) ?? n.leida_at)
  // Las que llegan en vivo (Realtime → store) van arriba del historial: antes
  // subía el contador pero la fila no aparecía hasta recargar.
  const lista = useMemo(() => {
    const ids = new Set(todas.map((n) => n.id))
    const tope = todas[0]?.created_at ?? ''
    const nuevas = items.filter((n) => !ids.has(n.id) && n.created_at > tope)
    return nuevas.length ? [...nuevas, ...todas] : todas
  }, [items, todas])

  const handleLoadMore = async () => {
    setLoadingMore(true)
    try {
      const res = await notificacionService.list({ page: page + 1, limit: PAGE_SIZE })
      // Filtramos por id: si llego una notificacion nueva entre peticiones, la
      // pagina 2 se desplaza y podria repetir un elemento de la 1.
      setTodas((prev) => [...prev, ...res.data.filter((n) => !prev.some((p) => p.id === n.id))])
      setTotal(res.total)
      setPage((p) => p + 1)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudieron cargar mas notificaciones')
    } finally {
      setLoadingMore(false)
    }
  }

  const handleClick = async (n: INotificacion) => {
    if (!estaLeida(n)) {
      const ahora = new Date().toISOString()
      markRead(n.id, ahora)
      setTodas((prev) => prev.map((x) => (x.id === n.id ? { ...x, leida_at: ahora } : x)))
      notificacionService.markAsRead(n.id).catch(() => {})
    }
    if (n.link) router.push(n.link)
  }

  const handleMarkAll = async () => {
    if (unreadCount === 0) return
    const ahora = new Date().toISOString()
    markAllRead(ahora)
    // El backend marca TODO el historial, no solo lo que esta en pantalla.
    setTodas((prev) => prev.map((x) => (x.leida_at ? x : { ...x, leida_at: ahora })))
    try {
      await notificacionService.markAllAsRead()
    } catch {
      toast.error('No se pudieron marcar todas como leídas')
    }
  }

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      <PageHeader
        title="Notificaciones"
        subtitle={
          unreadCount > 0
            ? `${unreadCount} sin leer`
            : lista.length === 0
            ? 'Sin actividad reciente'
            : 'Todo al día'
        }
        actions={
          unreadCount > 0 ? (
            <button
              onClick={handleMarkAll}
              className="px-3 py-2 text-sm font-medium text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50"
            >
              Marcar todas como leídas
            </button>
          ) : undefined
        }
      />

      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        {loading && lista.length === 0 ? (
          <div role="status" aria-live="polite" className="divide-y divide-gray-100">
            <span className="sr-only">Cargando notificaciones…</span>
            {Array.from({ length: 5 }, (_, i) => (
              <div key={i} className="flex gap-3 px-4 py-4">
                <Skeleton className="h-9 w-9 shrink-0 rounded-full" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-2/3" />
                  <Skeleton className="h-3 w-full" />
                </div>
              </div>
            ))}
          </div>
        ) : fallo && lista.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <IconBell size={36} className="text-amber-300 mb-3" />
            <p className="text-sm font-medium text-amber-900">No se pudieron cargar</p>
            <p className="text-xs text-amber-800 mt-1">Esto no significa que no tenga avisos.</p>
            <button
              type="button"
              onClick={cargar}
              className="mt-4 rounded-md border border-amber-300 bg-white px-3 py-1.5 text-xs font-medium text-amber-900 hover:bg-amber-50"
            >
              Reintentar
            </button>
          </div>
        ) : lista.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <IconBell size={36} className="text-gray-300 mb-3" />
            <p className="text-sm font-medium text-gray-700">Sin notificaciones</p>
            <p className="text-xs text-gray-500 mt-1">Aquí verá los avisos de sus estudios.</p>
          </div>
        ) : (
          <ul className="divide-y divide-gray-100">
            {lista.map((n) => {
              const unread = !estaLeida(n)
              // BLQ §2.1: misma regla que la campanita.
              const prioritaria = n.payload?.prioridad === 'alta'
              return (
                <li key={n.id}>
                  <button
                    onClick={() => handleClick(n)}
                    className={cn(
                      'w-full text-left px-4 py-4 hover:bg-gray-50 transition-colors flex gap-3',
                      unread && 'bg-primary-50/40',
                      prioritaria && 'border-l-4 border-red-500 bg-red-50/60',
                    )}
                  >
                    <NotificationIcon tipo={n.tipo} titulo={n.titulo} />
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-col gap-0.5 sm:flex-row sm:items-start sm:justify-between sm:gap-2">
                        <p className={cn('text-sm text-gray-900 break-words', unread && 'font-semibold')}>
                          {n.titulo}
                          {prioritaria && (
                            <span className="ml-2 rounded bg-red-600 px-1.5 py-0.5 align-middle text-[10px] font-bold uppercase text-white">
                              Prioritaria
                            </span>
                          )}
                        </p>
                        <span className="text-xs text-gray-500 shrink-0">{formatDateTime(n.created_at)}</span>
                      </div>
                      <p className="text-sm text-gray-600 mt-1 break-words">{sinReferenciasInternas(n.mensaje)}</p>
                    </div>
                  </button>
                </li>
              )
            })}
          </ul>
        )}

        {/* Pie de paginacion: antes la lista cortaba en 50 sin decirlo, asi
            que un aviso de hace semanas parecia no existir. */}
        {todas.length > 0 && (
          <div className="border-t border-gray-100 px-4 py-3 flex flex-col items-center gap-2">
            {todas.length < total && (
              <button
                type="button"
                onClick={handleLoadMore}
                disabled={loadingMore}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-60"
              >
                {loadingMore && <IconLoader size={16} className="animate-spin" />}
                Cargar más ({total - todas.length} anteriores)
              </button>
            )}
            <p className="text-xs text-gray-500">
              Mostrando {todas.length} de {total}
            </p>
          </div>
        )}
      </div>
    </div>
  )
}
