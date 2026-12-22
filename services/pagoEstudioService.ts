/**
 * Servicio Pago Estudio - HP-353
 */

import { coalesceRequest } from '@/lib/requestCoalesce'
import { apiClient } from '@/lib/api'
import type { IPago } from './pagoService'

export interface IPagoEstudioEstado {
  /** `esperando_autorizacion` (§6.3): el gestor ya eligió "enviar link al
   *  arrendatario", pero el cobro todavía no existe — primero tiene que firmar
   *  el habeas data. Es el estado nuevo del orden invertido. */
  estado:
    | 'sin_definir'
    | 'esperando_autorizacion'
    | 'pendiente'
    | 'procesando'
    | 'completado'
    | 'fallido'
    | 'cancelado'
    | 'asumido_inmobiliaria'
    /** P1: el estudio terminó sin consultar el buró y la evaluación se devolvió. */
    | 'reembolsado'
  /** El estudio ya se puede ejecutar (= hay pago confirmado). */
  puede_avanzar: boolean
  /** El TITULAR ya firmó el habeas data y sigue vigente. Distingue "esperando
   *  que autorice" de "autorizado, falta cobrar" — sin esto no se puede
   *  decidir si mostrarle al prospecto el CTA de pago. */
  autorizado: boolean
  /** Total cobrado (base + IVA). */
  monto: number
  /** Adenda de precios §1.2: desglose para el gestor. Sin IVA (cobro anterior), iva = 0. */
  base: number
  iva: number
  /** TARIFA_IVA (%) del cobro; 0 si no lleva IVA. */
  tarifa_iva: number
  moneda: string
  monto_formateado: string
  /** A10: quién paga el cobro según el API (quienPaga) — 'gestor' en la opción B
   *  y con crédito, 'arrendatario' en la C; null si nadie lo ha definido. */
  paga: 'gestor' | 'arrendatario' | null
  /** Estado real del cupo (también lo consume la consulta del coarrendatario). null por pasarela; ausente con una API anterior. */
  cupo?: 'reservado' | 'consumido' | 'liberado' | null
  /** Adenda 6 §6 (solo con el saldo a favor activo en la API). `aplicado_cop`: lo
   *  cubierto con saldo en el cobro actual (0 si no hay); `disponible_cop`: el saldo
   *  propio de quien mira que se aplicaría si paga él ahora, también con el enlace
   *  del prospecto pendiente (null si no aplica o no se pudo leer);
   *  `total_cop`: el precio del estudio (dinero + saldo aplicado). Con el cobro
   *  cubierto entero: `pago.metodo === 'saldo_a_favor'` y `monto` = 0. */
  saldo_a_favor?: { aplicado_cop: number; disponible_cop: number | null; total_cop: number }
  pago: IPago | null
}

export interface IEnviarLinkInput {
  email_pagador: string
  nombre_pagador: string
  telefono?: string
}

export interface IPagoResultadoPublico {
  id: string
  estado: string
  concepto: string
  monto: number
  moneda: string
  monto_formateado: string
  fecha_pago: string | null
  expediente_numero: string | null
  /** El checkout, mientras siga sirviendo (pendiente/procesando/fallido). El
   *  backend lo anula en completado/cancelado para no invitar a pagar dos
   *  veces. Es la única salida del arrendatario sin sesión que canceló. */
  payment_link_url: string | null
  /** Adenda 6.1 §6: lo que su saldo a favor cubrió de este cobro (solo si cubrió algo). `monto` es lo pagado en dinero. */
  saldo_aplicado_cop?: number
}

class PagoEstudioService {
  async getEstado(expedienteId: string): Promise<IPagoEstudioEstado> {
    // Coalescing: en el detalle la etapa y la tarjeta del pago lo piden a la vez.
    return coalesceRequest(`pago-estudio:${expedienteId}`, async () => {
      const response = await apiClient.get<IPagoEstudioEstado>(`/expedientes/${expedienteId}/pago-estudio/estado`)
      return response.data
    })
  }

  /** Opción B (Adenda 2 §7): el gestor paga ahora por la pasarela. Devuelve el
   *  pago con `payment_link_url` para abrir el checkout. `reemplazarPendiente`
   *  cancela antes el enlace vivo del prospecto. No hay "a cuenta". */
  async pagar(expedienteId: string, reemplazarPendiente = false): Promise<IPago> {
    const response = await apiClient.post<IPago>(`/expedientes/${expedienteId}/pago-estudio/pagar`, {
      reemplazar_pendiente: reemplazarPendiente,
    })
    return response.data
  }

  /** §6.3: en la PRIMERA llamada no se cobra — el backend le manda la
   *  autorización al arrendatario y responde `{ estado: 'esperando_autorizacion' }`
   *  sin crear el pago. El cobro nace cuando el arrendatario firma. Nadie
   *  consume la respuesta (se refresca el estado), de ahí la unión laxa. */
  /** `ficha_no_actualizada`: la autorización salió al contacto corregido pero
   *  la ficha no se pudo escribir (el cobro posterior iría al anterior). */
  async enviarLink(
    expedienteId: string,
    input: IEnviarLinkInput,
  ): Promise<IPago | { estado: 'esperando_autorizacion'; ficha_no_actualizada?: true }> {
    const response = await apiClient.post<IPago | { estado: 'esperando_autorizacion'; ficha_no_actualizada?: true }>(`/expedientes/${expedienteId}/pago-estudio/enviar-link`, input)
    return response.data
  }

  /** Reenvía el link pendiente; acepta corrección del email/nombre del pagador
   *  (se persiste en el pago y el mismo link se reenvía al corregido). */
  async reenviar(
    expedienteId: string,
    body?: { email_pagador?: string; nombre_pagador?: string },
  ): Promise<{ message: string }> {
    const response = await apiClient.post<{ message: string }>(
      `/expedientes/${expedienteId}/pago-estudio/reenviar`,
      body || {},
    )
    return response.data
  }

  // Inmobiliaria: cancela el link y paga con 1 crédito.
  async cancelarYLiberarCredito(expedienteId: string): Promise<{ pago_id: string; saldo_restante: number }> {
    const response = await apiClient.post<{ pago_id: string; saldo_restante: number }>(
      `/expedientes/${expedienteId}/pago-estudio/cancelar-y-liberar-credito`,
    )
    return response.data
  }
}

export const pagoEstudioService = new PagoEstudioService()

// Public (no auth)
export async function getResultadoPagoPublico(pagoId: string): Promise<IPagoResultadoPublico> {
  const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1'}/publico/pago-resultado/${pagoId}`)
  if (!response.ok) throw new Error('Pago no encontrado')
  const json = await response.json()
  return json.data
}
