/**
 * Lo que decide la pantalla pública del segundo firmante (/coarrendatario/[token])
 * antes de pintar nada. Puro, sin React.
 */

/** Pantalla final de quien ya salió del estudio: en usted, sin culpa ni motivo. */
export const TEXTO_YA_NO_HACE_PARTE = 'Ya no hace parte de este estudio. No tiene que hacer nada.'

/** La API responde así el enlace de un segundo firmante que ya salió del estudio. */
const CODIGO_RETIRADO = 'COARRENDATARIO_RETIRADO'

/** ¿El error de la API dice que esta persona ya no hace parte del estudio? */
export function esInvitacionRetirada(err: unknown): boolean {
  const e = err as { statusCode?: unknown; code?: unknown } | null
  return !!e && e.statusCode === 410 && e.code === CODIGO_RETIRADO
}

/**
 * ¿El enlace ya no existe? La API rota el token al reenviar la invitación, cancelarla, cerrar el estudio o con
 * «no soy esa persona», y el token viejo responde 404 (un fallo de la base es 503, no esto).
 */
export function esEnlaceReemplazado(err: unknown): boolean {
  const e = err as { statusCode?: unknown; code?: unknown } | null
  return !!e && e.statusCode === 404 && e.code === 'COARRENDATARIO_NOT_FOUND'
}

/**
 * ¿La invitación ya no se puede responder, sin ser un enlace viejo? Venció sin respuesta, o el estudio siguió sin
 * segundo firmante. La API manda el motivo en el mensaje (400); esto da el título de la pantalla final, o null.
 */
export function tituloInvitacionCerrada(err: unknown): string | null {
  const e = err as { statusCode?: unknown; code?: unknown } | null
  if (!e || e.statusCode !== 400) return null
  if (e.code === 'TOKEN_EXPIRED') return 'Invitación vencida'
  // Como la llaman la tarjeta de quien tramita y el correo al invitado («quedó sin efecto»).
  if (e.code === 'COARRENDATARIO_INVITACION_NO_VIGENTE' || e.code === 'COARRENDATARIO_CANAL_PROPIETARIO') {
    return 'Invitación sin efecto'
  }
  return null
}

/**
 * ¿Ya respondió la invitación por otro lado (otra pestaña, el otro enlace del correo o del WhatsApp)? La API responde
 * 400 al aceptar, declinar, comprobar el documento, reportarlo o decir «no soy esa persona»; la lectura muestra en qué
 * quedó.
 */
export function esInvitacionYaProcesada(err: unknown): boolean {
  const e = err as { statusCode?: unknown; code?: unknown } | null
  return !!e && e.statusCode === 400 && e.code === 'COARRENDATARIO_YA_PROCESADA'
}

export type FaseInicialInvitacion = 'lista' | 'aceptado' | 'rechazado' | 'retirado' | 'en_curso'

/**
 * Una aceptación que todavía no termina de registrarse (la API la marca `aceptacion_en_curso`): o termina, o pasados
 * unos minutos la invitación vuelve a quedar para responder. Ni «Ya aceptó» ni el formulario, que diría «ya fue
 * procesada».
 */
export const TITULO_ACEPTACION_EN_CURSO = 'Estamos registrando su aceptación'
export const TEXTO_ACEPTACION_EN_CURSO =
  'Puede tardar unos minutos. Vuelva a abrir este enlace más tarde: si quedó registrada, lo verá aquí; si no, podrá responder de nuevo mientras la invitación siga vigente.'
/** Declinó, dijo «no soy esa persona» o reportó su documento mientras se registraba una aceptación con el mismo enlace. */
export const AVISO_RESPUESTA_NO_REGISTRADA =
  'No registramos su respuesta: con este enlace ya se está registrando una aceptación.'

/**
 * La pantalla con que abre el enlace según el estado de la invitación. Quien ya salió nunca ve el formulario, y una
 * aceptación en curso tampoco.
 */
export function faseInicialInvitacion(estado: string, aceptacionEnCurso = false): FaseInicialInvitacion {
  if (estado === 'retirado') return 'retirado'
  if (aceptacionEnCurso) return 'en_curso'
  if (estado === 'aceptado' || estado === 'estudio_completado') return 'aceptado'
  if (estado === 'rechazado_invitacion') return 'rechazado'
  return 'lista'
}
