/**
 * Decisión de Gerencia del 30-nov-2026 (opción A, sobre la Adenda 6.1 §3 y la Adenda 1 de contratos), ampliada el mismo
 * día: si al resultado del estudio le quedan menos de tres días (lo que necesita la firma digital), el contrato se firma
 * en notaría en lugar de quedar trabado, con el cotejo de identidad aprobado o sin hacerlo (el cotejo solo sirve para la
 * firma digital: ya no se pide). No se cobra nada ni se pide un estudio nuevo. Textos puros (sin React) para el
 * asistente del contrato; la API dice cuándo aplica (`firmaNotariaSinMargenHasta` en el borrador,
 * `notariaSinMargenHasta` sin proceso vivo o con cotejos pendientes) y hasta cuándo se puede registrar (el fin del
 * resultado). `hasta` llega ya formateado (formatDateTime, hora de Colombia). No dicen quién paga la notaría (no está
 * decidido).
 */

/** Por qué va a notaría (sin nombrar a nadie ni el cotejo): lo mismo que dice la API en el motivo de la notaría. */
export const MOTIVO_SIN_MARGEN =
  'Al resultado del estudio le quedan menos de tres días de vigencia y ya no alcanza el tiempo para la firma digital: el contrato se firmará con firma autenticada en notaría.'

/** Qué hacer y hasta cuándo: descargarlo, autenticarlo y registrarlo con la fecha del sello antes del fin del resultado. */
export function pasosNotariaSinMargen(hasta: string): string {
  return `Después de prepararlo, lo descarga, lo hace autenticar en notaría y lo registra aquí con la fecha del sello antes del ${hasta} (hora de Colombia); la fianza se activa con ese registro. No hace falta un estudio nuevo.`
}

/** El aviso completo (confirmación de «Enviar a firma», «Reenviar a firma» o «Preparar para notaría»). */
export function avisoNotariaSinMargen(hasta: string): string {
  return `${MOTIVO_SIN_MARGEN} ${pasosNotariaSinMargen(hasta)}`
}

/** Lo mismo para quien solo consulta (no puede prepararlo ni registrarlo): lo hace la inmobiliaria. */
export function avisoNotariaSinMargenSoloLectura(hasta: string): string {
  return `${MOTIVO_SIN_MARGEN} La inmobiliaria debe prepararlo y registrarlo con la fecha del sello antes del ${hasta} (hora de Colombia). No hace falta un estudio nuevo.`
}

/**
 * Con cotejos pendientes cuando se acaba el margen: ya no hacen falta (en notaría la identidad la verifica el notario).
 * Va antes del aviso, en el contrato EN FIRMA. `pendientes` = cuántas personas no lo habían hecho.
 */
export function textoCotejoYaNoHaceFalta(pendientes: number): string {
  return pendientes > 1
    ? 'Ya no hacen falta los cotejos de identidad que faltaban: solo sirven para la firma digital, que ya no alcanza.'
    : 'Ya no hace falta el cotejo de identidad que faltaba: solo sirve para la firma digital, que ya no alcanza.'
}
