/*
 * Service worker de la prueba sin conexión del inventario (documento técnico v1.1, numeral 2.3).
 * Se registra con alcance /prueba-inventario: no controla ninguna otra página del sitio.
 *
 * - La página: primero la red (para tener siempre la versión publicada) y, sin señal, la copia guardada.
 * - Los archivos de Next (/_next/static, con nombre único por versión): primero lo guardado; lo que falta se pide y se guarda.
 * - Todo lo demás (la API, otros sitios) pasa directo.
 */

const CACHE = 'inventario-prueba-v1'
const PAGINA = '/prueba-inventario'
const ESPERA_RED_MS = 4000

self.addEventListener('install', () => self.skipWaiting())

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const nombres = await caches.keys()
      await Promise.all(nombres.filter((n) => n.startsWith('inventario-prueba-') && n !== CACHE).map((n) => caches.delete(n)))
      await self.clients.claim()
    })(),
  )
})

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== self.location.origin) return

  if (req.mode === 'navigate' && url.pathname.startsWith(PAGINA)) {
    event.respondWith(paginaPrimeroRed(req))
    return
  }
  if (url.pathname.startsWith('/_next/static/') || url.pathname === '/icon.svg') {
    event.respondWith(guardadoPrimero(req))
  }
})

async function paginaPrimeroRed(req) {
  const cache = await caches.open(CACHE)
  try {
    const respuesta = await Promise.race([
      fetch(req),
      new Promise((_, reject) => setTimeout(() => reject(new Error('sin respuesta')), ESPERA_RED_MS)),
    ])
    if (respuesta.ok) await cache.put(PAGINA, respuesta.clone())
    return respuesta
  } catch {
    const guardada = await cache.match(PAGINA)
    if (guardada) return guardada
    return new Response(
      '<!doctype html><html lang="es-CO"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Sin conexión | Cofianza</title><p style="font-family:sans-serif;padding:24px">Sin conexión. Abra esta página una vez con internet para poder usarla sin señal.</p>',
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
