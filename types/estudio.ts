// ============================================
// Estudios de Riesgo Crediticio — Types
// ============================================

export type TipoEstudio = 'individual' | 'con_coarrendatario'
export type ProveedorEstudio = 'manual' | 'transunion' | 'sifin' | 'datacredito'
export type PagoPor = 'inmobiliaria' | 'arrendatario'

export type EstadoEstudio =
  | 'solicitado'
  | 'pago_pendiente'
  | 'pagado'
  | 'autorizado'
  | 'formulario_enviado'
  | 'formulario_completado'
  | 'documentos_cargados'
  | 'en_proceso'
  | 'completado'
  | 'fallido'
  | 'cancelado'

export type ResultadoEstudio = 'pendiente' | 'aprobado' | 'rechazado' | 'condicionado'

// ============================================
// Interfaces
// ============================================

/** Resultado del estudio con la política vigente (lo calcula la API; null o ausente = como antes). */
export type DesenlaceEstudio = 'aprobado' | 'aprobado_segundo_firmante' | 'rechazado' | 'bloqueado_listas'

export type SiguienteAccionEstudio =
  | 'ninguna'
  | 'presentar_segundo_firmante'
  | 'sustituir_segundo_firmante'
  | 'retirar_persona_listas'
  | 'apelar'

/** Campos del resultado que agrega la API. Todos opcionales: una API anterior no los envía. */
export interface IDesenlaceEstudio {
  desenlace?: DesenlaceEstudio | null
  canon_maximo_cop?: number | null
  hasta_canon?: boolean
  /** Hasta qué canon sirve el estudio sin evaluarlo de nuevo. Lo calcula la API. */
  canon_habilitado_cop?: number | null
  siguiente_accion?: SiguienteAccionEstudio
  /** AAAA-MM-DD. */
  plazo_segundo_firmante_hasta?: string | null
  /** Textos listos para mostrar: los redacta la API. */
  desenlace_texto?: string
  siguiente_accion_texto?: string | null
  /**
   * «Aprobado con segundo firmante» en un canal donde hoy no se puede sumar un segundo firmante (propietario
   * directo): `siguiente_accion_texto` dice el motivo y no se ofrece invitar ni reemplazar a nadie. Solo viaja con true.
   */
  canal_sin_segundo_firmante?: boolean
  sustituciones?: { usadas: number; maximo: number; valor_consulta_adicional_cop: number; iva_cop: number; total_cop: number }
  personas?: Array<{
    rol_declarado: 'solicitante' | 'segundo_firmante'
    nombre: string
    es_titular_decision: boolean
    estado: 'valida' | 'no_valida_sustituible' | 'bloquea_listas' | 'pendiente_autorizacion' | 'pendiente_consulta'
  }>
}

/**
 * Adenda 5 §11-§12: el papel de la persona en el estudio. Titular es quien pasa, con independencia del rol con que
 * se declaró; el segundo firmante válido queda vinculado; `sin_papel` = no cuenta (no califica, no aprobado, en
 * verificación, sin efecto...).
 */
export type PapelPersonaA5d = 'titular' | 'segundo_firmante' | 'sin_papel'

/** Lo que se dice de una persona en un estudio decidido con la Adenda 5. Lo redacta la API: se muestra tal cual. */
export interface IPersonaA5d {
  papel: PapelPersonaA5d
  /** «Titular del estudio», «Segundo firmante», «No califica», «No aprobado», «En verificación», «Sin efecto»... */
  etiqueta: string
  /** Una o dos frases en usted, coherentes con el estado del estudio. */
  texto: string
  /** El texto ofrece reemplazar a esta persona hoy (a quien puede hacerlo). Solo viaja con true. */
  puede_reemplazar?: boolean
}

/** Marca que registra Cofianza sobre una persona del estudio. Solo la reciben los roles de Cofianza. */
export interface IMarcaEstudio {
  marca: { persona: 'solicitante' | 'coarrendatario'; coarrendatario_id: string | null; marcada_en: string; soporte: string; motivo: string } | null
  puede_marcar: boolean
  ayuda: string
}

/** Adenda 5 §19: dónde quedó la consulta a TransUnion por el saldo que se reintenta. */
export type DestinoReintentoSaldo = 'decision' | 'apelacion' | 'reconsulta'

/**
 * Adenda 5 §19: si aplica «Reintentar consulta de TransUnion». Solo la reciben
 * administrador y operador analista en el detalle (nunca en «ver como»); sin
 * nada que reintentar, la API no la envía.
 */
export interface IReintentoSaldoTransUnion {
  aplica: boolean
  destino: DestinoReintentoSaldo
  /** Solo con `aplica: false`: por qué todavía no se puede (reintento en curso, falta el documento). */
  motivo?: string
}

/** Respuesta de POST /estudios/:id/saldo-transunion. `mensaje` lo redacta la API para el analista. */
export interface IReintentoSaldoTransUnionResultado {
  destino: DestinoReintentoSaldo
  resultado: 'obtenida' | 'sin_saldo' | 'no_respondio'
  completadas: number
  decision_con_saldo: 'aprobado' | 'aprobado_segundo_firmante' | 'rechazado' | null
  resumen: string
  mensaje: string
}

/**
 * El segundo firmante válido que quedó «en verificación» (Auco no respondió la
 * consulta de listas a tiempo, o sus antecedentes piden revisión). Solo
 * administrador y operador analista, en el detalle; sin nada que resolver, la
 * API no la envía.
 */
export interface IVerificacionSegundoFirmante {
  /** Lo que falta verificar. */
  pendiente: string
  /** Qué frena mientras tanto (el estudio, o la vinculación al contrato si ya está aprobado). */
  efecto: string
  /** Si llega un resultado limpio de Auco, se resuelve sola; si no, la cierra «Aprobar estudio». */
  se_resuelve_solo: boolean
  /** false con un reintento a Auco en curso (su resultado puede traer una coincidencia): `motivo` dice por qué. */
  puede_dar_por_verificado: boolean
  puede_reintentar: boolean
  /** Ya se le pidió de nuevo a Auco y el resultado no ha llegado. */
  reintento_pedido_en: string | null
  /** Por qué no se resuelve desde aquí, o por qué no hay reintento. */
  motivo: string | null
  /**
   * El sistema reintenta solo la consulta: se avisa para no pedir (y pagar) una de más. Ausente si ya no reintenta
   * (o con una API anterior).
   */
  reintento_automatico?: IReintentoAutomatico
}

/**
 * Adenda 6 §4: las listas restrictivas de esta persona (solicitante o segundo firmante) que Auco no entregó. El
 * analista las verifica directamente en Auco y registra la fecha, el resultado y la evidencia. Solo administrador y
 * operador (la API la manda solo a ellos y solo cuando hay algo pendiente o ya registrado).
 */
export interface IVerificacionListas {
  pendiente: boolean
  puede_registrar: boolean
  /** Por qué no se puede registrar todavía. */
  motivo: string | null
  /** El día más antiguo que admite la fecha de la consulta (YYYY-MM-DD). */
  fecha_minima?: string | null
  registrada: null | {
    fecha_consulta: string
    resultado: ResultadoVerificacionListas
    en: string
    nota: string | null
    evidencia_nombre: string
    /** Enlace de pocos minutos a la evidencia; null si no se pudo firmar. */
    evidencia_url: string | null
  }
}

export type ResultadoVerificacionListas = 'sin_coincidencias' | 'con_coincidencias'

/** Lo que responde el registro. `listas`: 'confirmada' con coincidencias (bloqueo); 'por_confirmar' si no se pudo confirmar sola. */
export interface IRegistroVerificacionListas {
  resultado: ResultadoVerificacionListas
  listas: 'verificadas' | 'confirmada' | 'por_confirmar'
  expediente_estado: string | null
}

/** Lo que le queda al reintento automático de la consulta de antecedentes del segundo firmante. */
export interface IReintentoAutomatico {
  /** Cuántos intentos automáticos faltan. */
  restantes: number
  /** Cuándo es el próximo (ISO), como muy pronto; ausente si no se puede estimar. */
  proximo_en?: string
  /** Listo para mostrar: lo redacta la API. */
  texto: string
}

export interface IEstudio extends IDesenlaceEstudio {
  id: string
  /** Solo Cofianza, en el detalle: reclamos en trámite que reporta la central. */
  reclamos_en_tramite?: number
  /** Solo Cofianza, en el detalle. */
  restitucion?: IMarcaEstudio
  /** Solo administrador y operador analista, en el detalle. */
  reintento_saldo_transunion?: IReintentoSaldoTransUnion
  /** Solo administrador y operador analista, en el detalle del segundo firmante en verificación. */
  verificacion_segundo_firmante?: IVerificacionSegundoFirmante
  /** Adenda 6 §4: las listas de esta persona sin verificar (o el registro del analista). Solo Cofianza. */
  verificacion_listas?: IVerificacionListas
  expediente_id?: string
  /**
   * Adenda 5: el papel de esta persona en el estudio, con su etiqueta y su texto. Solo en estudios decididos con la
   * Adenda 5 (listado por expediente); ausente en los anteriores o con una API anterior.
   */
  persona_a5d?: IPersonaA5d | null
  /**
   * Solo Cofianza: el estudio espera la verificación del segundo firmante. `desenlace_previsto` dice qué da al
   * verificarlo: con 'aprobado_segundo_firmante', aprobar no lleva al contrato. Ausente = como siempre.
   */
  verificacion_segundo?: { desenlace_previsto?: 'aprobado' | 'aprobado_segundo_firmante' | null } | null
  tipo: TipoEstudio
  proveedor: ProveedorEstudio
  estado: EstadoEstudio
  resultado: ResultadoEstudio
  /** Ruta del §10. Viaja en el detalle y en el listado por expediente
   *  (GET /expedientes/:id/estudios); opcional por compatibilidad. */
  ruta?: IRutaResultado
  /** Expiracion del §12. Igual que `ruta`: detalle + listado por expediente. */
  expiracion?: IExpiracionEstudio
  /**
   * Adenda 3 V2 §6 (cuarto desenlace, «Está cerca»): aprobado con condición de
   * presentar un coarrendatario antes de `vence_en`. Solo en el
   * estudio del titular con resultado 'condicionado' y la condición en pie;
   * null en cualquier otro caso. Con condición el caso NO está en revisión del
   * analista: aprobar, pedir soportes y reasignar responden 409.
   */
  condicion_coarrendatario?: ICondicionCoarrendatario | null
  /** Adenda 3 V2 §6.1: por qué espera una evaluación lista (solo en el listado del estudio). */
  /** Adenda 3 V2 §7: coincidencia en listas (solo la reciben los roles de Cofianza). */
  listas?: { estado: 'por_confirmar' | 'confirmada' | 'descartada'; motivo?: string } | null
  /**
   * Background check de Auco (listas restrictivas, antecedentes, afiliacion).
   * Solo gestores: la API lo manda null al prospecto. null = no se consulto.
   */
  antecedentes?: IAntecedentesEstudio | null
  score?: number | null
  /** Política §14 caso L: ninguna central respondió. Solo en el listado por expediente. */
  sin_centrales?: boolean
  /** Una central falló y la otra respondió sin puntaje: Cofianza también puede volver a consultar. */
  reconsulta_sin_datos?: boolean
  /** Adenda 4 §12: la evaluación del titular espera a que autoricen sus coarrendatarios (hasta esa hora). */
  espera_autorizacion?: { hasta: string; pendientes: string[] } | null
  /** Adenda 6 §5: ya consultado, la decisión espera una verificación de Cofianza hasta esa hora. Solo en el listado. */
  espera_listas?: { hasta: string; vencida?: boolean } | null
  /** Adenda 4 §13: el endeudamiento con que decidió el motor. Solo Cofianza, en el detalle. */
  endeudamiento_motor?: IEndeudamientoMotor | null
  observaciones?: string | null
  duracion_contrato_meses: number
  pago_por: PagoPor
  fecha_solicitud: string
  fecha_completado?: string | null
  referencia_proveedor?: string | null
  certificado_url?: string | null
  /**
   * P32: el certificado del caso ya no tiene efecto (misma regla que
   * /verificar) o, con la Adenda 7, todavía no lo hay (estudio sin aprobar). La
   * API responde 409 si se genera o si lo pide quien lo recibe (prospecto,
   * inmobiliaria, propietario); Cofianza sigue bajando el completo (su registro).
   * Detalle + listado por expediente; opcional por compatibilidad.
   */
  certificado_sin_efecto?: boolean
  /**
   * Lo que decidió Cofianza sobre el caso (la misma regla del CRC). null si no
   * se calculó (sin estudio aprobado o condicionado, o sin poder leerla).
   */
  decision_cofianza?: 'aprobado' | 'negado' | 'sin_aprobar' | 'en_curso' | null
  motivo_rechazo?: string | null
  condiciones?: string | null
  datos_formulario?: Record<string, unknown> | null
  // Respuesta cruda del buró (JSON). Para TransUnion: Combo 1901 con
  // Tercero, Consolidado, HuellaConsulta (sin envoltura). Para DataCrédito:
  // el envelope HDC Plus completo, { ReportHDCplus: {...} }. Es lo que
  // renderizan TransUnionReportDetail y DataCreditoReportDetail en el modal
  // de detalle del estudio.
  respuesta_proveedor?: Record<string, unknown> | null
  token_self_service?: string | null
  expiracion_token?: string | null
  estudio_padre_id?: string | null
  /**
   * Canon CONGELADO con el que se ejecuto el estudio (COP). Lo escribe la API
   * al tomar el lock de ejecucion, porque `inmuebles.valor_arriendo` es
   * editable: sin este snapshot la tolerancia del §4.3 compararia contra un
   * valor que pudo cambiar despues.
   *
   * null en los estudios anteriores al cambio — y eso es justamente lo que los
   * vuelve NO portables (la API lo dice con su propio mensaje). Llega como
   * string porque es un NUMERIC de PostgREST.
   */
  canon_evaluado?: number | string | null
  /** De donde salio ese canon: 'inmueble' | 'contrato' | 'expediente' | 'manual'. */
  canon_evaluado_origen?: string | null
  created_at: string
  updated_at: string
  solicitado_por?: {
    id: string
    nombre: string
    apellido: string
  } | null
  documentos?: IEstudioDocumento[] | null
}

export interface ICondicionCoarrendatario {
  /** ISO timestamptz. */
  vence_en: string
  /** vence_en <= ahora: el barrido de la API la resuelve en breve. */
  vencida: boolean
  /** Adenda 3 V2 §6.7: ingreso mensual adicional que falta; null si la condición es solo por puntaje. */
  ingreso_adicional_requerido?: number | null
  /** Reglas de ingreso incumplidas; vacío = solo por puntaje (al vencer va a revisión, no a rechazo). */
  reglas_ingreso?: string[]
  /** Adenda 4 V3 §8: titular bajo 70 por el endeudamiento: al vencer sin coarrendatario válido, rechazo. */
  obligatoria?: boolean
  /** Adenda 4 R3: el titular tiene R2: con el coarrendatario decide un analista (sin «respuesta en segundos»). */
  decide_analista?: boolean
}

export interface IEstudioDocumento {
  id: string
  tipo: string
  nombre_original: string
  tipo_mime: string
  tamano_bytes: number
  estado: string
  created_at: string
}

export interface ICreateEstudioInput {
  tipo: TipoEstudio
  proveedor: ProveedorEstudio
  duracion_contrato_meses: number
  pago_por: PagoPor
  observaciones?: string
}

export interface IEstudioPublicForm {
  estudio_id: string
  tipo_estudio: TipoEstudio
  proveedor: ProveedorEstudio
  expediente_numero: string
  inmueble_direccion: string
  inmueble_ciudad: string
  solicitante_nombre: string
  /** Lo que el expediente ya sabe del solicitante: sirve para precargar el
   *  formulario en vez de hacerle teclear de nuevo lo mismo. Opcional porque
   *  las respuestas anteriores al despliegue del backend no lo traen. */
  solicitante?: {
    email: string | null
    telefono: string | null
    tipo_documento: string | null
    numero_documento: string | null
  } | null
  ya_completado: boolean
  datos_formulario: Record<string, unknown> | null
}

export interface ISubmitFormularioInput {
  nombre_completo: string
  tipo_documento: string
  numero_documento: string
  email: string
  telefono: string
  ingresos_mensuales?: number
  ocupacion?: string
  empresa?: string
  direccion_residencia?: string
  acepta_terminos: true
}

export interface ISendLinkResponse {
  estudio: IEstudio
  enlace_enviado: boolean
  email_destino: string
}

// ============================================
// Registrar resultado
// ============================================

export interface IRegistrarResultadoInput {
  resultado: 'aprobado' | 'rechazado' | 'condicionado'
  score?: number
  observaciones: string
  /** Al rechazar: el motivo corto que ven la inmobiliaria o el propietario (P34). */
  motivo_rechazo?: string
  /** Al rechazar: el fundamento interno, solo para Cofianza (P34). */
  fundamento?: string
  condiciones?: string
  certificado_storage_key?: string
  /** H58/H103: códigos de la lista (el API llena motivo_rechazo/fundamento/condiciones con ellos). */
  motivos?: string[]
  motivo_detalle?: string
}

/** H58/H103: catálogo de motivos (GET /estudios/motivos-decision, solo Cofianza). */
export type TipoDecision = 'aprobar' | 'rechazar' | 'condicionar'
export type ICatalogoMotivos = Record<TipoDecision, Record<string, { visible: string; interno: string }>>

/** Lo que se elige en SelectorMotivos y viaja al API. */
export interface IMotivosElegidos {
  motivos: string[]
  motivo_detalle?: string
}

export interface ICertificadoPresignedUrlResponse {
  signed_url: string
  storage_key: string
}

// ============================================
// Global listing
// ============================================

export interface IEstudioListItem extends IEstudio {
  /** U5: nombre de la persona evaluada (solo en la del coarrendatario; GET /estudios). */
  nombre_evaluado?: string | null
  expedientes?: {
    numero: string
    solicitantes?: {
      nombre: string
      apellido: string
    } | null
  } | null
}

export interface IEstudioFilters {
  search: string
  estado: EstadoEstudio[]
  resultado: string
  proveedor: string
  fecha_desde: string
  fecha_hasta: string
  page: number
  limit: number
  sortBy: 'created_at' | 'estado' | 'resultado' | 'score'
  sortOrder: 'asc' | 'desc'
}

export interface IEstudiosMeta {
  total: number
  page: number
  limit: number
  totalPages: number
}

// KPI cards del listado global. Devuelto por GET /estudios/stats.
export interface IEstudiosStats {
  total: number
  este_mes: number
  aprobados: number
  rechazados: number
  condicionados: number
  en_proceso: number
  pendientes: number
  completados: number
  por_estado: Record<string, number>
  por_resultado: Record<string, number>
}

// ============================================
// Re-evaluacion
// ============================================

export type PropositoSoporte =
  | 'certificacion_laboral'
  | 'extractos_bancarios'
  | 'declaracion_renta'
  | 'carta_referencia'
  | 'codeudor'
  | 'poliza'
  | 'otros_soportes'

export interface IDocumentoSoporte {
  id: string
  estudio_id: string
  storage_key: string
  nombre_original: string
  tipo_mime: string
  tamano_bytes: number
  proposito: PropositoSoporte
  created_at: string
  archivo_url?: string | null
}

export interface IEstudioHistorialItem extends IEstudio {
  numero_en_cadena: number
  es_reevaluacion: boolean
  documentos_soporte: IDocumentoSoporte[]
}

export interface IEstudioHistorial {
  total_en_cadena: number
  puede_reevaluar: boolean
  /** Venció el plazo para apelar sin radicarla (Política §11: 15 días hábiles desde la notificación del no aprobado). */
  plazo_vencido?: boolean
  /** 'AAAA-MM-DD': último día para radicar la apelación. */
  apelar_hasta?: string | null
  /** 'AAAA-MM-DD': ya radicada (fecha registrada o primer soporte), último día para que Cofianza responda (10 días hábiles). */
  responder_hasta?: string | null
  /** 'AAAA-MM-DD': día en que el prospecto apeló por correo u otro canal, registrado por el analista. */
  fecha_radicacion_apelacion?: string | null
  /**
   * La apelación está radicada (tiene `fecha_radicacion_apelacion`): el criterio de la lista y de la bandeja para el
   * turno. `responder_hasta` puede venir sin ella: es un plazo, no el turno. Ausente con una API anterior.
   */
  apelacion_radicada?: boolean
  /**
   * 'AAAA-MM-DD': último día en que el reporte de la central (la consulta del estudio original)
   * sirve para decidir la apelación (los días de `dias_vigencia_reporte` desde la consulta). Pasado
   * ese día la reevaluación ya no se puede registrar.
   */
  reporte_vence_el?: string | null
  /** Días que sirve el reporte desde la consulta, como los calcula la API. Ausente en una API anterior: no se muestra la cifra. */
  dias_vigencia_reporte?: number | null
  /**
   * Adenda 4 V3 §15: vencido el reporte, Cofianza vuelve a consultar la central
   * una vez por estudio, sin cobro ni cupo. Mientras esté disponible, el reporte
   * no cierra la apelación. `resumen` solo llega a Cofianza.
   */
  consulta_apelacion?: { disponible: boolean; consultada_en: string | null; resumen: string | null }
  historial: IEstudioHistorialItem[]
}

export interface ISoportePresignedUrlInput {
  nombre_original: string
  tipo_mime: string
  tamano_bytes: number
  proposito: PropositoSoporte
}

export interface IConfirmarSoporteInput {
  storage_key: string
  nombre_original: string
  tipo_mime: string
  tamano_bytes: number
  proposito: PropositoSoporte
}

// ============================================
// Certificado PDF
// ============================================

export interface ICertificadoGenerateResponse {
  id: string
  estudio_id: string
  codigo: string
  pdf_storage_key: string
  fecha_emision: string
  fecha_vencimiento: string
  version: number
}

export interface ICertificadoDownloadResponse {
  url: string
  expires_in: number
  codigo: string
  version: number
}

// sin_efecto (P32): auténtico, pero el estudio que lo respaldaba se negó o se
// cerró sin aprobarse; llega sin resultado.
export type VerificacionStatus = 'valido_vigente' | 'valido_vencido' | 'sin_efecto' | 'invalido'

// P10: la identidad llega reducida (iniciales y últimos 4 del documento), sin dirección.
export interface IVerificacionCertificado {
  status: VerificacionStatus
  codigo: string
  nombre_masked: string
  resultado: ResultadoEstudio | string
  fecha_emision: string
  fecha_vencimiento: string
  empresa: string
  numero_documento_masked: string
  /** Adenda 3 §6: «Condicionado a coarrendatario: puntaje mínimo N, vence DD/MM/AAAA». */
  condicion?: string | null
  /** Resultado tal como lo redacta la API. Opcionales: una API anterior no los envía. */
  desenlace?: DesenlaceEstudio | null
  canon_maximo_cop?: number | null
  hasta_canon?: boolean
  resultado_texto?: string
}

// ============================================================
// Portabilidad del estudio a otra propiedad (Flujo §4.3)
// ============================================================

/**
 * Lo que devuelve POST /estudios/:id/reasignar. Los numeros no son decorado:
 * son la explicacion auditable de por que se permitio reutilizar un estudio
 * pagado sin volver a cobrar.
 */
export interface IReasignacionEstudio {
  expediente_id: string
  expediente_numero: string | null
  estudio_id: string
  inmueble_origen_id: string
  inmueble_destino_id: string
  canon_origen_cop: number
  canon_destino_cop: number
  canon_maximo_tolerado_cop: number
  tolerancia_pct: number
  canon_ingreso_destino_pct: number | null
  /** 'no_evaluable' cuando el buro no entrego ingreso inferido (TransUnion). */
  veredicto_canon_ingreso: 'cumple' | 'no_cumple' | 'no_evaluable'
  /** Vigencia ORIGINAL: la reasignacion no la extiende (§4.3). */
  vigencia_hasta: string | null
  /** Siempre false: "sin costo adicional". */
  se_cobro: boolean
  /**
   * Que paso con el certificado ya emitido. 'desactualizado' significa que el
   * PDF sigue nombrando la propiedad anterior y hay que regenerarlo antes de
   * entregarlo — el gestor tiene que enterarse.
   */
  certificado: 'sin_certificado' | 'regenerado' | 'desactualizado'
  /** El estudio se evaluó de nuevo con el canon de la propiedad antes de trasladarlo. Opcionales: una API anterior no los envía. */
  reevaluado?: boolean
  desenlace?: DesenlaceEstudio
  canon_maximo_cop?: number | null
  hasta_canon?: boolean
  /** Resultado listo para mostrar: lo redacta la API. */
  desenlace_texto?: string
}

/**
 * Las cuatro rutas del resultado — Flujo §10. La API las calcula en
 * modules/estudios/rutas-resultado.ts y las adjunta al detalle del estudio;
 * la web solo las pinta. Asi el lenguaje que lee el prospecto vive en UN sitio
 * y no se desincroniza entre pantallas, correos y WhatsApp.
 *
 * 'en_revision' no es una de las cuatro: es el estado mientras un analista
 * decide, y existe para no adelantarle un veredicto al prospecto.
 */
export type RutaResultado =
  | 'perfil_fuerte'
  | 'perfil_medio'
  | 'coarrendatario_requerido'
  | 'no_aprobable'
  | 'en_revision'

export interface IRutaResultado {
  ruta: RutaResultado
  titulo: string
  mensaje: string
  puedeContinuarSolo: boolean
  coarrendatarioObligatorio: boolean
  /** Solo en perfil_medio: el incentivo comercial que el §10 pide mostrar. */
  coarrendatarioAbarataPrima: boolean
  /** El texto de ese incentivo, tal como lo manda la API (ausente si no aplica o en un API anterior). */
  ofertaCoarrendatario?: string
  /** Interna. La API la borra para el rol 'solicitante' (lleva el puntaje). */
  etiquetaGestor?: string
}

/**
 * Veredicto de expiracion del §12 ("El prospecto no autoriza. El estudio expira
 * transcurrido el plazo definido"). La API lo DERIVA del reloj en cada lectura
 * — no hay estado 'expirado' en la base — asi que no hay nada que refrescar.
 */
export interface IExpiracionEstudio {
  expirado: boolean
  /** true = el enlace se detuvo antes del plazo («no soy yo», documento que no coincide), no el reloj. */
  detenida?: boolean
  /** Negativo cuando ya expiro. null cuando el reloj no corre. */
  diasRestantes: number | null
  expiraEn: string | null
  motivo: string
}

/** Resumen del background check de Auco, tal como lo guarda la API (sin `raw`). */
export interface IAntecedentesEstudio {
  fuente: 'auco'
  estado: 'verificado' | 'no_verificado' | 'desactivado'
  code: string | null
  consultado_en: string
  motivo: string | null
  listas_vinculantes: { ofac: boolean; onu: boolean }
  reportado_en_listas: boolean
  /** Flags de revision manual (§16.5): policia, procuraduria, interpol, peps... */
  flags_revision: string[]
  nivel: string | null
  seguridad_social: { estado: string | null; regimen: string | null; tipo_afiliado: string | null; entidad: string | null } | null
  registraduria_estado: string | null
}

// ── Adenda §5: tarifa del estudio (tabla estandar + condiciones especiales) ──
export type ViaAprobacion = 'automatica' | 'condicionada_coarrendatario' | 'revision_manual'

export interface ITarifaOverride {
  tarifa_mensual_pct?: number
  prima_vinculacion_pct?: number
  cashback_pct?: number
  autorizado_por: string
  autorizado_por_nombre?: string | null
  autorizado_en: string
  motivo?: string | null
}

export interface ITarifasCalculadas {
  /** La API puede no enviarla (depende de quién mira). */
  via?: ViaAprobacion
  con_coarrendatario: boolean
  tarifa_mensual_pct: number
  tarifa_mensual_cop: number | null
  iva_pct: number
  tarifa_mensual_con_iva_cop: number | null
  prima_vinculacion_pct: number
  /** Base, sin IVA. */
  prima_vinculacion_cop: number | null
  /** La prima más IVA (Adenda 1 de contratos §1.1); opcional mientras el API no la mande. */
  prima_vinculacion_con_iva_cop?: number | null
  cashback_pct: number
  /** true cuando alguna cifra viene de condiciones especiales autorizadas. */
  negociada: boolean
  /** Presente cuando la tarifa y la prima no dependen del tipo de aprobación (lo decide la API). */
  precio_unico?: { prima_vinculacion_pct: number; tarifa_mensual_pct: number }
}

export interface ITarifaEstudio {
  estudio_id: string
  estado: string
  resultado: string | null
  tarifas: ITarifasCalculadas
  override: ITarifaOverride | null
  certificado_emitido: boolean
  /** Solo tras PATCH/DELETE: si el CRC ya emitido se regenero con las cifras nuevas. */
  crc_regenerado?: boolean
  crc_error?: string | null
}

export interface ITarifaOverrideInput {
  tarifa_mensual_pct?: number
  prima_vinculacion_pct?: number
  cashback_pct?: number
  /** Opcional por decisión de Gerencia (2026-09-09): queda el registro de quién y cuándo. */
  motivo?: string
}

export interface IEndeudamientoMotor {
  /**
   * El del titular solo. null si su central no dio con qué calcularlo (sin estimador
   * de ingreso): solo llega así cuando decidió el del conjunto.
   */
  dti_pct: number | null
  maximo_pct: number
  cuotas_cop: number | null
  cuota_fianza_cop: number | null
  ingreso_base_cop: number | null
  factor: number | null
  ingreso_ajustado_cop: number | null
  fuente: string | null
  /** 'regla_dura' (ingreso verificado) / 'sin_rechazo' (estimado) cuando supera el máximo. */
  rama: string | null
  puntos_por_comportamiento: number | null
  /** Adenda 4 §10: con un ingreso verificado vigente, la cifra que daba el estimado (la de arriba ya es la verificada). */
  estimado_pct?: number | null
  /**
   * Adenda 3 V2 §6.6: el endeudamiento del titular junto con sus coarrendatarios válidos.
   * Cuando existe, el máximo se mide con él; el del titular fijó sus puntos de endeudamiento.
   */
  conjunto?: {
    dti_pct: number
    cuotas_cop: number | null
    ingreso_ajustado_cop: number | null
    coarrendatarios_validos: number
  } | null
}
