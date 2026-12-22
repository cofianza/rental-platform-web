---
paths:
  - "lib/verPanel.ts"
  - "lib/api.ts"
  - "services/authService.ts"
  - "providers/AuthProvider.tsx"
  - "components/layout/**"
---

# «Ver el panel» (administrador, solo lectura)

**«Ver el panel» (admin, read-only, [lib/verPanel.ts](../../lib/verPanel.ts)).** «Ver panel» in the Inmobiliarias / Propietarios lists (`GestionPerfilesPage`) calls `POST /admin/ver-panel/:perfilId` (the API logs it), saves `{perfilId, nombre, rol, volverA}` in `sessionStorage` (this tab only) and reloads into `/dashboard`. On every load `authService.checkSession` restores it for an `administrador` (`GET /admin/ver-panel/:perfilId`): the store gets that account's user and permissions, so shells, menus and screens are the account's; `idRealDeLaSesion()` keeps the admin's id for the refresh check (`doRefreshToken`) and `fetchPermissions` never overwrites the account's permissions. [lib/api.ts](../../lib/api.ts) sends `X-Ver-Panel` on every request except the admin's session (`/auth/me`, `/auth/permissions`, `/auth/refresh`, `/auth/logout`) and `/admin/ver-panel*` (`rutaDeLaSesion`, same list as the API), and cuts every write before it leaves (toast + 403 `SOLO_LECTURA`); the API enforces the same. Realtime notifications are skipped (the JWT is the admin's); polling brings the account's. `VerPanelBanner` (fixed at the bottom of the three shells) says whose panel it is and «Salir del panel» goes back to the list; it only removes the saved view (`quitarPanelGuardado`), so a cancelled «leave site?» prompt keeps the page read-only. It publishes its height as `--alto-ver-panel` on `<html>`: a bar fixed or sticky at the bottom of a screen must sit at `bottom-[var(--alto-ver-panel,0px)]` (done in Horarios de visita, the property form and the propietario sidebar). Payment links (`useEnVerPanel`) and marking notifications read are hidden/skipped in the view. Coming back to the list with the browser's Back button ends the view (`restaurarPanel` checks the path; `pageshow` reloads a bfcache page whose view no longer matches). Login, logout and any new session forget the view.
