/**
 * Acciones de las notificaciones: cargar las listas de la campana y marcar como leído. Las usan la campana, la
 * página /notificaciones y el canal en vivo (useNotificationsRealtime), para que todos escriban el store igual.
 *
 * Marcar es optimista: la fila cambia al instante y la petición va detrás. Si el servidor no la acepta, el aviso
 * vuelve a contar, se avisa y se recarga la lista (antes el fallo se callaba y el número quedaba mal hasta recargar).
 */

'use client'

import { toast } from 'sonner'
import { notificacionService } from '@/services/notificacionService'
import { useAuthStore } from '@/stores/auth.store'
import { useNotificationStore } from '@/stores/notification.store'
import { panelActivo } from '@/lib/verPanel'

/** Cuántas no leídas trae la campana. Su `total` da el número exacto aunque haya más. */
export const LIMITE_SIN_LEER = 50
/** Cuántas trae la pestaña «Todas» de la campana; el historial completo está en /notificaciones. */
export const LIMITE_RECIENTES = 30
/** Peticiones a la vez al marcar un asunto con varios avisos. */
const LOTE = 6
/** Con menos no leídas cargadas que estas, y más en el servidor, la campana pide otra tanda. */
const MINIMO_CARGADAS = 20

const cuenta = () => useAuthStore.getState().user?.id

/**
 * Trae las no leídas y su total. Lanza si falla: quien llama decide si lo muestra. Una respuesta que llega cuando
 * ya hay otra cuenta (o ninguna) se descarta: el store se vacía al salir y no debe volver a llenarse con lo ajeno.
 */
export async function refrescarNoLeidas(): Promise<void> {
  const de = cuenta()
  const res = await notificacionService.list({ limit: LIMITE_SIN_LEER, soloNoLeidas: true })
  if (cuenta() !== de) return
  useNotificationStore.getState().setSinLeer(res.data, res.total)
}

/** Trae las últimas (leídas o no) para la pestaña «Todas». Lanza si falla. Misma guarda de cuenta. */
export async function refrescarRecientes(): Promise<void> {
  const de = cuenta()
  const res = await notificacionService.list({ limit: LIMITE_RECIENTES })
  if (cuenta() !== de) return
  useNotificationStore.getState().setRecientes(res.data)
}

/** Marca como leídos los avisos dados. Nunca lanza. */
export async function marcarLeidas(ids: readonly string[]): Promise<void> {
  // «Ver el panel» (lib/verPanel.ts): solo lectura; los avisos de la cuenta se quedan como ella los tiene.
  if (panelActivo()) return
  const store = useNotificationStore.getState()
  const pendientes = ids.filter((id) => !store.leidasEn[id])
  if (!pendientes.length) return
  const de = cuenta()
  store.markRead(pendientes, new Date().toISOString())

  const fallidos: string[] = []
  for (let i = 0; i < pendientes.length; i += LOTE) {
    // Se cerró la sesión o entró otra cuenta a mitad de camino: ni más lotes, ni reversión, ni aviso.
    if (cuenta() !== de) return
    const lote = pendientes.slice(i, i + LOTE)
    const resultados = await Promise.allSettled(lote.map((id) => notificacionService.markAsRead(id)))
    resultados.forEach((r, j) => {
      if (r.status === 'rejected') fallidos.push(lote[j])
    })
  }
  if (cuenta() !== de) return
  if (!fallidos.length) {
    // La campana solo tiene cargadas las más recientes: si se van acabando y en el servidor quedan más, se traen.
    const { sinLeer, unreadCount } = useNotificationStore.getState()
    if (sinLeer.length < MINIMO_CARGADAS && unreadCount > sinLeer.length) refrescarNoLeidas().catch(() => undefined)
    return
  }

  useNotificationStore.getState().unmarkRead(fallidos, store.sinLeer)
  toast.error(
    fallidos.length === 1
      ? 'No se pudo marcar la notificación como leída. Inténtelo de nuevo.'
      : `No se pudieron marcar ${fallidos.length} notificaciones como leídas. Inténtelo de nuevo.`,
  )
  refrescarNoLeidas().catch(() => undefined)
}

/** «Marcar todas como leídas». Devuelve si el servidor lo aceptó. Nunca lanza. */
export async function marcarTodasLeidas(): Promise<boolean> {
  if (panelActivo()) return false
  const store = useNotificationStore.getState()
  const de = cuenta()
  store.markAllRead(Date.now())
  try {
    await notificacionService.markAllAsRead()
    // El número queda cuadrado con el servidor (pudo llegar un aviso mientras se marcaban).
    refrescarNoLeidas().catch(() => undefined)
    return true
  } catch {
    if (cuenta() !== de) return false
    useNotificationStore.getState().unmarkAllRead(store)
    toast.error('No se pudieron marcar todas como leídas. Inténtelo de nuevo.')
    refrescarNoLeidas().catch(() => undefined)
    if (useNotificationStore.getState().recientes) refrescarRecientes().catch(() => undefined)
    return false
  }
}

/** Lo que pintan la campana y la página. */
export function useNotificaciones() {
  const sinLeer = useNotificationStore((s) => s.sinLeer)
  const recientes = useNotificationStore((s) => s.recientes)
  const unreadCount = useNotificationStore((s) => s.unreadCount)
  const isLoading = useNotificationStore((s) => s.isLoading)
  const error = useNotificationStore((s) => s.error)
  const ultimaEntrante = useNotificationStore((s) => s.ultimaEntrante)
  return { sinLeer, recientes, unreadCount, isLoading, error, ultimaEntrante }
}
