/**
 * Store de Notificaciones — Zustand.
 *
 * Guarda las no leídas (con su total real), las últimas para la pestaña «Todas» y lo que la sesión ya marcó como
 * leído. Las transiciones son funciones puras de lib/notificacionesEstado.ts (ahí se explica cada campo); aquí solo
 * se conectan. Quién escribe:
 *   - hooks/useNotificaciones.ts: cargas por HTTP y acciones de la persona (marcar una, varias o todas).
 *   - hooks/useNotificationsRealtime.ts: el canal en vivo (`pushIncoming`).
 */

import { create } from 'zustand'
import type { INotificacion } from '@/services/notificacionService'
import {
  ESTADO_INICIAL,
  conEntrante,
  conLeidas,
  conRecientes,
  conSinLeer,
  conTodasLeidas,
  sinLeidas,
  sinTodasLeidas,
  type EstadoNotificaciones,
} from '@/lib/notificacionesEstado'

interface NotificationState extends EstadoNotificaciones {
  /** Primera carga de las no leídas en curso. */
  isLoading: boolean
  /** Falló la última carga de las no leídas: la campana no debe decir «Está al día». */
  error: boolean

  setSinLeer: (items: INotificacion[], total: number) => void
  setRecientes: (items: INotificacion[]) => void
  setLoading: (loading: boolean) => void
  setError: (error: boolean) => void

  /** Canal en vivo: aviso nuevo, o uno que cambió (se leyó en otra pestaña). */
  pushIncoming: (item: INotificacion) => void

  markRead: (ids: readonly string[], leidaAt: string) => void
  unmarkRead: (ids: readonly string[], previas: readonly INotificacion[]) => void
  markAllRead: (ahora: number) => void
  unmarkAllRead: (previo: EstadoNotificaciones) => void
  reset: () => void
}

export const useNotificationStore = create<NotificationState>((set) => ({
  ...ESTADO_INICIAL,
  isLoading: false,
  error: false,

  setSinLeer: (items, total) => set((s) => ({ ...conSinLeer(s, items, total), error: false })),
  setRecientes: (items) => set((s) => conRecientes(s, items)),
  setLoading: (isLoading) => set({ isLoading }),
  setError: (error) => set({ error }),

  pushIncoming: (item) => set((s) => conEntrante(s, item)),

  markRead: (ids, leidaAt) => set((s) => conLeidas(s, ids, leidaAt)),
  unmarkRead: (ids, previas) => set((s) => sinLeidas(s, ids, previas)),
  markAllRead: (ahora) => set((s) => conTodasLeidas(s, ahora)),
  unmarkAllRead: (previo) => set((s) => sinTodasLeidas(s, previo)),

  reset: () => set({ ...ESTADO_INICIAL, isLoading: false, error: false }),
}))
