/**
 * Envío a Cofianza de lo guardado en el celular (módulo de inventario v1.1, 2.2): primero los cambios (crean los
 * contadores y llaves a los que van las fotos), después las fotos una por una y al final, una sola vez, la copia al
 * día del inventario. Lo que no se pudo enviar queda guardado para el siguiente intento.
 *
 * Lo enviado se borra del celular solo cuando ya se guardó una copia de Cofianza que lo trae: la pantalla se arma con la
 * copia y lo guardado encima, y si lo enviado se borrara antes, mostraría un momento los valores de antes (y lo que se
 * tocara en ese rato saldría con ellos).
 *
 * Un envío de cambios que Cofianza no acepta por una regla (no por la red) no frena lo demás: se sigue con las fotos y
 * la pantalla ofrece quitar del celular lo que no se aceptó.
 */

import { ApiClientError } from '@/lib/api'
import { authService } from '@/services/authService'
import { inventariosService } from '@/services/inventariosService'
import { useAuthStore } from '@/stores/auth.store'
import type { ICambiosInventario, IInventarioDetalle } from '@/types/inventario'
import { INVENTARIOS_NO_DISPONIBLES, esInventarioNoHabilitado } from './acceso'
import { contarDescartados } from './reglas'
import {
  borrarCambiosEnviados,
  borrarFotos,
  borrarInventarioLocal,
  bytesDeFoto,
  cambiosDe,
  fotosDe,
  leerInventario,
  marcarFoto,
  type CambioGuardado,
  type EstadoFotoLocal,
} from './almacen'

/** Los topes de un envío de la API. */
const ELEMENTOS_POR_ENVIO = 300
const FOTOS_QUITAR_POR_ENVIO = 100
/** Si solo se subieron fotos y la última copia es de hace menos de esto, no se pide otra (ahorra datos). */
const COPIA_RECIENTE_MS = 60_000
/** Con las fotos, la pantalla se pone al día cada tanto y no con cada una (releer el celular carga las miniaturas). */
const REFRESCO_MS = 2000
const REFRESCO_FOTOS = 5

/** Lo que se le dice al asesor cuando se borra una foto cuyo elemento, contador o llave ya no existe. */
export const TEXTO_FOTO_SIN_DESTINO =
  'Se borró de este celular una foto de algo que ya no está en el inventario (lo quitaron desde otro celular).'

/** Cambios que Cofianza no aceptó por una regla (no por la red): se siguen reenviando y la pantalla ofrece quitarlos. */
export interface RechazoCambios {
  /** El de la API. */
  mensaje: string
  cambios: CambioGuardado[]
  /** No se supo cuál del envío falló: son todos los de ese envío. */
  todo_el_envio: boolean
}

export type FinEnvio =
  /**
   * `descartados`: elementos, contadores o llaves que otro celular cambió después que este (quedó lo de ese).
   * `rechazo`: lo que Cofianza no aceptó (lo demás sí llegó).
   */
  | { tipo: 'listo'; detalle: IInventarioDetalle; descartados: number; rechazo?: RechazoCambios }
  /** Sin conexión con Cofianza (o la API ocupada): se reintenta después. `tiempo_agotado`: una foto no alcanzó a subir. */
  | { tipo: 'sin_red'; tiempo_agotado?: boolean }
  | { tipo: 'sin_sesion' }
  /** Lo guardado sin enviar es de otra cuenta: no se envía con esta. */
  | { tipo: 'otra_cuenta' }
  /**
   * El inventario ya no se puede editar (se cerró, se descartó o ya no está al alcance de esta cuenta). Si se cerró
   * desde otro celular mientras este tenía algo por enviar, trae la copia de Cofianza para mostrarlo como quedó.
   * `pausado`: Cofianza le apagó el módulo a la inmobiliaria; el inventario sigue en captura y lo guardado en el celular
   * se envía si lo vuelve a encender (no se ofrece borrarlo).
   */
  | { tipo: 'cerrado'; mensaje: string; detalle?: IInventarioDetalle; pausado?: true }
  /** `accion`: a dónde llevar para resolverlo (además de reintentar). */
  | { tipo: 'error'; mensaje: string; accion?: 'mi_cuenta' }

/** Espera a que AuthProvider termine de revisar la sesión al abrir (máximo 15 s). */
function sesionRevisada(): Promise<void> {
  if (useAuthStore.getState().isInitialized) return Promise.resolve()
  return new Promise((resolve) => {
    let quitar = () => {}
    const fin = setTimeout(() => {
      quitar()
      resolve()
    }, 15_000)
    quitar = useAuthStore.subscribe((s) => {
      if (!s.isInitialized) return
      clearTimeout(fin)
      quitar()
      resolve()
    })
  })
}

/**
 * Sin señal al abrir, AuthProvider deja la sesión cerrada pero conserva el token de renovación: al volver la conexión
 * se renueva aquí.
 */
export async function asegurarSesion(): Promise<'ok' | 'sin_sesion' | 'sin_red'> {
  await sesionRevisada()
  if (!useAuthStore.getState().accessToken) await authService.refreshToken(false)
  if (useAuthStore.getState().accessToken) return 'ok'
  return navigator.onLine && !authService.tieneTokenDeRenovacion() ? 'sin_sesion' : 'sin_red'
}

/** Cómo se clasifica un error de la API para seguir, parar o reintentar. null = es de lo enviado, no del inventario. */
export function clasificar(e: unknown): FinEnvio | null {
  // Falla del almacenamiento del celular (o algo que no es de Cofianza): lo guardado sigue ahí.
  if (!(e instanceof ApiClientError)) {
    return { tipo: 'error', mensaje: 'No se pudo leer lo guardado en el celular. Vuelva a intentarlo; nada se perdió.' }
  }
  if (e.statusCode === 0 || e.statusCode === 429 || e.statusCode >= 500) {
    return e.code === 'TIEMPO_AGOTADO' ? { tipo: 'sin_red', tiempo_agotado: true } : { tipo: 'sin_red' }
  }
  if (e.statusCode === 401) return { tipo: 'sin_sesion' }
  if (e.code === 'INVENTARIO_NO_EDITABLE') return { tipo: 'cerrado', mensaje: 'Este inventario ya no está en captura.' }
  // Lo que una foto registra (su elemento, contador o llave) ya no existe: es de esa foto, no del inventario.
  if (e.code === 'DESTINO_NO_ENCONTRADO') return null
  // Piloto por inmobiliaria: Cofianza le apagó el módulo a la inmobiliaria (lo guardado sigue en el celular).
  if (esInventarioNoHabilitado(e)) return { tipo: 'cerrado', mensaje: INVENTARIOS_NO_DISPONIBLES, pausado: true }
  if (e.code === 'INVENTARIO_NO_ENCONTRADO' || e.statusCode === 404) {
    return { tipo: 'cerrado', mensaje: 'Este inventario se descartó o ya no está a su alcance.' }
  }
  if (e.code === 'PERFIL_PERSONAL_INCOMPLETO') {
    return {
      tipo: 'error',
      mensaje: 'Complete sus datos personales en Mi cuenta para poder enviar. Lo guardado sigue en este celular.',
      accion: 'mi_cuenta',
    }
  }
  if (e.statusCode === 403) return { tipo: 'cerrado', mensaje: 'Su cuenta ya no puede cambiar este inventario.' }
  return null
}

/** Qué hacer con una foto que Cofianza no recibió. */
export type DesenlaceFoto =
  /** Es del envío entero (sin red, sesión, inventario cerrado…): se para y se reintenta después. */
  | { tipo: 'parar'; fin: FinEnvio }
  /** Su elemento, contador o llave ya no existe: la foto no tiene a dónde ir. */
  | { tipo: 'sin_destino' }
  /** Cofianza no la acepta (el motivo se muestra debajo de ella). */
  | { tipo: 'rechazada'; motivo: string }

export function desenlaceFoto(e: unknown): DesenlaceFoto {
  const fin = clasificar(e)
  if (fin) return { tipo: 'parar', fin }
  const error = e as ApiClientError
  if (error.code === 'DESTINO_NO_ENCONTRADO') return { tipo: 'sin_destino' }
  return { tipo: 'rechazada', motivo: error.message }
}

/** Se cerró mientras había algo por enviar: se trae igual la copia (si no se puede, sin ella). */
async function conLaCopia(id: string, fin: FinEnvio, e: unknown): Promise<FinEnvio> {
  if (fin.tipo !== 'cerrado' || !(e instanceof ApiClientError) || e.code !== 'INVENTARIO_NO_EDITABLE') return fin
  try {
    return { ...fin, detalle: await inventariosService.obtener(id) }
  } catch {
    return fin
  }
}

/** Los cambios guardados, en envíos que respetan los topes de la API. */
export function armarEnvios(cambios: CambioGuardado[]): Array<{ cuerpo: ICambiosInventario; incluidos: CambioGuardado[] }> {
  const de = <T extends CambioGuardado['tipo']>(tipo: T) =>
    cambios.filter((c): c is Extract<CambioGuardado, { tipo: T }> => c.tipo === tipo)
  const elementos = de('elemento')
  const quitarFotos = de('quitar_foto')
  const primero = [...de('contador'), ...de('llave'), ...de('quitar_contador'), ...de('quitar_llave')]
  const vueltas = Math.max(
    1,
    Math.ceil(elementos.length / ELEMENTOS_POR_ENVIO),
    Math.ceil(quitarFotos.length / FOTOS_QUITAR_POR_ENVIO),
  )
  const envios: Array<{ cuerpo: ICambiosInventario; incluidos: CambioGuardado[] }> = []
  for (let i = 0; i < vueltas; i++) {
    const els = elementos.slice(i * ELEMENTOS_POR_ENVIO, (i + 1) * ELEMENTOS_POR_ENVIO)
    const fotos = quitarFotos.slice(i * FOTOS_QUITAR_POR_ENVIO, (i + 1) * FOTOS_QUITAR_POR_ENVIO)
    const otros = i === 0 ? primero : []
    const incluidos = [...els, ...otros, ...fotos]
    if (incluidos.length === 0) continue
    envios.push({
      incluidos,
      cuerpo: {
        elementos: els.map((c) => c.datos),
        // `nuevo`: creado en este celular (lleva `creado_en`). Sin la marca, la API no revive uno que otro celular quitó.
        contadores: otros.flatMap((c) => (c.tipo === 'contador' ? [{ ...c.datos, nuevo: c.creado_en !== undefined }] : [])),
        llaves: otros.flatMap((c) => (c.tipo === 'llave' ? [{ ...c.datos, nuevo: c.creado_en !== undefined }] : [])),
        quitar: {
          contadores: otros.flatMap((c) => (c.tipo === 'quitar_contador' ? [c.datos.id] : [])),
          llaves: otros.flatMap((c) => (c.tipo === 'quitar_llave' ? [c.datos.id] : [])),
          fotos: fotos.map((c) => c.datos.id),
        },
      },
    })
  }
  return envios
}

type Envio = ReturnType<typeof armarEnvios>[number]

/** De qué lista del envío es cada campo de un error de validación («elementos.3.observacion»). */
const LISTA_DEL_CAMPO: Record<string, CambioGuardado['tipo']> = {
  elementos: 'elemento',
  contadores: 'contador',
  llaves: 'llave',
  'quitar.contadores': 'quitar_contador',
  'quitar.llaves': 'quitar_llave',
  'quitar.fotos': 'quitar_foto',
}

/** El cambio del envío que nombra un campo de un error de validación, o null. */
function cambioDelCampo(envio: Envio, campo: string): CambioGuardado | null {
  const m = /^(elementos|contadores|llaves|quitar\.contadores|quitar\.llaves|quitar\.fotos)\.(\d+)(?:\.|$)/.exec(campo)
  if (!m) return null
  // Cada lista del cuerpo va en el mismo orden que sus cambios en `incluidos` (armarEnvios).
  return envio.incluidos.filter((c) => c.tipo === LISTA_DEL_CAMPO[m[1]])[Number(m[2])] ?? null
}

/** Un contador o juego de llaves creado en este celular. */
const esNuevo = (c: CambioGuardado) => (c.tipo === 'contador' || c.tipo === 'llave') && c.creado_en !== undefined

/**
 * Cuáles cambios de un envío rechazado causaron el rechazo: por los campos del error de validación o por la regla que
 * nombra el código (la misma de la API). Si no se puede saber, todos los del envío (`todo_el_envio`).
 */
export function culpablesDelRechazo(e: ApiClientError, envio: Envio): { cambios: CambioGuardado[]; todo_el_envio: boolean } {
  let cambios: CambioGuardado[] = []
  const detalles = e.details as unknown
  if (e.code === 'VALIDATION_ERROR' && Array.isArray(detalles) && detalles.length > 0) {
    const nombrados = detalles.map((d) => cambioDelCampo(envio, String((d as { field?: unknown } | null)?.field ?? '')))
    if (nombrados.every((c) => c !== null)) cambios = [...new Set(nombrados as CambioGuardado[])]
  } else {
    const elementos = envio.incluidos.filter((c): c is Extract<CambioGuardado, { tipo: 'elemento' }> => c.tipo === 'elemento')
    switch (e.code) {
      case 'MARCA_REQUERIDA':
        cambios = elementos.filter((c) => c.datos.revisado && !c.datos.comparacion)
        break
      case 'ESTADO_REQUERIDO':
        cambios = elementos.filter((c) => c.datos.revisado && (c.datos.estado === null || c.datos.limpieza === null))
        break
      case 'MARCA_NO_APLICA':
        cambios = elementos.filter((c) => Boolean(c.datos.comparacion))
        break
      case 'LLAVE_SIN_CANTIDAD':
        cambios = envio.incluidos.filter((c) => c.tipo === 'llave' && esNuevo(c) && (c.datos.cantidad === null || c.datos.cantidad < 1))
        break
      case 'NO_SE_QUITA_DE_LA_ENTRADA':
        cambios = envio.incluidos.filter((c) => c.tipo === 'quitar_contador' || c.tipo === 'quitar_llave')
        break
      case 'INVENTARIO_DEMASIADOS':
      case 'IDENTIFICADOR_EN_USO':
        cambios = envio.incluidos.filter(esNuevo)
        break
    }
  }
  return cambios.length > 0 ? { cambios, todo_el_envio: false } : { cambios: envio.incluidos, todo_el_envio: true }
}

const sumarRechazo = (a: RechazoCambios | undefined, b: RechazoCambios): RechazoCambios =>
  a ? { mensaje: a.mensaje, cambios: [...a.cambios, ...b.cambios], todo_el_envio: a.todo_el_envio || b.todo_el_envio } : b

const editadoEn = (c: CambioGuardado) => ('editado_en' in c.datos ? c.datos.editado_en : null)

/**
 * Los contadores y juegos de llaves creados en este celular que están entre `rechazados`: Cofianza no los tiene, así
 * que sus fotos no tienen a dónde ir y esperan a que el rechazo se resuelva (se corrigen o se quitan).
 */
export function destinosSinCrear(rechazados: CambioGuardado[]): Set<string> {
  return new Set(rechazados.filter(esNuevo).map((c) => c.datos.id))
}

/**
 * Lo guardado que sigue por enviar, separado de lo que espera a que se resuelva un rechazo: los cambios que Cofianza no
 * aceptó (los mismos, sin volver a editarlos: uno editado después se envía de nuevo) y las fotos de lo nuevo que no
 * aceptó. Sin rechazo, todo sigue por enviar.
 */
export function separarRechazados<F extends { destino_id: string }>(
  cambios: CambioGuardado[],
  fotos: F[],
  rechazo: Pick<RechazoCambios, 'cambios'> | null | undefined,
): { cambios: CambioGuardado[]; rechazados: CambioGuardado[]; fotos: F[]; retenidas: F[] } {
  if (!rechazo || rechazo.cambios.length === 0) return { cambios, rechazados: [], fotos, retenidas: [] }
  const rechazado = (c: CambioGuardado) => rechazo.cambios.some((r) => r.clave === c.clave && editadoEn(r) === editadoEn(c))
  const rechazados = cambios.filter(rechazado)
  const sinCrear = destinosSinCrear(rechazados)
  return {
    cambios: cambios.filter((c) => !rechazado(c)),
    rechazados,
    fotos: fotos.filter((f) => !sinCrear.has(f.destino_id)),
    retenidas: fotos.filter((f) => sinCrear.has(f.destino_id)),
  }
}

/**
 * Las fotos que se suben en este envío, de la más vieja a la más nueva: las pendientes, salvo las de un contador o
 * juego de llaves nuevo que Cofianza no aceptó (`sinCrear`), que esperan a que el rechazo se resuelva.
 */
export function fotosPorSubir<F extends { estado: EstadoFotoLocal; destino_id: string; capturada_en: string }>(
  fotos: F[],
  sinCrear: ReadonlySet<string>,
): F[] {
  return fotos
    .filter((f) => f.estado === 'pendiente' && !sinCrear.has(f.destino_id))
    .sort((a, b) => a.capturada_en.localeCompare(b.capturada_en))
}

/**
 * Si al final del envío hace falta pedir la copia al día: siempre que se enviaron cambios, que no se subió ninguna foto
 * (es la revisión con Cofianza) o que se pide; si solo se subieron fotos, cuando la última copia tiene 60 s o más.
 */
export function hayQuePedirCopia(o: {
  forzar: boolean
  cambiosEnviados: number
  fotosSubidas: number
  guardadaEn: string | null
  ahora: number
}): boolean {
  if (o.forzar || o.cambiosEnviados > 0 || o.fotosSubidas === 0 || !o.guardadaEn) return true
  const edad = o.ahora - Date.parse(o.guardadaEn)
  // Con la hora del celular movida hacia atrás, la edad sale negativa: se pide.
  return !(edad >= 0 && edad < COPIA_RECIENTE_MS)
}

/** Los ids de las fotos que trae una copia de Cofianza. */
function idsDeFotos(d: IInventarioDetalle): Set<string> {
  const ids = new Set<string>()
  for (const e of d.espacios) {
    for (const f of e.fotos) ids.add(f.id)
    for (const el of e.elementos) for (const f of el.fotos) ids.add(f.id)
  }
  for (const c of d.contadores) for (const f of c.fotos) ids.add(f.id)
  for (const l of d.llaves) for (const f of l.fotos) ids.add(f.id)
  return ids
}

/**
 * Las fotos enviadas cuya miniatura ya no hace falta guardar: todas si el inventario ya no está en captura; si sigue,
 * las que la copia de Cofianza (pedida después de enviarlas) ya no trae, porque se quitaron desde otro equipo.
 */
export function fotosQueSobran(locales: Array<{ id: string; estado: EstadoFotoLocal }>, copia: IInventarioDetalle): string[] {
  const enviadas = locales.filter((f) => f.estado === 'enviada')
  if (copia.estado !== 'borrador') return enviadas.map((f) => f.id)
  const enLaCopia = idsDeFotos(copia)
  return enviadas.filter((f) => !enLaCopia.has(f.id)).map((f) => f.id)
}

/** Lo que la pantalla hace con cada avance del envío. */
export interface AvisosEnvio {
  /**
   * Guarda en el celular la copia al día que trajo Cofianza (con lo enviado ya adentro). Se llama antes de borrar lo
   * enviado; la pantalla la muestra en el siguiente `refrescar`.
   */
  guardarCopia: (detalle: IInventarioDetalle) => Promise<void>
  /** Lo guardado cambió (copia, cambios o fotos): la pantalla se arma de nuevo con todo, de una vez. */
  refrescar: () => Promise<void>
  /** Se borró una foto cuyo elemento, contador o llave ya no existe (se le dice a la persona). */
  fotoSinDestino?: () => void
  /** La foto que se está subiendo (null al terminar): si se quita mientras sube, se pide quitar también allá. */
  subiendo?: (fotoId: string | null) => void
}

export interface OpcionesEnvio {
  /** Traer la copia de Cofianza aunque solo se hayan subido fotos hace poco (al cerrar, al renovar los enlaces). */
  copia?: boolean
}

/**
 * Envía lo guardado del inventario `id`. Nunca borra algo del celular que Cofianza no haya recibido, salvo la foto de
 * un elemento, contador o llave que ya no existe.
 */
export async function enviarGuardado(
  id: string,
  usuarioDeLaCopia: string | null,
  avisos: AvisosEnvio,
  opciones: OpcionesEnvio = {},
): Promise<FinEnvio> {
  if (!navigator.onLine) return { tipo: 'sin_red' }
  const sesion = await asegurarSesion()
  if (sesion !== 'ok') return { tipo: sesion }

  const usuario = useAuthStore.getState().user?.id
  if (usuarioDeLaCopia && usuario && usuario !== usuarioDeLaCopia) {
    const [cambios, fotos] = await Promise.all([cambiosDe(id), fotosDe(id)])
    if (cambios.length > 0 || fotos.some((f) => f.estado !== 'enviada')) return { tipo: 'otra_cuenta' }
    // Solo era la copia de consulta de otra cuenta: se empieza de cero con esta.
    await borrarInventarioLocal(id)
  }

  // 1. Los cambios. Se borran del celular al final, cuando ya está guardada la copia que los trae.
  let descartados = 0
  const enviados: CambioGuardado[] = []
  let rechazo: RechazoCambios | undefined
  for (const envio of armarEnvios(await cambiosDe(id))) {
    try {
      descartados += contarDescartados(await inventariosService.enviarCambios(id, envio.cuerpo))
      enviados.push(...envio.incluidos)
      continue
    } catch (e) {
      // Lo ya enviado en este intento sigue guardado: se reenvía en el siguiente (Cofianza lo toma igual).
      const fin = clasificar(e)
      if (fin) return conLaCopia(id, fin, e)
      // Una regla de Cofianza (no la red): se reintenta para siempre si no se dice. Se sigue con lo demás.
      const error = e as ApiClientError
      const culpables = culpablesDelRechazo(error, envio)
      const resto = envio.incluidos.filter((c) => !culpables.cambios.includes(c))
      if (culpables.todo_el_envio || resto.length === 0) {
        rechazo = sumarRechazo(rechazo, { mensaje: error.message, ...culpables })
        continue
      }
      // Sin los que fallaron, lo demás del envío va de nuevo: no se queda por uno.
      try {
        descartados += contarDescartados(await inventariosService.enviarCambios(id, armarEnvios(resto)[0].cuerpo))
        enviados.push(...resto)
        rechazo = sumarRechazo(rechazo, { mensaje: error.message, ...culpables })
      } catch (e2) {
        const fin2 = clasificar(e2)
        if (fin2) return conLaCopia(id, fin2, e2)
        rechazo = sumarRechazo(rechazo, { mensaje: error.message, cambios: envio.incluidos, todo_el_envio: true })
      }
    }
  }
  // Contadores y llaves nuevos que Cofianza no aceptó: allá no existen todavía, así que sus fotos no se suben (esperan
  // a que el rechazo se resuelva).
  const sinCrear = destinosSinCrear(rechazo?.cambios ?? [])
  // Los demás contadores y llaves rechazados: una foto suya que no encuentre destino no se borra (el rechazo la explica).
  const rechazadosConFotos = new Set(
    (rechazo?.cambios ?? []).flatMap((c) => (c.tipo === 'contador' || c.tipo === 'llave' ? [c.datos.id] : [])),
  )

  // 2. Las fotos, una por una. La pantalla se pone al día cada tanto.
  let sinMostrar = 0
  let mostrado = Date.now()
  const avance = async () => {
    sinMostrar++
    if (sinMostrar < REFRESCO_FOTOS && Date.now() - mostrado < REFRESCO_MS) return
    sinMostrar = 0
    mostrado = Date.now()
    await avisos.refrescar()
  }
  const pendientes = fotosPorSubir(await fotosDe(id), sinCrear)
  let subidas = 0
  for (const foto of pendientes) {
    const bytes = await bytesDeFoto(foto.id)
    if (!bytes) {
      await marcarFoto(foto.id, 'rechazada', 'La foto no quedó guardada en el celular. Tómela de nuevo.')
      await avance()
      continue
    }
    avisos.subiendo?.(foto.id)
    try {
      await inventariosService.subirFoto(
        id,
        {
          id: foto.id,
          destino: foto.destino,
          destino_id: foto.destino_id,
          sha256: foto.sha256,
          capturada_en: foto.capturada_en,
          lat: foto.lat,
          lng: foto.lng,
          precision: foto.precision,
          dispositivo_id: foto.dispositivo_id,
          lado_maximo: foto.lado_maximo,
        },
        new Blob([bytes], { type: 'image/jpeg' }),
        foto.miniatura ? new Blob([foto.miniatura], { type: 'image/jpeg' }) : null,
      )
      // Queda su miniatura (marcada enviada) para mostrarla mientras siga en captura.
      await marcarFoto(foto.id, 'enviada')
      subidas++
    } catch (e) {
      const desenlace = desenlaceFoto(e)
      if (desenlace.tipo === 'parar') {
        if (sinMostrar > 0) await avisos.refrescar()
        return conLaCopia(id, desenlace.fin, e)
      }
      if (desenlace.tipo === 'sin_destino') {
        if (!rechazadosConFotos.has(foto.destino_id)) {
          await borrarFotos([foto.id])
          avisos.fotoSinDestino?.()
        }
      } else await marcarFoto(foto.id, 'rechazada', desenlace.motivo)
    } finally {
      avisos.subiendo?.(null)
    }
    await avance()
  }

  // 3. La copia al día, una sola vez al final (con solo fotos y una copia reciente, se usa esa).
  try {
    const guardada = await leerInventario(id).catch(() => undefined)
    let copia: IInventarioDetalle
    const pedir = hayQuePedirCopia({
      forzar: Boolean(opciones.copia),
      cambiosEnviados: enviados.length,
      fotosSubidas: subidas,
      guardadaEn: guardada?.guardado_en ?? null,
      ahora: Date.now(),
    })
    if (pedir || !guardada) {
      copia = await inventariosService.obtener(id)
      await avisos.guardarCopia(copia)
      // Salvo los que se volvieron a cambiar mientras tanto (esos salen en el siguiente envío).
      if (enviados.length > 0) await borrarCambiosEnviados(enviados)
      await borrarFotos(fotosQueSobran(await fotosDe(id), copia))
    } else {
      copia = guardada.detalle
    }
    await avisos.refrescar()
    return { tipo: 'listo', detalle: copia, descartados, ...(rechazo ? { rechazo } : {}) }
  } catch (e) {
    // Lo que avanzó con las fotos se muestra igual.
    if (sinMostrar > 0) await avisos.refrescar().catch(() => undefined)
    return clasificar(e) ?? { tipo: 'error', mensaje: e instanceof Error ? e.message : 'No se pudo leer el inventario.' }
  }
}
