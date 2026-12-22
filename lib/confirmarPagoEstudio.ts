/**
 * Lo que se le confirma a quien gestiona (propietario) antes de pagar él el estudio: su saldo a favor se gasta sin pasar
 * por Mercado Pago, y pagar anula el enlace que ya recibió el prospecto. null = no hay nada que confirmar (se abre
 * Mercado Pago, donde todavía puede devolverse).
 */

import type { IPagoEstudioEstado } from '@/services/pagoEstudioService'

export interface IConfirmacionPago {
  titulo: string
  mensaje: string
  boton: string
}

const pesos = (n: number) => `$${Math.round(n).toLocaleString('es-CO')}`

/** `conSaldo`: a quien mira se le puede aplicar saldo a favor (el propietario; a Cofianza nunca). */
export function confirmacionDePago(
  e: Pick<IPagoEstudioEstado, 'estado' | 'paga' | 'monto' | 'pago' | 'saldo_a_favor'>,
  conSaldo: boolean,
): IConfirmacionPago | null {
  if (!['sin_definir', 'esperando_autorizacion', 'pendiente', 'fallido'].includes(e.estado)) return null
  // Su propio cobro pendiente se vuelve a abrir: no se hace otro.
  if (e.estado === 'pendiente' && e.paga === 'gestor') return null

  // El cobro fallido del prospecto también tiene un enlace que se puede pagar: el API lo anula al crear el nuevo.
  const anula = (e.estado === 'pendiente' || e.estado === 'fallido') && e.paga !== 'gestor'
  const enlace = `Se anula el enlace de pago enviado ${e.pago?.email_pagador ? `a ${e.pago.email_pagador}` : 'al prospecto'}`
  const total = e.saldo_a_favor?.total_cop ?? e.monto
  const saldo = (conSaldo && e.saldo_a_favor?.disponible_cop) || 0

  if (saldo > 0 && saldo >= total) {
    const gasto = `escuentan ${pesos(total)} de su saldo a favor y el estudio queda pagado, sin pasar por Mercado Pago.`
    return { titulo: 'Pagar con su saldo a favor', mensaje: anula ? `${enlace}, se d${gasto}` : `Se d${gasto}`, boton: 'Pagar con mi saldo' }
  }
  if (saldo > 0) {
    const gasto = `aplican ${pesos(saldo)} de su saldo a favor y usted paga ${pesos(total - saldo)} en Mercado Pago.`
    return { titulo: 'Pagar con su saldo a favor y Mercado Pago', mensaje: anula ? `${enlace}, se ${gasto}` : `Se ${gasto}`, boton: 'Ir a Mercado Pago' }
  }
  // Puede tener saldo y no se sabe cuánto (no se pudo leer): la API lo aplicaría igual, así que se dice.
  if (conSaldo && e.saldo_a_favor?.disponible_cop === null) {
    const orden = `Si tiene saldo a favor, se usa primero; el resto de los ${pesos(total)} se paga en Mercado Pago.`
    return { titulo: '¿Pagar usted el estudio?', mensaje: anula ? `${enlace}. ${orden}` : orden, boton: 'Pagar yo' }
  }
  if (!anula) return null
  return { titulo: '¿Pagar usted el estudio?', mensaje: `${enlace} y usted paga ${pesos(total)} en Mercado Pago.`, boton: 'Ir a Mercado Pago' }
}
