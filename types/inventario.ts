/**
 * Inventarios del inmueble y su captura (módulo de inventario, documento técnico v1.1, numerales 4 y 5).
 * Forma de las respuestas de `/inventarios` y de lo que el celular guarda sin conexión.
 */

import type { TipoEspacio } from '@/types/inventarioBase'

export type TipoInventario = 'captacion' | 'entrada' | 'ingreso_total' | 'inspeccion' | 'salida'
/** Los que se pueden iniciar hoy. */
export type TipoQueSeInicia = 'captacion' | 'entrada'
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
}

export interface IEspacioInventario {
  id: string
  tipo: TipoEspacio
  nombre: string
  orden: number
  fotos: IFotoInventario[]
  elementos: IElementoInventario[]
}

export interface IContadorInventario {
  id: string
  tipo: TipoContador
  numero_medidor: string | null
  lectura: number | null
  editado_en: string | null
  fotos: IFotoInventario[]
}

export interface ILlaveInventario {
  id: string
  tipo: TipoLlave
  descripcion: string | null
  cantidad: number
  editado_en: string | null
  fotos: IFotoInventario[]
}

export type TipoPendiente =
  | 'elemento_sin_revisar'
  | 'elemento_sin_foto'
  | 'espacio_sin_fotos'
  | 'contador_incompleto'
  | 'llave_sin_foto'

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
  cerrado_en: string | null
  cerrado_por: { id: string; nombre: string } | null
  reemplazado_en: string | null
  /** 6.2 a 6.5: la firma (CAPTACION y ENTRADA). null en los que no se firman o en captura; ausente en copias viejas. */
  firma?: IFirmaInventario | null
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
}

export interface ICambioContador {
  id: string
  tipo: TipoContador
  numero_medidor: string | null
  lectura: number | null
  editado_en: string
}

export interface ICambioLlave {
  id: string
  tipo: TipoLlave
  descripcion: string | null
  cantidad: number
  editado_en: string
}

export interface ICambiosInventario {
  elementos: ICambioElemento[]
  contadores: ICambioContador[]
  llaves: ICambioLlave[]
  quitar: { contadores: string[]; llaves: string[]; fotos: string[] }
}

export interface IResultadoCambios {
  elementos: { aplicados: number; descartados: string[]; no_encontrados: string[] }
  contadores: { aplicados: number; descartados: string[] }
  llaves: { aplicados: number; descartados: string[] }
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
  } | null
  puede_reenviar: boolean
  observaciones: IObservacionFirmante[]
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
  arrendatarios: IPersonaFirma[]
}

export interface IDatosParaFirmar {
  contrato: ContratoDelAnexo
  calidad_firmante: 'propietario' | 'arrendatario'
  contratos: IContratoCandidato[]
  asesor: { nombre: string; faltan: string[] }
  anterior: { contrato_id: string | null; numero: string; fecha: string; firmante: IPersonaFirma } | null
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
  }
  firma: {
    firmante: string
    anexo: { contrato: ContratoDelAnexo; numero: string; fecha: string }
    plazo_hasta: string
    recibe_observaciones: boolean
    ya_firmo: boolean
  }
  observaciones: IObservacionFirmante[]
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
