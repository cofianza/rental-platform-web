/**
 * Tipos para Contratos generados desde plantillas
 */

import type { CorreccionContrato, EstadoDiferidos } from './migracion'

export type EstadoContrato =
  | 'borrador'
  | 'en_revision'
  | 'aprobado'
  | 'pendiente_firma'
  | 'firma_incompleta' // solo V3 (Entrega 5): el proceso de firma venció o alguien lo rechazó
  | 'firmado'
  | 'vigente'
  | 'finalizado'
  | 'cancelado'

export interface IContrato {
  id: string
  expediente_id: string
  plantilla_id: string | null
  version: number
  estado: EstadoContrato
  contenido_pdf_url: string | null
  documento_firmado_url: string | null
  fecha_inicio: string | null
  fecha_fin: string | null
  duracion_meses: number | null
  valor_arriendo: number | null
  datos_variables: Record<string, string> | null
  generado_por: string | null
  fecha_generacion: string | null
  storage_key: string | null
  nombre_archivo: string | null
  plantilla_version: number | null
  fecha_firma: string | null
  fecha_terminacion: string | null
  motivo_cancelacion: string | null
  contrato_padre_id: string | null
  firmado_storage_key: string | null
  firmado_nombre_archivo: string | null
  firmado_hash_integridad: string | null
  firmado_ip: string | null
  firmado_user_agent: string | null
  firmado_referencia_otp: string | null
  firmado_notas: string | null
  firmado_tamano_bytes: number | null
  firmado_subido_por: string | null
  firmado_subido_en: string | null
  /** Contratos V3: NOT NULL = contrato del asistente (se edita allí, no con las
   *  acciones del flujo anterior). null/ausente = contrato del flujo anterior. */
  destinacion?: 'vivienda' | 'comercial' | null
  /** Consecutivo CTO-… (lo asigna el trigger al crear la fila V3). */
  numero?: string | null
  /** 'migracion' = fianza activada por migración de cartera (no pasa por el asistente V3). */
  origen?: 'plataforma' | 'migracion'
  /** Solo en el detalle y solo si origen = 'migracion'. */
  migracion?: IContratoMigracion | null
  created_at: string
  updated_at: string
  /**
   * Adenda 6 §2 y 6.1 §4: el contrato se firma en notaría (alguna persona arrendataria sin el cotejo aprobado).
   * Ausente si no rige o no se pudo saber. El listado manda true/false; el detalle del flujo anterior, false o el
   * motivo, el aviso literal, lo que hoy impide registrarlo (`freno`), el rango de la fecha de autenticación y, ya
   * registrado, la constancia (`registro`).
   */
  firma_notaria?: boolean | IFirmaNotaria
  /**
   * Decisión de Gerencia del 30-nov-2026 (listado del estudio): con `firma_notaria: true`, 'sin_margen_auco' = va a
   * notaría porque al resultado ya no le alcanza para la firma digital (el cotejo se aprobó), no porque el cotejo no se
   * completó. Ausente en los demás casos.
   */
  firma_notaria_motivo?: 'sin_margen_auco'
  /**
   * Adenda 6.1 §3 (flujo anterior): mientras el arrendatario hace el cotejo de identidad al firmar, el avance (sin su
   * resultado). Ausente sin cotejos al firmar.
   */
  cotejo_firma?: { total: number; aprobados: number; pendientes: number }
}

export interface IFirmaNotaria {
  motivo: string
  /** El aviso que se acepta al registrar (el de quien mira: propietario o inmobiliaria) o, ya registrado, el aceptado. */
  aviso: string
  freno: string | null
  /** Hasta cuándo se puede registrar (ISO): el fin del resultado, como en el V3. null o ausente = sin dato. */
  vence?: string | null
  /** Adenda 6.1 §4: el rango permitido de la fecha de autenticación (AAAA-MM-DD). null o ausente = sin dato. */
  rango?: { desde: string; hasta: string; dias: number; maximo: string } | null
  /** Adenda 6.1 §4: la constancia del registro y el documento si ya se cargó. null o ausente = sin registrar. */
  registro?: {
    fechaAutenticacion: string
    en: string
    avisoVersion: string
    documento: null | { nombre: string; en: string | null }
  } | null
}

/** Bloque de migración de cartera que GET /contratos/:id agrega a los migrados. */
export interface IContratoMigracion {
  /** = fecha_firma: última firma del Acta de Migración. */
  fecha_activacion: string | null
  fila_id: string | null
  n_fila: number | null
  reportable: boolean | null
  reportable_motivo: string | null
  tarifa_vigente_pct: number | null
  tarifa_acta_pct: number | null
  tarifa_pct: number | null
  tarifa_desde: string | null
  en_revision: boolean
  en_revision_motivo: string | null
  excluido_en: string | null
  excluido_motivo: string | null
  lote: { id: string; numero: string; activado_en: string | null } | null
  acta: { id: string; estado: string; cerrado_en: string | null } | null
  /** §3.7: las actas traen datos de todo el lote: solo Cofianza y quien ve la cartera completa. */
  puede_ver_acta?: boolean
  /** Spec migración §3.7-§3.8: actas de corrección del contrato. */
  correcciones?: CorreccionContrato[]
  /** Adenda 1 de migración §3: qué datos diferidos faltan y su plazo. */
  diferidos?: EstadoDiferidos | null
}

export type ModalidadFianza = 'plena' | 'compartida' | 'plus'
export type CargoServicio = 'arrendatario' | 'arrendador'

export interface IGenerarContratoInput {
  /** Opcional: si el inmueble tiene contrato_tipo subido, se usa ese PDF y
   *  no hace falta plantilla. Si no, plantilla_id es requerido. */
  plantilla_id?: string
  variables?: Record<string, string>
  fecha_inicio?: string
  duracion_meses?: number
  // Condiciones de fianza del contrato V4.
  modalidad_fianza?: ModalidadFianza
  servicios_reparto?: Record<string, CargoServicio>
  /** P12: comisión de intermediación de la inmobiliaria en este contrato (0 o sin ella, no se imprime). */
  comision_pct?: number
}

export interface IContratoMeta {
  total: number
  page: number
  limit: number
  totalPages: number
  /** Solo al solicitante: el contrato va a nombre de otra persona y él no forma parte (la lista viene vacía). */
  fuera_del_contrato?: boolean
}

export interface IContratoDownloadResponse {
  url: string
  nombre_archivo: string
  tipo_mime: string
  expires_in: number
  /** Solo en descargar-firmado: de dónde salió el PDF.
   *  'manual' = subido a mano · 'auco' = archivado de Auco (firmas estampadas)
   *  'combinado' = original + acuses generados · 'original' = sin firmas. */
  fuente?: 'manual' | 'auco' | 'combinado' | 'original'
  /** Solo en descargar: true si se sirvió la versión firmada (false = el original). */
  firmado?: boolean
}

export interface IContratosResponse {
  success: boolean
  data: IContrato[]
  pagination: IContratoMeta
}

export interface IContratoResponse {
  success: boolean
  data: IContrato
}

export interface IContratoDownloadApiResponse {
  success: boolean
  data: IContratoDownloadResponse
}

// ============================================================
// Versiones
// ============================================================

export interface IContratoVersion {
  id: string
  contrato_id: string
  version: number
  datos_variables: Record<string, string> | null
  storage_key: string
  nombre_archivo: string | null
  plantilla_version: number | null
  generado_por: string | null
  fecha_generacion: string | null
  resumen_cambios: string | null
  created_at: string
}

export interface IVersionDiferencia {
  variable: string
  valor_v1: string | null
  valor_v2: string | null
  cambio: 'agregada' | 'eliminada' | 'modificada' | 'sin_cambio'
}

export interface IVersionComparison {
  contrato_id: string
  v1: { version: number; fecha_generacion: string | null; plantilla_version: number | null }
  v2: { version: number; fecha_generacion: string | null; plantilla_version: number | null }
  diferencias: IVersionDiferencia[]
  total_cambios: number
}

export interface IVersionesResponse {
  success: boolean
  data: IContratoVersion[]
}

export interface IVersionComparisonResponse {
  success: boolean
  data: IVersionComparison
}

// ============================================================
// Transiciones de estado
// ============================================================

export interface IContratoTransicionDisponible {
  estado_destino: EstadoContrato
  etiqueta: string
}

export interface IContratoTransicionesResponse {
  success: boolean
  data: {
    contrato_id: string
    estado_actual: EstadoContrato
    transiciones_disponibles: Array<{ estado: EstadoContrato; label: string }>
    /** Moras activas del contrato — la UI advierte antes de terminar/cancelar
     *  (la mora sobrevive a la terminación; el cobro de la fianza continúa). */
    moras_activas?: number
  }
}

export interface IContratoHistorialEntry {
  id: string
  estado_anterior: EstadoContrato | null
  estado_nuevo: EstadoContrato | null
  comentario: string | null
  motivo: string | null
  descripcion: string
  created_at: string
  usuario: { id: string; nombre: string; apellido: string } | null
}

export interface IContratoHistorialResponse {
  success: boolean
  data: {
    contrato_id: string
    estado_actual: EstadoContrato
    historial: IContratoHistorialEntry[]
  }
}

export interface IContratoTransitionInput {
  nuevo_estado: EstadoContrato
  comentario: string
  motivo?: string
  /** El estado que el usuario veía: si cambió mientras tanto, el API responde 409. */
  estado_esperado?: EstadoContrato
}

// ============================================================
// Listado global
// ============================================================

export interface IContratoListItem extends IContrato {
  /** Quien figura como arrendatario en el contrato (Adenda 5: puede no ser el solicitante). null o ausente = el solicitante. */
  arrendatario_contrato_nombre?: string | null
  expedientes?: {
    numero: string
    inmuebles?: { codigo?: string | null; direccion: string; ciudad: string } | null
    solicitantes?: { nombre: string | null; apellido: string | null } | null
  } | null
}

// ============================================================
// Contrato firmado
// ============================================================

export interface IContratoInfoFirma {
  tiene_firmado: boolean
  firmado_nombre_archivo: string | null
  firmado_hash_integridad: string | null
  firmado_ip: string | null
  firmado_user_agent: string | null
  firmado_referencia_otp: string | null
  firmado_notas: string | null
  firmado_tamano_bytes: number | null
  firmado_subido_en: string | null
  firmado_subido_por: { id: string; nombre: string; apellido: string } | null
}

export interface IContratoVerificacionIntegridad {
  valido: boolean
  hash_almacenado: string
  hash_recalculado: string
  fecha_verificacion: string
}

export interface IContratoAccesoFirmado {
  id: string
  tipo_accion: 'descarga' | 'visualizacion' | 'verificacion' | 'subida'
  ip: string | null
  user_agent: string | null
  created_at: string
  usuario: { id: string; nombre: string; apellido: string } | null
}

// ============================================================
// Archivos asociados al contrato
// ============================================================

export type TipoArchivoContrato = 'inventario' | 'acta_entrega' | 'documento_identidad'

export interface IContratoArchivo {
  id: string
  contrato_id: string
  tipo_archivo: TipoArchivoContrato
  tipo_archivo_label: string
  nombre_archivo: string
  tipo_mime: string
  tamano_bytes: number
  hash_integridad: string
  created_at: string
  subido_por: { id: string; nombre: string; apellido: string } | null
}

// ============================================================
// Listado global
// ============================================================

export interface IContratoListFilters {
  page?: number
  limit?: number
  sortBy?: string
  sortDir?: 'asc' | 'desc'
  estado?: string
  search?: string
  fecha_desde?: string
  fecha_hasta?: string
  /** uuids separados por coma (max 50) — dashboard: contratos de N expedientes en 1 consulta */
  expediente_ids?: string
}
