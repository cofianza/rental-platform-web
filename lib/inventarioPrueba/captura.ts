/**
 * Prueba sin conexión del inventario: la foto sale del cuadro de la cámara en vivo (5.2: nada de galería ni archivos),
 * reducida a FOTO_LADO_MAXIMO de lado mayor (5.6), y su huella SHA-256 se calcula al tomarla (5.3).
 */

/** FOTO_LADO_MAXIMO del documento técnico (numeral 12). */
export const FOTO_LADO_MAXIMO = 1600
/** Las fotos de la prueba de aceptación (2.3). */
export const FOTOS_DE_LA_PRUEBA = 60

const CALIDAD_JPEG = 0.85

/** Toma el cuadro actual del video como JPEG. */
export async function tomarCuadro(video: HTMLVideoElement): Promise<ArrayBuffer> {
  const ancho = video.videoWidth
  const alto = video.videoHeight
  if (!ancho || !alto) throw new Error('La cámara todavía no muestra imagen.')
  const escala = Math.min(1, FOTO_LADO_MAXIMO / Math.max(ancho, alto))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(ancho * escala)
  canvas.height = Math.round(alto * escala)
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('El navegador no pudo preparar la foto.')
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', CALIDAD_JPEG))
  if (!blob) throw new Error('El navegador no pudo preparar la foto.')
  return blob.arrayBuffer()
}

/** Huella SHA-256 en hexadecimal (la misma que recalcula la API). */
export async function huellaSha256(bytes: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
}
