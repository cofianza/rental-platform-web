/**
 * Memoria breve del aviso de estudios bloqueados por documento (BloqueosPendientesBanner). El aviso preguntaba a la
 * API en cada cambio de pantalla; la respuesta «sin bloqueos» ahora se recuerda un minuto. Pura.
 *
 * Solo se recuerda la respuesta VACÍA. Con un bloqueo en la respuesta se sigue preguntando en cada cambio de
 * pantalla: además de corregir el documento o reenviar el enlace (que avisan al aviso con su evento), un bloqueo
 * también deja de estar pendiente al cerrar o rechazar el estudio, pasarlo a otra persona o marcarlo de prueba, y
 * tras esas acciones lo único que refresca el aviso es el cambio de pantalla. Así nunca se muestra de memoria un
 * bloqueo que la propia persona (u otra de su equipo) ya resolvió.
 */

/** Cuánto vale la respuesta «sin bloqueos». */
export const MEMORIA_SIN_BLOQUEOS_MS = 60_000

export interface UltimaRespuestaBloqueos {
  /** La persona con la que se pidió: la memoria no pasa de una cuenta a otra. */
  usuario: string
  /** Cuándo se pidió (Date.now()): el minuto cuenta desde la petición, no desde que llegó la respuesta. */
  hora: number
  /** Cuántos bloqueos trajo. */
  total: number
}

/** ¿Se puede saltar la consulta en este cambio de pantalla? Solo con una respuesta vacía, de la misma persona y de hace menos de un minuto. */
export function puedeOmitirConsulta(ultima: UltimaRespuestaBloqueos | null, usuario: string | null | undefined, ahora: number): boolean {
  if (!ultima || !usuario || ultima.usuario !== usuario) return false
  if (ultima.total > 0) return false
  const edad = ahora - ultima.hora
  // Un reloj que retrocede (edad negativa) no alarga la memoria.
  return edad >= 0 && edad < MEMORIA_SIN_BLOQUEOS_MS
}

/**
 * Cuánto falta para que venza la memoria (ms, nunca negativo ni más de un minuto). Quien omite la consulta la deja
 * programada para ese momento: así el minuto es un tope de verdad aunque la persona no vuelva a cambiar de pantalla.
 */
export function esperaHastaVencer(ultima: UltimaRespuestaBloqueos, ahora: number): number {
  const resto = MEMORIA_SIN_BLOQUEOS_MS - (ahora - ultima.hora)
  return Math.min(MEMORIA_SIN_BLOQUEOS_MS, Math.max(0, resto))
}
