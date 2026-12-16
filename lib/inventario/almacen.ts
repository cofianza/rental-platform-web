/**
 * Lo que la captura del inventario guarda en el celular (IndexedDB) para trabajar sin conexión y sobrevivir a cerrar
 * el navegador (módulo de inventario v1.1, 2.2): la última copia del inventario que dio Cofianza, los cambios sin
 * enviar y las fotos sin enviar. Cada escritura se da por hecha cuando termina su transacción.
 */

import type {
  DestinoFoto,
  ICambioContador,
  ICambioElemento,
  ICambioLlave,
  IInventarioDetalle,
} from '@/types/inventario'

const DB = 'cofianza-inventarios'
const VERSION = 1
const INVENTARIOS = 'inventarios'
const CAMBIOS = 'cambios'
const FOTOS = 'fotos'
/** Los bytes de cada foto van aparte: listar las fotos no carga en memoria las imágenes completas. */
const ARCHIVOS = 'archivos'
const POR_INVENTARIO = 'inventario'

const CLAVE_DISPOSITIVO = 'cofianza-dispositivo'

export interface InventarioGuardado {
  id: string
  /** Quién lo abrió en este celular: la copia no se muestra a otra cuenta. */
  usuario_id: string | null
  detalle: IInventarioDetalle
  /** Si esa cuenta podía capturarlo: sin conexión no se sabe quién tiene la sesión abierta. */
  editable: boolean
  guardado_en: string
}

export type CambioGuardado = (
  | { clave: string; inventario_id: string; tipo: 'elemento'; datos: ICambioElemento }
  | { clave: string; inventario_id: string; tipo: 'contador'; datos: ICambioContador }
  | { clave: string; inventario_id: string; tipo: 'llave'; datos: ICambioLlave }
  | { clave: string; inventario_id: string; tipo: 'quitar_contador'; datos: { id: string } }
  | { clave: string; inventario_id: string; tipo: 'quitar_llave'; datos: { id: string } }
  | { clave: string; inventario_id: string; tipo: 'quitar_foto'; datos: { id: string } }
) & {
  /** Contadores y llaves creados en el celular: para mostrarlos en el orden en que se agregaron. */
  creado_en?: string
}

export type TipoCambio = CambioGuardado['tipo']

export type EstadoFotoLocal = 'pendiente' | 'rechazada' | 'enviada'

export interface FotoGuardada {
  id: string
  inventario_id: string
  destino: DestinoFoto
  destino_id: string
  sha256: string
  capturada_en: string
  lat: number
  lng: number
  precision: number
  dispositivo_id: string
  ancho: number
  alto: number
  /** FOTO_LADO_MAXIMO con que se redujo al tomarla: si después lo bajan, Cofianza la acepta igual. */
  lado_maximo?: number
  miniatura: ArrayBuffer
  estado: EstadoFotoLocal
  /** Por qué Cofianza no la recibió (rechazada). */
  motivo?: string
}

export const claveCambio = (inventarioId: string, tipo: TipoCambio, id: string) => `${inventarioId}|${tipo}|${id}`

function abrir(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(INVENTARIOS)) db.createObjectStore(INVENTARIOS, { keyPath: 'id' })
      if (!db.objectStoreNames.contains(CAMBIOS)) {
        db.createObjectStore(CAMBIOS, { keyPath: 'clave' }).createIndex(POR_INVENTARIO, 'inventario_id')
      }
      if (!db.objectStoreNames.contains(FOTOS)) {
        db.createObjectStore(FOTOS, { keyPath: 'id' }).createIndex(POR_INVENTARIO, 'inventario_id')
      }
      if (!db.objectStoreNames.contains(ARCHIVOS)) db.createObjectStore(ARCHIVOS, { keyPath: 'id' })
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

/**
 * Una transacción sobre `almacenes`. Se resuelve al terminar (con 'readwrite', lo escrito ya quedó en el celular)
 * con lo que devuelva `fn` cuando sus lecturas terminen.
 */
async function transaccion<T>(
  almacenes: string[],
  modo: IDBTransactionMode,
  fn: (tx: IDBTransaction) => Promise<T> | T,
): Promise<T> {
  const db = await abrir()
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(almacenes, modo)
      let resultado: T
      let fallo: unknown = null
      Promise.resolve(fn(tx)).then(
        (r) => (resultado = r),
        (e) => {
          fallo = e
          try {
            tx.abort()
          } catch {
            // Ya terminó.
          }
        },
      )
      tx.oncomplete = () => (fallo ? reject(fallo) : resolve(resultado))
      tx.onerror = () => reject(fallo ?? tx.error)
      tx.onabort = () => reject(fallo ?? tx.error)
    })
  } finally {
    db.close()
  }
}

function pedido<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

// ── Inventarios ──

export function guardarInventario(inv: InventarioGuardado): Promise<void> {
  return transaccion([INVENTARIOS], 'readwrite', (tx) => {
    tx.objectStore(INVENTARIOS).put(inv)
  })
}

export function leerInventario(id: string): Promise<InventarioGuardado | undefined> {
  return transaccion([INVENTARIOS], 'readonly', (tx) => pedido<InventarioGuardado | undefined>(tx.objectStore(INVENTARIOS).get(id)))
}

/** Borra todo lo de un inventario: su copia, sus cambios y sus fotos. */
export function borrarInventarioLocal(id: string): Promise<void> {
  return transaccion([INVENTARIOS, CAMBIOS, FOTOS, ARCHIVOS], 'readwrite', async (tx) => {
    tx.objectStore(INVENTARIOS).delete(id)
    const cambios = await pedido<CambioGuardado[]>(tx.objectStore(CAMBIOS).index(POR_INVENTARIO).getAll(id))
    for (const c of cambios) tx.objectStore(CAMBIOS).delete(c.clave)
    const fotos = await pedido<FotoGuardada[]>(tx.objectStore(FOTOS).index(POR_INVENTARIO).getAll(id))
    for (const f of fotos) {
      tx.objectStore(FOTOS).delete(f.id)
      tx.objectStore(ARCHIVOS).delete(f.id)
    }
  })
}

/** Las claves de un índice sin cargar los valores (las fotos traen su miniatura): la del índice y la primaria. */
function clavesDeIndice(
  indice: IDBIndex,
  direccion: IDBCursorDirection = 'next',
): Promise<Array<{ clave: string; primaria: IDBValidKey }>> {
  return new Promise((resolve, reject) => {
    const lista: Array<{ clave: string; primaria: IDBValidKey }> = []
    const req = indice.openKeyCursor(null, direccion)
    req.onsuccess = () => {
      const cursor = req.result
      if (!cursor) return resolve(lista)
      lista.push({ clave: String(cursor.key), primaria: cursor.primaryKey })
      cursor.continue()
    }
    req.onerror = () => reject(req.error)
  })
}

/**
 * Qué inventarios tienen algo sin enviar, solo con claves: cambios guardados o fotos con sus bytes (los de una foto se
 * borran al llegar a Cofianza; queda su miniatura). También devuelve las fotos de cada inventario.
 */
async function leerPendientes(tx: IDBTransaction): Promise<{
  pendientes: Set<string>
  fotos: Array<{ inventario: string; id: IDBValidKey }>
  /** Las fotos que todavía tienen sus bytes: las que no han llegado a Cofianza. */
  conBytes: Set<string>
}> {
  const conBytes = new Set((await pedido<IDBValidKey[]>(tx.objectStore(ARCHIVOS).getAllKeys())).map(String))
  const pendientes = new Set<string>()
  for (const { clave } of await clavesDeIndice(tx.objectStore(CAMBIOS).index(POR_INVENTARIO), 'nextunique')) pendientes.add(clave)
  const fotos = (await clavesDeIndice(tx.objectStore(FOTOS).index(POR_INVENTARIO))).map((f) => ({ inventario: f.clave, id: f.primaria }))
  for (const f of fotos) if (conBytes.has(String(f.id))) pendientes.add(f.inventario)
  return { pendientes, fotos, conBytes }
}

/**
 * Al cerrar sesión: borra las copias de los inventarios que no tienen nada por enviar. Las que tienen cambios o fotos
 * sin enviar se quedan (se envían cuando esa cuenta vuelva a entrar).
 */
export function borrarCopiasSinPendientes(): Promise<void> {
  if (typeof indexedDB === 'undefined') return Promise.resolve()
  return transaccion([INVENTARIOS, CAMBIOS, FOTOS, ARCHIVOS], 'readwrite', async (tx) => {
    const { pendientes, fotos } = await leerPendientes(tx)
    const inventarios = await pedido<IDBValidKey[]>(tx.objectStore(INVENTARIOS).getAllKeys())
    for (const id of inventarios) {
      if (!pendientes.has(String(id))) tx.objectStore(INVENTARIOS).delete(id)
    }
    for (const f of fotos) {
      if (pendientes.has(f.inventario)) continue
      tx.objectStore(FOTOS).delete(f.id)
      tx.objectStore(ARCHIVOS).delete(f.id)
    }
  })
}

/** Los inventarios que tienen algo sin enviar en este celular (cambios o fotos), con la cuenta dueña de cada copia. */
export function inventariosConPendientes(): Promise<Array<{ id: string; usuario_id: string | null }>> {
  if (typeof indexedDB === 'undefined') return Promise.resolve([])
  return transaccion([INVENTARIOS, CAMBIOS, FOTOS, ARCHIVOS], 'readonly', async (tx) => {
    const { pendientes } = await leerPendientes(tx)
    const lista: Array<{ id: string; usuario_id: string | null }> = []
    // Solo se leen las copias de los que tienen algo pendiente (casi siempre ninguno o uno).
    for (const id of pendientes) {
      const inv = await pedido<InventarioGuardado | undefined>(tx.objectStore(INVENTARIOS).get(id))
      if (inv) lista.push({ id, usuario_id: inv.usuario_id })
    }
    return lista
  })
}

/**
 * De las fotos guardadas, las de los inventarios `cerrados` (todas se borran) y cuántas de ellas no habían llegado a
 * Cofianza (las que tienen sus bytes; de las demás solo queda la miniatura).
 */
export function fotosDeCerrados<K>(
  fotos: Array<{ inventario: string; id: K }>,
  cerrados: ReadonlySet<string>,
  conBytes: ReadonlySet<string>,
): { ids: K[]; sinEnviar: number } {
  const ids = fotos.filter((f) => cerrados.has(f.inventario)).map((f) => f.id)
  return { ids, sinEnviar: ids.filter((id) => conBytes.has(String(id))).length }
}

/**
 * Para liberar espacio: borra lo que quedó sin enviar de los inventarios que, según su última copia de Cofianza, ya
 * se cerraron o se reemplazaron (nunca va a poder llegar). La copia se queda; `excepto` (el que está abierto) no se toca.
 * Devuelve cuántas fotos que no alcanzaron a enviarse se borraron.
 */
export function borrarPendientesDeCerrados(excepto: string): Promise<number> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(0)
  return transaccion([INVENTARIOS, CAMBIOS, FOTOS, ARCHIVOS], 'readwrite', async (tx) => {
    const { pendientes, fotos, conBytes } = await leerPendientes(tx)
    const cerrados = new Set<string>()
    for (const id of pendientes) {
      if (id === excepto) continue
      const inv = await pedido<InventarioGuardado | undefined>(tx.objectStore(INVENTARIOS).get(id))
      if (inv && inv.detalle.estado !== 'borrador') cerrados.add(id)
    }
    if (cerrados.size === 0) return 0
    for (const c of await clavesDeIndice(tx.objectStore(CAMBIOS).index(POR_INVENTARIO))) {
      if (cerrados.has(c.clave)) tx.objectStore(CAMBIOS).delete(c.primaria)
    }
    const { ids, sinEnviar } = fotosDeCerrados(fotos, cerrados, conBytes)
    for (const fid of ids) {
      tx.objectStore(FOTOS).delete(fid)
      tx.objectStore(ARCHIVOS).delete(fid)
    }
    return sinEnviar
  })
}

/** Los inventarios que tienen copia en este celular (para no guardar páginas sin señal de los que ya no). */
export function idsInventariosGuardados(): Promise<string[]> {
  if (typeof indexedDB === 'undefined') return Promise.resolve([])
  return transaccion([INVENTARIOS], 'readonly', async (tx) =>
    (await pedido<IDBValidKey[]>(tx.objectStore(INVENTARIOS).getAllKeys())).map(String),
  )
}

// ── Cambios sin enviar ──

export function cambiosDe(inventarioId: string): Promise<CambioGuardado[]> {
  return transaccion([CAMBIOS], 'readonly', (tx) =>
    pedido<CambioGuardado[]>(tx.objectStore(CAMBIOS).index(POR_INVENTARIO).getAll(inventarioId)),
  )
}

/** Guarda el último cambio de un elemento, contador o llave (reemplaza el anterior sin enviar). */
export function ponerCambio(c: CambioGuardado): Promise<void> {
  return transaccion([CAMBIOS], 'readwrite', (tx) => {
    tx.objectStore(CAMBIOS).put(c)
  })
}

/**
 * Quita un contador o un juego de llaves: deja de enviarse su cambio, se borran sus fotos sin enviar y, si Cofianza ya
 * lo tiene, se pide quitarlo (con sus fotos).
 */
export function quitarHijo(
  inventarioId: string,
  tipo: 'contador' | 'llave',
  id: string,
  enServidor: boolean,
): Promise<void> {
  return transaccion([CAMBIOS, FOTOS, ARCHIVOS], 'readwrite', async (tx) => {
    const cambios = tx.objectStore(CAMBIOS)
    cambios.delete(claveCambio(inventarioId, tipo, id))
    if (enServidor) {
      const quitar = tipo === 'contador' ? 'quitar_contador' : 'quitar_llave'
      cambios.put({ clave: claveCambio(inventarioId, quitar, id), inventario_id: inventarioId, tipo: quitar, datos: { id } })
    }
    const fotos = await pedido<FotoGuardada[]>(tx.objectStore(FOTOS).index(POR_INVENTARIO).getAll(inventarioId))
    for (const f of fotos.filter((f) => f.destino_id === id)) {
      tx.objectStore(FOTOS).delete(f.id)
      tx.objectStore(ARCHIVOS).delete(f.id)
    }
  })
}

/** Quita una foto: la del celular se borra; la que Cofianza ya tiene se pide quitar. */
export function quitarFoto(inventarioId: string, fotoId: string, enServidor: boolean): Promise<void> {
  return transaccion([CAMBIOS, FOTOS, ARCHIVOS], 'readwrite', (tx) => {
    tx.objectStore(FOTOS).delete(fotoId)
    tx.objectStore(ARCHIVOS).delete(fotoId)
    if (enServidor) {
      tx.objectStore(CAMBIOS).put({
        clave: claveCambio(inventarioId, 'quitar_foto', fotoId),
        inventario_id: inventarioId,
        tipo: 'quitar_foto',
        datos: { id: fotoId },
      })
    }
  })
}

const editadoEn = (c: CambioGuardado) => ('editado_en' in c.datos ? c.datos.editado_en : null)

/**
 * Después de enviarlos: borra los cambios enviados, salvo los que se volvieron a editar mientras tanto (esos salen en
 * el siguiente envío).
 */
export function borrarCambiosEnviados(enviados: CambioGuardado[]): Promise<void> {
  return transaccion([CAMBIOS], 'readwrite', async (tx) => {
    const almacen = tx.objectStore(CAMBIOS)
    for (const c of enviados) {
      const actual = await pedido<CambioGuardado | undefined>(almacen.get(c.clave))
      if (actual && editadoEn(actual) === editadoEn(c)) almacen.delete(c.clave)
    }
  })
}

// ── Fotos sin enviar ──

/** Guarda la foto recién tomada: sus datos, su miniatura y sus bytes, en una sola transacción. */
export function guardarFotoNueva(foto: FotoGuardada, bytes: ArrayBuffer): Promise<void> {
  return transaccion([FOTOS, ARCHIVOS], 'readwrite', (tx) => {
    tx.objectStore(FOTOS).put(foto)
    tx.objectStore(ARCHIVOS).put({ id: foto.id, bytes })
  })
}

export function fotosDe(inventarioId: string): Promise<FotoGuardada[]> {
  return transaccion([FOTOS], 'readonly', (tx) =>
    pedido<FotoGuardada[]>(tx.objectStore(FOTOS).index(POR_INVENTARIO).getAll(inventarioId)),
  )
}

export async function bytesDeFoto(id: string): Promise<ArrayBuffer | null> {
  const fila = await transaccion([ARCHIVOS], 'readonly', (tx) =>
    pedido<{ id: string; bytes: ArrayBuffer } | undefined>(tx.objectStore(ARCHIVOS).get(id)),
  )
  return fila?.bytes ?? null
}

/**
 * Cambia el estado de una foto. 'enviada' borra sus bytes: queda la miniatura, que la pantalla sigue usando mientras el
 * inventario esté en captura (así no descarga la de Cofianza).
 */
export function marcarFoto(id: string, estado: EstadoFotoLocal, motivo?: string): Promise<void> {
  return transaccion([FOTOS, ARCHIVOS], 'readwrite', async (tx) => {
    const foto = await pedido<FotoGuardada | undefined>(tx.objectStore(FOTOS).get(id))
    if (!foto) return
    tx.objectStore(FOTOS).put({ ...foto, estado, motivo })
    if (estado === 'enviada') tx.objectStore(ARCHIVOS).delete(id)
  })
}

export function borrarFotos(ids: string[]): Promise<void> {
  if (ids.length === 0) return Promise.resolve()
  return transaccion([FOTOS, ARCHIVOS], 'readwrite', (tx) => {
    for (const id of ids) {
      tx.objectStore(FOTOS).delete(id)
      tx.objectStore(ARCHIVOS).delete(id)
    }
  })
}

/** Identificación del dispositivo (5.3): un número al azar que se queda en este celular. */
export function dispositivoId(): string {
  let id = localStorage.getItem(CLAVE_DISPOSITIVO)
  if (!id) {
    id = crypto.randomUUID()
    localStorage.setItem(CLAVE_DISPOSITIVO, id)
  }
  return id
}
