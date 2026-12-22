/**
 * Inventarios del inmueble y su captura (módulo de inventario, documento técnico v1.1, numerales 4, 5 y 7).
 * Forma de las respuestas de `/inventarios` y de lo que el celular guarda sin conexión.
 */

import type { TipoEspacio } from '@/types/inventarioBase'

export type TipoInventario = 'captacion' | 'entrada' | 'ingreso_total' | 'inspeccion' | 'salida'
/** Los que se pueden iniciar hoy (INGRESO_TOTAL espera el documento de Cofianza Total). */
export type TipoQueSeInicia = 'captacion' | 'entrada' | 'inspeccion' | 'salida'
/** 7.2: cómo está cada elemento de una SALIDA o INSPECCION frente a la entrada. */
export type Comparacion = 'igual' | 'desgaste_normal' | 'dano' | 'faltante' | 'suciedad'
export type EstadoInventario =
  | 'borrador'
  | 'en_firma'
  | 'en_observaciones'
  | 'en_firme'
  | 'sin_firma'
  | 'cerrado'
  | 'reemplazado'

export type EstadoElemento = 'bueno' | 'regular' | 'malo' | 'no_funciona'
export type Limpieza = 'limpio' | 'requiere_limpieza'
export type TipoContador = 'agua' | 'energia' | 'gas'
export type TipoLlave = 'llave' | 'control' | 'tarjeta'
export type DestinoFoto = 'espacio' | 'elemento' | 'contador' | 'llave'

export interface IFotoInventario {
  id: string
  /** URL firmada por una hora; null si no se pudo firmar. */
  url: string | null
  capturada_en: string
  recibida_en: string
  ancho: number
  alto: number
  /** Solo Cofianza: tomada lejos de donde se tomaron las demás (5.9). */
  lejana?: boolean
  /**
   * Enlace firmado de la miniatura (lado ≤ 400 px) que el celular envió con la foto; null si no la tiene (fotos
   * anteriores). Ausente en una API anterior.
   */
  url_miniatura?: string | null
  /** La hora del celular al tomarla estaba fuera de rango frente a cuando Cofianza la recibió. Ausente en una API anterior. */
  hora_dudosa?: boolean
}

export interface IElementoInventario {
  id: string
  nombre: string
  orden: number
  estado: EstadoElemento | null
  limpieza: Limpieza | null
  cantidad: number
  observacion: string | null
  revisado: boolean
  precargado: boolean
  editado_en: string | null
  fotos: IFotoInventario[]
  /** 7.2, SALIDA e INSPECCION: la marca frente a la entrada (estado y limpieza quedan sin dato). */
  comparacion?: Comparacion | null
  /** 7.1, SALIDA e INSPECCION: cómo quedó en la entrada, con sus fotos (la referencia para la cámara). */
  entrada?: { estado: EstadoElemento | null; limpieza: Limpieza | null; cantidad: number; observacion: string | null; fotos: IFotoInventario[] } | null
  /** 7.7, corrección de una SALIDA: si la versión que corrige ya tenía una diferencia aquí. */
  diferencia_previa?: boolean | null
  /** 7.7, corrección de una SALIDA: la marca que tenía en la versión que corrige (solo se deja igual o se quita). Ausente en una API anterior. */
  comparacion_previa?: Comparacion | null
  /** SALIDA e INSPECCION: lo que el arrendatario anotó de esto al firmar la entrada (6.3). Ausente en una API anterior. */
  observaciones_entrada?: IObservacionEntrada[]
}

/** Una observación que el arrendatario dejó al firmar la entrada, con sus fotos (se muestra en la SALIDA y la INSPECCION). */
export interface IObservacionEntrada {
  id: string
  texto: string
  creada_en: string
  fotos: Array<{ id: string; url: string | null; url_miniatura?: string | null }>
}

export interface IEspacioInventario {
  id: string
  tipo: TipoEspacio
  nombre: string
  orden: number
  fotos: IFotoInventario[]
  elementos: IElementoInventario[]
  /** SALIDA e INSPECCION: las fotos generales del espacio en la entrada. */
  entrada_fotos?: IFotoInventario[]
}

export interface IContadorInventario {
  id: string
  tipo: TipoContador
  numero_medidor: string | null
  lectura: number | null
  editado_en: string | null
  fotos: IFotoInventario[]
  /** 7.3: el de la entrada (null si se agregó en este inventario) y la diferencia de la lectura frente a él. */
  entrada?: { numero_medidor: string | null; lectura: number | null; fotos: IFotoInventario[] } | null
  diferencia?: number | null
  /** SALIDA e INSPECCION: lo que el arrendatario anotó de este contador al firmar la entrada. */
  observaciones_entrada?: IObservacionEntrada[]
}

export interface ILlaveInventario {
  id: string
  tipo: TipoLlave
  descripcion: string | null
  /** En SALIDA e INSPECCION, las devueltas (null = todavía sin contar). En los demás, las entregadas. */
  cantidad: number | null
  editado_en: string | null
  fotos: IFotoInventario[]
  /** 7.4: las que se entregaron en la entrada (null si se agregaron en este inventario) y cuántas faltan. */
  entrada?: { cantidad: number; fotos: IFotoInventario[] } | null
  faltan?: number | null
  /** 7.7, corrección de una SALIDA: las que faltaban en la versión que corrige. */
  faltan_previas?: number | null
  /** SALIDA e INSPECCION: lo que el arrendatario anotó de estas llaves al firmar la entrada. */
  observaciones_entrada?: IObservacionEntrada[]
}

export type TipoPendiente =
  | 'elemento_sin_revisar'
  | 'elemento_sin_foto'
  | 'elemento_sin_descripcion'
  | 'espacio_sin_fotos'
  | 'contador_incompleto'
  | 'llave_sin_foto'
  | 'llave_sin_contar'
  | 'diferencia_nueva'

export interface IPendiente {
  tipo: TipoPendiente
  texto: string
  espacio_id?: string
  elemento_id?: string
  contador_id?: string
  llave_id?: string
}

export interface IParametrosCaptura {
  fotos_minimas_espacio: number
  foto_lado_maximo: number
  distancia_maxima_metros: number
}

export interface IInventarioDetalle {
  id: string
  inmueble_id: string
  tipo: TipoInventario
  estado: EstadoInventario
  precargado: boolean
  created_at: string
  updated_at: string
  creado_por: { id: string; nombre: string } | null
  inmueble: { id: string; codigo: string | null; direccion: string | null; ciudad: string | null } | null
  espacios: IEspacioInventario[]
  contadores: IContadorInventario[]
  llaves: ILlaveInventario[]
  parametros: IParametrosCaptura
  pendientes: IPendiente[]
  /** Solo Cofianza (5.9). */
  ubicacion?: { fotos_lejanas: number; distancia_maxima_metros: number }
  /** 6.1: una corrección es una versión nueva que referencia la anterior, con su motivo. La primera es la 1. */
  version: number
  reemplaza_a: { id: string; version: number } | null
  motivo_version: string | null
  /** La versión que corrige esta (en captura o ya cerrada); null si no tiene. */
  correccion: { id: string; version: number; estado: EstadoInventario } | null
  /** Solo entradas cerradas: el inmueble ya tiene otra entrada cerrada más reciente, así que esta ya no se corrige. */
  entrada_mas_nueva?: boolean
  /** Solo entradas: ya hay una SALIDA que se compara con ella, así que no se corrige (la API responde ENTRADA_CON_SALIDA). */
  con_salida?: boolean
  cerrado_en: string | null
  cerrado_por: { id: string; nombre: string } | null
  reemplazado_en: string | null
  /**
   * 6.2 a 6.5: la firma (CAPTACION y ENTRADA) y, en la SALIDA cerrada, la de quien recibe y el arrendatario (7.6). null en
   * la INSPECCION o en captura; ausente en copias viejas.
   */
  firma?: IFirmaInventario | null
  /** 7: SALIDA e INSPECCION (contra qué entrada se comparan y, en la SALIDA, su plazo); null en los demás. */
  comparativo?: IComparativo | null
  /** 7.8, solo SALIDA: las diferencias (daño, faltante, suciedad y llaves que faltan). */
  diferencias?: IDiferenciaSalida[]
  /** 8.1, SALIDA e INSPECCION cerradas: el PDF comparativo (los que se firman lo traen en `firma`). */
  documento?: IDocumentoEnFirme | null
  /** 6.7, solo Cofianza y ENTRADA cerrada: si se inició después del plazo desde la entrega del contrato. */
  entrada_tardia?: IEntradaTardia
}

/**
 * 6.7: se evalúa al cerrar la ENTRADA con el contrato elegido (fechas AAAA-MM-DD, Colombia). `origen` 'inicio' = el
 * contrato no registra la entrega aparte y se tomó su fecha de inicio. Sin evaluar = contrato escrito a mano o sin fecha.
 */
export type IEntradaTardia =
  | {
      evaluada: true
      tardia: boolean
      inicio: string
      fecha_entrega: string
      origen: 'entrega' | 'inicio'
      plazo_hasta: string
      /** El contrato con que se evaluó (el elegido al cerrar); null si no se pudo leer o en una API anterior. */
      contrato_numero?: string | null
    }
  | { evaluada: false }

export interface IComparativo {
  /** La entrada (o ingreso total) en firme contra la que se compara. */
  entrada: { id: string; tipo: TipoInventario; version: number; en_firme_en: string | null } | null
  /** 7.5, solo SALIDA (AAAA-MM-DD): el día en que se restituyó, el último para iniciarla y si se inició después. */
  fecha_restitucion: string | null
  plazo_inicio_hasta: string | null
  fuera_de_plazo: boolean | null
}

/** 7.8: una diferencia de la SALIDA (lo que tomará la solicitud de pago de entrega en buen estado). */
export interface IDiferenciaSalida {
  tipo: 'elemento' | 'llave'
  id: string
  /** «Sala · Piso» o «Controles (portón)». */
  donde: string
  comparacion: 'dano' | 'faltante' | 'suciedad'
  descripcion: string | null
  /** Solo llaves: cuántas faltan. */
  cantidad?: number
}

export interface IInventarioResumen {
  id: string
  tipo: TipoInventario
  estado: EstadoInventario
  version: number
  cerrado_en: string | null
  created_at: string
  updated_at: string
  creado_por_nombre: string | null
  /** 8.1: ya tiene su PDF definitivo (también una versión reemplazada que estuvo en firme). Ausente en una API anterior. */
  pdf_listo?: boolean
  /** 7.1: en SALIDA e INSPECCION, la entrada contra la que se compara. Ausente en una API anterior. */
  entrada_id?: string | null
  /** 6.7, solo Cofianza: ENTRADA marcada tardía. */
  entrada_tardia?: boolean
}

export interface IUbicacion {
  lat: number
  lng: number
  precision: number
}

export interface ICrearInventario {
  inmueble_id: string
  tipo: TipoQueSeInicia
  ubicacion: IUbicacion
  /** 7.5, solo SALIDA: el día en que se restituyó el inmueble (AAAA-MM-DD, Colombia). */
  fecha_restitucion?: string
}

// ── Cambios que se envían (también los guardados sin conexión) ──

export interface ICambioElemento {
  id: string
  estado: EstadoElemento | null
  limpieza: Limpieza | null
  cantidad: number
  observacion: string | null
  revisado: boolean
  editado_en: string
  /** 7.2, SALIDA e INSPECCION. Ausente en lo guardado antes (la API lo toma como null). */
  comparacion?: Comparacion | null
}

export interface ICambioContador {
  id: string
  tipo: TipoContador
  numero_medidor: string | null
  lectura: number | null
  editado_en: string
  /** Creado en el celular: solo así la API crea un id que no existe. Se pone al enviar, no se guarda. */
  nuevo?: boolean
}

export interface ICambioLlave {
  id: string
  tipo: TipoLlave
  descripcion: string | null
  /** null = una llave de la entrada todavía sin contar (SALIDA e INSPECCION). */
  cantidad: number | null
  editado_en: string
  /** Creado en el celular: solo así la API crea un id que no existe. Se pone al enviar, no se guarda. */
  nuevo?: boolean
}

export interface ICambiosInventario {
  elementos: ICambioElemento[]
  contadores: ICambioContador[]
  llaves: ICambioLlave[]
  quitar: { contadores: string[]; llaves: string[]; fotos: string[] }
}

export interface IResultadoCambios {
  elementos: { aplicados: number; descartados: string[]; no_encontrados: string[] }
  /** `no_encontrados`: cambios de uno que otro celular quitó (no se revive). Ausente en una API anterior. */
  contadores: { aplicados: number; descartados: string[]; no_encontrados?: string[] }
  llaves: { aplicados: number; descartados: string[]; no_encontrados?: string[] }
  quitados: { contadores: number; llaves: number; fotos: number }
}

export interface IFotoSubida {
  id: string
  destino: DestinoFoto
  destino_id: string
  capturada_en: string
  recibida_en: string
  ancho: number
  alto: number
}

/** La foto como se envía (los campos del formulario, además del archivo). */
export interface IFotoPorEnviar {
  id: string
  destino: DestinoFoto
  destino_id: string
  sha256: string
  capturada_en: string
  lat: number
  lng: number
  precision: number
  dispositivo_id: string
  /** FOTO_LADO_MAXIMO con que se redujo al tomarla. */
  lado_maximo?: number
}

// ── Firma (6.2 a 6.5) ──

export type ContratoDelAnexo = 'arrendamiento' | 'mandato'
export type EstadoEnvioFirma = 'creando' | 'en_firma' | 'completo' | 'incompleto' | 'cancelado' | 'fallido'
export type EstadoFirmante = 'pendiente' | 'notificado' | 'firmado' | 'rechazado' | 'bloqueado'
export type TipoDocumentoFirmante = 'cc' | 'ce' | 'pasaporte' | 'ppt' | 'pep'

export interface IAnexoInventario {
  contrato: ContratoDelAnexo
  contrato_id: string | null
  numero: string
  /** AAAA-MM-DD. */
  fecha: string
}

export interface IFirmanteInventario {
  quien: 'firmante' | 'asesor'
  nombre: string
  tipo_documento: string | null
  numero_documento: string | null
  email: string | null
  celular: string | null
  estado: EstadoFirmante
}

export type DestinoObservacion = 'elemento' | 'contador' | 'llave'

export interface IObservacionFirmante {
  id: string
  destino: DestinoObservacion
  destino_id: string
  texto: string
  creada_en: string
  fotos: Array<{ id: string; url: string | null; capturada_en: string }>
}

export interface IFirmaInventario {
  enviada_en: string | null
  plazo_hasta: string | null
  firmado_en: string | null
  en_firme_en: string | null
  sin_firma_en: string | null
  /** El último envío; null si no se creó (p. ej. falló justo después de cerrar). */
  intento: {
    numero: number
    estado: EstadoEnvioFirma
    enviado_en: string | null
    motivo: string | null
    anexo: IAnexoInventario
    firmantes: IFirmanteInventario[]
    documento: boolean
    firmado: boolean
    /** SALIDA (7.6): el arrendatario que no estuvo presente y recibe el enlace para su conocimiento; null si firma. */
    conocimiento?: { nombre: string; email: string; enviado_en: string | null } | null
  } | null
  puede_reenviar: boolean
  /** SALIDA (7.6): hasta cuándo se puede reenviar (después su PDF se genera con las firmas que haya). */
  reenviar_hasta?: string | null
  observaciones: IObservacionFirmante[]
  /** 8.1 y 8.2: el PDF definitivo; null si el inventario todavía no está en firme. Ausente en una API anterior. */
  documento_en_firme?: IDocumentoEnFirme | null
}

/**
 * Por qué el PDF definitivo todavía no está: 'asesor' (se espera su firma hasta `espera_hasta`; después se genera sin
 * ella), 'firmas' (SALIDA, 7.6: se esperan las firmas hasta `espera_hasta`; después se genera con las que haya),
 * 'archivo' (se guarda el documento firmado, hasta `espera_hasta`) o 'generando'.
 */
export type EsperaDocumentoEnFirme = 'asesor' | 'firmas' | 'archivo' | 'generando'

export interface IDocumentoEnFirme {
  listo: boolean
  /** Huella SHA-256 del PDF (64 hexadecimales). */
  sha256: string | null
  generado_en: string | null
  /** 8.2: la página pública donde cualquiera con el enlace compara la huella del archivo. */
  verificacion_url: string | null
  espera: EsperaDocumentoEnFirme | null
  /** Hasta cuándo se espera la firma del asesor o el documento firmado; después se genera igual. */
  espera_hasta?: string | null
  /** Se generó sin la firma del asesor: si firma después, su firma queda solo en el documento de la plataforma. */
  sin_firma_asesor?: boolean
  /** SALIDA (7.6): se generó sin alguna de las firmas (las que lleguen después quedan en el documento de la plataforma). */
  sin_firmas?: boolean
}

/** Cuál PDF pedir: el definitivo, el firmado en la plataforma de firma o el que se envió a firmar. */
export type CualDocumentoInventario = 'en_firme' | 'firmado' | 'enviado'

/** 8.2: lo que muestra la página pública de verificación. Sin personas, dirección ni fotos. */
export interface IVerificacionInventario {
  tipo: TipoInventario
  version: number
  en_firme_en: string | null
  /** SALIDA e INSPECCION: cuándo se cerró (no quedan «en firme»). Ausente en una API anterior. */
  cerrado_en?: string | null
  generado_en: string
  sha256: string
  /** false = una versión nueva corrigió este inventario (el PDF sigue siendo el de la versión que estuvo en firme). */
  vigente: boolean
  reemplazado_en: string | null
  inmobiliaria: string
  ciudad: string | null
}

export interface IPersonaFirma {
  nombre: string
  tipo_documento: string | null
  numero_documento: string | null
  email: string | null
  telefono: string | null
}

export interface IContratoCandidato {
  id: string
  numero: string
  /** AAAA-MM-DD. */
  fecha: string
  estado: string
  /** Quienes pueden firmar el de entrada (arrendatario y coarrendatarios del contrato). */
  arrendatarios: Array<
    IPersonaFirma & {
      /** Con su firma el inventario queda como acta de entrega del contrato; con la del segundo firmante, no. Ausente en una API anterior. */
      vale_como_acta?: boolean
    }
  >
}

export interface IDatosParaFirmar {
  contrato: ContratoDelAnexo
  calidad_firmante: 'propietario' | 'arrendatario'
  contratos: IContratoCandidato[]
  asesor: { nombre: string; faltan: string[] }
  anterior: { contrato_id: string | null; numero: string; fecha: string; firmante: IPersonaFirma } | null
  /** El contrato del anexo no se puede cambiar: reenvío de una ENTRADA o cierre de una corrección. Ausente en una API anterior. */
  contrato_fijo?: boolean
}

/** Lo que se envía al cerrar (o al reenviar): el contrato del anexo y quién firma con el asesor. */
export interface IFirmaPorEnviar {
  contrato_id?: string | null
  numero?: string
  fecha?: string
  firmante: {
    nombre: string
    tipo_documento: TipoDocumentoFirmante
    numero_documento: string
    email: string
    celular: string
  }
}

// ── Firma de la SALIDA (7.6) ──

/** GET /:id/firma/recepcion: lo que se necesita para pedir la firma de la salida (al cerrar o al reenviar). */
export interface IDatosRecepcion {
  /** Quien recibe el inmueble: el asesor que cierra (o reenvía), con lo que le falta en «Mi cuenta» para firmar. */
  asesor: { nombre: string; faltan: string[] }
  /** Para precargar: el arrendatario del último envío de esta salida o, si no hay, el que firmó la entrada. */
  arrendatario: IPersonaFirma | null
  /** Lo que se indicó en el último envío; null si todavía no se ha enviado. */
  presente: boolean | null
}

/**
 * Lo que se envía al cerrar la salida (o al reenviarla): si el arrendatario está presente firma con sus datos
 * completos; si no, basta su nombre y el correo al que le llega el enlace para su conocimiento.
 */
export type IRecepcionPorEnviar =
  | { presente: true; arrendatario: IFirmaPorEnviar['firmante'] }
  | { presente: false; arrendatario: { nombre: string; email: string } }

/** 7.6: lo que ve el arrendatario de la recepción de la salida en su enlace (solo lectura). */
export interface IRecepcionFirmante {
  /** 'firma': estuvo presente y la firma; 'conocimiento': no estuvo y la recibe para conocerla. */
  papel: 'firma' | 'conocimiento'
  estado: 'en_firma' | 'completo' | 'incompleto'
  firmantes: Array<{ quien: 'arrendatario' | 'recibe'; nombre: string; estado: 'pendiente' | 'firmado' | 'rechazado' }>
  /** Hay un documento para descargar: el PDF de la salida o, mientras espera las firmas, el que salió a firma. */
  documento: boolean
  /** El PDF de la salida se generó sin alguna firma. */
  sin_firmas: boolean
  /** La inmobiliaria todavía puede reenviarla a firma (solo mientras su PDF espera las firmas). */
  reenviable?: boolean
}

// ── Enlace de quien firma (público, 6.3) ──

export interface IVistaFirmante {
  inventario: {
    tipo: TipoInventario
    estado: EstadoInventario
    version: number
    motivo_version: string | null
    cerrado_en: string | null
    asesor: string | null
    inmobiliaria: string
    inmueble: { direccion: string | null; ciudad: string | null } | null
    espacios: IEspacioInventario[]
    contadores: IContadorInventario[]
    llaves: ILlaveInventario[]
    /** 7.8, solo SALIDA: las diferencias frente a la entrada. */
    diferencias?: IDiferenciaSalida[]
    /** Solo SALIDA: la fecha de restitución del inmueble (AAAA-MM-DD). */
    fecha_restitucion?: string | null
  }
  /** 7.6, solo SALIDA (null o ausente en los demás): con ella la página es de solo lectura, sin plazo ni observaciones. */
  recepcion?: IRecepcionFirmante | null
  firma: {
    firmante: string
    anexo: { contrato: ContratoDelAnexo; numero: string; fecha: string }
    plazo_hasta: string
    recibe_observaciones: boolean
    ya_firmo: boolean
  }
  observaciones: IObservacionFirmante[]
  /** 8.1: el PDF definitivo, para descargarlo desde este enlace; null si todavía no está en firme. */
  documento_en_firme?: {
    listo: boolean
    sha256: string | null
    verificacion_url: string | null
    espera?: EsperaDocumentoEnFirme | null
    espera_hasta?: string | null
    /** Hasta cuándo sirve este enlace para descargarlo. */
    enlace_vence?: string
  } | null
  parametros: { foto_lado_maximo: number; max_fotos_por_observacion: number; max_observaciones: number }
}

export interface IObservacionPorEnviar {
  id: string
  destino: DestinoObservacion
  destino_id: string
  texto: string
  creada_en: string
  dispositivo_id: string
}

export interface IFotoObservacionPorEnviar {
  id: string
  sha256: string
  capturada_en: string
  lat: number
  lng: number
  precision: number
  dispositivo_id: string
  lado_maximo?: number
}

// ── Cobro (numeral 11 y caso 14) ──

/** Lo que cuesta una compra de inventarios, calculado por la API con los precios del panel. */
export interface ICotizacionInventarios {
  cantidad: number
  /** 'paquete' desde el tamaño mínimo; por debajo, cada uno suelto. */
  modalidad: 'suelto' | 'paquete'
  precio_unitario_cop: number
  /** Sin IVA. */
  precio_cop: number
  tarifa_iva: number
  iva_cop: number
  total_cop: number
}

/** Una compra iniciada que todavía no se confirma (puede estar pagada o abandonada: la API no lo sabe). */
export interface ICompraEnProceso {
  cantidad: number
  total_cop: number
  creada_en: string
}

export interface ISaldoInventarios {
  /** Inventarios comprados sin usar, de la inmobiliaria. */
  saldo: number
  /** Inventarios ya usados de una compra reembolsada: un borrador descartado cubre uno en vez de volver al saldo. */
  deuda?: number
  /** Quien solo consulta ve el saldo pero no compra. */
  puede_comprar: boolean
  /** La compra iniciada sin confirmar; null si no hay. Ausente en una API anterior. */
  compra_en_proceso?: ICompraEnProceso | null
  oferta: { suelto: ICotizacionInventarios; paquete: ICotizacionInventarios; tamano_minimo_paquete: number }
}

export interface ICompraInventariosIniciada {
  compra_id: string
  checkout_url: string
  cotizacion: ICotizacionInventarios
}

export interface IEstadoCompraInventarios {
  id: string
  estado: 'pendiente' | 'completado' | 'fallido' | 'cancelado'
  cantidad: number
  total_cop: number
  saldo: number
}

// ── Tareas (numeral 9), lista con filtros (10.2) e indicador de daños (10.3) ──

export type TipoTareaInventario = 'captacion' | 'entrada' | 'salida'
export type OrigenTareaInventario = 'inmueble_registrado' | 'contrato_firmado' | 'fin_de_periodo' | 'terminacion'
export type EstadoTareaInventario = 'pendiente' | 'hecha' | 'no_aplica'
/** «vencida» = pendiente con el plazo pasado (la calcula la API con el día de Colombia). */
export type SituacionTareaInventario = 'pendiente' | 'vencida' | 'hecha' | 'no_aplica'
export type FiltroTareasInventario = 'abiertas' | 'vencidas' | 'hechas' | 'no_aplica' | 'todas'

export interface ITareaInventario {
  id: string
  tipo: TipoTareaInventario
  origen: OrigenTareaInventario
  estado: EstadoTareaInventario
  situacion: SituacionTareaInventario
  /** Hay un inventario de ese tipo en captura para el inmueble. */
  en_curso: boolean
  /** AAAA-MM-DD: el registro del inmueble, la entrega del contrato, el fin del período o la terminación. */
  fecha_referencia: string
  /** Solo ENTRADA: de dónde sale la fecha (la entrega del contrato, su inicio o, sin ninguna, la firma). Ausente en una API anterior. */
  fecha_de?: 'entrega' | 'inicio' | 'firma'
  /** AAAA-MM-DD: el último día para INICIAR el inventario (6.7 y 7.5). */
  vence_el: string
  /** AAAA-MM-DD: el día en que se inició el inventario que cuenta para la tarea (null: ninguno). */
  iniciada_el: string | null
  inmueble: { id: string; direccion: string | null; ciudad: string | null }
  contrato: { id: string; numero: string | null } | null
  responsable: { id: string; nombre: string } | null
  inventario_id: string | null
  motivo_no_aplica: string | null
  cerrada_en: string | null
  /** La marcó «No aplica» la inmobiliaria: se puede reabrir (la que cerró el sistema por prórroga, no). */
  reabrible: boolean
  /** Solo Cofianza. */
  inmobiliaria?: { id: string; nombre: string | null }
}

export type CambioTareaInventario =
  | { accion: 'responsable'; responsable_perfil_id: string | null }
  | { accion: 'no_aplica'; motivo: string }
  | { accion: 'reabrir' }

export interface IPersonaInventario {
  id: string
  nombre: string
}

export interface IFiltrosTareasInventario {
  filtro: FiltroTareasInventario
  tipo?: TipoTareaInventario
  /** Un perfil o 'sin' (sin responsable). */
  responsable?: string
  page: number
  limit: number
}

export interface IInventarioDeLista {
  id: string
  tipo: TipoInventario
  estado: EstadoInventario
  version: number
  created_at: string
  cerrado_en: string | null
  pdf_listo: boolean
  inmueble: { id: string; direccion: string | null; ciudad: string | null }
  asesor: IPersonaInventario | null
  /** Solo Cofianza. */
  inmobiliaria?: { id: string; nombre: string | null }
  /** 6.7, solo Cofianza: ENTRADA marcada tardía. */
  entrada_tardia?: boolean
}

export interface IFiltrosListaInventarios {
  tipo?: TipoInventario
  estado?: EstadoInventario
  asesor?: string
  /** AAAA-MM-DD, día en que se inició (Colombia), inclusivos. */
  desde?: string
  hasta?: string
  /** Solo Cofianza. */
  inmobiliaria_id?: string
  page: number
  limit: number
}

export interface IPagina<T> {
  filas: T[]
  total: number
  page: number
  limit: number
  totalPages: number
}

export interface IIndicadorInmobiliaria {
  inmobiliaria: { id: string; nombre: string | null }
  salidas: number
  con_diferencias: number
  /** Con un decimal. */
  porcentaje: number
  /** porcentaje − el de todas las inmobiliarias, en puntos (un decimal). */
  diferencia_puntos: number
  muestra_suficiente: boolean
  /** Llega con la solicitud de pago de Cofianza Total. */
  valor_promedio_solicitado: number | null
  alerta: string | null
}

export interface IIndicadorDanos {
  general: { salidas: number; con_diferencias: number; porcentaje: number; valor_promedio_solicitado: number | null }
  minimo_salidas: number
  inmobiliarias: IIndicadorInmobiliaria[]
}
