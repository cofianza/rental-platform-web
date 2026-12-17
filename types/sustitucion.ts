/**
 * Cambios de personas de un estudio y consulta adicional. Todo lo que se
 * muestra (valores, cuántos cambios quedan, textos) lo envía la API: aquí no
 * se calcula ni se fija ninguna cifra.
 */

export type EstadoSustitucion = 'pendiente_pago' | 'pagada' | 'consultada' | 'cancelada' | 'devuelta' | 'retirada'

export interface IPersonaSegundoFirmante {
  persona: 'coarrendatario'
  coarrendatario_id: string
  nombre: string
  /** La persona ya salió del estudio: lo que sigue es cargar a otra en su lugar. */
  ya_salio?: boolean
}

/** El solicitante del estudio (es uno solo: no lleva id). */
export interface IPersonaSolicitante {
  persona: 'solicitante'
  nombre: string
  ya_salio?: boolean
}

export type IPersonaSustitucion = IPersonaSegundoFirmante | IPersonaSolicitante

/** Lo que se le envía a la API para decir quién sale. */
export type PersonaQueSale = { persona: 'coarrendatario'; coarrendatario_id: string } | { persona: 'solicitante' }

/**
 * Adenda 7 §4.2: se agrega el primer segundo firmante con consulta adicional, porque el precio del estudio ya
 * cubrió sus personas. Nadie sale del estudio.
 */
export interface INadieSale {
  persona: 'ninguna'
}

/** Quién sale al pedir una consulta adicional: una persona del estudio, o nadie (se agrega a otra). */
export type SaleDelCambio = PersonaQueSale | INadieSale

/** Lo que la API permite hacer hoy con el solicitante. */
export interface IAccionSolicitante {
  accion: 'sustituir' | 'retirar_por_listas' | null
  accion_texto: string | null
  persona: IPersonaSolicitante | null
}

/** El cambio que está en curso (uno a la vez). */
export interface ISustitucionAbierta {
  id: string
  /** A quién reemplaza el cambio (sin el dato, el segundo firmante). */
  persona?: 'coarrendatario' | 'solicitante'
  estado: EstadoSustitucion
  estado_texto: string
  /** 'persona_adicional' = se agrega al segundo firmante, nadie sale; 'reporte_vencido' = consulta por canon mayor. */
  motivo: string
  requiere_pago: boolean
  total_cop: number | null
  /** Enlace de pago, mientras esté pendiente. */
  url_pago: string | null
  /** Ya se puede cargar a la persona nueva. */
  puede_cargar_persona: boolean
  entra: { nombre: string } | null
  /** Estudio reabierto por este cambio: hasta cuándo debe autorizar la persona nueva (ISO). Ausente = no se muestra. */
  vence_reapertura?: string | null
}

export interface IFilaHistorialSustitucion {
  id: string
  /** null = nadie salió (consulta por canon mayor, o un segundo firmante que se agregó). */
  sale: { persona: 'coarrendatario' | 'solicitante'; nombre: string } | null
  entra: { nombre: string } | null
  motivo: string
  motivo_texto: string
  cuenta_limite: boolean
  estado: EstadoSustitucion
  estado_texto: string
  created_at: string
}

export interface IEstadoSustituciones {
  sustituciones: { usadas: number; maximo: number }
  /** 'agregar' = el primer segundo firmante lleva consulta adicional (`persona` llega en null: nadie sale). */
  accion: 'sustituir' | 'retirar_por_listas' | 'agregar' | null
  accion_texto: string | null
  /** El segundo firmante. */
  persona: IPersonaSegundoFirmante | null
  /** El solicitante (null si no hay nada que hacer con él). */
  solicitante?: IAccionSolicitante | null
  abierta: ISustitucionAbierta | null
  historial: IFilaHistorialSustitucion[]
}

/** El aviso del valor, antes de cargar a la persona nueva. */
export interface ICotizacionSustitucion {
  puede_sustituir: boolean
  usadas: number
  maximo: number
  requiere_pago: boolean
  total_cop: number
  /** Lo que se cobra por este cambio; es lo que se confirma al crearlo. */
  total_a_pagar_cop: number
  sale: IPersonaSustitucion | INadieSale
  aviso: string
  /** Estudio rechazado: al cargar a la persona nueva vuelve a revisión (el aviso ya lo dice). */
  vuelve_a_revision?: boolean
  /** Estudio rechazado: hasta cuándo debe autorizar la persona nueva (ISO). */
  vence_reapertura?: string | null
  /**
   * Cambio del segundo firmante (Adenda 6 §7): hasta cuándo el resultado del estudio permite enviar el contrato a
   * firma (ISO); el cambio no lo amplía. Ausente con una API anterior o sin fecha de evaluación.
   */
  firmar_hasta?: string | null
  /**
   * Adenda 6 §6: el saldo a favor de quien mira que se aplicaría a este cobro (solo si requiere pago, tiene saldo y
   * el saldo a favor está activo en la API). `por_pagar_cop` es lo que quedaría por pagar en Mercado Pago.
   */
  saldo_a_favor?: ISaldoAFavorCotizado
}

/** Adenda 6 §6: cuánto del saldo a favor se aplicaría a un cobro y cuánto quedaría por pagar. */
export interface ISaldoAFavorCotizado {
  disponible_cop: number
  aplicaria_cop: number
  por_pagar_cop: number
}

/**
 * El cobro de una consulta adicional. Adenda 6 §6: con saldo a favor aplicado, `saldo_aplicado_cop` es lo cubierto y
 * `por_pagar_cop` lo que cobra el enlace; si el saldo lo cubrió entero, `url_pago` es null y ya quedó pagada.
 */
export interface ICobroConsultaAdicional {
  pago_id: string
  url_pago: string | null
  total_cop: number
  saldo_aplicado_cop?: number
  por_pagar_cop?: number
}

/** La persona que entra como solicitante (persona natural). */
export interface ICargarSolicitanteInput {
  nombre: string
  apellido: string
  tipo_documento: 'cc' | 'ce' | 'ppt' | 'pep'
  numero_documento: string
  email: string
  telefono?: string
}

export interface ISolicitanteCargado {
  sustitucion_id: string
  solicitante: { nombre: string }
  /** Se le pudo enviar su solicitud de autorización. */
  enlace_enviado: boolean
}

export interface ISustitucionCreada {
  sustitucion_id: string
  estado: EstadoSustitucion
  pago: ICobroConsultaAdicional | null
  sustituciones: { usadas: number; maximo: number }
}

/** Lo que la API cotiza cuando evaluar de nuevo necesita una consulta adicional. */
export interface IValorConsultaAdicional {
  consultas: number
  total_cop: number
}

export interface IConsultaAdicionalCanon {
  sustitucion_id: string | null
  estado: 'pendiente_pago' | 'pagada' | 'consultada' | 'no_requiere'
  requiere_pago: boolean
  url_pago: string | null
  total_cop: number
  /** Adenda 6 §6: lo cubierto con saldo a favor y lo que cobra el enlace (ver ICobroConsultaAdicional). */
  saldo_aplicado_cop?: number
  por_pagar_cop?: number
}
