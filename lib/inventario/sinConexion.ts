/**
 * Captura del inventario sin conexión: el service worker (public/sw-inventario.js) deja guardada la página de cada
 * inventario que se abre con internet, para que abra sin señal y después de cerrar el navegador (2.2). Solo controla
 * /captura-inventario: el resto del sitio no cambia.
 */

import { idsInventariosGuardados } from './almacen'

const CACHE = 'inventario-captura-v1'
const ZONA = '/captura-inventario'
const SW = '/sw-inventario.js'
// Un paréntesis con su pareja es parte del nombre (los de «app/(captura)/…», el código de la propia página); uno suelto
// cierra un «url(…)» del CSS.
const NOMBRE = String.raw`(?:[^"'\s\\()]|\([^"'\s\\()]*\))+`
const ESTATICO = new RegExp(String.raw`/_next/static/${NOMBRE}`, 'g')
// En los datos de React que trae la página, los archivos van sin «/_next/» delante.
const ESTATICO_RSC = new RegExp(String.raw`(?<![\w/])static/(?:chunks|css|media)/${NOMBRE}`, 'g')

const claveDe = (ruta: string) => `${location.origin}${ruta}`

/** Los archivos de /_next/static que nombra una página guardada (en su HTML y en los datos de React que trae). */
export function estaticosNombrados(html: string, origen: string): Set<string> {
  const urls = new Set<string>()
  for (const m of html.matchAll(ESTATICO)) urls.add(`${origen}${m[0]}`)
  for (const m of html.matchAll(ESTATICO_RSC)) urls.add(`${origen}/_next/${m[0]}`)
  return urls
}

/** La dirección sin la consulta (Vercel puede agregar «?dpl=…» a los archivos de una versión). */
const sinConsulta = (url: string) => url.split('?')[0]

/**
 * Lo que se puede quitar de lo guardado para abrir sin señal: las páginas de inventarios que ya no tienen copia en el
 * celular (salvo `rutaActual`) y los JS y CSS de /_next/static que no nombra ninguna página que se queda ni cargó esta
 * página. Las fuentes e imágenes (/_next/static/media) y lo demás no se tocan.
 */
export function sobrantesDeLaCache(o: {
  claves: string[]
  origen: string
  rutaActual: string
  idsGuardados: Set<string>
  /** Los archivos que nombran las páginas que se quedan y los que cargó esta página. */
  usados: (paginas: string[]) => Set<string>
}): string[] {
  const sobran: string[] = []
  const paginas: string[] = []
  for (const clave of o.claves) {
    const ruta = new URL(clave).pathname
    if (!ruta.startsWith(`${ZONA}/`)) continue
    const id = ruta.slice(ZONA.length + 1)
    if (ruta !== o.rutaActual && !o.idsGuardados.has(id)) sobran.push(clave)
    else paginas.push(clave)
  }
  const usados = new Set([...o.usados(paginas)].map(sinConsulta))
  for (const clave of o.claves) {
    const ruta = new URL(clave).pathname
    if (!/^\/_next\/static\/.+\.(?:js|css)$/.test(ruta)) continue
    if (!usados.has(sinConsulta(clave))) sobran.push(clave)
  }
  return sobran
}

/**
 * La caché de la captura crece con cada versión publicada y cada inventario abierto: se quita lo que ya no sirve. Lo de
 * la página abierta (lo que nombra y lo que cargó) siempre se queda.
 */
async function podar(cache: Cache, rutaActual: string, cargados: Set<string>): Promise<void> {
  const idsGuardados = new Set(await idsInventariosGuardados())
  const claves = (await cache.keys()).map((r) => r.url)
  const html = new Map<string, string>()
  for (const clave of claves) {
    if (!new URL(clave).pathname.startsWith(`${ZONA}/`)) continue
    const r = await cache.match(clave)
    if (r) html.set(clave, await r.text())
  }
  const sobran = sobrantesDeLaCache({
    claves,
    origen: location.origin,
    rutaActual,
    idsGuardados,
    usados: (paginas) => {
      const usados = new Set(cargados)
      for (const p of paginas) for (const u of estaticosNombrados(html.get(p) ?? '', location.origin)) usados.add(u)
      return usados
    },
  })
  await Promise.all(sobran.map((clave) => cache.delete(clave)))
}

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
  const nombrados = estaticosNombrados(html, location.origin)

  const cache = await caches.open(CACHE)
  const faltan = async (urls: Iterable<string>) => {
    const lista: string[] = []
    for (const url of urls) if (!(await cache.match(url))) lista.push(url)
    return lista
  }
  await cache.addAll(await faltan(cargados))
  await Promise.all((await faltan(nombrados)).map((url) => cache.add(url).catch(() => undefined)))
  await cache.put(claveDe(ruta), respuesta)
  // Si no se puede podar, lo guardado sigue sirviendo: se intenta la próxima vez.
  await podar(cache, ruta, cargados).catch(() => undefined)
  return 'lista'
}

/** Al cerrar sesión: la página guardada para abrir sin señal se borra (la siguiente cuenta la guarda de nuevo). */
export async function olvidarPaginasGuardadas(): Promise<void> {
  if (typeof caches === 'undefined') return
  await caches.delete(CACHE)
}

/** Pide que el navegador no borre lo guardado cuando le falte espacio (Safari y Chrome pueden negarlo). */
export async function pedirAlmacenamientoPersistente(): Promise<boolean | null> {
  if (!navigator.storage?.persist) return null
  if (await navigator.storage.persisted?.()) return true
  return navigator.storage.persist()
}

/** Menos de esto libre para el sitio (o menos del 10 % de lo que el navegador le da) es poco para guardar fotos sin señal. */
const ESPACIO_MINIMO_BYTES = 200 * 1024 * 1024

/** Si queda poco espacio, con lo que dice el navegador (`navigator.storage.estimate`). Sin datos, no se sabe: false. */
export function quedaPocoEspacio(e: { usage?: number; quota?: number }): boolean {
  if (!e.quota || e.quota <= 0) return false
  const libre = Math.max(0, e.quota - (e.usage ?? 0))
  return libre < ESPACIO_MINIMO_BYTES || libre / e.quota < 0.1
}

/** true si queda poco espacio para guardar fotos sin señal; null si el navegador no lo dice. */
export async function pocoEspacioEnElCelular(): Promise<boolean | null> {
  if (typeof navigator === 'undefined' || !navigator.storage?.estimate) return null
  return quedaPocoEspacio(await navigator.storage.estimate())
}
