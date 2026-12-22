/**
 * La pantalla de resultado del estudio (Adenda 7 §5), como la arma la API en
 * GET /expedientes/:id/resultado. La API decide cada texto, cifra y opción;
 * la web solo la dibuja y lleva cada botón al flujo que ya existe.
 */

export type EstadoResultado =
  | 'aprobado'
  | 'alcanza_hasta'
  | 'requiere_segundo_firmante'
  | 'retirar_persona'
  | 'no_aprobado'
  | 'esperando_autorizacion'
  | 'en_estudio'
  | 'cerrado'

/** §7: verde aprobado, naranja alcanza hasta, rojo no aprobado, gris en estudio. */
export type TonoResultado = 'verde' | 'naranja' | 'rojo' | 'gris'

export type TipoAccionResultado = 'crear_contrato' | 'continuar_contrato' | 'ver_contrato' | 'vincular_inmueble' | 'reevaluar'

export type TipoOpcionResultado =
  | 'invitar_segundo'
  | 'agregar_segundo'
  | 'cambiar_segundo'
  | 'cambiar_arrendatario'
  | 'tarifa_alta'
  | 'canon_o_inmueble'
  | 'cerrar'

export interface IOpcionResultado {
  tipo: TipoOpcionResultado
  titulo: string
  texto: string
  detalle: string | null
  boton: string
  recomendada?: true
  /** Lo que se paga por usarla (con IVA). 0 = sin costo. null = no aplica. */
  costo_cop: number | null
  /** Quién sale (cambios de persona). */
  persona?: 'coarrendatario' | 'solicitante' | 'ninguna'
  canon_cop?: number
  ajuste?: 'contrato' | 'inmueble'
  boton_inmueble?: string | null
}

export interface IFilaFirma {
  papel: 'Arrendatario' | 'Segundo firmante' | null
  nombre: string
  documento: string | null
  estado: string
  tono: TonoResultado
}

export interface IResultadoEstudio {
  vigente: true
  estudio_id: string | null
  sustituciones_estudio_id: string | null
  numero: string | null
  estado_expediente: string | null
  estado: EstadoResultado
  etiqueta: string
  tono: TonoResultado
  titulo: string
  por_que: string | null
  nota: string | null
  canon: { pedido_cop: number | null; aprobado_cop: number | null; maximo_cop: number | null; falta_cop: number | null }
  sin_inmueble: boolean
  inmueble: { id: string; direccion: string | null; ciudad: string | null } | null
  contrato_con_asistente: boolean
  con_inmobiliaria: boolean
  portabilidad: {
    estudio_id: string
    canon_evaluado_cop: number | null
    destinacion: string | null
    /** Adenda 6 §7: evaluar de nuevo por un canon mayor no tiene costo hoy. Ausente con una API anterior. */
    reevaluacion_sin_costo?: boolean
  } | null
  vigencia: { hasta: string | null; vencido: boolean }
  aviso: string | null
  contrato: { id: string; numero: string | null; estado: string; v3: boolean } | null
  accion: { tipo: TipoAccionResultado; texto: string; canon_cop?: number } | null
  opciones: IOpcionResultado[]
  pie_opciones: string | null
  pendiente: { coarrendatario_id: string; nombre: string; acepto: boolean; enlace_vencido: boolean } | null
  cambios_en_curso: boolean
  tarifa_alta: {
    disponible: boolean
    opcion: {
      canon_cop: number
      tarifa_mensual_pct: number
      tarifa_mensual_con_iva_cop: number | null
      tarifa_normal_pct: number
      tarifa_normal_con_iva_cop: number | null
      vinculacion_pct: number
      vinculacion_con_iva_cop: number | null
      devolucion_pct: number
    } | null
    elegida: { tarifa_mensual_pct: number; puede_deshacer: boolean; motivo_no_deshacer: string | null } | null
  } | null
  firman: { filas: IFilaFirma[]; nota: string | null }
  pagos: { titulo: string; filas: Array<{ etiqueta: string; detalle: string; valor: string }> } | null
  detalles: {
    solicitado_por: string | null
    creado: string | null
    resultado_en: string | null
    autorizaciones: Array<{ id: string; nombre: string; papel: IFilaFirma['papel']; autorizado_en: string; version: string | null }>
    certificado: { codigo: string; emitido: string | null; vence: string | null } | null
    cambios: { usadas: number; maximo: number } | null
  }
}

export type IRespuestaResultado = IResultadoEstudio | { vigente: false }

/** Los estados con resultado: la pantalla nueva. Antes del resultado sigue la página del estudio. */
export const ESTADOS_CON_PANTALLA: readonly EstadoResultado[] = [
  'aprobado',
  'alcanza_hasta',
  'requiere_segundo_firmante',
  'retirar_persona',
  'no_aprobado',
  'cerrado',
]
