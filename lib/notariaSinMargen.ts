/**
 * Decisión de Gerencia del 30-nov-2026 (opción A, sobre la Adenda 6.1 §3 y la Adenda 1 de contratos), ampliada el mismo
 * día: si al resultado del estudio le quedan menos de tres días (lo que necesita la firma digital), el contrato se firma
 * en notaría en lugar de quedar trabado, con el cotejo de identidad aprobado o sin hacerlo (el cotejo solo sirve para la
 * firma digital: ya no se pide). No se cobra nada ni se pide un estudio nuevo. Textos puros (sin React) para el
 * asistente del contrato; la API dice cuándo aplica (`firmaNotariaSinMargenHasta` en el borrador,
 * `notariaSinMargenHasta` sin proceso vivo o con cotejos pendientes) y hasta cuándo se puede registrar (el fin del
 * resultado). `hasta` llega ya formateado (formatDateTime, hora de Colombia). La notaría la paga el
 * arrendatario (Gerencia, 10-dic-2026).
 */

/** Por qué va a notaría (sin nombrar a nadie ni el cotejo): lo mismo que dice la API en el motivo de la notaría. */
export const MOTIVO_SIN_MARGEN =
  'Al resultado del estudio le quedan menos de tres días de vigencia y ya no alcanza el tiempo para la firma digital: el contrato se firmará con firma autenticada en notaría, a costo del arrendatario.'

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

/**
 * Revisión adversaria del 30-nov-2026: en la ventana sin margen (`notaria_sin_margen` del estudio) la API no deja
 * reasignar el estudio a otra propiedad (409: reasignar pide margen para firmar), así que las salidas del canon no lo
 * ofrecen, como ya no ofrecen «Evaluar de nuevo». Queda pactar un canon dentro de lo aprobado. Pura.
 */
export function salidaReasignarDisponible(o: { evaluacionCompletada: boolean; condicionCoarrendatario: boolean; notariaSinMargen: boolean }): boolean {
  return o.evaluacionCompletada && !o.condicionCoarrendatario && !o.notariaSinMargen
}

/**
 * Revisión adversaria (B6): algún cotejo de identidad del contrato quedó pendiente y ya no se pide (`no_requerida`: al
 * resultado le quedan menos de tres días), aunque el contrato todavía no tenga abierto el registro en notaría. Al
 * arrendatario no se le dice «haga el cotejo» (su enlace responde que ya no hace falta): se le dice que firma en notaría.
 */
export function cotejoYaNoRequerido(verificaciones: ReadonlyArray<{ estado?: string; no_requerida?: boolean }>): boolean {
  return verificaciones.some((v) => v.estado === 'pendiente' && v.no_requerida === true)
}

/**
 * Lo que la tarjeta del arrendatario dice de la firma en notaría. Con el contrato ya marcado para notaría
 * (`firma_notaria: true`), manda su motivo: 'sin_margen_auco' = por falta de margen; sin él, por un cotejo no completado
 * («a su costo»), aunque el cotejo de otra persona haya quedado pendiente y ya no se pida. Sin esa marca (quien tramita
 * todavía no lo preparó para notaría), un cotejo pendiente que ya no se pide lo anticipa: notaría por falta de margen. Pura.
 */
export function notariaParaArrendatario(o: {
  firmaNotaria: boolean
  motivo?: string | null
  verificaciones: ReadonlyArray<{ estado?: string; no_requerida?: boolean }>
}): { enNotaria: boolean; sinMargen: boolean } {
  if (o.firmaNotaria) return { enNotaria: true, sinMargen: o.motivo === 'sin_margen_auco' }
  const sinCotejo = cotejoYaNoRequerido(o.verificaciones)
  return { enNotaria: sinCotejo, sinMargen: sinCotejo }
}
