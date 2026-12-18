/**
 * Cobro de la tarifa mensual (plan cobro-tarifa-mensual): cuentas de cobro que
 * Cofianza le emite a cada inmobiliaria, con una línea por contrato y mes.
 * Forma de /api/v1/tarifa-cobro. Los montos numeric de Postgres pueden llegar
 * como texto: se leen con Number().
 */

/** «pagada», «parcial» y «vencida» no se guardan: la API las calcula de las líneas. */
export type SituacionCuenta =
  | 'borrador'
  | 'bloqueada_fiscal'
  | 'emitiendo'
  | 'emitida'
  | 'pagada'
  | 'parcial'
  | 'vencida'
  | 'anulada'

export type EstadoCuenta = 'borrador' | 'bloqueada_fiscal' | 'emitiendo' | 'emitida' | 'anulada'
export type EstadoLinea = 'pendiente' | 'pagada' | 'no_recaudada' | 'anulada'
type Monto = number | string

export interface ICuentaCobro {
  id: string
  inmobiliaria_id: string
  /** AAAA-MM-01: el mes que se cobra. */
  periodo: string
  /** AAAA-MM-DD: el día 10 del mes. */
  vence_en: string
  estado: EstadoCuenta
  /** Emitida con la factura apagada (mes de sombra): se cobró a mano; solo la ve Cofianza. */
  sombra?: boolean
  base_cop: Monto | null
  iva_cop: Monto | null
  cash_rounding_cop: Monto | null
  total_cop: Monto | null
  factura_id: string | null
  emitida_en: string | null
  recordatorio_n: number
  inmobiliarias: { nombre: string } | null
  situacion: SituacionCuenta
  /** Solo en las emitidas: lo pendiente (las no recaudadas no se cobran todavía). */
  saldo_cop: number | null
  lineas_n: number
  nota_credito_pendiente: boolean
  /** La referencia que se indica al pagar (CC-AAAAMM-XXXXXXXX); ausente con la API anterior. */
  referencia?: string
}

export interface ILineaCobro {
  id: string
  contrato_id: string
  periodo: string
  modalidad: string
  origen: 'plataforma' | 'migracion'
  /** false en Trasladada: va en la cuenta pero no en la factura. */
  facturable: boolean
  pct: Monto
  canon_base: Monto
  dias: number
  dias_mes: number
  base_cop: Monto
  iva_pct: Monto
  iva_cop: Monto
  total_cop: Monto
  estado: EstadoLinea
  pagada_en: string | null
  referencia_pago: string | null
  anulada_motivo: string | null
  requiere_nota_credito: boolean
  contrato: { numero: string | null } | null
}

export interface ICuentaCobroDetalle extends Omit<ICuentaCobro, 'lineas_n' | 'nota_credito_pendiente' | 'saldo_cop'> {
  saldo_cop: number
  cliente_nit: string | null
  cliente_razon_social: string | null
  notas: string | null
  lineas: ILineaCobro[]
}

/** Lo que pide la API al marcar un pago: la referencia y el día en que la inmobiliaria pagó. */
export interface IDatosPagoTarifa {
  referencia: string
  /** AAAA-MM-DD */
  fecha: string
}

/**
 * Cuenta de Cofianza para pagar la tarifa por transferencia (GET /tarifa-cobro/datos-pago).
 * La escribe el administrador en Configuración → Empresa; null = sin configurar.
 */
export interface IDatosTransferencia {
  banco: string
  tipo_cuenta: 'ahorros' | 'corriente'
  numero_cuenta: string
  titular: string
  nit: string
  /** Adonde se envía el comprobante. */
  correo: string | null
}

/** Lo que la ficha del contrato necesita del cobro de la tarifa (GET /tarifa-cobro/contratos/:id/cobro). */
export interface ICobroDeContrato {
  /** false = propietario directo: no causa tarifa mensual. */
  con_inmobiliaria: boolean
  /** El canon con que se liquida la tarifa este mes (el último reajuste ya vigente, o el del contrato). */
  canon_vigente: number | null
  /** AAAA-MM-DD registrada por Cofianza; prevalece sobre fecha_terminacion para el cobro. */
  fecha_terminacion_efectiva: string | null
  /** TARIFA_LIQUIDACION_ENABLED: la plataforma ya liquida la tarifa. */
  liquidacion_activa: boolean
  /** El canon ya registrado para el próximo aniversario (desde = AAAA-MM-01). Opcional: la API anterior no lo manda. */
  canon_confirmado_aniversario?: { valor: number; desde: string } | null
  /** Solo V3: el canon del aniversario con la variación del IPC (una propuesta; la inmobiliaria confirma el suyo). */
  canon_propuesto?: { valor: number; ipc_anual: number } | null
}
