/**
 * La observación que quien firma está escribiendo en el enlace del inventario, guardada en el navegador para no perderla
 * si la página se recarga. Va en sessionStorage: dura lo que la pestaña y no queda en un celular prestado. Las fotos no
 * se guardan, solo cuántas había, para poder decirlo. Nunca lanza: sin almacenamiento no hay borrador.
 */

export interface BorradorObservacion {
  destino_id: string
  texto: string
  /** Cuántas fotos había tomado. */
  fotos: number
  /** Con qué id y hora se intentó enviar: al reintentar después de recargar, la API reconoce la misma observación. */
  enviada: { id: string; creada_en: string } | null
}

const clave = (token: string) => `cofianza_observacion_${token}`
const esTexto = (v: unknown): v is string => typeof v === 'string'

/** Lo guardado, si se puede leer y hay algo que recuperar. */
export function interpretarBorrador(crudo: string | null): BorradorObservacion | null {
  if (!crudo) return null
  try {
    const b = JSON.parse(crudo) as Partial<BorradorObservacion> | null
    if (!b || !esTexto(b.destino_id) || !esTexto(b.texto)) return null
    const fotos = typeof b.fotos === 'number' && b.fotos > 0 ? b.fotos : 0
    if (!b.texto.trim() && !fotos) return null
    const e = b.enviada
    return {
      destino_id: b.destino_id,
      texto: b.texto,
      fotos,
      enviada: e && esTexto(e.id) && esTexto(e.creada_en) ? { id: e.id, creada_en: e.creada_en } : null,
    }
  } catch {
    return null
  }
}

type Llegada = { id: string; texto: string; fotos: ReadonlyArray<unknown> }
const mismoTexto = (a: string, b: string) => a.replace(/\s+/g, ' ').trim() === b.replace(/\s+/g, ' ').trim()

/**
 * El borrador con el que se sigue al volver a la página, o null si no hay que retomarlo: aquello sobre lo que era ya no
 * está, o la observación sí llegó a Cofianza (volvería a enviarse). Si llegó y después cambió el texto, lo nuevo se
 * retoma como otra observación.
 */
export function retomarBorrador(
  b: BorradorObservacion,
  destinos: ReadonlySet<string>,
  observaciones: ReadonlyArray<Llegada>,
): BorradorObservacion | null {
  if (!destinos.has(b.destino_id)) return null
  const llego = b.enviada && observaciones.find((o) => o.id === b.enviada?.id)
  if (!llego) return b
  return b.texto.trim() && !mismoTexto(b.texto, llego.texto) ? { ...b, enviada: null } : null
}

/** ¿La observación llegó a Cofianza, pero no todas las fotos que llevaba? */
export const faltaronFotos = (b: BorradorObservacion, observaciones: ReadonlyArray<Llegada>): boolean => {
  const llego = b.enviada && observaciones.find((o) => o.id === b.enviada?.id)
  return !!llego && b.fotos > llego.fotos.length
}

export function leerBorrador(token: string): BorradorObservacion | null {
  try {
    return interpretarBorrador(sessionStorage.getItem(clave(token)))
  } catch {
    return null
  }
}

export function guardarBorrador(token: string, b: BorradorObservacion): void {
  try {
    if (b.texto.trim() || b.fotos) sessionStorage.setItem(clave(token), JSON.stringify(b))
    else sessionStorage.removeItem(clave(token))
  } catch {
    // sin sessionStorage: al recargar se pierde, como antes
  }
}

export function borrarBorrador(token: string): void {
  try {
    sessionStorage.removeItem(clave(token))
  } catch {
    // nada que borrar
  }
}
