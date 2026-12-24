/**
 * Integración nuby: reglas de pantalla (lógica pura, probada con node:test).
 * Limpieza de la dirección que pega el titular, validación del formulario,
 * textos de los pendientes y lectura de los errores de la API. La API es la
 * que decide; esto solo evita enviar algo que siempre fallaría y pone los
 * textos en claro.
 */

import type {
  CampoDiferenciaNuby,
  CredencialesNuby,
  EstadoConexionNuby,
  EstadoIntegracionNuby,
  ModoIntegracionNuby,
  MotivoNoTraidoNuby,
  ResumenCopiaNuby,
} from '@/types/integracionNuby'
import { CONTACTO_COFIANZA, ERROR_MESSAGES, formatCurrency } from './constants'

/** Cuántas fotos por inmueble trae la copia si la API no lo dice (es la cifra de la API). */
export const FOTOS_POR_INMUEBLE_NUBY = 10

/**
 * Horas sin aparecer en nuby tras las que la revisión completa retira un
 * inmueble de la vitrina, si la API no lo dice (es la cifra de la API).
 */
export const HORAS_PARA_RETIRAR_NUBY = 12

/** «1 hora», «12 horas». */
export function textoHorasNuby(horas: number): string {
  return `${horas} ${horas === 1 ? 'hora' : 'horas'}`
}

/** Por dónde escribirle a Cofianza, para los avisos que piden una acción de Cofianza. */
export const CONTACTO_NUBY = `por WhatsApp al ${CONTACTO_COFIANZA.whatsappVisible} o a ${CONTACTO_COFIANZA.email}`

/** Ruta base de la API según quién opera (relativa a NEXT_PUBLIC_API_URL). */
export function baseIntegracionNuby(modo: ModoIntegracionNuby): string {
  return modo.tipo === 'admin'
    ? `/admin/inmobiliarias/${encodeURIComponent(modo.orgId)}/integraciones/nuby`
    : '/inmobiliaria/integraciones/nuby'
}

// ── Dirección de nuby ──────────────────────────────────────────

/** Espacios que no se ven y llegan al copiar y pegar (de ancho cero, BOM…). */
const INVISIBLES = /[\u200B-\u200D\u2060\uFEFF]/g

/**
 * Deja solo el dominio de lo que se pegó: «https://Mi-Inmobiliaria.nuby.app/login»
 * → «mi-inmobiliaria.nuby.app». Quita los espacios de los extremos y los
 * invisibles, el protocolo, el usuario, el puerto y todo lo que venga después
 * del dominio. Un espacio en medio NO se quita: «mi inmobiliaria.nuby.app» no
 * se convierte en silencio en otra dirección; la validación lo señala.
 */
export function limpiarInstanciaNuby(texto: string): string {
  // El protocolo solo cuenta con «://»: «mi-inmobiliaria.nuby.app:443» no es uno.
  const sinProtocolo = texto
    .replace(INVISIBLES, '')
    .trim()
    .toLowerCase()
    .replace(/^[a-z][a-z0-9+.-]*:\/\//, '')
    .replace(/^\/+/, '')
  const dominio = sinProtocolo.split(/[/?#]/)[0] ?? ''
  return dominio.replace(/^.*@/, '').replace(/:\d*$/, '').replace(/\.+$/, '').trim()
}

// La misma regla de la API: etiquetas de dominio (hasta 63 caracteres, sin guion
// en los extremos) bajo nuby.app o arrendasoft.co, y 200 caracteres en total.
const INSTANCIA_NUBY = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)*\.(nuby\.app|arrendasoft\.co)$/
const LARGO_MAXIMO_INSTANCIA = 200
const DOMINIO_NUBY = /\.(nuby\.app|arrendasoft\.co)$/

/** La dirección (ya limpia) es de nuby: un subdominio de nuby.app o arrendasoft.co. */
export function instanciaNubyValida(instancia: string): boolean {
  return instancia.length <= LARGO_MAXIMO_INSTANCIA && INSTANCIA_NUBY.test(instancia)
}

/** Qué corregir en la dirección (ya limpia), o null si es válida. */
function problemaInstanciaNuby(instancia: string): string | null {
  if (!instancia) return 'Escriba la dirección de nuby.'
  if (instanciaNubyValida(instancia)) return null
  if (!DOMINIO_NUBY.test(instancia)) {
    return 'La dirección debe terminar en .nuby.app o .arrendasoft.co (por ejemplo, mi-inmobiliaria.nuby.app).'
  }
  if (/[^a-z0-9.-]/.test(instancia)) return 'La dirección solo puede llevar letras, números, guiones y puntos.'
  // Termina bien y no tiene caracteres raros: sobra o falta algo (demasiado larga, un punto o un guion de más).
  return 'La dirección no es válida. Revise que esté completa, como mi-inmobiliaria.nuby.app.'
}

/** Lo que se envía: la dirección limpia y sin los espacios que deja el copiar y pegar. */
export function prepararCredencialesNuby(c: CredencialesNuby): CredencialesNuby {
  return {
    instancia: limpiarInstanciaNuby(c.instancia),
    client_id: c.client_id.trim(),
    client_secret: c.client_secret.trim(),
  }
}

export type ErroresCredencialesNuby = Partial<Record<keyof CredencialesNuby, string>>

/** Errores por campo del formulario (vacío = se puede enviar). */
export function validarCredencialesNuby(c: CredencialesNuby): ErroresCredencialesNuby {
  const limpio = prepararCredencialesNuby(c)
  const errores: ErroresCredencialesNuby = {}
  const problema = problemaInstanciaNuby(limpio.instancia)
  if (problema) errores.instancia = problema
  if (!limpio.client_id) errores.client_id = 'Escriba el ID de cliente.'
  if (!limpio.client_secret) errores.client_secret = 'Escriba la clave secreta.'
  return errores
}

/** El ID de cliente nunca vuelve completo: solo sus últimos caracteres. */
export function idClienteOculto(final: string | null | undefined): string {
  return `••••${(final ?? '').trim()}`
}

// ── Estado de la conexión y resumen de la copia ────────────────

const ESTADOS_CONEXION: Record<EstadoConexionNuby, string> = {
  activa: 'Activa',
  error: 'Con error',
  pausada: 'Pausada',
}

export function etiquetaEstadoNuby(estado: string): string {
  return ESTADOS_CONEXION[estado as EstadoConexionNuby] ?? estado
}

/**
 * La API manda siempre los totales y las tres listas. Si algo faltara (la API y
 * la web se publican por separado), se completa con vacíos para que la
 * pantalla no se caiga; lo que sí llega no se toca.
 */
export function normalizarEstadoNuby(estado: EstadoIntegracionNuby): EstadoIntegracionNuby {
  const totales: Partial<EstadoIntegracionNuby['totales']> = estado.totales ?? {}
  const pendientes: Partial<EstadoIntegracionNuby['pendientes']> = estado.pendientes ?? {}
  const numero = (v: unknown) => Number(v) || 0
  const fotos = Math.floor(Number(estado.fotos_por_inmueble))
  const horas = Math.floor(Number(estado.horas_para_retirar))
  return {
    ...estado,
    fotos_por_inmueble: fotos > 0 ? fotos : FOTOS_POR_INMUEBLE_NUBY,
    horas_para_retirar: horas > 0 ? horas : HORAS_PARA_RETIRAR_NUBY,
    integracion: estado.integracion
      ? { ...estado.integracion, resumen: estado.integracion.resumen ? normalizarResumen(estado.integracion.resumen) : null }
      : null,
    totales: {
      vinculados: numero(totales.vinculados),
      codigo_repetido: numero(totales.codigo_repetido),
      no_traidos: numero(totales.no_traidos),
      con_diferencias: numero(totales.con_diferencias),
      ausentes: numero(totales.ausentes),
    },
    pendientes: {
      codigo_repetido: (pendientes.codigo_repetido ?? []).map((c) => ({ ...c, motivo: c.motivo ?? null, candidatos: c.candidatos ?? [] })),
      no_traidos: pendientes.no_traidos ?? [],
      con_diferencias: (pendientes.con_diferencias ?? []).map((c) => ({ ...c, diferencias: c.diferencias ?? [] })),
    },
  }
}

/** ¿Hay una copia corriendo? Mientras sea así, la pantalla vuelve a pedir el estado. */
export function sigueSincronizando(estado: EstadoIntegracionNuby | null | undefined): boolean {
  return !!estado?.conectada && !!estado.integracion?.sincronizando
}

/** Marca la copia como en curso apenas la API la acepta (el siguiente sondeo trae el dato real). */
export function marcarSincronizando(estado: EstadoIntegracionNuby | null): EstadoIntegracionNuby | null {
  if (!estado?.integracion) return estado
  return { ...estado, integracion: { ...estado.integracion, sincronizando: true } }
}

export type DesenlaceCopia = 'bien' | 'error' | 'interrumpida' | 'sin_cambios'

/**
 * Cómo acabó la copia que la pantalla venía siguiendo. Una copia que termina
 * bien SIEMPRE cambia `ultima_sincronizacion_en`. Si no cambió, o falló (quedó
 * `ultimo_error`) o se cortó a medias (un despliegue de la API, el proceso
 * murió y el candado venció): en ese caso no se puede decir que terminó.
 *
 * `sin_cambios`: no cambió nada de la conexión, ni siquiera `ultimo_intento_en`
 * (toda copia lo escribe al tomar el candado) ni el error. Lo que la pantalla
 * vio «en curso» no era una copia nueva: un vínculo o un cambio de credenciales
 * (quizá desde otra pestaña), que toman el mismo candado unos segundos. No hay
 * nada que avisar: ni que terminó ni que se interrumpió.
 */
export function desenlaceDeCopia(copia: {
  /** `ultima_sincronizacion_en` que había cuando se empezó a seguir la copia. */
  ultimaCopiaAlEmpezar: string | null
  ultimaCopiaAhora: string | null
  /** `ultimo_intento_en` cuando se empezó a seguir y ahora. */
  ultimoIntentoAlEmpezar: string | null
  ultimoIntentoAhora: string | null
  /** `ultimo_error` cuando se empezó a seguir y ahora. */
  ultimoErrorAlEmpezar: string | null
  ultimoError: string | null
}): DesenlaceCopia {
  if (copia.ultimaCopiaAhora && copia.ultimaCopiaAhora !== copia.ultimaCopiaAlEmpezar) return 'bien'
  if (copia.ultimoIntentoAhora === copia.ultimoIntentoAlEmpezar && (copia.ultimoError || null) === (copia.ultimoErrorAlEmpezar || null)) return 'sin_cambios'
  return copia.ultimoError ? 'error' : 'interrumpida'
}

/** Estado tras desconectar: sin conexión ni pendientes (los inmuebles se quedan en Cofianza). */
export function estadoDesconectado(estado: EstadoIntegracionNuby): EstadoIntegracionNuby {
  return {
    ...estado,
    conectada: false,
    integracion: null,
    totales: { vinculados: 0, codigo_repetido: 0, no_traidos: 0, con_diferencias: 0, ausentes: 0 },
    pendientes: { codigo_repetido: [], no_traidos: [], con_diferencias: [] },
  }
}

export function etiquetaModoCopia(modo: ResumenCopiaNuby['modo']): string {
  return modo === 'completa' ? 'Revisión completa del inventario' : 'Copia de lo modificado'
}

// `estados_en_duda`, sus códigos y la falta de espacio para fotos no van en la tabla de cifras: tienen su aviso en la tarjeta.
type CifraResumen = Exclude<keyof ResumenCopiaNuby, 'modo' | 'terminado_en' | 'estados_en_duda' | 'codigos_en_duda' | 'fotos_sin_espacio'>

const CIFRAS_RESUMEN: Array<[CifraResumen, string]> = [
  ['leidos', 'Leídos en nuby'],
  ['en_arriendo', 'En arriendo'],
  ['creados', 'Nuevos en Cofianza'],
  ['actualizados', 'Actualizados'],
  ['vinculados', 'Vinculados con uno que ya existía'],
  ['sin_cambios', 'Sin cambios'],
  ['protegidos', 'Sin cambios de datos ni de estado (con estudio, contrato o cartera migrada)'],
  ['retirados_de_vitrina', 'Retirados de la vitrina por tener un estudio abierto (ya no «Activa» o ya no aparecen en nuby)'],
  ['no_activas', 'No se crearon (no están «Activa» en nuby)'],
  ['codigo_repetido', 'Con código repetido'],
  ['no_traidos', 'No se trajeron'],
  ['ausentes', 'Ya no aparecen en nuby'],
  ['fotos_copiadas', 'Fotos copiadas'],
]

/** Las cifras del resumen siempre son números: una API anterior puede no traer las más nuevas. */
function normalizarResumen(resumen: ResumenCopiaNuby): ResumenCopiaNuby {
  const cifras = Object.fromEntries(CIFRAS_RESUMEN.map(([clave]) => [clave, Number(resumen[clave]) || 0])) as Record<CifraResumen, number>
  return {
    ...resumen,
    ...cifras,
    estados_en_duda: Number(resumen.estados_en_duda) || 0,
    codigos_en_duda: Array.isArray(resumen.codigos_en_duda) ? resumen.codigos_en_duda.filter((c) => typeof c === 'string') : [],
    fotos_sin_espacio: resumen.fotos_sin_espacio === true,
  }
}

/** El resumen de la última copia como filas «etiqueta: cifra», en orden de lectura. */
export function cifrasDeResumen(resumen: ResumenCopiaNuby): Array<{ clave: CifraResumen; etiqueta: string; valor: number }> {
  return CIFRAS_RESUMEN.map(([clave, etiqueta]) => ({ clave, etiqueta, valor: Number(resumen[clave]) || 0 }))
}

// ── Pendientes ─────────────────────────────────────────────────

type MotivoFijoNuby = Exclude<MotivoNoTraidoNuby, 'clase_sin_equivalente' | 'titular_no_activo'>

const MOTIVOS_NO_TRAIDO: Record<MotivoFijoNuby, string> = {
  sin_canon: 'No tiene canon de arriendo.',
  sin_direccion: 'No tiene dirección.',
  sin_municipio: 'No tiene municipio.',
  codigo_invalido:
    'Su código no es válido en Cofianza: debe empezar por una letra o un número, llevar solo letras sin tilde, números, espacios, guiones (-) o guiones bajos (_), y tener hasta 30 caracteres. Cámbielo en nuby y entrará en una copia siguiente.',
  texto_con_enlaces:
    'La dirección o la ciudad de este inmueble tiene un enlace o un punto pegado a la palabra siguiente (por ejemplo, «2.Apto»). Quite el enlace o deje un espacio después del punto en nuby, y entrará en una copia siguiente.',
  datos_no_validos: 'Cofianza no pudo guardar este inmueble con los datos que tiene en nuby.',
}

/**
 * Por qué un inmueble en arriendo de nuby no entró, en lenguaje claro. Al
 * administrador de Cofianza se le habla a él (lo que tiene que hacer Cofianza
 * no se le pide a Cofianza).
 */
export function textoMotivoNoTraido(motivo: string | null, detalle?: string | null, esAdmin = false): string {
  const extra = detalle?.trim()
  // El tipo sin equivalente no lo arregla la inmobiliaria en nuby: lo agrega Cofianza. `detalle` es el tipo.
  if (motivo === 'clase_sin_equivalente') {
    const tipo = `Su tipo de inmueble en nuby${extra ? ` («${extra}»)` : ''} no tiene equivalente en Cofianza.`
    return esAdmin
      ? `${tipo} Para traerlo, el equipo técnico debe agregar ese tipo a la integración.`
      : `${tipo} Escríbale a Cofianza ${CONTACTO_NUBY} para agregarlo.`
  }
  // Sin titular activo a cuyo nombre crearlo: tampoco lo arregla la inmobiliaria en nuby.
  if (motivo === 'titular_no_activo') {
    return esAdmin
      ? 'No se creó porque la persona titular de la organización cambió o dejó de estar activa mientras corría la copia. Entrará en una copia siguiente. Si sigue apareciendo aquí, revise quién figura como «Titular» de la organización en «Miembros de inmobiliarias»: a su nombre se crean los inmuebles.'
      : `No se creó porque la persona titular de la inmobiliaria cambió o dejó de estar activa mientras corría la copia. Entrará en una copia siguiente. Si sigue apareciendo aquí, escríbale a Cofianza ${CONTACTO_NUBY}.`
  }
  if (!motivo) return extra || 'No se pudo traer.'
  // Datos que Cofianza no pudo guardar: si la API explica cuál, se muestra su explicación.
  if (motivo === 'datos_no_validos' && extra) return extra
  // Un motivo que la web todavía no conoce: lo que explique la API, o un texto neutro.
  return MOTIVOS_NO_TRAIDO[motivo as MotivoFijoNuby] ?? (extra || 'No se pudo traer.')
}

/** Estado en Cofianza de un inmueble candidato (códigos repetidos), como se le dice a la inmobiliaria. */
const ESTADOS_CANDIDATO: Record<string, string> = {
  disponible: 'Disponible',
  en_estudio: 'En estudio',
  ocupado: 'Arrendada o reservada',
  inactivo: 'Inactiva',
}

/** undefined = un estado que la web no conoce (se muestra el valor tal como llega). */
export function etiquetaEstadoCandidato(estado: string): string | undefined {
  return ESTADOS_CANDIDATO[estado]
}

/** Cuántos quedaron fuera de una lista que llegó recortada (0 si llegó completa). */
export function cuantosMas(total: number | null | undefined, mostrados: number): number {
  const t = Math.floor(Number(total))
  return Number.isFinite(t) && t > mostrados ? t - mostrados : 0
}

export function textoYMas(n: number): string {
  return `y ${n} más`
}

/** «A, B y C», o «A, B y 7 más» si la lista llegó recortada. */
export function listaDeCodigosNuby(codigos: string[], total: number): string {
  const lista = codigos.filter(Boolean)
  if (lista.length === 0) return ''
  const resto = cuantosMas(total, lista.length)
  if (resto > 0) return `${lista.join(', ')} ${textoYMas(resto)}`
  return lista.length === 1 ? lista[0] : `${lista.slice(0, -1).join(', ')} y ${lista[lista.length - 1]}`
}

const CAMPOS_DIFERENCIA: Record<CampoDiferenciaNuby, string> = {
  canon: 'Canon',
  estado: 'Estado',
}

export function etiquetaCampoDiferencia(campo: string): string {
  return CAMPOS_DIFERENCIA[campo as CampoDiferenciaNuby] ?? campo
}

/**
 * Valor de una diferencia para mostrar: un canon numérico sale como pesos. El
 * estado llega de la API ya con su etiqueta («Arrendada o reservada», «Ya no
 * está en arriendo»…) y se muestra tal cual.
 */
export function valorDiferencia(campo: string, valor: string | null | undefined): string {
  const v = (valor ?? '').trim()
  if (!v) return '—'
  if (campo === 'canon' && /^\d+(\.\d+)?$/.test(v)) return formatCurrency(Number(v))
  return v
}

// ── Errores de la API ──────────────────────────────────────────

export interface ErrorNuby {
  mensaje: string
  code?: string
  statusCode?: number
}

/** Miembro que no es titular: la API responde 403 en todo. */
export const CODIGO_SOLO_TITULAR = 'SOLO_TITULAR'
/**
 * Hay una copia en curso (o, por unos segundos, un vínculo o un cambio de
 * credenciales, quizá desde otra pestaña): 409 al pedir otra copia, al vincular
 * un código, al cambiar las credenciales o al desconectar.
 */
export const CODIGO_YA_SINCRONIZANDO = 'NUBY_SINCRONIZANDO'

/** Lo que se le dice con ese 409: no es un error suyo, basta con esperar (la pantalla trae el estado de nuevo). */
export const MENSAJE_NUBY_OCUPADO =
  'Ya hay una copia u otro cambio en curso en la conexión con nuby (desde otra pestaña, otra persona o la copia automática). Intente de nuevo en unos minutos.'

/**
 * Lee el error que lanza apiClient (ApiClientError: `message`, `code`,
 * `statusCode`). Se muestra el mensaje de la API, que ya viene listo; también
 * en el 429, que dice cuánto esperar («…en una hora», «Espere un minuto…»).
 * Cualquier otro error (uno de programación, en inglés) no se le muestra a la
 * persona: va el texto por defecto.
 */
export function leerErrorNuby(err: unknown, porDefecto: string): ErrorNuby {
  const e = (err ?? {}) as { message?: unknown; code?: unknown; statusCode?: unknown }
  const code = typeof e.code === 'string' ? e.code : undefined
  const statusCode = typeof e.statusCode === 'number' ? e.statusCode : undefined
  const deLaApi = statusCode !== undefined && typeof e.message === 'string' ? e.message.trim() : ''
  if (statusCode === 429) {
    // Un 429 sin mensaje propio llega con el genérico de apiClient («Error en el servidor…»), que aquí confunde.
    const propio = deLaApi === ERROR_MESSAGES.SERVER_ERROR ? '' : deLaApi
    return { mensaje: propio || 'Hizo muchos intentos seguidos. Espere unos minutos y vuelva a intentarlo.', code, statusCode }
  }
  return { mensaje: deLaApi || porDefecto, code, statusCode }
}

// ── Interruptor por inmobiliaria (gestión de inmobiliarias, administrador) ──

export interface PilotoNubyOrg {
  estado?: string | null
  nuby_habilitado?: boolean
  nuby_habilitado_en?: string | null
  nuby_habilitado_por?: string | null
  nuby_habilitado_no_leido?: boolean
}

/** Lo que dice la gestión de inmobiliarias. Sin poder leerlo no dice «Apagada». */
export function estadoPilotoNuby(o: PilotoNubyOrg, formatoFecha: (iso: string) => string): string {
  if (o.nuby_habilitado_no_leido) return 'No se pudo leer si está encendida. Recargue la página para intentarlo de nuevo.'
  if (!o.nuby_habilitado) return 'Apagada'
  const cuando = o.nuby_habilitado_en ? ` el ${formatoFecha(o.nuby_habilitado_en)}` : ''
  const quien = o.nuby_habilitado_por ? ` por ${o.nuby_habilitado_por}` : ''
  return `Encendida${cuando}${quien}`
}

/**
 * Qué se ofrece: nada si no se pudo leer (no se sabe cómo está); apagar, si está encendida (también a una cerrada);
 * encender, salvo a una cerrada (la API responde 409 INMOBILIARIA_CERRADA).
 */
export function accionPilotoNuby(o: PilotoNubyOrg): 'encender' | 'apagar' | null {
  if (o.nuby_habilitado_no_leido) return null
  if (o.nuby_habilitado) return 'apagar'
  return o.estado === 'cerrada' ? null : 'encender'
}

/** Por qué no se ofrece encenderla. */
export const NUBY_ORG_CERRADA = 'Esta inmobiliaria está cerrada: no se puede encender la conexión con nuby.'

/** El diálogo de confirmación. A una cerrada no se le puede volver a encender: lo dice al apagarla. */
export function dialogoPilotoNuby(nombre: string, encender: boolean, cerrada = false): { titulo: string; mensaje: string } {
  return encender
    ? {
        titulo: `¿Encender la conexión con nuby para ${nombre}?`,
        mensaje:
          'El titular verá «Integraciones» en su configuración y podrá conectar el nuby de la inmobiliaria; usted también puede conectarlo desde aquí. Mientras no se conecte, no se copia nada. Si ya estaba conectado, las copias pueden reanudarse solas y reemplazar con lo que diga nuby los datos que se hayan cambiado en Cofianza. La inmobiliaria no recibe aviso automático. Puede apagarla cuando quiera.',
      }
    : {
        titulo: `¿Apagar la conexión con nuby para ${nombre}?`,
        mensaje: `El titular deja de ver la conexión y no se copia nada más desde nuby; si hay una copia en curso, se detiene en unos minutos. No se borra nada: los inmuebles ya copiados siguen en Cofianza como están, pero dejan de actualizarse; si uno publicado se arrienda en nuby, habrá que retirarlo de la vitrina a mano. ${cerrada ? 'Como la inmobiliaria está cerrada, después no podrá encenderla de nuevo.' : 'La conexión queda guardada para cuando la encienda de nuevo.'} Si quiere borrar las credenciales guardadas, use primero «Desconectar» en «Integración nuby». La inmobiliaria no recibe aviso automático.`,
      }
}

/** El aviso al guardar el cambio. */
export function avisoPilotoNuby(nombre: string, encendida: boolean): string {
  return encendida ? `Conexión con nuby encendida para ${nombre}.` : `Conexión con nuby apagada para ${nombre}.`
}

/** La fila plegada de la inmobiliaria con la conexión encendida. */
export const RESUMEN_NUBY_ENCENDIDA = 'Conexión con nuby: encendida'

/** Otro administrador la cambió entre tanto (409) y ya se releyó cómo quedó. */
export const NUBY_CAMBIO_EN_OTRA_SESION =
  'Otro administrador encendió o apagó la conexión con nuby de esta inmobiliaria mientras tanto. Ya se muestra cómo quedó.'
/** El mismo caso cuando no se pudo releer. */
export const NUBY_CAMBIO_SIN_RELEER =
  'Otro administrador encendió o apagó la conexión con nuby de esta inmobiliaria mientras tanto. Recargue la página para ver cómo quedó.'

/** Falló el cambio sin un mensaje de la API. */
export const NUBY_CAMBIO_FALLIDO = 'No se pudo encender ni apagar la conexión con nuby. Intente de nuevo.'
