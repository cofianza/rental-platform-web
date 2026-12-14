/**
 * Lo que la captura del inventario guarda en el teléfono (IndexedDB) para trabajar sin conexión y sobrevivir a cerrar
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
  /** Quién lo abrió en este teléfono: la copia no se muestra a otra cuenta. */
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
  /** Contadores y llaves creados en el teléfono: para mostrarlos en el orden en que se agregaron. */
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
 * Una transacción sobre `almacenes`. Se resuelve al terminar (con 'readwrite', lo escrito ya quedó en el teléfono)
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

/**
 * Al cerrar sesión: borra las copias de los inventarios que no tienen nada por enviar. Las que tienen cambios o fotos
 * sin enviar se quedan (se envían cuando esa cuenta vuelva a entrar).
 */
export function borrarCopiasSinPendientes(): Promise<void> {
  if (typeof indexedDB === 'undefined') return Promise.resolve()
  return transaccion([INVENTARIOS, CAMBIOS, FOTOS, ARCHIVOS], 'readwrite', async (tx) => {
    const inventarios = await pedido<IDBValidKey[]>(tx.objectStore(INVENTARIOS).getAllKeys())
    const cambios = await pedido<CambioGuardado[]>(tx.objectStore(CAMBIOS).getAll())
    const fotos = await pedido<FotoGuardada[]>(tx.objectStore(FOTOS).getAll())
    const conPendientes = new Set([
      ...cambios.map((c) => c.inventario_id),
      ...fotos.filter((f) => f.estado !== 'enviada').map((f) => f.inventario_id),
    ])
    for (const id of inventarios) {
      if (!conPendientes.has(String(id))) tx.objectStore(INVENTARIOS).delete(id)
    }
    for (const f of fotos) {
      if (conPendientes.has(f.inventario_id)) continue
      tx.objectStore(FOTOS).delete(f.id)
      tx.objectStore(ARCHIVOS).delete(f.id)
    }
  })
}

/** Los inventarios que tienen algo sin enviar en este celular (cambios o fotos), con la cuenta dueña de cada copia. */
export function inventariosConPendientes(): Promise<Array<{ id: string; usuario_id: string | null }>> {
  if (typeof indexedDB === 'undefined') return Promise.resolve([])
  return transaccion([INVENTARIOS, CAMBIOS, FOTOS], 'readonly', async (tx) => {
    const inventarios = await pedido<InventarioGuardado[]>(tx.objectStore(INVENTARIOS).getAll())
    const cambios = await pedido<CambioGuardado[]>(tx.objectStore(CAMBIOS).getAll())
    const fotos = await pedido<FotoGuardada[]>(tx.objectStore(FOTOS).getAll())
    const conPendientes = new Set([
      ...cambios.map((c) => c.inventario_id),
      ...fotos.filter((f) => f.estado !== 'enviada').map((f) => f.inventario_id),
    ])
    return inventarios.filter((i) => conPendientes.has(i.id)).map((i) => ({ id: i.id, usuario_id: i.usuario_id }))
  })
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

/** Quita una foto: la del teléfono se borra; la que Cofianza ya tiene se pide quitar. */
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

/** Cambia el estado de una foto. 'enviada' borra sus bytes: queda la miniatura hasta que llegue la copia de Cofianza. */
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

/** Identificación del dispositivo (5.3): un número al azar que se queda en este teléfono. */
export function dispositivoId(): string {
  let id = localStorage.getItem(CLAVE_DISPOSITIVO)
  if (!id) {
    id = crypto.randomUUID()
    localStorage.setItem(CLAVE_DISPOSITIVO, id)
  }
  return id
}
