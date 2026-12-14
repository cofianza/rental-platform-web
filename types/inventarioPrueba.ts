/**
 * Prueba sin conexión del módulo de inventario (documento técnico de inventario v1.1, numeral 2.3 y caso 16).
 */

/** Una foto guardada en el teléfono (IndexedDB) hasta que el servidor la verifica. */
export interface FotoPrueba {
  /** `${sesion_id}-${indice}` */
  id: string
  sesion_id: string
  indice: number
  /** Los bytes JPEG tal como se tomaron (ArrayBuffer: Safari guarda Blob en IndexedDB con fallas en versiones viejas). */
  bytes: ArrayBuffer
  /** Huella SHA-256 (hex) calculada al tomar la foto, sobre estos mismos bytes. */
  sha256: string
  /** Hora del teléfono al tomarla (ISO). */
  capturada_en: string
  lat?: number
  lng?: number
  /** Precisión de la ubicación, en metros. */
  precision?: number
  dispositivo_id: string
  navegador: string
  /** Si el teléfono estaba sin internet al tomarla (la prueba exige las 60 así). No se envía a la API. */
  tomada_sin_conexion: boolean
  estado: 'pendiente' | 'recibida' | 'rechazada'
  veredicto?: VeredictoFotoPrueba
  /** Por qué la rechazó el servidor. Con veredicto, la huella no coincidió; sin él, el servidor no la aceptó (400). */
  motivo?: string
}

/** Lo que responde la API por cada foto (no guarda nada). */
export interface VeredictoFotoPrueba {
  indice: number
  sha256_servidor: string
  coincide: boolean
  bytes: number
  datos_completos: boolean
  faltan: Array<'ubicacion' | 'precision'>
  reloj_desfasado: boolean
  recibida_en: string
}
