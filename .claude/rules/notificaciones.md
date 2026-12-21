---
paths:
  - "components/layout/NotificationBell.tsx"
  - "components/notificaciones/**"
  - "lib/notificaciones*.ts"
  - "hooks/useNotificaciones.ts"
  - "app/(dashboard)/notificaciones/**"
---

# Notificaciones

**Notifications.** The bell ([components/layout/NotificationBell.tsx](../../components/layout/NotificationBell.tsx)) shows one row per record: notices whose `link` carries the same record UUID are grouped, generic links (`/interesados`, `/moras`) never are. `/notificaciones` lists them one by one. Icon and tone per `tipo` live only in [lib/notificaciones.ts](../../lib/notificaciones.ts) (unknown types fall back to their prefix); state transitions are pure functions in [lib/notificacionesEstado.ts](../../lib/notificacionesEstado.ts); mark-as-read goes through [hooks/useNotificaciones.ts](../../hooks/useNotificaciones.ts) (optimistic, restored if the API refuses). `unreadCount` is the API total, never the length of the loaded list.
