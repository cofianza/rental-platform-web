/**
 * Utilidades generales
 * Funciones helper reutilizables
 */

import { type ClassValue, clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'

/**
 * Combina clases de Tailwind CSS sin conflictos
 * Útil para componentes con clases dinámicas
 */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/**
 * Ruta interna para redirigir (?redirect=, ?returnTo=) o null. Se decide con el
 * mismo parser del navegador: "//otro-sitio", "/\otro-sitio" o "/<tab>/otro-sitio"
 * empiezan por "/" pero llevan a otro dominio (redirección abierta, phishing).
 * Devuelve la ruta ya resuelta, no la escrita, y rechaza la que resuelve a
 * "//…": "/..//otro-sitio" queda en el dominio para el navegador, pero el
 * router de Next podía terminar navegando a "//otro-sitio" (auditoría 4-dic).
 */
export function rutaInterna(ruta?: string | null): string | null {
  if (!ruta?.startsWith('/')) return null
  try {
    const u = new URL(ruta, 'https://cofianza.invalid')
    if (u.host !== 'cofianza.invalid' || u.pathname.startsWith('//')) return null
    return u.pathname + u.search + u.hash
  } catch {
    return null
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * Un id (uuid) que llega en la URL (?expediente=, ?property_id=) y se usa para
 * armar una ruta, o null si no lo es: un valor como "../..//otro-sitio" no
 * puede volverse una dirección de otro dominio.
 */
export function idDeUrl(valor?: string | null): string | null {
  return valor && UUID.test(valor) ? valor : null
}

/**
 * Flujo §13 (término único «estudio»): el número guardado es «EXP-2026-0005»
 * (lo pone un trigger y NO cambia); a las personas se les muestra
 * «N.º 2026-0005». Solo presentación: rutas, búsquedas y API siguen con el
 * guardado. Donde el texto no dice ya «Estudio», se antepone. Idempotente.
 */
export function formatNumeroEstudio(numero: string | null | undefined): string {
  return numero ? `N.º ${numero.replace(/^(?:EXP-|N\.[°º] )/i, '')}` : ''
}

/**
 * Genera un ID único simple
 */
export function generateId(): string {
  return Math.random().toString(36).substring(2) + Date.now().toString(36)
}

/**
 * Valida si una cadena es un email válido. Es la misma regla que `z.email()`
 * del API (zod 4): con la anterior, más laxa, los formularios aprobaban
 * «juan@gmail.com.» o «juan..perez@gmail.com», el API los rechazaba después
 * y cada rechazo gastaba uno de los registros permitidos por hora.
 */
export function isValidEmail(email: string): boolean {
  const emailRegex = /^(?!\.)(?!.*\.\.)([A-Za-z0-9_'+.-]*)[A-Za-z0-9_+-]@([A-Za-z0-9][A-Za-z0-9-]*\.)+[A-Za-z]{2,}$/
  return emailRegex.test(email)
}

/**
 * Trunca un texto a un número máximo de caracteres
 */
export function truncate(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text
  return text.slice(0, maxLength) + '...'
}

/**
 * Capitaliza la primera letra de cada palabra
 */
export function capitalize(text: string): string {
  return text
    .toLowerCase()
    .split(' ')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')
}

/**
 * Pausa la ejecución por un tiempo determinado (útil para demos y testing)
 */
export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/**
 * Abre en otra pestaña una URL que se obtiene con un await (enlaces firmados de
 * descarga). Safari de iPhone bloquea el window.open que no ocurre dentro del
 * toque, y tras un await ya no lo es: la pestaña se abre al tocar y recibe la
 * URL cuando llega. Si el navegador no dejó abrirla, se navega en esta misma.
 * Devuelve false si no hubo URL; propaga el error (con la pestaña ya cerrada).
 */
export async function abrirEnPestana(obtenerUrl: () => Promise<string | null | undefined>): Promise<boolean> {
  const pestana = window.open('', '_blank')
  try {
    const url = await obtenerUrl()
    if (!url) {
      pestana?.close()
      return false
    }
    if (pestana) {
      pestana.opener = null
      pestana.location.href = url
    } else {
      window.location.href = url
    }
    return true
  } catch (err) {
    pestana?.close()
    throw err
  }
}

/**
 * Quita de un texto que viene de la API las citas a documentos internos
 * («(Adenda de precios §2.2 a)», «Adenda 1 §2.3: …») y el id de la sesión de
 * pago. La API ya no las escribe, pero las filas guardadas antes (notas del
 * historial de cupos, notificaciones) las conservan.
 */
export function sinReferenciasInternas(texto: string): string {
  return texto
    .replace(/\s*\([^()]*(?:§|Adenda)[^()]*\)/g, '')
    .replace(/(^|[.:]\s+)(?:Adenda|Pol[ií]tica|Flujo)[^§.:]{0,25}§[\d.]+(?:\s?[a-z])?\s*:\s*(\S)/g, (_, antes: string, letra: string) => antes + letra.toUpperCase())
    .replace(/\s+—\s+sesi[oó]n\s+\S+/g, '')
}

/**
 * Filtro de fecha de creación: el API compara created_at (timestamptz) con lo
 * que recibe, y «2026-11-05» solo se lee como 00:00 UTC (las 7 p. m. del día
 * anterior en Colombia): «hoy» quedaba vacío y el día «hasta» por fuera. Se
 * manda el instante completo de Bogotá (UTC−5, sin horario de verano).
 * Lo que no es AAAA-MM-DD pasa tal cual.
 */
export function instanteBogota(fecha: string, extremo: 'inicio' | 'fin'): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return fecha
  return extremo === 'inicio' ? `${fecha}T00:00:00-05:00` : `${fecha}T23:59:59.999-05:00`
}
