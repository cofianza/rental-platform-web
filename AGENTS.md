# AGENTS.md

Instructions for coding agents (Claude Code, Codex, Cursor, etc.) working in this repo.

This is the **web frontend** of Cofianza 2.0, a rental-guarantee platform for Colombia. The REST API (Express 5 + TypeScript + Supabase) lives in a separate repo; this app talks to it only over HTTP at `NEXT_PUBLIC_API_URL` (its `/api/v1` prefix, default `http://localhost:4000/api/v1`).

**This repo is public.** Never commit secrets, real `.env` files, or real personal data (names, cédulas, phones, emails of clients or staff). Use fictitious examples in mocks, placeholders and comments.

## Commands

- `npm run dev` — Next dev server on port 3000 (webpack mode — note the `--webpack` flag in package.json; not turbopack)
- `npm run build` — production build
- `npm run start` — run production build
- `npm run lint` — ESLint over the project (no `lint:fix` script — pass `-- --fix`)
- `npm run typecheck` — `tsc --noEmit`
- `npm test` — unit tests of the pure rules in `lib/*.test.ts` (Node test runner through `tsx`, ~3 s; CI runs them)

There are no component or browser tests: a rule worth testing goes in a pure function in `lib/` with its `*.test.ts`. The files in `docs/` describe the original design; when they differ from the code or from this file, they are out of date.

## Reglas por tema (léalas ANTES de tocar ese código)

Viven en `.claude/rules/`. Claude Code carga sola la que corresponde al abrir con Read, Edit o Write un archivo de su ruta; si usa otro agente, o leyó el archivo con `cat` o `grep`, ábrala usted.

| Si toca | Lea | Trata de |
|---|---|---|
| `app/(dashboard)/expedientes/**`, `app/(dashboard)/estudios/**`, `components/expedientes/resultado/**`… | [resultado-y-lista-de-estudios](.claude/rules/resultado-y-lista-de-estudios.md) | Qué lista o detalle se muestra, de dónde salen los textos y a dónde lleva «Qué hacer» |
| `lib/verPanel.ts`, `lib/api.ts`, `services/authService.ts`… | [ver-panel](.claude/rules/ver-panel.md) | La sesión sigue siendo del administrador; toda escritura se corta |
| `app/(auth)/**`, `services/authService.ts`, `app/(public)/invitacion/**` | [enlace-magico](.claude/rules/enlace-magico.md) | La sesión se adopta solo cuando la persona confirma la cuenta |
| `components/layout/NotificationBell.tsx`, `components/notificaciones/**`, `lib/notificaciones*.ts`… | [notificaciones](.claude/rules/notificaciones.md) | Agrupación, íconos por tipo y contador |
| `components/expedientes/MarcaPrueba.tsx`, `lib/marcaPrueba.ts`, `lib/filtrosExpedientes.ts` | [estudios-de-prueba](.claude/rules/estudios-de-prueba.md) | Quién los marca, quién los ve y qué cifras los excluyen |
| `app/(dashboard)/admin/calibracion/page.tsx`, `components/calibracion/**` | [calibracion](.claude/rules/calibracion.md) | Orden por tema, textos de las reglas encendidas y qué va en la lista o en el diálogo |
| `components/ui/**`, `app/globals.css` o el aspecto de cualquier pantalla | [apariencia](.claude/rules/apariencia.md) | Qué pieza se usa para botones, títulos, filtros, cifras, tablas y fechas |

**Dónde se escribe una regla nueva:** en el archivo de su tema (o en uno nuevo con su `paths:` y su fila aquí). Escriba la regla vigente, no su historia: esa va en el PR. Aquí solo va lo que aplica a cualquier cambio de la web.

## Architecture

**Routing.** App Router with three route groups under [app/](app/):
- `(auth)` — login, registro, recuperar/restablecer contraseña, verificar email. Centered layout, no sidebar.
- `(dashboard)` — protected app (dashboard, inmuebles, expedientes, citas, contratos, estudios, facturacion, plantillas-contrato, bitacora, reportes, usuarios, configuracion, admin, etc.). Sidebar + header layout.
- `(public)` — token-gated public flows accessed by external actors (coarrendatario, autorizar, estudio, invitacion, pago, verificar, among others; contracts are signed on the external signature platform, not on a page here). No login required, secured by signed/opaque URL tokens issued by the API.

Plus top-level public pages: landing [page.tsx](app/page.tsx), `/vitrina`, `/inmueble`, `/privacidad`, `/terminos`.

**Shells per role** ([components/layout/DashboardShell.tsx](components/layout/DashboardShell.tsx)): `inmobiliaria` → `OficinaVirtualShell` (top bar + section tabs), `propietario` → `PropietarioShell` (its own sidebar), everyone else → classic `Sidebar` + `Header`. The agency's **Oficina Virtual** has five sections (Oficina Virtual report of 25-nov, point 9), defined in [lib/oficinaVirtualNav.ts](lib/oficinaVirtualNav.ts) and drawn by `OficinaVirtualNav`: Inicio (`/dashboard`), Inmuebles (`/inmuebles`, `/interesados`, `/citas`, `/disponibilidad`), Estudios (`/estudios`, `/expedientes`), Contratos (`/contratos`, `/moras`) and Pagos (`/facturacion`, and the study credits at `RUTA_CUPOS` = `/configuracion/creditos-estudios` — the only place credits are managed; Estudios shows just the balance with a link). Sections with several screens get a second row of sub-tabs. Analítica (`/reportes`) and Configuración live in the account menu. **No route moved**: emails, WhatsApp and notifications link to these paths (and the payment gateway returns to `RUTA_CUPOS`), so keep them or add a redirect. Inicio is a task list (`TareasInicio`, one line per group from `GET /oficina-virtual/conteos` `acciones`, each estudio once) followed by the «Su Oficina Virtual» strip, which appears only there. Service notices (`AvisosServicioBanner`) are one line with «Ver más»; closing one is stored in the person's account (`POST /avisos-servicio/:id/cerrar`), with a per-person `localStorage` fallback; public pages keep the browser-only close.

**Auth model (HP-95: access token in memory).** Email + password only (Google sign-in was removed, P15).
- [proxy.ts](proxy.ts) is the Next.js middleware (exported as `proxy`, not `middleware` — the file's middleware function is named accordingly). It gates the dashboard routes based on the presence of an `hp-session` cookie set by [services/authService.ts](services/authService.ts) after login; that cookie is only a marker, not a credential. It runs only on the paths its `matcher` names: one literal entry per first-level folder of `app/(dashboard)`, plus `/login` and `/registro` (Next reads the matcher at build time and ignores variables). A new first-level dashboard folder goes in that matcher **and** in `DASHBOARD_SEGMENTOS` ([lib/rutasProtegidas.ts](lib/rutasProtegidas.ts)); `lib/rutasProtegidas.test.ts` reads `proxy.ts` and the `app/` folders and fails if a dashboard page is left out (it would open without the login redirect) or a public page is added.
- [providers/AuthProvider.tsx](providers/AuthProvider.tsx) wraps the whole app in [app/layout.tsx](app/layout.tsx). On mount it calls `authService.checkSession()` to repopulate the in-memory access token from the API. Only a rejected refresh token (400/401) or an account the API no longer lets in ends the session; when the API does not answer (no network, 429, 5xx) `checkSession` retries for up to 10 s (1, 3 and 7 s) with `isInitialized` still false, then goes to `/login` with the cookie cleared and `hp-rt` kept, so the login page recovers the session by itself. No retries while offline (inventory capture) or without the `hp-session` cookie. Tests: `lib/sesionAlAbrir.test.ts`.
- The access token lives only in memory, in [stores/auth.store.ts](stores/auth.store.ts) (Zustand); [lib/api.ts](lib/api.ts) reads it via `useAuthStore.getState().accessToken` for every request and sends it as `Authorization: Bearer …`. The Supabase refresh token is kept in `localStorage` (key `hp-rt`) and posted to `POST /auth/refresh` by `authService.doRefreshToken`, which stores the rotated one. `hp-rt` is shared by every tab: if the store already shows a user and the refresh answers for another id (or none), `doRefreshToken` reloads instead of installing that token (never a user shown with another account's bearer); a routine rotation of the same account does not reload, and nothing listens to `hp-rt` storage events except its removal (`DashboardShell`).

**Data layer pattern.** Three coordinated layers per domain — keep the boundaries clean:
1. [services/](services/) — one `<domain>Service.ts` per backend resource. Pure HTTP wrappers built on `apiClient` from [lib/api.ts](lib/api.ts). No UI state, no React.
2. [stores/](stores/) — Zustand stores for client-side cache / cross-component UI state (e.g. [expedientesStore.ts](stores/expedientesStore.ts), [inmuebles.store.ts](stores/inmuebles.store.ts)).
3. [hooks/](hooks/) — `use*` hooks that compose services + stores and expose loading/error state to components (e.g. [useExpedientes.ts](hooks/useExpedientes.ts), [usePermissions.ts](hooks/usePermissions.ts)).

Components import hooks, not services or stores directly, except for trivial reads.

**API client.** [lib/api.ts](lib/api.ts) exports an `apiClient` singleton (`ApiClient` class with `get/post/put/patch/delete`). It:
- Reads the base URL from `API_BASE_URL` in [lib/constants.ts](lib/constants.ts) (sourced from `NEXT_PUBLIC_API_URL`).
- Injects `Authorization: Bearer <token>` from the Zustand auth store when present.
- Always sends `credentials: 'include'`. The session does not depend on it: the bearer token comes from the store and the refresh token is posted to `/auth/refresh`.
- Throws `ApiClientError` (statusCode, code, details). Backend error envelope is `{ success: false, errorCode, message, details? }` — the client maps this into the error.
- Network failures become `ApiClientError(NETWORK_ERROR, 0)`.

**RBAC.** Roles live in [types/auth.ts](types/auth.ts) (`administrador | operador_analista | gerencia_consulta | propietario | inmobiliaria | solicitante`). Permission map is keyed by `Resource` in [types/permissions.ts](types/permissions.ts). Sidebar items in [lib/constants.ts](lib/constants.ts) (`NAV_ITEMS`) are filtered by both `resource` (RBAC `read` check) **and** an optional `requiredRoles` allowlist — use `requiredRoles` to hide routes from roles that technically have `read` but shouldn't see the link (the inline comments explain the rationale per item; preserve them when editing).

**Theming.** Tailwind v4. Source of truth for tokens is `@theme inline` in [app/globals.css](app/globals.css); [tailwind.config.ts](tailwind.config.ts) is kept in sync for tools that still read it — mirror any color change in both files. Palettes: `primary` (emerald, post-2026 rebrand), `coral` (notices and pending counters, never buttons), `ink` (dark hero). Display font is Outfit (`font-display`); italic accent is Fraunces (`font-script`).

**PDF + rich text.** [react-pdf](https://www.npmjs.com/package/react-pdf) is wired via the webpack alias in [next.config.ts](next.config.ts) (`pdfjs-dist$` → `pdf.min.mjs`, `canvas → false`). Rich-text editing uses TipTap (`@tiptap/react` + starter-kit + extensions).

**Path alias.** `@/*` → repo root (so `@/lib/api`, `@/components/...`, `@/hooks/...`).

## Interfaz y textos (aplica a toda pantalla)

- **Trato de usted** en todo texto al usuario: nada de «tú», «tienes», «puedes», «haz clic».
- **Palabras:** «estudio» (nunca «expediente»), «evaluación» para la consulta a las centrales, «centrales de riesgo» (nunca «buró»). Ante inmobiliaria y propietario, con la Adenda 7: «arrendatario» y «segundo firmante». Ningún código interno en pantalla (`dti_mayor_65`, `via_sin_identidad`).
- **El arrendatario de un contrato** puede no ser quien pidió el estudio (el contrato va a nombre del titular de la decisión): su nombre sale de `arrendatarioDelContrato` ([lib/arrendatarioContrato.ts](lib/arrendatarioContrato.ts)).
- **Promesas:** un plazo, un monto o un «le avisamos» solo se escribe si la API lo hace, y la cifra sale de la API o del panel, no escrita a mano.
- **Piezas existentes:** íconos solo de `@/components/icons` (si falta uno, se agrega allí; nunca emojis ni otro paquete); confirmaciones con `components/ui/ConfirmDialog`, nunca `window.confirm`, `alert` ni `prompt`; avisos con `toast` de `sonner`. Revise `components/ui/` antes de crear un componente.
- **Cada lectura** tiene cargando (esqueleto), vacío y error con «Reintentar» (`components/ui/ErrorLectura`); una lectura que falló nunca se muestra como «no hay»; al recargar se atenúan los datos en vez de borrarlos. **Cada envío** deshabilita su botón mientras guarda.
- **Celular (390 px):** sin anchos fijos que desborden, tablas con scroll propio, `min-w-0` en hijos de grid o flex con texto largo, botones de al menos 40 px de alto.
- **Accesibilidad:** `aria-label` en botones de solo ícono, `label` en cada campo, foco visible y contraste suficiente.
- **Un estado nuevo** se agrega en cada `Record` o `switch` de etiquetas, colores y ayudas, y se llama igual en lista, detalle, modal y pantallas públicas.
- **Textos que no se tocan sin versión nueva:** autorización de datos, contratos, términos y `MENSAJE_ESTA_CERCA`.

## Conventions

- **UI vocabulary (Flujo Módulo Estudios §13):** what the code calls `expediente` is shown to users as **"estudio"** (single term, mandated by Gerencia); the inner bureau step (`estudios` table, "estudio crediticio") is shown as **"evaluación (crediticia)"** so the two never collide in one sentence ("Habilitar evaluación", "Evaluación habilitada"). Identifiers, routes (`/expedientes`), types and API keys keep `expediente`; only user-facing strings changed — API error/notification messages included. Keep new copy consistent with this.
- **Language split:** business-domain identifiers are in Spanish (`inmueble`, `expediente`, `solicitante`, `coarrendatario`, `propietario`, `inmobiliaria`, `arrendador`, `bitacora`, `vitrina`, `moras`); generic utility code is in English (`isLoading`, `formatDate`, `apiClient`). UI copy is Spanish (Colombia — `lang="es-CO"`).
- **Naming:** components PascalCase, hooks `useFoo`, utilities camelCase, types/interfaces PascalCase (interfaces commonly prefixed `I…`, e.g. `IUser`), constants UPPER_SNAKE_CASE.
- **Toasts:** `sonner` (`<Toaster position="top-right" richColors closeButton />` is mounted in the root layout — just `import { toast } from 'sonner'`).
- **State conventions:** use a Zustand store for state that survives navigation or is shared across trees; use local React state otherwise. There is no TanStack Query here despite what the architecture doc may imply — the stores+hooks pattern is what the codebase actually uses.
- **Cookie name:** `hp-session` (legacy prefix from earlier "Habitar Plus" branding). The API does not read it. Do not rename it without changing `proxy.ts`, `services/authService.ts` and `lib/sesionMarcador.ts` (and its test) together.

---

## Multi-tenant model (`inmobiliaria` = organization)

RBAC `rol` is the coarse access layer; on top of it the API scopes data **by organization**. An `inmobiliaria` is an org with multiple members; `inmuebles` / `expedientes` carry an `inmobiliaria_id`, and a `miembro_responsable_id` can pin a record to one member. A `propietario` is an individual (no org) scoped by `inmuebles.propietario_id`.

- **Org-level role** is `rol_miembro`, distinct from the RBAC `rol` (all members are RBAC `rol='inmobiliaria'`): `owner` (titular — there can be several), `miembro` (reads + writes org data), `solo_lectura` (read-only). `miembros_ven_todo` on the org decides whether non-owner members see the whole portfolio or only what they created / were assigned.
- **All tenant isolation and the `solo_lectura` write-block are enforced by the API.** The web may hide or render controls, but never rely on a client-side gate for isolation or permissions.
- **Web surface:** team management at [app/(dashboard)/configuracion/equipo](app/(dashboard)/configuracion/equipo/page.tsx), platform-admin org management at [app/(dashboard)/admin/inmobiliarias](app/(dashboard)/admin/inmobiliarias/page.tsx), both through [services/miembrosService.ts](services/miembrosService.ts).
