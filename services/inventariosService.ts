/**
 * Inventarios del inmueble, su captura y su cierre (módulo de inventario v1.1, numerales 4, 5 y 6.1).
 */

import { apiClient, ApiClientError } from '@/lib/api'
import { ERROR_MESSAGES } from '@/lib/constants'
import type {
  ICambiosInventario,
  ICrearInventario,
  IFotoPorEnviar,
  IFotoSubida,
  IInventarioDetalle,
  IInventarioResumen,
  IResultadoCambios,
} from '@/types/inventario'

export const inventariosService = {
  async listar(inmuebleId: string): Promise<IInventarioResumen[]> {
    return (await apiClient.get<IInventarioResumen[]>(`/inventarios/inmueble/${inmuebleId}`)).data ?? []
  },

  async obtener(id: string): Promise<IInventarioDetalle> {
    return (await apiClient.get<IInventarioDetalle>(`/inventarios/${id}`)).data
  },

  async crear(datos: ICrearInventario): Promise<IInventarioDetalle> {
    return (await apiClient.post<IInventarioDetalle>('/inventarios', datos)).data
  },

  async enviarCambios(id: string, cambios: ICambiosInventario): Promise<IResultadoCambios> {
    return (await apiClient.post<IResultadoCambios>(`/inventarios/${id}/cambios`, cambios)).data
  },

  /** Una foto por petición: los campos y el archivo JPEG. El navegador lo dice la cabecera, no la página. */
  async subirFoto(id: string, foto: IFotoPorEnviar, archivo: Blob): Promise<IFotoSubida> {
    const form = new FormData()
    for (const [campo, valor] of Object.entries(foto)) if (valor !== undefined) form.append(campo, String(valor))
    form.append('foto', archivo, `${foto.id}.jpg`)
    const respuesta = await apiClient.raw(`/inventarios/${id}/fotos`, { method: 'POST', body: form })
    try {
      return ((await respuesta.json()) as { data: IFotoSubida }).data
    } catch {
      // La respuesta se cortó: se reintenta (la API reconoce la misma foto y no la duplica).
      throw new ApiClientError(ERROR_MESSAGES.NETWORK_ERROR, 0, 'NETWORK_ERROR')
    }
  },

  async descartar(id: string): Promise<void> {
    await apiClient.delete(`/inventarios/${id}`)
  },

  /** 6.1: desde aquí no se edita. Con algo pendiente o con cambios que llegaron mientras tanto, responde 409. */
  async cerrar(id: string): Promise<IInventarioDetalle> {
    return (await apiClient.post<IInventarioDetalle>(`/inventarios/${id}/cerrar`)).data
  },

  /** 6.1, caso 7: crea la versión nueva (en captura) que corrige esta, con su motivo. */
  async corregir(id: string, motivo: string): Promise<IInventarioDetalle> {
    return (await apiClient.post<IInventarioDetalle>(`/inventarios/${id}/version`, { motivo })).data
  },
}
