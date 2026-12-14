/*
 * Service worker de la captura del inventario (módulo de inventario v1.1, numeral 2.2).
 * Se registra con alcance /captura-inventario: no controla ninguna otra página del sitio.
 *
 * - La página de cada inventario: primero la red (para tener siempre la versión publicada) y, sin señal o si la red
 *   tarda, la copia guardada de esa misma dirección. Nunca se guarda una redirección (p. ej. al ingreso) ni un error.
 * - Los archivos de Next (/_next/static, con nombre único por versión): primero lo guardado; lo que falta se pide y se guarda.
 * - Todo lo demás (la API, las fotos, otros sitios) pasa directo.
 */

const CACHE = 'inventario-captura-v1'
const ZONA = '/captura-inventario'
const ESPERA_RED_MS = 4000

self.addEventListener('install', () => self.skipWaiting())

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const nombres = await caches.keys()
      await Promise.all(nombres.filter((n) => n.startsWith('inventario-captura-') && n !== CACHE).map((n) => caches.delete(n)))
      await self.clients.claim()
    })(),
  )
})

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== self.location.origin) return

  if (req.mode === 'navigate' && (url.pathname === ZONA || url.pathname.startsWith(`${ZONA}/`))) {
    event.respondWith(paginaPrimeroRed(event, req, url))
    return
  }
  if (url.pathname.startsWith('/_next/static/') || url.pathname === '/icon.svg') {
    event.respondWith(guardadoPrimero(req))
  }
})

const guardable = (respuesta) => respuesta.ok && !respuesta.redirected && respuesta.type === 'basic'

async function paginaPrimeroRed(event, req, url) {
  const cache = await caches.open(CACHE)
  const clave = url.origin + url.pathname
  const red = fetch(req)
  // Si la red responde después de la espera, la copia se actualiza igual.
  event.waitUntil(
    red
      .then((respuesta) => (guardable(respuesta) ? cache.put(clave, respuesta.clone()) : undefined))
      .catch(() => undefined),
  )
  try {
    return await Promise.race([
      red.then((respuesta) => respuesta.clone()),
      new Promise((_, reject) => setTimeout(() => reject(new Error('sin respuesta')), ESPERA_RED_MS)),
    ])
  } catch {
    const guardada = await cache.match(clave)
    if (guardada) return guardada
    return new Response(
      '<!doctype html><html lang="es-CO"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Sin conexión | Cofianza</title><p style="font-family:sans-serif;padding:24px">Sin conexión. Abra este inventario una vez con internet para poder usarlo sin señal.</p>',
      { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } },
    )
  }
}

async function guardadoPrimero(req) {
  const cache = await caches.open(CACHE)
  const guardado = await cache.match(req)
  if (guardado) return guardado
  const respuesta = await fetch(req)
  if (respuesta.ok) await cache.put(req, respuesta.clone())
  return respuesta
}
