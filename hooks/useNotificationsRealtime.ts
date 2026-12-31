/**
 * useNotificationsRealtime — Suscribe el frontend al stream de notificaciones.
 *
 * Estructura en DOS efectos para evitar re-suscripciones cuando solo se
 * refresca el token:
 *
 *   Effect 1 (canal): depende de [isAuthenticated, userId]. Mientras el
 *   usuario sea el mismo, el canal vive — no se cierra y vuelve a abrir
 *   cada vez que Supabase rota el access token (cada hora). Antes lo
 *   teníamos en un solo effect con accessToken en deps; eso provocaba
 *   churn de WebSockets y a veces el push en vivo se perdía hasta el
 *   siguiente refresh manual de la página.
 *
 *   Effect 2 (auth del realtime): depende de [accessToken]. Solo llama
 *   `realtime.setAuth(token)` para que el cliente Realtime tenga el JWT
 *   fresco. RLS auth.uid() resuelve correctamente y los eventos
 *   postgres_changes propagan. Si el canal se había cerrado (con el equipo
 *   suspendido, el token vence antes de renovarse), lo vuelve a abrir.
 *
 * El token sale siempre del auth.store (lo refresca el API): supabase.auth no
 * tiene sesión propia desde que se quitó el ingreso con Google.
 *
 * El SDK de Supabase se carga con import() dentro de los efectos, no con un
 * import de módulo: así no entra en el JS inicial de cada pantalla del panel
 * (solo se usa para este canal). Mientras llega, las notificaciones ya salieron
 * por HTTP (fetch inicial) y el polling sigue de respaldo.
 */

'use client'

import { useEffect, useRef } from 'react'
import type { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js'
import { useAuthStore } from '@/stores/auth.store'
import { useVerPanel } from '@/lib/verPanel'
import { useNotificationStore } from '@/stores/notification.store'
import type { INotificacion } from '@/services/notificacionService'
import { refrescarNoLeidas } from '@/hooks/useNotificaciones'

// lib/supabase.ts comprueba estas dos variables al evaluarse, pero con el
// import() ya no se evalúa al compilar, solo en el navegador. Se comprueban
// también aquí para que un despliegue sin ellas siga fallando en el build, como
// antes, y no deje el panel sin canal en vivo sin que nadie lo note.
if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
  throw new Error('Faltan variables de entorno de Supabase: NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_ANON_KEY (ver .env.example).')
}

// El módulo se evalúa una sola vez: todas las llamadas reciben el mismo cliente.
const cargarSupabase = (): Promise<SupabaseClient> => import('@/lib/supabase').then((m) => m.supabase)

export function useNotificationsRealtime() {
  const userId = useAuthStore((s) => s.user?.id)
  const accessToken = useAuthStore((s) => s.accessToken)
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated)
  // «Ver el panel» (lib/verPanel.ts): el usuario es la cuenta vista pero el JWT es del administrador, y RLS no
  // le entrega ese canal. Sin canal, el sondeo (Effect 3) trae las notificaciones de la cuenta por la API.
  const enPanel = useVerPanel((s) => s.panel !== null)

  const setLoading = useNotificationStore((s) => s.setLoading)
  const pushIncoming = useNotificationStore((s) => s.pushIncoming)
  const reset = useNotificationStore((s) => s.reset)

  // Guardar canal entre renders para limpiar bien al desmontar.
  const channelRef = useRef<RealtimeChannel | null>(null)
  // Abre el canal del usuario actual si no hay uno que sirva (Effect 1); la usa también el Effect 2.
  const abrirRef = useRef<((supabase: SupabaseClient) => void) | null>(null)
  // ¿El canal Realtime está suscrito? Con canal vivo el polling es solo una red
  // de seguridad cada 5 min; caído, cada 60 s (Effect 3).
  const vivoRef = useRef(false)
  // Hora del último fetch correcto de la lista (inicial o de polling).
  const ultimoFetchRef = useRef(0)

  // ── Effect 1: fetch inicial + canal Realtime ────────────────────
  // Solo depende del usuario. NO incluimos accessToken aquí; eso lo
  // maneja el Effect 2 sin recrear el canal.
  useEffect(() => {
    if (!isAuthenticated || !userId) {
      reset()
      return
    }

    let cancelled = false
    // Realtime es un lujo, no la vía crítica (el Effect 3 poll de 60s cubre
    // la funcionalidad). Si el join del canal falla repetidamente —RLS, WS
    // bloqueado por red/proxy, o churn de StrictMode/Fast Refresh en dev—
    // supabase-js reintenta en bucle y ensucia la consola con
    // "WebSocket failed" + CHANNEL_ERROR. Tras unos intentos nos rendimos y
    // cerramos el canal; el polling mantiene las notificaciones al día y el
    // Effect 2 lo vuelve a abrir con el próximo token.

    // ¿Pudo perderse algún aviso con el canal caído?
    let huboCorte = false
    // Con qué token se abrió el canal.
    let tokenDelCanal: string | null = null

    // Si entra otra cuenta sin recargar la página, no arranca con lo de la anterior.
    reset()
    setLoading(true)
    // Las no leídas con su total real (hooks/useNotificaciones, que descarta la respuesta de una cuenta que ya salió).
    const cargar = () =>
      refrescarNoLeidas().then(() => {
        if (cancelled) return
        ultimoFetchRef.current = Date.now()
      })
    cargar()
      .catch((err) => {
        // eslint-disable-next-line no-console
        console.error('[useNotificationsRealtime] fetch inicial fallo:', err)
        if (!cancelled) useNotificationStore.getState().setError(true)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    // El cliente llega con el import(); `cliente` lo guarda para la limpieza.
    let cliente: SupabaseClient | null = null
    const abrir = (supabase: SupabaseClient) => {
      // El efecto se limpió mientras bajaba el SDK (desmontaje, cambio de
      // usuario): no se abre ningún canal, así que no queda nada que cerrar.
      // Viendo el panel de otra cuenta tampoco (arriba).
      if (cancelled || enPanel) return
      const currentToken = useAuthStore.getState().accessToken
      if (channelRef.current) {
        // Vivo, o entrando con este mismo token: no se toca. Si no, seguía
        // intentando con el token anterior: se cambia por un canal nuevo.
        if (vivoRef.current || currentToken === tokenDelCanal) return
        const anterior = channelRef.current
        channelRef.current = null
        supabase.removeChannel(anterior)
      }
      cliente = supabase
      tokenDelCanal = currentToken
      let errorCount = 0

      // setAuth ANTES de subscribe: el join de postgres_changes necesita el JWT
      // del usuario para que RLS (auth.uid()) autorice el filtro user_id=eq.…
      // Effect 2 lo mantiene fresco en refrescos posteriores; esto asegura que
      // el PRIMER join lleve el token sin depender del orden de los efectos.
      if (currentToken) supabase.realtime.setAuth(currentToken)

      const channel = supabase
        .channel(`notif:${userId}`)
        .on(
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          'postgres_changes' as any,
          {
            event: 'INSERT',
            schema: 'public',
            table: 'notificaciones',
            filter: `user_id=eq.${userId}`,
          },
          (payload: { new: INotificacion }) => {
            pushIncoming(payload.new)
          },
        )
        .on(
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          'postgres_changes' as any,
          {
            event: 'UPDATE',
            schema: 'public',
            table: 'notificaciones',
            filter: `user_id=eq.${userId}`,
          },
          (payload: { new: INotificacion }) => {
            pushIncoming(payload.new)
          },
        )
        .subscribe((status, err) => {
          // Si este effect ya se limpió (re-montaje, cambio de usuario), este
          // callback pertenece a un canal viejo: no toques el estado nuevo.
          if (cancelled) return
          if (status === 'SUBSCRIBED') {
            // Tras una caída, postgres_changes no reenvía lo que se perdió: una
            // lectura para ponerse al día.
            if (huboCorte) cargar().catch(() => undefined)
            huboCorte = false
            errorCount = 0
            vivoRef.current = true
            return
          }
          vivoRef.current = false
          huboCorte = true
          // Lo cerró el servidor (token vencido): este canal no se reconecta solo.
          if (status === 'CLOSED' && channelRef.current === channel) channelRef.current = null
          // Solo CHANNEL_ERROR / TIMED_OUT cuentan como fallo real. Tras 3
          // intentos cerramos el canal para cortar el bucle de reconexión
          // (y el ruido en consola) — el polling de 60s toma el relevo.
          if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
            errorCount += 1
            if (errorCount === 3) {
              // eslint-disable-next-line no-console
              console.warn(
                '[notif realtime] canal deshabilitado tras varios fallos; ' +
                  'las notificaciones seguirán vía polling (60s).',
                err,
              )
              // Cerramos SIEMPRE el canal local de este effect, nunca el que
              // haya en el ref (podría ser uno nuevo de un re-montaje posterior).
              supabase.removeChannel(channel)
              if (channelRef.current === channel) channelRef.current = null
            }
          }
        })

      channelRef.current = channel
    }
    abrirRef.current = abrir
    cargarSupabase()
      .then(abrir)
      .catch((err) => {
        // El SDK no bajó (red, despliegue a medias): sin canal en vivo, el
        // polling de 60 s del Effect 3 mantiene las notificaciones al día.
        console.warn('[notif realtime] no se pudo cargar el canal en vivo; las notificaciones seguirán vía polling (60s).', err)
      })

    return () => {
      cancelled = true
      abrirRef.current = null
      vivoRef.current = false
      if (cliente && channelRef.current) {
        cliente.removeChannel(channelRef.current)
        channelRef.current = null
      }
    }
  }, [isAuthenticated, userId, enPanel, setLoading, pushIncoming, reset])

  // ── Effect 2: setAuth del realtime cuando cambia el token ───────
  // Refresca el JWT del cliente Realtime. El canal solo se toca si no está vivo.
  useEffect(() => {
    if (!accessToken) return
    // Si el token vuelve a cambiar antes de que llegue el SDK, este ya no se pone.
    let cancelled = false
    cargarSupabase()
      .then((supabase) => {
        if (cancelled) return
        supabase.realtime.setAuth(accessToken)
        abrirRef.current?.(supabase)
      })
      // Sin SDK no hay canal al que ponerle token (el Effect 1 ya lo avisó).
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [accessToken])

  // ── Effect 3: polling como red de seguridad ─────────────────────
  // Realtime via postgres_changes es la via principal, pero si la WS se
  // cae (red intermitente, idle prolongado, evento perdido), el badge se
  // queda desactualizado. Solo en la pestaña visible (un setInterval en
  // background sigue disparando, aunque Chrome lo espacie): cada 5 min con el
  // canal vivo, cada 60 s con el canal caído, y al volver a la pestaña si ya
  // tocaba. Era el 41 % de las llamadas a la API.
  useEffect(() => {
    if (!isAuthenticated || !userId) return
    const tick = () => {
      if (document.hidden) return
      const espera = vivoRef.current ? 5 * 60_000 : 60_000
      if (Date.now() - ultimoFetchRef.current < espera) return
      refrescarNoLeidas()
        .then(() => {
          ultimoFetchRef.current = Date.now()
        })
        .catch((err) => {
          // eslint-disable-next-line no-console
          console.warn('[notif polling] fetch fallo:', err)
        })
    }
    const intervalId = setInterval(tick, 60_000)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(intervalId)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [isAuthenticated, userId])
}
