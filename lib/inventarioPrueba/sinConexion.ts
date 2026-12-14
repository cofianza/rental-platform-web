/**
 * Prueba sin conexión del inventario: el service worker (public/sw-inventario-prueba.js) deja la página guardada para
 * que abra sin señal, también después de cerrar el navegador. Solo controla /prueba-inventario: el resto del sitio no
 * cambia.
 */

export const CACHE_PAGINA = 'inventario-prueba-v1'
export const RUTA_PAGINA = '/prueba-inventario'
const SW = '/sw-inventario-prueba.js'

/**
 * Registra el service worker y guarda la página con todos los archivos que cargó. Devuelve true si quedó lista para
 * abrir sin conexión. Sin internet no hay nada que guardar: devuelve lo que ya estaba.
 */
export async function prepararSinConexion(): Promise<boolean> {
  if (!('serviceWorker' in navigator) || !('caches' in window)) return false
  await navigator.serviceWorker.register(SW, { scope: RUTA_PAGINA })
  await navigator.serviceWorker.ready
  if (!navigator.onLine) return paginaGuardada()

  // Los archivos de esta carga (JS, CSS, fuentes) los pidió la página antes de que el service worker la controlara:
  // se guardan a mano. Los siguientes los guarda él mismo.
  const propios = performance
    .getEntriesByType('resource')
    .map((r) => r.name)
    .filter((url) => url.startsWith(`${location.origin}/_next/static/`))
  const cache = await caches.open(CACHE_PAGINA)
  await cache.addAll([RUTA_PAGINA, ...new Set(propios)])
  return true
}

export async function paginaGuardada(): Promise<boolean> {
  if (!('caches' in window)) return false
  const cache = await caches.open(CACHE_PAGINA)
  return (await cache.match(RUTA_PAGINA)) !== undefined
}

/** Pide que el navegador no borre lo guardado cuando le falte espacio (Safari y Chrome pueden negarlo). */
export async function pedirAlmacenamientoPersistente(): Promise<boolean | null> {
  if (!navigator.storage?.persist) return null
  if (await navigator.storage.persisted?.()) return true
  return navigator.storage.persist()
}

export async function espacioUsado(): Promise<{ usadoMb: number; cuotaMb: number } | null> {
  if (!navigator.storage?.estimate) return null
  const { usage, quota } = await navigator.storage.estimate()
  if (usage === undefined || quota === undefined) return null
  return { usadoMb: usage / 1_048_576, cuotaMb: quota / 1_048_576 }
}
