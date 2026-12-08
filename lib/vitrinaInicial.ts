/**
 * Primera carga de la vitrina leída en el servidor (revisión de optimización 7-dic, D6).
 *
 * Antes, /vitrina y la sección de la portada pedían los inmuebles DESPUÉS de cargar el JavaScript:
 * el visitante veía tarjetas vacías mientras el navegador iba a la API. Ahora el servidor de la web
 * los trae y los recuerda 20 s (VITRINA_REVALIDAR_S), así que llegan con la página. Solo la vista
 * sin filtros (la primera página, las más recientes): un enlace con filtros los pide como siempre.
 * Si la API no responde en ESPERA_MS, nada se rompe: el navegador los pide como antes.
 */

import {
  getPublicProperties,
  getPublicPropertyFilters,
  type PublicProperty,
  type PublicPropertyFilters,
} from '@/services/publicPropertiesService'

/**
 * Corto a propósito: quien acaba de publicar (o arrendar) entra a la vitrina a verlo. La ficha de
 * cada inmueble nunca se guarda.
 */
export const VITRINA_REVALIDAR_S = 20
/** Inmuebles por página de la grilla de /vitrina (la lectura inicial usa el mismo). */
export const LIMITE_GRILLA_VITRINA = 12
const ESPERA_MS = 3000

export interface PaginaVitrina {
  data: PublicProperty[]
  meta: { total: number; page: number; limit: number; totalPages: number }
}

export interface VitrinaInicial {
  /** La primera página sin filtros, o null si no se pudo leer. */
  lista: PaginaVitrina | null
  /** Las opciones de los filtros, o null si no se pudieron leer. */
  filtros: PublicPropertyFilters | null
}

const LECTURA = { revalidar: VITRINA_REVALIDAR_S, esperaMs: ESPERA_MS }

export async function leerVitrinaInicial(limite = LIMITE_GRILLA_VITRINA): Promise<VitrinaInicial> {
  const [lista, filtros] = await Promise.all([
    getPublicProperties({ page: 1, limit: limite, sortBy: 'created_at', sortOrder: 'desc' }, LECTURA).catch(() => null),
    getPublicPropertyFilters(LECTURA).catch(() => null),
  ])
  return { lista, filtros }
}

/** Los más recientes para la portada, o null si no se pudieron leer. */
export async function leerRecientesPortada(cuantos: number): Promise<PublicProperty[] | null> {
  try {
    const r = await getPublicProperties({ limit: cuantos, sortBy: 'created_at', sortOrder: 'desc' }, LECTURA)
    return r.data
  } catch {
    return null
  }
}
