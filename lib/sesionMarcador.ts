/**
 * Cookie marcador de sesión (`hp-session`): la escribe authService tras iniciar sesión y la lee proxy.ts para proteger
 * las rutas del panel. No es una credencial, solo dice «en este navegador hay una sesión abierta».
 *
 * Se lee en el NAVEGADOR. Leerla en el servidor con `cookies()` de next/headers desde app/not-found.tsx o
 * app/layout.tsx vuelve dinámicas TODAS las rutas: ninguna página se sirve estática (revisión de optimización del
 * 7-dic-2026). lib/sesionMarcador.test.ts lo vigila.
 */
export const MARCADOR_SESION = 'hp-session'

/** ¿El texto de `document.cookie` trae el marcador? Pura. */
export function tieneMarcadorDeSesion(cookies: string): boolean {
  return cookies.split(';').some((par) => par.trim().split('=')[0] === MARCADOR_SESION)
}

/** En el navegador; en el servidor (o sin acceso a las cookies) no hay sesión que leer. */
export function haySesionEnEsteNavegador(): boolean {
  try {
    return tieneMarcadorDeSesion(document.cookie)
  } catch {
    return false
  }
}
