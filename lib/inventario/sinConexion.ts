/**
 * Captura del inventario sin conexión: el service worker (public/sw-inventario.js) deja guardada la página de cada
 * inventario que se abre con internet, para que abra sin señal y después de cerrar el navegador (2.2). Solo controla
 * /captura-inventario: el resto del sitio no cambia.
 */

const CACHE = 'inventario-captura-v1'
const ZONA = '/captura-inventario'
const SW = '/sw-inventario.js'
const ESTATICO = /\/_next\/static\/[^"'\s\\)]+/g
// En los datos de React que trae la página, los archivos van sin «/_next/» delante.
const ESTATICO_RSC = /(?<![\w/])static\/(?:chunks|css|media)\/[^"'\s\\)]+/g

const claveDe = (ruta: string) => `${location.origin}${ruta}`

export async function paginaGuardada(ruta: string): Promise<boolean> {
  if (!('caches' in window)) return false
  const cache = await caches.open(CACHE)
  return (await cache.match(claveDe(ruta))) !== undefined
}

/**
 * 'lista': abre sin conexión. 'sin_sesion': no se pudo guardar porque la sesión se cerró. 'no_soportado': el navegador
 * no lo permite. 'no_disponible': todavía no se pudo (sin señal, Cofianza ocupada, un archivo que no bajó); se reintenta.
 */
export type PreparacionSinConexion = 'lista' | 'sin_sesion' | 'no_soportado' | 'no_disponible'

const segunCopia = async (ruta: string, sinCopia: PreparacionSinConexion): Promise<PreparacionSinConexion> =>
  (await paginaGuardada(ruta)) ? 'lista' : sinCopia

/**
 * Registra el service worker y guarda la página `ruta` con los archivos que usa. Sin internet no hay nada que
 * guardar: dice si ya estaba guardada.
 */
export async function prepararSinConexion(ruta: string): Promise<PreparacionSinConexion> {
  if (!('serviceWorker' in navigator) || !('caches' in window)) return 'no_soportado'
  await navigator.serviceWorker.register(SW, { scope: ZONA })
  await navigator.serviceWorker.ready
  if (!navigator.onLine) return segunCopia(ruta, 'no_disponible')

  const respuesta = await fetch(ruta, { credentials: 'same-origin', cache: 'no-store' })
  // Sin sesión el proxy redirige al ingreso: eso no se guarda como si fuera la página.
  if (respuesta.redirected) return segunCopia(ruta, 'sin_sesion')
  if (!respuesta.ok) return segunCopia(ruta, 'no_disponible')
  const html = await respuesta.clone().text()

  // Los archivos de esta carga (JS, CSS, fuentes) los pidió la página antes de que el service worker la controlara:
  // se guardan a mano y tienen que quedar todos. Los que solo nombra la página (p. ej. los que carga después) se
  // intentan uno por uno. Los siguientes los guarda el service worker.
  const cargados = new Set<string>()
  for (const r of performance.getEntriesByType('resource')) {
    if (r.name.startsWith(`${location.origin}/_next/static/`)) cargados.add(r.name)
  }
  const nombrados = new Set<string>()
  for (const m of html.matchAll(ESTATICO)) nombrados.add(`${location.origin}${m[0]}`)
  for (const m of html.matchAll(ESTATICO_RSC)) nombrados.add(`${location.origin}/_next/${m[0]}`)

  const cache = await caches.open(CACHE)
  const faltan = async (urls: Iterable<string>) => {
    const lista: string[] = []
    for (const url of urls) if (!(await cache.match(url))) lista.push(url)
    return lista
  }
  await cache.addAll(await faltan(cargados))
  await Promise.all((await faltan(nombrados)).map((url) => cache.add(url).catch(() => undefined)))
  await cache.put(claveDe(ruta), respuesta)
  return 'lista'
}

/** Pide que el navegador no borre lo guardado cuando le falte espacio (Safari y Chrome pueden negarlo). */
/** Al cerrar sesión: la página guardada para abrir sin señal se borra (la siguiente cuenta la guarda de nuevo). */
export async function olvidarPaginasGuardadas(): Promise<void> {
  if (typeof caches === 'undefined') return
  await caches.delete(CACHE)
}

export async function pedirAlmacenamientoPersistente(): Promise<boolean | null> {
  if (!navigator.storage?.persist) return null
  if (await navigator.storage.persisted?.()) return true
  return navigator.storage.persist()
}
