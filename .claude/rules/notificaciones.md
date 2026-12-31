---
paths:
  - "components/layout/NotificationBell.tsx"
  - "components/notificaciones/**"
  - "lib/notificaciones*.ts"
  - "hooks/useNotificaciones.ts"
  - "hooks/useNotificationsRealtime.ts"
  - "lib/supabase.ts"
  - "app/(dashboard)/notificaciones/**"
---

# Notificaciones

**Notifications.** The bell ([components/layout/NotificationBell.tsx](../../components/layout/NotificationBell.tsx)) shows one row per record: notices whose `link` carries the same record UUID are grouped, generic links (`/interesados`, `/moras`) never are. `/notificaciones` lists them one by one. Icon and tone per `tipo` live only in [lib/notificaciones.ts](../../lib/notificaciones.ts) (unknown types fall back to their prefix); state transitions are pure functions in [lib/notificacionesEstado.ts](../../lib/notificacionesEstado.ts); mark-as-read goes through [hooks/useNotificaciones.ts](../../hooks/useNotificaciones.ts) (optimistic, restored if the API refuses). `unreadCount` is the API total, never the length of the loaded list.

**Live channel** ([hooks/useNotificationsRealtime.ts](../../hooks/useNotificationsRealtime.ts)). The Supabase client takes the JWT from the auth store through its `accessToken` option ([lib/supabase.ts](../../lib/supabase.ts)); `realtime.setAuth(token)` alone does not last: the SDK replaces it on every heartbeat, and the channel then rejoins as anon and the database rejects it. A channel the server closed (expired token) or that failed three times does not come back by itself: the next access token reopens it (any channel that is not live is replaced then). Meanwhile the 60 s polling keeps the bell up to date. Test: `lib/campanaEnVivo.test.ts`.
