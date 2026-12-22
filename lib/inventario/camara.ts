/**
 * Cámara y ubicación de la captura del inventario (módulo de inventario v1.1, 5.2 a 5.4 y 5.6): la foto sale del
 * cuadro de la cámara en vivo (nada de galería ni archivos), reducida a FOTO_LADO_MAXIMO de lado mayor, y su huella
 * SHA-256 se calcula al tomarla, antes de guardarla en el celular.
 */

import type { IUbicacion } from '@/types/inventario'

const CALIDAD_JPEG = 0.85
/** Lado mayor de la miniatura que se guarda para mostrar la foto sin conexión. */
const LADO_MINIATURA = 320

export interface CuadroTomado {
  bytes: ArrayBuffer
  ancho: number
  alto: number
  /** El FOTO_LADO_MAXIMO con que se redujo. */
  lado_maximo: number
}

/** Error propio con un texto para la persona (los del navegador vienen en inglés y no se muestran). */
export class ErrorCaptura extends Error {}

function lienzo(ancho: number, alto: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas')
  canvas.width = ancho
  canvas.height = alto
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    canvas.width = 0
    canvas.height = 0
    throw new ErrorCaptura('El navegador no pudo preparar la foto. Vuelva a tomarla.')
  }
  return { canvas, ctx }
}

/**
 * El JPEG del lienzo. Después el lienzo se deja en 0 × 0: Safari (iPhone) guarda la memoria de cada lienzo hasta que
 * lo recoge y, foto tras foto, se queda sin ella («Total canvas memory use exceeds the maximum limit»).
 */
async function aJpeg(canvas: HTMLCanvasElement, calidad: number): Promise<ArrayBuffer> {
  try {
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', calidad))
    if (!blob) throw new ErrorCaptura('El navegador no pudo preparar la foto. Vuelva a tomarla.')
    return await blob.arrayBuffer()
  } finally {
    canvas.width = 0
    canvas.height = 0
  }
}

/** Toma el cuadro actual del video como JPEG, con el lado mayor en `ladoMaximo` como mucho. */
export async function tomarCuadro(video: HTMLVideoElement, ladoMaximo: number): Promise<CuadroTomado> {
  const anchoVideo = video.videoWidth
  const altoVideo = video.videoHeight
  if (!anchoVideo || !altoVideo) throw new ErrorCaptura('La cámara todavía no muestra imagen.')
  const escala = Math.min(1, ladoMaximo / Math.max(anchoVideo, altoVideo))
  const ancho = Math.round(anchoVideo * escala)
  const alto = Math.round(altoVideo * escala)
  const { canvas, ctx } = lienzo(ancho, alto)
  ctx.drawImage(video, 0, 0, ancho, alto)
  return { bytes: await aJpeg(canvas, CALIDAD_JPEG), ancho, alto, lado_maximo: ladoMaximo }
}

/** Miniatura de la foto (lado mayor de 320 px): se ve en el celular y se envía con la foto para no descargar esta entera. */
export async function miniatura(video: HTMLVideoElement): Promise<ArrayBuffer> {
  if (!video.videoWidth || !video.videoHeight) throw new ErrorCaptura('La cámara todavía no muestra imagen.')
  const escala = Math.min(1, LADO_MINIATURA / Math.max(video.videoWidth, video.videoHeight))
  const { canvas, ctx } = lienzo(Math.round(video.videoWidth * escala), Math.round(video.videoHeight * escala))
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
  return aJpeg(canvas, 0.7)
}

/** Huella SHA-256 en hexadecimal (la misma que recalcula la API). */
export async function huellaSha256(bytes: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
}

/** Pide a la cámara trasera una imagen del tamaño que se va a guardar (`ladoMaximo`), si el celular la da. */
export async function encenderCamara(ladoMaximo: number): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) throw new DOMException('Sin cámara', 'NotSupportedError')
  return navigator.mediaDevices.getUserMedia({
    video: { facingMode: { ideal: 'environment' }, width: { ideal: ladoMaximo }, height: { ideal: Math.round((ladoMaximo * 3) / 4) } },
    audio: false,
  })
}

export function mensajeCamara(e: unknown): string {
  const nombre = e instanceof DOMException ? e.name : ''
  if (nombre === 'NotAllowedError') return 'Sin permiso para usar la cámara. Actívelo en los ajustes del navegador y vuelva a intentarlo.'
  if (nombre === 'NotFoundError' || nombre === 'OverconstrainedError') return 'Este celular no tiene una cámara disponible.'
  if (nombre === 'NotReadableError') return 'Otra aplicación está usando la cámara. Ciérrela y vuelva a intentarlo.'
  if (nombre === 'NotSupportedError') return 'Este navegador no permite usar la cámara en vivo. Abra la página en Safari (iPhone) o Chrome (Android).'
  return 'No se pudo encender la cámara. Vuelva a intentarlo.'
}

export function mensajeGuardado(e: unknown): string {
  if (e instanceof DOMException && e.name === 'QuotaExceededError') {
    return 'El celular no tiene espacio para guardar más fotos. Libere espacio o conéctese para enviar las que ya tomó.'
  }
  if (e instanceof ErrorCaptura) return e.message
  return 'No se pudo guardar en el celular. Vuelva a intentarlo; si sigue pasando, cierre y abra de nuevo el navegador.'
}

export const SIN_PERMISO_UBICACION =
  'Sin permiso de ubicación no se pueden tomar fotos: cada una lleva la hora y la ubicación. Actívelo en los ajustes del navegador y vuelva a intentarlo.'
/** En la cámara: el permiso se vuelve a pedir al abrirla de nuevo. */
export const SIN_PERMISO_UBICACION_CAMARA =
  'Sin permiso de ubicación no se pueden tomar fotos: cada una lleva la hora y la ubicación. Actívelo en los ajustes, toque «Listo» y vuelva a abrir la cámara.'
export const SIN_UBICACION = 'Todavía no hay ubicación. Espere unos segundos al aire libre o cerca de una ventana y vuelva a intentarlo.'
/** El celular no da la posición (casi siempre, la ubicación del celular está apagada). */
export const SIN_POSICION = 'No se pudo obtener la ubicación. Revise que la ubicación del celular esté encendida.'

/** Una posición, o por qué no la hay. Sin permiso no se empieza ni se toma ninguna foto (5.4, caso 2). */
export async function ubicacionActual(): Promise<IUbicacion> {
  if (!('geolocation' in navigator)) throw new Error('Este navegador no da la ubicación del celular.')
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, precision: p.coords.accuracy }),
      (err) =>
        reject(
          new Error(
            err.code === err.PERMISSION_DENIED ? SIN_PERMISO_UBICACION : err.code === err.POSITION_UNAVAILABLE ? SIN_POSICION : SIN_UBICACION,
          ),
        ),
      { enableHighAccuracy: true, maximumAge: 30_000, timeout: 30_000 },
    )
  })
}

/** No se pudo iniciar el inventario por la ubicación: se dice junto al botón, no en un aviso que desaparece. */
export class ErrorUbicacionAlIniciar extends Error {}

/** Al iniciar todavía no hay fotos: dice que no se inició y cómo seguir (`mensaje`: el de `ubicacionActual`). */
export function textoUbicacionAlIniciar(mensaje: string): string {
  switch (mensaje) {
    case SIN_PERMISO_UBICACION:
      return 'No se pudo iniciar el inventario: falta el permiso de ubicación. Actívelo en los ajustes del navegador para esta página y toque «Empezar» otra vez. Si sigue igual, recargue la página.'
    case SIN_POSICION:
      return 'No se pudo iniciar el inventario: el celular no dio su ubicación. Revise que la ubicación del celular esté encendida y toque «Empezar» otra vez.'
    case SIN_UBICACION:
      return 'No se pudo iniciar el inventario: la ubicación tardó demasiado. Acérquese a una ventana o salga al aire libre y toque «Empezar» otra vez.'
    default:
      return 'No se pudo iniciar el inventario: este navegador no da la ubicación. Abra la página en Safari (iPhone) o Chrome (Android).'
  }
}

/**
 * Sigue la ubicación mientras la cámara está encendida: cada foto se guarda con la última posición (5.3).
 * `alNegar` avisa que no hay permiso; `alFallar`, con el texto para la persona, que no hay posición: el celular no la da
 * (casi siempre, la ubicación apagada) o todavía no llega (señal débil bajo techo). Si después llega una, `alMoverse` la
 * trae.
 */
export function vigilarUbicacion(
  alMoverse: (u: IUbicacion) => void,
  alNegar: () => void,
  alFallar: (mensaje: string) => void,
): () => void {
  if (!('geolocation' in navigator)) {
    alNegar()
    return () => {}
  }
  const id = navigator.geolocation.watchPosition(
    (p) => alMoverse({ lat: p.coords.latitude, lng: p.coords.longitude, precision: p.coords.accuracy }),
    (err) => {
      if (err.code === err.PERMISSION_DENIED) alNegar()
      else alFallar(err.code === err.POSITION_UNAVAILABLE ? SIN_POSICION : SIN_UBICACION)
    },
    { enableHighAccuracy: true, maximumAge: 30_000, timeout: 30_000 },
  )
  return () => navigator.geolocation.clearWatch(id)
}
