/**
 * Tipos para Autorizacion Habeas Data (HP-334)
 */

export type EstadoAutorizacion = 'pendiente' | 'autorizado' | 'expirado' | 'revocado'
export type MetodoFirma = 'canvas' | 'otp' | 'casilla'
export type CanalAutorizacion = 'web' | 'enlace'

export interface IAutorizacion {
  id: string
  estado: EstadoAutorizacion
  canal: CanalAutorizacion
  metodo_firma: MetodoFirma | null
  autorizado_en: string | null
  hash_documento: string | null
  fecha_revocacion: string | null
  motivo_revocacion: string | null
  token_expiracion: string | null
  created_at: string
  // Consentimientos opcionales elegidos al firmar (Paso 2 "Beneficios").
  consent_analitica?: boolean
  consent_comercial?: boolean
  consent_historial_referencia?: boolean
  /** Adenda 6 §2 / 6.1 (texto V3.1): la casilla 4A, cotejo biométrico. Solo viaja con la V3.1 vigente. */
  consent_cotejo_biometrico?: boolean
  // Evidencia de la firma (soporte legal Ley 527/1999).
  ip_autorizacion?: string | null
  user_agent?: string | null
  /**
   * Adenda 6.1 §2: por cuál canal llegó el enlace con que la persona aceptó (null = enlace sin marca, de antes) y, solo
   * para Cofianza, el número o correo al que ese canal lo envió. Ausentes en APIs anteriores o si no se pudieron leer.
   */
  canal_enlace?: 'whatsapp' | 'correo' | null
  destino_enlace?: string | null
  version_terminos?: string | null
  texto_autorizado?: string | null
  /** PASO 5 (Flujo §8): lo que el prospecto declaró en su celular. El bloque
   *  §8.2 (situación laboral, dónde labora, ingreso declarado) y el texto libre
   *  del reporte SOLO llegan a los roles internos de Cofianza — el backend los
   *  omite del JSON por allowlist, no los esconde el render. */
  perfil_prospecto?: IPerfilProspecto | null
  /** BLQ §8: estado derivado. Ausente en APIs anteriores al bloque 2. */
  estado_bloqueo?: EstadoBloqueo | null
  /** Con 'bloqueado_documento': intentos agotados o «soy yo, pero los datos están mal». */
  motivo_bloqueo?: MotivoBloqueo | null
  /** null = no se pudo contar. */
  correcciones_restantes?: number | null
  /** Límite de la inmobiliaria y el propietario; Cofianza no lo tiene. */
  reenvios_restantes?: number | null
  /**
   * Adenda 3 V2 §9, solo tras «no soy yo»: 'una_vez' = la inmobiliaria corrige
   * el contacto y reenvía una vez; 'solo_cofianza' = solo Cofianza reenvía.
   */
  reenvio_no_soy_yo?: 'libre' | 'una_vez' | 'solo_cofianza' | null
  /** Registro permanente de la cédula del titular (solo Cofianza). */
  historial_cedula?: Array<{ tipo: 'no_soy_yo' | 'listas_restrictivas'; ocurrencia: number; created_at: string; expediente_id: string | null }>
}

export type EstadoBloqueo = 'bloqueado_documento' | 'identidad_rechazada' | 'pendiente_reenvio'
export type MotivoBloqueo = 'intentos' | 'datos_incorrectos'

export type FuenteVerificacion = 'documento_fisico' | 'copia_documento' | 'confirmacion_telefonica'

export interface ICorregirDocumentoInput {
  tipo_documento?: string
  numero_documento?: string
  nombre?: string
  apellido?: string
  fuente_verificacion: FuenteVerificacion
}

export interface ICorregirDocumentoResponse {
  correcciones_restantes: number
  estado_bloqueo: 'pendiente_reenvio'
}

export interface IBloqueoPendiente {
  expediente_id: string
  numero: string
  prospecto: string
  bloqueado_en: string
  motivo?: MotivoBloqueo
}

export interface IConfirmarIdentidadResponse {
  coincide: boolean
  /** BLQ §1. Ausente en APIs anteriores: se toma como 0 (detenido). */
  intentos_restantes?: number
  /** Con la identidad confirmada, el correo para prellenar el campo del resultado (solo si la pantalla lo pide). */
  correo_resultado?: string | null
}

/** BLQ §7: solo roles internos de Cofianza. */
export interface ITrazaAutorizacion {
  intentos: Array<{
    autorizacion_id: string
    tipo_digitado: string | null
    valor_digitado: string
    coincide: boolean
    origen: 'confirmacion' | 'firma'
    ip: string | null
    user_agent: string | null
    created_at: string
  }>
  correcciones: Array<{
    tipo_anterior: string | null
    numero_anterior: string | null
    tipo_nuevo: string
    numero_nuevo: string
    fuente_verificacion: FuenteVerificacion
    usuario_id: string
    created_at: string
  }>
  enlaces: Array<{
    autorizacion_id: string
    creado_en: string
    estado: string
    generado_por: string | null
    es_reenvio: boolean | null
    envios: Array<{ canal: string; destino_enmascarado: string | null; estado: string; error?: string }>
    motivo_cierre: string | null
    cerrado_en: string | null
  }>
  cupo: Array<{ tipo: string; literal: string | null; notas: string | null; created_at: string }>
}

export interface IPerfilProspecto {
  identidad_confirmada: boolean
  identidad_confirmada_en: string | null
  identidad_reporte: 'no_soy_yo' | 'datos_incorrectos' | null
  identidad_reporte_en: string | null
  presentacion: 'solo' | 'acompanado' | null
  coarrendatario_intencion: {
    nombre: string
    apellido: string
    email?: string
    telefono?: string
  } | null
  // Solo roles internos de Cofianza (administrador / operador_analista /
  // gerencia_consulta). Para inmobiliaria y propietario estas claves NO vienen.
  identidad_reporte_detalle?: string | null
  situacion_laboral?: 'empleado' | 'independiente' | 'pensionado' | 'otro' | null
  /** Solo del independiente: «¿Tienes RUT activo?» (Política Anexo A.3/A.4). */
  tiene_rut?: boolean | null
  donde_labora?: string | null
  /** AUTORREPORTADO. Nunca es el ingreso del scorecard (Política V4.1 §4.2). */
  ingreso_declarado_cop?: number | null
  discrepancia_ingreso?: { hay: boolean; desviacion_pct: number } | null
}

export interface IAutorizacionPublicData {
  id: string
  estado: string
  texto_legal: string
  version_terminos: string
  solicitante: {
    nombre: string
    apellido: string
    telefono_masked?: string | null
    /** §8.1: solo el TIPO. El número lo escribe el prospecto y la API lo
     *  compara con la ficha sin devolverlo (confirmarIdentidad). */
    tipo_documento?: string | null
  }
  expediente: {
    numero_expediente: string
    /** null en un estudio creado sin propiedad (Cofianza lo pide con un canon objetivo). */
    inmueble: {
      direccion: string
      ciudad: string
      barrio: string | null
    } | null
    canon_objetivo_cop?: number | null
  }
  /**
   * Política V4.1, Anexo A ("cédula validada vía biometría AUCO") + §14.
   * `requerida` = el interruptor del backend; `estado` = lo ya verificado en
   * este expediente (reabrir el enlace no obliga a repetir el cotejo).
   * Ausente en respuestas anteriores al despliegue.
   */
  biometria?: {
    requerida: boolean
    /**
     * Adenda 6 §2 / 6.1 (texto V3.1): el texto trae la casilla 4A, cotejo biométrico opcional. La pantalla la muestra
     * desmarcada. El cotejo no se hace aquí: es al firmar el contrato (6.1 §3).
     */
    casilla_4a?: boolean
    estado: EstadoBiometria | null
    /** Texto 3.3-biometria con el guardado encendido: si el cotejo falla, Cofianza conserva las fotos. */
    conserva_fotos?: boolean
  }
  /** A1: nombre de la inmobiliaria o «El propietario del inmueble». Ausente en APIs viejas. */
  solicitado_por?: string | null
  /** A2: si al prospecto le toca pagar el estudio y cuánto. Ausente en APIs viejas. */
  pago?: { requerido: boolean; monto_formateado: string | null } | null
  /** BLQ §1: intentos que le quedan para escribir su documento. null/ausente = no se sabe. */
  intentos_restantes?: number | null
  /** Pide el correo donde la persona quiere recibir el resultado de su evaluación. Ausente = no se pide. */
  contacto_resultado?: { requerido: true }
  /**
   * false = este estudio no admite segundo firmante (canal del propietario directo con la Adenda 5): no se
   * piden los datos del coarrendatario. Ausente = un API anterior (se piden como siempre).
   */
  admite_segundo_firmante?: boolean
  /**
   * Factura electrónica del pago del estudio: al prospecto le toca pagar y a su ficha le falta la
   * dirección o el municipio. Ausente = no se pide nada (o un API anterior).
   */
  datos_factura?: { pide_direccion: boolean; pide_municipio: boolean }
}

/** Vocabulario del cotejo. `omitida` = el titular ejerció su derecho a negarse. */
export type EstadoBiometria =
  | 'verificada'
  | 'no_coincide'
  | 'no_verificada'
  | 'omitida'
  | 'desactivada'

export interface IBiometriaResponse {
  estado: EstadoBiometria
  /** Solo viene cuando `verificada`: es un parámetro del control antifraude. */
  similitud?: number | null
  umbral?: number
  motivo?: string | null
  guardado?: boolean
}

// «Ver biometría» en la revisión manual: solo administrador y operador.

/** Un intento guardado de la persona (sin fotos ni el `code` del proceso en Auco). */
export interface IIntentoGuardadoBiometria {
  /** Orden cronológico (1 = el primero); la lista llega del más reciente al más antiguo. */
  numero: number
  verificado_en: string
  estado: EstadoBiometria
  similitud: number | null
  umbral: number
  documento_coincide: boolean | null
  /** Lo que Auco dijo del documento, como token (p. ej. «DOCUMENT_FAKE»), o null. */
  motivo_auco: string | null
}

/** Lo guardado del último cotejo del estudio (GET /expedientes/:id/biometria). */
export interface IResumenBiometriaAnalista {
  estado: EstadoBiometria
  verificado_en: string
  similitud: number | null
  umbral: number
  motivo: string | null
  documento_coincide: boolean | null
  /** Número leído del documento, enmascarado. */
  documento_ocr_masked: string | null
  nombre_ocr: string | null
  /** Cada intento guardado. Vacío (o ausente, con una API anterior) en los cotejos de antes. */
  historial?: IIntentoGuardadoBiometria[]
}

/**
 * Adenda 6.1 §3: el cotejo de identidad AL FIRMAR de una persona en un contrato (solo Cofianza), con sus intentos (sin
 * el código del proveedor).
 */
export interface ICotejoFirmaAnalista {
  contrato_id: string
  contrato_numero: string | null
  persona: PersonaCotejo
  rol: 'arrendatario' | 'cotitular'
  nombre: string
  /** null = pendiente. Todo lo que no es «aprobado» = firma en notaría. */
  desenlace: 'aprobado' | 'sin_autorizacion_4a' | 'intentos_agotados' | 'no_cotejable' | null
  intentos: number
  completado_en: string | null
  consentimiento_4a: { origen: 'autorizacion' | 'firma' | null; marcada: boolean; en: string | null } | null
  /** El resultado vino de otro contrato del mismo estudio (el cotejo se hace una sola vez). */
  heredado: boolean
  historial: IIntentoGuardadoBiometria[]
}

export interface IResumenBiometriaRespuesta {
  resumen: IResumenBiometriaAnalista | null
  /** Adenda 6.1: los cotejos de identidad al firmar del estudio. Ausente con una API anterior. */
  cotejos_firma?: ICotejoFirmaAnalista[]
  /** Hay algo que mostrar (un cotejo registrado o fotos guardadas): se muestra «Ver biometría». */
  con_evidencia: boolean
  /** Intentos con fotos guardadas que se pueden ver (0 con el estudio decidido). Ausente con una API anterior. */
  fotos_guardadas?: number
}

/**
 * Un intento con fotos guardadas por Cofianza (solo los que no confirmaron la
 * identidad). Las imágenes se piden aparte, una por una, con `id`.
 */
export interface IIntentoConFotos {
  id: string
  /**
   * El número de ese intento en `resumen.historial`, o null si no se pudo cruzar. En las de la Adenda 6, el número
   * entre los intentos de esa persona.
   */
  numero: number | null
  fecha: string
  estado: EstadoBiometria
  similitud: number | null
  documento_coincide: boolean | null
  /** Hasta cuándo se conservan como mucho (se borran antes si se decide el estudio). null en las de la Adenda 6. */
  borrar_antes_de: string | null
  /** Adenda 6 §2: de quién es el cotejo, si quedó aprobado y si se conserva con los plazos de la autorización V3. Ausentes en APIs anteriores. */
  persona?: 'solicitante' | 'coarrendatario'
  aprobado?: boolean
  adenda6?: boolean
  /** Cotejos fallidos vinculados a una denuncia o proceso: no se suprimen mientras esté. */
  retencion?: { desde: string; motivo: string } | null
  /** Lo que dijo Auco del documento (p. ej. DOCUMENT_FAKE). */
  motivo_auco?: string | null
  /** Adenda 6: la persona real (para agrupar y marcar); null en las del texto anterior. */
  clave_persona?: string | null
  /** Adenda 6: la persona sigue en el estudio (false = salió por un cambio de persona). */
  actual?: boolean
  /**
   * Adenda 6: hasta cuándo se conserva hoy. `hasta` null con `mientras_fianza` = mientras la fianza esté vigente; con
   * `por_proceso` = hasta que termine la denuncia o el proceso.
   */
  conservacion?: { hasta: string | null; mientras_fianza: boolean; por_proceso: boolean } | null
}

export type PersonaCotejo = 'solicitante' | 'coarrendatario'

/** GET /expedientes/:id/biometria/evidencia: se pide al abrir, nunca antes. */
export interface IEvidenciaBiometria {
  disponible: boolean
  motivo_no_disponible: string | null
  resumen: IResumenBiometriaAnalista | null
  intentos: IIntentoConFotos[]
  consultado_en: string
  /** Días que se conservan como máximo. Ausente con una API anterior. */
  dias_conservacion?: number
  /** Adenda 6: los años del panel (null si no hay fotos de la autorización V3). */
  anios_conservacion?: { aprobado: number; fallido: number } | null
  /** Adenda 6.1: los cotejos de identidad al firmar del estudio. Ausente con una API anterior. */
  cotejos_firma?: ICotejoFirmaAnalista[]
}

export type CualFotoBiometria = 'selfie' | 'documento'

export interface IEnviarEnlaceResponse {
  id: string
  estado: string
  token_expiracion: string
}

export interface IFirmarInput {
  metodo_firma: MetodoFirma
  /** §8.1: el documento que escribió el prospecto. La API lo vuelve a comparar
   *  con la ficha; si no coincide, detiene el enlace (DOCUMENTO_NO_COINCIDE). */
  numero_documento: string
  datos_firma?: string
  codigo_otp?: string
  /** El correo donde quiere recibir el resultado (solo si la pantalla lo pide). */
  correo_resultado?: string
  /** Factura electrónica del pago (solo si la API los pide en `datos_factura`). */
  direccion_factura?: string
  /** Código DANE de 5 dígitos. */
  municipio_codigo?: string
  municipio_nombre?: string
  consentimientos_opcionales?: {
    analitica?: boolean
    comercial?: boolean
    historial_referencia?: boolean
    /** Adenda 6 §2 / 6.1 (texto V3.1): la casilla 4A. */
    cotejo_biometrico?: boolean
  }
  /** Adenda 6.1 §2: por cuál canal llegó (la marca del enlace). El número o correo lo pone la API. */
  canal_enlace?: 'whatsapp' | 'correo'
}

export interface IFirmarResponse {
  estado: string
  hash_documento: string
  autorizado_en: string
  /** §6.3: en la opción C el cobro va DESPUÉS de la firma. Viene del backend
   *  (derivado del pago del expediente) porque el prospecto no tiene sesión y
   *  el mismo endpoint sirve a A y B, donde ya está pagado y ofrecerle un
   *  cobro sería cobrarle dos veces. */
  pago_requerido?: boolean
}

/** Ley 1581 art. 8: Cofianza registra la solicitud de revocación que hizo el titular. */
export interface IRevocarInput {
  canal: 'correo' | 'whatsapp' | 'llamada' | 'escrito'
  /** AAAA-MM-DD: cuándo la pidió el titular. */
  fecha_solicitud: string
  /** Soporte o nota (radicado, correo, resumen de la llamada…). */
  motivo: string
  /** Solo cuando la API pidió elegir: de cuál solicitante es la autorización a revocar. */
  solicitante_id?: string
}

export interface IRevocarResponse {
  estado: string
  fecha_revocacion: string
}

export interface IOtpResponse {
  mensaje: string
  expira_en: string
}

export interface IVerificarOtpResponse {
  verificado: boolean
  mensaje: string
}

// ── PASO 5 (Flujo §8) — pantalla pública del prospecto ──────────────

export interface IPerfilProspectoInput {
  situacion_laboral?: 'empleado' | 'independiente' | 'pensionado' | 'otro'
  /** Solo si situacion_laboral = 'independiente'. */
  tiene_rut?: boolean
  donde_labora?: string
  ingreso_declarado_cop?: number
  /** Adenda 6 §8: si vivirá en el inmueble ('no_indicado' por defecto). */
  habitara_inmueble?: 'si' | 'no' | 'no_indicado'
  presentacion?: 'solo' | 'acompanado'
  coarrendatario?: {
    nombre: string
    apellido: string
    email?: string
    telefono?: string
  }
}

export interface IGuardarPerfilResponse {
  guardado: boolean
  /** UX #4: escribió su propio correo o WhatsApp; el coarrendatario no se guardó. Ausente en APIs viejas. */
  coarrendatario_error?: { campo: 'email' | 'telefono'; mensaje: string }
}

export interface IReportarIdentidadInput {
  motivo: 'no_soy_yo' | 'datos_incorrectos'
  detalle?: string
}

/** Estado del cobro del estudio para la pantalla del prospecto ya firmada. */
export interface IPagoProspecto {
  /** 'sin_enlace': a los 2 min de la firma el cobro no se generó solo (sin
   *  correo, tope de canon, pasarela caída); lo resuelve el gestor. */
  estado: 'preparando' | 'sin_enlace' | 'pendiente' | 'procesando' | 'completado' | 'no_aplica'
  monto_formateado: string | null
  payment_link_url: string | null
  /** Adenda 6.1 §6: lo que su saldo a favor cubrió de este cobro (solo si cubrió algo); el monto es lo que falta. */
  saldo_aplicado_cop?: number
}
