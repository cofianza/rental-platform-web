/**
 * Prueba sin conexión del inventario: las fotos se guardan en el teléfono (IndexedDB) y sobreviven a cerrar el
 * navegador. Es justo lo que se prueba (documento técnico v1.1, 2.2 y 2.3).
 */

import type { FotoPrueba } from '@/types/inventarioPrueba'

const DB = 'cofianza-inventario-prueba'
const VERSION = 1
const FOTOS = 'fotos'

const CLAVE_SESION = 'inv-prueba-sesion'
const CLAVE_DISPOSITIVO = 'inv-prueba-dispositivo'
const CLAVE_REABIERTA = 'inv-prueba-reabierta'

function abrir(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(FOTOS)) {
        const store = db.createObjectStore(FOTOS, { keyPath: 'id' })
        store.createIndex('sesion', 'sesion_id')
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function conStore<T>(modo: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const db = await abrir()
  try {
    return await new Promise<T | undefined>((resolve, reject) => {
      const tx = db.transaction(FOTOS, modo)
      const req = fn(tx.objectStore(FOTOS))
      let resultado: T | undefined
      if (req) req.onsuccess = () => (resultado = req.result)
      // Se resuelve al terminar la transacción: con 'readwrite', la foto ya quedó escrita en el teléfono.
      tx.oncomplete = () => resolve(resultado)
      tx.onerror = () => reject(tx.error)
      tx.onabort = () => reject(tx.error)
    })
  } finally {
    db.close()
  }
}

export async function guardarFoto(foto: FotoPrueba): Promise<void> {
  await conStore('readwrite', (s) => s.put(foto))
}

export async function fotosDeSesion(sesionId: string): Promise<FotoPrueba[]> {
  const fotos = (await conStore<FotoPrueba[]>('readonly', (s) => s.index('sesion').getAll(sesionId))) ?? []
  return fotos.sort((a, b) => a.indice - b.indice)
}

export async function borrarSesion(sesionId: string): Promise<void> {
  const fotos = await fotosDeSesion(sesionId)
  if (fotos.length === 0) return
  const db = await abrir()
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(FOTOS, 'readwrite')
      const store = tx.objectStore(FOTOS)
      for (const f of fotos) store.delete(f.id)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
      tx.onabort = () => reject(tx.error)
    })
  } finally {
    db.close()
  }
}

/** La prueba en curso: se crea una si no hay. Vive en localStorage, como las fotos, en el teléfono. */
export function sesionActual(): string {
  let id = localStorage.getItem(CLAVE_SESION)
  if (!id) {
    id = crypto.randomUUID()
    localStorage.setItem(CLAVE_SESION, id)
  }
  return id
}

export function nuevaSesion(): string {
  const id = crypto.randomUUID()
  localStorage.setItem(CLAVE_SESION, id)
  return id
}

/**
 * La página se abrió de nuevo con fotos de esta prueba todavía sin subir (paso de cerrar y volver a abrir el
 * navegador, 2.3). Se recuerda por prueba.
 */
export function marcarReabierta(sesionId: string): void {
  localStorage.setItem(CLAVE_REABIERTA, sesionId)
}

export function fueReabierta(sesionId: string): boolean {
  return localStorage.getItem(CLAVE_REABIERTA) === sesionId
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
