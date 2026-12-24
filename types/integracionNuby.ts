/**
 * Integración nuby → Cofianza (solo lectura): Cofianza copia los inmuebles que
 * la inmobiliaria tiene disponibles para arrendar en nuby (en arriendo y en
 * estado «Activa»). Tipos del contrato de la API
 * (`/inmobiliaria/integraciones/nuby` y `/admin/inmobiliarias/{id}/integraciones/nuby`).
 */

/** Quién opera la pantalla: el titular de la inmobiliaria o el administrador de plataforma sobre una organización. */
export type ModoIntegracionNuby = { tipo: 'titular' } | { tipo: 'admin'; orgId: string }

export type EstadoConexionNuby = 'activa' | 'error' | 'pausada'

/** Cifras de la última copia que terminó. */
export interface ResumenCopiaNuby {
  modo: 'completa' | 'incremental'
  terminado_en: string
  leidos: number
  en_arriendo: number
  creados: number
  actualizados: number
  vinculados: number
  sin_cambios: number
  protegidos: number
  /** En arriendo pero no «Activa» en nuby (arrendados, inactivos…): no se crean en Cofianza. */
  no_activas: number
  /** Su código está en 2+ inmuebles de Cofianza: esperan a que se elija cuál es. */
  codigo_repetido: number
  no_traidos: number
  fotos_copiadas: number
  ausentes: number
  /**
   * Inmuebles ya vinculados que en esta copia aparecían de golpe como arrendados
   * o inactivos en nuby. Por ser tantos a la vez (puede ser un dato raro de
   * nuby), Cofianza copió sus datos pero NO les cambió el estado ni los retiró
   * de la vitrina, y tampoco lo hará en las copias siguientes: solo los aplica
   * un administrador de Cofianza con «Aplicar los N cambios de estado». 0 normalmente.
   */
  estados_en_duda: number
  /** Los códigos en nuby de esos cambios (hasta 20; el total es `estados_en_duda`). */
  codigos_en_duda: string[]
  /** Con estudio abierto, sin reserva ni contrato, y ya no «Activa» en nuby: solo se retiraron de la vitrina. */
  retirados_de_vitrina: number
  /** Las fotos no se copiaron porque el espacio para fotos traídas de nuby está lleno. */
  fotos_sin_espacio: boolean
}

export interface IntegracionNuby {
  /** P. ej. "mi-inmobiliaria.nuby.app". */
  instancia: string
  /** Últimos 4 caracteres del ID de cliente (la clave nunca vuelve). */
  client_id_final: string
  estado: EstadoConexionNuby
  conectada_en: string
  /** «Cofianza» cuando la conectó un administrador de la plataforma. */
  conectada_por_nombre: string | null
  /** Última copia que terminó bien: la hora en que TERMINÓ. Toda copia que termina bien la cambia. */
  ultima_sincronizacion_en: string | null
  ultima_revision_completa_en: string | null
  /** Hora en que EMPEZÓ el último intento (haya terminado bien o no). */
  ultimo_intento_en: string | null
  /** Texto ya listo para mostrar: qué pasó y, si aplica, si Cofianza reintenta sola. */
  ultimo_error: string | null
  sincronizando: boolean
  resumen: ResumenCopiaNuby | null
}

export interface TotalesNuby {
  vinculados: number
  codigo_repetido: number
  no_traidos: number
  con_diferencias: number
  ausentes: number
}

export interface CandidatoCodigoNuby {
  inmueble_id: string
  codigo: string
  direccion: string
  ciudad: string
  /** Estado del inmueble en Cofianza: disponible | en_estudio | ocupado | inactivo. */
  estado: string
}

/**
 * Código de nuby que coincide con inmuebles de Cofianza sin que se sepa cuál
 * es: no se vincula hasta que elijan. Lo normal es que el mismo código esté en
 * 2+ inmuebles; con `motivo: 'direccion_distinta'` hay UN solo candidato, con el
 * mismo código pero otra dirección, y la copia no lo vinculó sola para no pisar
 * un inmueble distinto.
 */
export interface CodigoRepetidoNuby {
  codigo: string
  titulo: string | null
  direccion: string | null
  /** Por qué quedó por confirmar; null si la API no lo dice. */
  motivo?: string | null
  candidatos: CandidatoCodigoNuby[]
}

export type MotivoNoTraidoNuby =
  | 'sin_canon'
  | 'clase_sin_equivalente'
  | 'sin_direccion'
  | 'sin_municipio'
  | 'codigo_invalido'
  /** La dirección o la ciudad llevan un enlace: Cofianza las pone en correos y WhatsApp a otras personas. */
  | 'texto_con_enlaces'
  | 'datos_no_validos'
  /** La persona titular de la inmobiliaria cambió o dejó de estar activa mientras corría la copia. */
  | 'titular_no_activo'

/** Inmueble en arriendo de nuby que no se pudo traer. */
export interface NoTraidoNuby {
  codigo: string
  titulo: string | null
  /** null: la copia no dijo por qué. */
  motivo: MotivoNoTraidoNuby | null
  detalle: string | null
}

export type CampoDiferenciaNuby = 'canon' | 'estado'

export interface DiferenciaNuby {
  campo: CampoDiferenciaNuby
  en_nuby: string
  en_cofianza: string
}

/** Inmueble protegido (con estudio o contrato en Cofianza) donde nuby dice otra cosa. */
export interface ConDiferenciasNuby {
  codigo: string
  inmueble_id: string
  direccion: string | null
  diferencias: DiferenciaNuby[]
}

export interface PendientesNuby {
  codigo_repetido: CodigoRepetidoNuby[]
  no_traidos: NoTraidoNuby[]
  con_diferencias: ConDiferenciasNuby[]
}

export interface EstadoIntegracionNuby {
  /** false = la función está apagada en la plataforma: no se muestra el formulario. */
  habilitada: boolean
  /** false = la copia automática está apagada; solo corre con «Copiar ahora». */
  sincronizacion_automatica: boolean
  /** Cuántas fotos trae la copia por inmueble. */
  fotos_por_inmueble: number
  /** Horas que un inmueble tiene que llevar sin aparecer en nuby para que la revisión completa lo retire de la vitrina. */
  horas_para_retirar: number
  conectada: boolean
  integracion: IntegracionNuby | null
  /** Totales reales: las listas de `pendientes` pueden venir recortadas. */
  totales: TotalesNuby
  pendientes: PendientesNuby
}

/** Lo que el titular copia de nuby (Configuraciones → API nuby → «Crear Cliente»). */
export interface CredencialesNuby {
  instancia: string
  client_id: string
  client_secret: string
}

export interface PruebaConexionNuby {
  ok: true
  inmuebles_muestra: number
}

export interface VinculoNuby {
  codigo: string
  inmueble_id: string
}
