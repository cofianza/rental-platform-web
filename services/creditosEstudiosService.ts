/**
 * Servicio: creditos de estudios para inmobiliarias.
 * Permite comprar paquetes (checkout de Mercado Pago), consultar saldo y
 * liberar estudios consumiendo creditos pre-comprados.
 */

import { apiClient } from '@/lib/api'
import { coalesceRequest } from '@/lib/requestCoalesce'

export interface IPaqueteCreditos {
  id: string
  nombre: string
  descripcion: string | null
  cantidad_estudios: number
  /** Base sin IVA (Adenda de precios §1.1). */
  precio_cop: number
  /** TARIFA_IVA vigente y el total a cobrar (base + IVA), calculados por el API. */
  tarifa_iva?: number
  iva_cop?: number
  total_cop?: number
  /** Legado: la vigencia ya no es del paquete (Adenda de precios §9.6). */
  vence_en_dias: number | null
  /** Meses de vigencia con que se acredita al comprarlo (VIGENCIA_PAQUETE_MESES). Solo en /creditos-estudios/paquetes. */
  vigencia_meses?: number
  /**
   * Precio base (sin IVA) del estudio individual, PRECIO_ESTUDIO_INDIVIDUAL del panel: contra él se mide el ahorro
   * (reporte de la Oficina Virtual, punto 6). Solo en /creditos-estudios/paquetes; ausente con una API anterior.
   */
  precio_individual_cop?: number
  activo: boolean
  orden: number
  created_at: string
  updated_at: string
}

/** Adenda de precios §3.8: un paquete (lote) de la organización. */
export interface IDetallePaquete {
  lote_id: string
  compra_id: string | null
  origen: string
  fecha_compra: string
  comprados: number
  consumidos: number
  /** Adenda de precios §2: cupos reservados por estudios que aún no tienen resultado. Opcional: la API vieja no lo manda. */
  reservados?: number
  disponibles: number
  vence_en: string | null
  estado: 'vigente' | 'agotado' | 'vencido'
}

export interface ILoteCredito {
  id: string
  cantidad_disponible: number
  cantidad_inicial: number
  vence_en: string | null
  origen: string
  created_at: string
}

export interface ISaldoCreditos {
  saldo_total: number
  saldo_perpetuo: number
  saldo_con_vencimiento: number
  proximo_vencimiento: string | null
  /** P22: créditos usados de una compra contracargada; se descuentan de la próxima compra
   *  y, mientras tanto, se restan del saldo para pagar con créditos. Opcional: la API vieja no lo manda. */
  creditos_en_contra?: number
  /** P22: lo que se puede gastar (saldo_total menos creditos_en_contra). Opcional: la API vieja
   *  no lo manda (y no tiene saldo en contra): ahí vale saldo_total. */
  saldo_efectivo?: number
  /** Adenda de precios §2: cupos reservados (ya fuera del saldo); vuelven si la consulta no da resultado. */
  saldo_reservado?: number
  lotes: ILoteCredito[]
}

export interface IMovimientoCredito {
  id: string
  tipo: 'compra' | 'reserva' | 'consumo' | 'liberacion' | 'expiracion' | 'ajuste'
  cantidad: number
  saldo_resultante: number
  expediente_id: string | null
  solicitante_id: string | null
  lote_id: string | null
  notas: string | null
  created_at: string
  /** Solo presente cuando tipo='compra' — id de la compra que origino el lote. */
  compra_id?: string | null
  /** Si la compra ya esta facturada, viene la referencia. */
  factura?: { id: string; factus_number: string | null; estado: string } | null
  /** Adenda 6.1 §6: la compra se pagó entera con saldo a favor: no tiene factura (no se factura de nuevo). */
  cubierta_con_saldo?: boolean
}

export interface ICompraCredito {
  id: string
  paquete_id: string
  cantidad_estudios: number
  precio_cop: number
  /** Lo cobrado con IVA; null en compras anteriores a la Adenda de precios. Con saldo a favor, solo lo que se paga en dinero. */
  total_cop?: number | null
  /** Adenda 6.1 §6: lo que cubrió el saldo a favor de la inmobiliaria (solo con el saldo a favor activo). */
  saldo_aplicado_cop?: number | null
  vence_en_dias: number | null
  estado: 'pendiente' | 'completado' | 'fallido' | 'cancelado'
  stripe_session_id: string | null
  payment_link_url: string | null
  completed_at: string | null
  created_at: string
  /** Pendiente que todavía puede acreditarse sola; las abandonadas llegan en false. Ausente con una API anterior. */
  en_proceso?: boolean
}

export interface IComprarPaqueteResponse {
  /** null = el saldo a favor de la inmobiliaria cubrió el paquete completo: no hay pago en Mercado Pago. */
  checkout_url: string | null
  compra_id: string
  /** Adenda 6.1 §6 (solo con saldo aplicado): lo que cubrió el saldo a favor y lo que se paga en Mercado Pago. */
  saldo_aplicado_cop?: number
  por_pagar_cop?: number
  cubierto_con_saldo?: boolean
  /** Cubierto entero: false = los cupos se suman en unos minutos. */
  acreditado?: boolean
}

export interface ILiberarEstudioResponse {
  pago_id: string
  saldo_restante: number
  lote_id: string
}

export interface ISaldoInmobiliariaExpediente {
  /** false: el inmueble es de un propietario individual (sin créditos, H2). */
  con_inmobiliaria: boolean
  /** P22: lo que se puede gastar (lo en contra ya restado). */
  saldo_efectivo: number
  creditos_en_contra: number
  /** Ya hay un cobro de la evaluación completado o en curso: no se ofrece el crédito. */
  pago_estudio_existente: boolean
}

export interface IDatosFacturacion {
  razon_social: string
  /** Con el DV («900123456-7»). */
  nit: string
  /** Con NIT es persona jurídica; si no, `nit` es su documento. */
  juridica: boolean
  direccion_fiscal: string
  email: string
  municipio_nombre: string
  /** Campos del modal: razon_social, nit, direccion, email, telefono, municipio_codigo. */
  faltantes: string[]
}

export interface IDatosFiscalesFactura {
  razon_social?: string
  nit?: string
  direccion?: string
  email?: string
  telefono?: string
  /** Codigo DANE (5 digitos). */
  municipio_codigo?: string
  municipio_nombre?: string
  /** Codigo DIAN: '13'=CC, '31'=NIT, etc. Si no se proporciona, se infiere. */
  tipo_documento?: string
}

export interface ICreatePaqueteInput {
  nombre: string
  descripcion?: string
  cantidad_estudios: number
  precio_cop: number
  activo?: boolean
  orden?: number
}

class CreditosEstudiosService {
  // ---------- Inmobiliaria ----------

  async listPaquetes(): Promise<IPaqueteCreditos[]> {
    const res = (await apiClient.get('/creditos-estudios/paquetes')) as unknown as {
      data: IPaqueteCreditos[]
    }
    return res.data
  }

  async getMiSaldo(): Promise<ISaldoCreditos> {
    // Varias tarjetas la piden a la vez al montar (estudios, pago del estudio) → 1 petición.
    const res = (await coalesceRequest('creditos-saldo', () => apiClient.get('/creditos-estudios/me/saldo'))) as unknown as {
      data: ISaldoCreditos
    }
    return res.data
  }

  async getMisMovimientos(params?: { page?: number; limit?: number; tipo?: string }): Promise<{
    movimientos: IMovimientoCredito[]
    pagination: { page: number; limit: number; total: number; totalPages: number }
  }> {
    const qs = new URLSearchParams()
    if (params?.page) qs.set('page', String(params.page))
    if (params?.limit) qs.set('limit', String(params.limit))
    if (params?.tipo) qs.set('tipo', params.tipo)
    const url = `/creditos-estudios/me/movimientos${qs.toString() ? `?${qs}` : ''}`
    const res = (await apiClient.get(url)) as unknown as {
      data: IMovimientoCredito[]
      pagination: { page: number; limit: number; total: number; totalPages: number }
    }
    return { movimientos: res.data, pagination: res.pagination }
  }

  /** Detalle por paquete de la organización (Adenda de precios §3.8). */
  async getMisPaquetes(): Promise<IDetallePaquete[]> {
    const res = await apiClient.get<IDetallePaquete[]>('/creditos-estudios/me/paquetes')
    return res.data
  }

  async comprarPaquete(paqueteId: string): Promise<IComprarPaqueteResponse> {
    const res = (await apiClient.post('/creditos-estudios/me/comprar', {
      paquete_id: paqueteId,
    })) as unknown as { data: IComprarPaqueteResponse }
    return res.data
  }

  async liberarEstudio(expedienteId: string, notas?: string): Promise<ILiberarEstudioResponse> {
    const res = (await apiClient.post(`/expedientes/${expedienteId}/liberar-estudio-credito`, {
      notas,
    })) as unknown as { data: ILiberarEstudioResponse }
    return res.data
  }

  /**
   * H99 (solo admin/operador): saldo usable de la inmobiliaria dueña del
   * estudio, para ofrecer su crédito en el modal interno «Nueva evaluación».
   * `liberarEstudio` sirve igual para ellos: la API gasta el crédito de esa org.
   */
  async getSaldoInmobiliariaDeExpediente(expedienteId: string): Promise<ISaldoInmobiliariaExpediente> {
    const res = await apiClient.get<ISaldoInmobiliariaExpediente>(
      `/expedientes/${expedienteId}/liberar-estudio-credito/saldo`,
    )
    return res.data
  }

  /**
   * Factura una compra de paquete. Si el body es vacio, el backend
   * lee los datos del perfil. Si faltan datos requeridos, lanza
   * Error con `details.faltantes` (lista de campos que el frontend
   * debe pedir en un modal y reenviar).
   */
  /**
   * Compras del perfil, incluidas las 'pendiente' con su enlace de pago vivo.
   * El endpoint ya existia y la pantalla nunca lo llamaba: una compra pagada
   * cuyo webhook aun no habia llegado quedaba invisible, y el riesgo real es
   * que el usuario vuelva a comprar en esa ventana.
   */
  async getMisCompras(): Promise<ICompraCredito[]> {
    const res = await apiClient.get<ICompraCredito[]>('/creditos-estudios/me/compras')
    return res.data
  }

  /** A nombre de quién y a qué correo sale la factura del paquete, y qué falta. */
  async getDatosFacturacion(): Promise<IDatosFacturacion> {
    const res = (await apiClient.get('/creditos-estudios/me/datos-facturacion')) as unknown as { data: IDatosFacturacion }
    return res.data
  }

  async facturarCompra(
    compraId: string,
    datosFiscales?: IDatosFiscalesFactura,
  ): Promise<{ id: string; factus_number: string | null; cufe: string | null; estado: string }> {
    const res = (await apiClient.post(
      `/creditos-estudios/me/compras/${compraId}/facturar`,
      datosFiscales || {},
    )) as unknown as { data: { id: string; factus_number: string | null; cufe: string | null; estado: string } }
    return res.data
  }

  // ---------- Super admin ----------

  async adminListPaquetes(): Promise<IPaqueteCreditos[]> {
    const res = (await apiClient.get('/admin/paquetes-creditos-estudios')) as unknown as {
      data: IPaqueteCreditos[]
    }
    return res.data
  }

  async adminCreatePaquete(input: ICreatePaqueteInput): Promise<IPaqueteCreditos> {
    const res = (await apiClient.post('/admin/paquetes-creditos-estudios', input)) as unknown as {
      data: IPaqueteCreditos
    }
    return res.data
  }

  async adminUpdatePaquete(id: string, input: Partial<ICreatePaqueteInput>): Promise<IPaqueteCreditos> {
    const res = (await apiClient.put(`/admin/paquetes-creditos-estudios/${id}`, input)) as unknown as {
      data: IPaqueteCreditos
    }
    return res.data
  }

  async adminDeletePaquete(id: string): Promise<void> {
    await apiClient.delete(`/admin/paquetes-creditos-estudios/${id}`)
  }

  /** Estudios de cortesía (Cofianza le regala 1, 3, 5 o 10 cupos a una inmobiliaria). */
  async adminListCortesias(): Promise<ICortesia[]> {
    const res = (await apiClient.get('/admin/cupos-cortesia')) as unknown as { data: ICortesia[] }
    return res.data
  }

  async adminDarCortesia(input: { inmobiliaria_id: string; cantidad: CantidadCortesia; motivo: string }): Promise<ICortesiaDada> {
    const res = (await apiClient.post('/admin/cupos-cortesia', input)) as unknown as { data: ICortesiaDada }
    return res.data
  }
}

export const CANTIDADES_CORTESIA = [1, 3, 5, 10] as const
export type CantidadCortesia = (typeof CANTIDADES_CORTESIA)[number]

export interface ICortesia {
  lote_id: string
  inmobiliaria_id: string | null
  inmobiliaria: string | null
  cantidad: number
  disponibles: number
  vence_en: string | null
  motivo: string | null
  dada_por: string | null
  created_at: string
}

export interface ICortesiaDada {
  lote_id: string
  inmobiliaria_id: string
  inmobiliaria: string
  cantidad: number
  vence_en: string
}

export const creditosEstudiosService = new CreditosEstudiosService()
