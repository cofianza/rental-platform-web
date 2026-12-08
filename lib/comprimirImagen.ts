/**
 * Fotos de inmuebles más livianas antes de subirlas (revisión de optimización 7-dic, F7).
 *
 * Una foto de celular pesa 3-5 MB y se guardaba tal cual: la vitrina la descargaba entera y el
 * almacenamiento crecía rápido. Aquí se reduce en el navegador a LADO_MAXIMO px por el lado largo y
 * se guarda como JPEG con CALIDAD. Nunca empeora nada: si el navegador no puede (sin canvas, formato
 * raro, error) o el resultado no pesa menos, se sube la original.
 */

export const LADO_MAXIMO = 2560
export const CALIDAD = 0.85
/** Por debajo de esto (y dentro del lado máximo) no vale la pena tocarla. */
export const PESO_SIN_TOCAR = 600 * 1024

const TIPOS = ['image/jpeg', 'image/png', 'image/webp']

/** Medidas de salida: el lado largo a `maximo` como mucho, sin agrandar. Pura (se prueba aparte). */
export function medidasReducidas(ancho: number, alto: number, maximo = LADO_MAXIMO): { ancho: number; alto: number } {
  const largo = Math.max(ancho, alto)
  if (largo <= maximo || largo <= 0) return { ancho, alto }
  const f = maximo / largo
  return { ancho: Math.max(1, Math.round(ancho * f)), alto: Math.max(1, Math.round(alto * f)) }
}

/** ¿Hay que intentar reducirla? Pura. */
export function convieneReducir(tipo: string, peso: number, ancho: number, alto: number): boolean {
  if (!TIPOS.includes(tipo)) return false
  return peso > PESO_SIN_TOCAR || Math.max(ancho, alto) > LADO_MAXIMO
}

/** El nombre con la extensión .jpg (el tipo cambia). Pura. */
export function nombreJpg(nombre: string): string {
  const base = nombre.replace(/\.[^./\\]+$/, '')
  return `${base || 'foto'}.jpg`
}

export async function comprimirImagen(archivo: File): Promise<File> {
  if (typeof window === 'undefined' || typeof createImageBitmap !== 'function' || !TIPOS.includes(archivo.type)) {
    return archivo
  }
  let bitmap: ImageBitmap | null = null
  try {
    // from-image: respeta la orientación EXIF (una foto vertical del celular no sale acostada).
    bitmap = await createImageBitmap(archivo, { imageOrientation: 'from-image' })
    if (!convieneReducir(archivo.type, archivo.size, bitmap.width, bitmap.height)) return archivo
    const { ancho, alto } = medidasReducidas(bitmap.width, bitmap.height)
    const canvas = document.createElement('canvas')
    canvas.width = ancho
    canvas.height = alto
    const ctx = canvas.getContext('2d')
    if (!ctx) return archivo
    // JPEG no tiene transparencia: el fondo de un PNG transparente queda blanco, no negro.
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, ancho, alto)
    ctx.drawImage(bitmap, 0, 0, ancho, alto)
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', CALIDAD))
    if (!blob || blob.size >= archivo.size) return archivo
    return new File([blob], nombreJpg(archivo.name), { type: 'image/jpeg', lastModified: archivo.lastModified })
  } catch {
    return archivo
  } finally {
    bitmap?.close()
  }
}
