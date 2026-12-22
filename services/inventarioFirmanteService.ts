/**
 * Enlace de quien firma el inventario (módulo de inventario v1.1, numeral 6.3): ver el inventario y, dentro del plazo,
 * agregar observaciones con fotos. El de la SALIDA (7.6) es de solo lectura. Sin sesión: el enlace (token) es la credencial.
 */

import { apiClient, ApiClientError } from '@/lib/api'
import { ERROR_MESSAGES } from '@/lib/constants'
import type {
  IFotoObservacionPorEnviar,
  IObservacionFirmante,
  IObservacionPorEnviar,
  IVistaFirmante,
} from '@/types/inventario'

const base = (token: string) => `/public/inventario/${encodeURIComponent(token)}`

/**
 * Con datos móviles débiles una petición puede quedarse colgada sin fallar (y el botón, en «Guardando…»): al vencer el
 * límite, el navegador la corta y se lanza este código, con un mensaje para reintentar. Reintentar no duplica nada: la
 * API reconoce la misma observación y la misma foto por su id.
 */
export const CODIGO_TIEMPO_AGOTADO = 'TIEMPO_AGOTADO'

const LIMITE_VER_MS = 60_000
const LIMITE_OBSERVACION_MS = 60_000
/** La foto: 30 s más 1 s por cada 20 KB, hasta 3 minutos. */
const limiteFotoMs = (bytes: number) => Math.min(180_000, 30_000 + Math.ceil(bytes / 20_480) * 1000)

function senalConLimite(ms: number): AbortSignal {
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') return AbortSignal.timeout(ms)
  // Navegadores sin AbortSignal.timeout (Safari anterior a la 16).
  const control = new AbortController()
  setTimeout(() => control.abort(), ms)
  return control.signal
}

/** Corre la petición con el límite; si lo que la cortó fue el límite, lanza CODIGO_TIEMPO_AGOTADO con `mensaje`. */
async function conLimite<T>(ms: number, mensaje: string, peticion: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const signal = senalConLimite(ms)
  try {
    return await peticion(signal)
  } catch (e) {
    if (signal.aborted) throw new ApiClientError(mensaje, 0, CODIGO_TIEMPO_AGOTADO)
    throw e
  }
}

const NO_SE_ENVIO = 'La conexión está muy lenta y no se alcanzó a enviar. Toque «Reintentar».'

export const inventarioFirmanteService = {
  async ver(token: string): Promise<IVistaFirmante> {
    return conLimite(
      LIMITE_VER_MS,
      'La conexión está muy lenta y el inventario no terminó de cargar. Toque «Reintentar».',
      async (signal) => (await apiClient.get<IVistaFirmante>(base(token), { signal })).data,
    )
  },

  /**
   * 8.1: enlace firmado (10 minutos) del PDF definitivo. 409 si todavía no está. La SALIDA (7.6), mientras su PDF
   * espera las firmas, entrega el documento que salió a firma (`definitivo: false`).
   */
  async documento(token: string): Promise<{ url: string; definitivo?: boolean }> {
    return (await apiClient.get<{ url: string; definitivo?: boolean }>(`${base(token)}/documento`)).data
  },

  /** Idempotente: la misma observación (mismo id y contenido) no se duplica al reintentar. */
  async observar(token: string, observacion: IObservacionPorEnviar): Promise<IObservacionFirmante> {
    return conLimite(
      LIMITE_OBSERVACION_MS,
      NO_SE_ENVIO,
      async (signal) => (await apiClient.post<IObservacionFirmante>(`${base(token)}/observaciones`, observacion, { signal })).data,
    )
  },

  /** Una foto por petición, con sus datos (5.3). La misma foto (mismo id) no se duplica al reintentar. */
  async subirFoto(token: string, observacionId: string, foto: IFotoObservacionPorEnviar, archivo: Blob): Promise<void> {
    const form = new FormData()
    for (const [campo, valor] of Object.entries(foto)) if (valor !== undefined) form.append(campo, String(valor))
    form.append('foto', archivo, `${foto.id}.jpg`)
    // El mismo límite cubre la subida y la lectura de la respuesta.
    await conLimite(limiteFotoMs(archivo.size), NO_SE_ENVIO, async (signal) => {
      const respuesta = await apiClient.raw(`${base(token)}/observaciones/${observacionId}/fotos`, { method: 'POST', body: form, signal })
      try {
        await respuesta.json()
      } catch {
        throw new ApiClientError(ERROR_MESSAGES.NETWORK_ERROR, 0, 'NETWORK_ERROR')
      }
    })
  },
}
