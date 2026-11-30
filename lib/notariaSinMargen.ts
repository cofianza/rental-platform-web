/**
 * Decisión de Gerencia del 30-nov-2026 (opción A, sobre la Adenda 6.1 §3 y la Adenda 1 de contratos): si las personas
 * arrendatarias aprobaron el cotejo de identidad cuando al resultado del estudio le quedan menos de tres días (lo que
 * necesita la firma digital), el contrato se firma en notaría en lugar de quedar trabado. Las personas ya están
 * aprobadas: no se les cobra nada ni se pide un estudio nuevo. Textos puros (sin React) para el asistente del contrato;
 * la API dice cuándo aplica (`firmaNotariaSinMargenHasta` en el borrador, `notariaSinMargenHasta` sin proceso vivo) y
 * hasta cuándo se puede registrar (el fin del resultado). `hasta` llega ya formateado (formatDateTime, hora de Colombia).
 */

/** Por qué va a notaría (sin nombrar a nadie): lo mismo que dice la API en el motivo de la notaría. */
export const MOTIVO_SIN_MARGEN =
  'El cotejo de identidad ya está aprobado, pero al resultado del estudio le quedan menos de tres días de vigencia y ya no alcanza el tiempo para la firma digital: el contrato se firmará con firma autenticada en notaría.'

/** Qué hacer y hasta cuándo: descargarlo, autenticarlo y registrarlo con la fecha del sello antes del fin del resultado. */
export function pasosNotariaSinMargen(hasta: string): string {
  return `Después de prepararlo, lo descarga, lo hace autenticar en notaría y lo registra aquí con la fecha del sello antes del ${hasta} (hora de Colombia); la fianza se activa con ese registro. No hace falta un estudio nuevo.`
}

/** El aviso completo (confirmación de «Enviar a firma», «Reenviar a firma» o «Reintentar»). */
export function avisoNotariaSinMargen(hasta: string): string {
  return `${MOTIVO_SIN_MARGEN} ${pasosNotariaSinMargen(hasta)}`
}

/** Lo mismo para quien solo consulta (no puede prepararlo ni registrarlo): lo hace la inmobiliaria. */
export function avisoNotariaSinMargenSoloLectura(hasta: string): string {
  return `${MOTIVO_SIN_MARGEN} La inmobiliaria debe prepararlo y registrarlo con la fecha del sello antes del ${hasta} (hora de Colombia). No hace falta un estudio nuevo.`
}

/**
 * Mientras faltan cotejos y ya no queda margen: cuando terminen (aprobados o no), el contrato se firma en notaría. No
 * dice quién paga la notaría (con el cotejo aprobado no está decidido).
 */
export function textoEsperaCotejoSinMargen(hasta: string): string {
  return `Al resultado del estudio le quedan menos de tres días de vigencia y ya no alcanza el tiempo para la firma digital: cuando terminen el cotejo, el contrato se firmará con firma autenticada en notaría y se registra aquí con la fecha del sello antes del ${hasta} (hora de Colombia). No hace falta un estudio nuevo.`
}
