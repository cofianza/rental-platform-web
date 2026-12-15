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

export const inventarioFirmanteService = {
  async ver(token: string): Promise<IVistaFirmante> {
    return (await apiClient.get<IVistaFirmante>(base(token))).data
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
    return (await apiClient.post<IObservacionFirmante>(`${base(token)}/observaciones`, observacion)).data
  },

  /** Una foto por petición, con sus datos (5.3). La misma foto (mismo id) no se duplica al reintentar. */
  async subirFoto(token: string, observacionId: string, foto: IFotoObservacionPorEnviar, archivo: Blob): Promise<void> {
    const form = new FormData()
    for (const [campo, valor] of Object.entries(foto)) if (valor !== undefined) form.append(campo, String(valor))
    form.append('foto', archivo, `${foto.id}.jpg`)
    const respuesta = await apiClient.raw(`${base(token)}/observaciones/${observacionId}/fotos`, { method: 'POST', body: form })
    try {
      await respuesta.json()
    } catch {
      throw new ApiClientError(ERROR_MESSAGES.NETWORK_ERROR, 0, 'NETWORK_ERROR')
    }
  },
}
