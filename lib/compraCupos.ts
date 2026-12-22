/**
 * Compra de un paquete de cupos que todavía no se confirma: cuándo se anuncia «en proceso» y qué se dice al volver de
 * Mercado Pago. Puro (con pruebas): los cupos los acredita la API, aquí solo se decide el texto.
 */

/**
 * ¿Se anuncia como compra en proceso? Lo dice la API (`en_proceso`): una compra abandonada queda «pendiente» para
 * siempre y avisarla por meses hacía dudar de compras que sí entraron. Con una API anterior, toda pendiente.
 */
export function compraEnProceso(c: { estado: string; en_proceso?: boolean }): boolean {
  return c.en_proceso ?? c.estado === 'pendiente'
}

/**
 * El aviso al volver de Mercado Pago. `estadoCompra`: el de la compra releída después de conciliar (ausente = no se
 * pudo leer). Nunca afirma un pago que la API no confirmó, ni un rechazo: por «failed» también vuelve quien abandona.
 */
export function avisoVueltaCompra(
  status: string | null | undefined,
  estadoCompra?: string | null,
): { tono: 'success' | 'info'; texto: string } | null {
  if (status === 'success' && estadoCompra === 'completado') {
    return { tono: 'success', texto: 'Pago confirmado: los cupos ya están en su saldo.' }
  }
  const noSeCompleto =
    status === 'failed' ||
    status === 'cancelled' ||
    (status === 'success' && (estadoCompra === 'fallido' || estadoCompra === 'cancelado'))
  if (noSeCompleto) {
    return { tono: 'info', texto: 'No se completó el pago. Si quiere los cupos, retome la compra si aparece en proceso o compre otro paquete.' }
  }
  if (status === 'success' && !estadoCompra) {
    return {
      tono: 'info',
      texto: 'No pudimos comprobar su compra. Si ya pagó, no compre otra vez: los cupos entran a su saldo cuando se confirme el pago.',
    }
  }
  if (status === 'success' || status === 'pending') {
    return {
      tono: 'info',
      texto: 'Su pago todavía no se ha confirmado. Los cupos entran solos a su saldo cuando se confirme: no compre otra vez.',
    }
  }
  return null
}
