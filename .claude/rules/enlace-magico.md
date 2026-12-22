---
paths:
  - "app/(auth)/**"
  - "services/authService.ts"
---

# Enlace mágico

- **Magic link (`/auth/confirmar`):** redeeming the link (`authService.canjearEnlaceMagico`) does NOT adopt the session. The page waits for the store to be initialized, shows «Va a entrar como <email from the API response>» (never from the URL), warns when another account is open in the browser and asks to confirm: «Sí, soy yo» closes the other account only then, calls `adoptarSesion` and `registrarAceptacionEnlaceMagico` (M7 terms, recorded by the API with the confirmer's IP); «No soy yo» calls `descartarSesionEmitida` (`POST /auth/logout` with the new session's bearer via plain `fetch`, never touching the store, `hp-rt` or the cookie).
