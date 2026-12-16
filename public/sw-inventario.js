/*
 * Service worker de la captura del inventario (módulo de inventario v1.1, numeral 2.2).
 * Se registra con alcance /captura-inventario: no controla ninguna otra página del sitio.
 *
 * - La página de cada inventario: primero la red (para tener siempre la versión publicada). Con una copia guardada de esa
 *   misma dirección, se usa la copia si no hay señal, si la red tarda más de 4 s o si el servidor falla (5xx); sin copia,
 *   se espera a la red lo que tarde. Nunca se guarda una redirección (p. ej. al ingreso) ni un error.
 * - Los archivos de Next (/_next/static, con nombre único por versión): primero lo guardado; lo que falta se pide y se guarda.
 * - Todo lo demás (la API, las fotos, otros sitios) pasa directo.
 * - Lo que ya no sirve (páginas de inventarios que ya no tienen copia en el celular y JS o CSS de versiones anteriores
 *   que ninguna página guardada nombra) lo quita la página cada vez que se guarda (`podar` en lib/inventario/sinConexion.ts):
 *   aquí no se sabe qué inventarios siguen guardados en el celular.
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

const sinConexion = () =>
  new Response(
    '<!doctype html><html lang="es-CO"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Sin conexión | Cofianza</title><p style="font-family:sans-serif;padding:24px">No se pudo cargar la página. Revise la señal y vuelva a cargarla. Para usarla sin señal, ábrala una vez con internet.</p>',
    { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } },
  )

async function paginaPrimeroRed(event, req, url) {
  const red = fetch(req)
  // Sin señal falla enseguida: se maneja más abajo (esto solo evita el aviso de rechazo sin atender mientras tanto).
  red.catch(() => undefined)
  const cache = await caches.open(CACHE)
  const clave = url.origin + url.pathname
  const guardada = await cache.match(clave)
  // Si la red responde después de la espera, la copia se actualiza igual.
  event.waitUntil(
    red
      .then((respuesta) => (guardable(respuesta) ? cache.put(clave, respuesta.clone()) : undefined))
      .catch(() => undefined),
  )
  // Sin copia no hay con qué reemplazarla: se espera a la red (con señal débil puede tardar).
  if (!guardada) {
    try {
      return await red.then((respuesta) => respuesta.clone())
    } catch {
      return sinConexion()
    }
  }
  try {
    const respuesta = await Promise.race([
      red.then((r) => r.clone()),
      new Promise((_, reject) => setTimeout(() => reject(new Error('sin respuesta')), ESPERA_RED_MS)),
    ])
    // El servidor falló: mejor la copia que una página de error.
    return respuesta.status >= 500 ? guardada : respuesta
  } catch {
    return guardada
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
