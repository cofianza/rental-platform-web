/**
 * Inventario base del inmueble (módulo de inventario v1.1, numeral 3). Cada escritura devuelve el inventario completo.
 */

import { apiClient } from '@/lib/api'
import type { ICrearInventarioBase, IInventarioBase, TipoEspacio } from '@/types/inventarioBase'

const base = (inmuebleId: string) => `/inventario-base/${inmuebleId}`

export const inventarioBaseService = {
  async obtener(inmuebleId: string): Promise<IInventarioBase | null> {
    const r = await apiClient.get<IInventarioBase | null>(base(inmuebleId))
    return r.data ?? null
  },

  async crear(inmuebleId: string, datos: ICrearInventarioBase): Promise<IInventarioBase> {
    return (await apiClient.post<IInventarioBase>(base(inmuebleId), datos)).data
  },

  async borrar(inmuebleId: string): Promise<void> {
    await apiClient.delete(base(inmuebleId))
  },

  async agregarEspacio(inmuebleId: string, tipo: TipoEspacio, nombre?: string): Promise<IInventarioBase> {
    const body = nombre?.trim() ? { tipo, nombre: nombre.trim() } : { tipo }
    return (await apiClient.post<IInventarioBase>(`${base(inmuebleId)}/espacios`, body)).data
  },

  async renombrarEspacio(inmuebleId: string, espacioId: string, nombre: string): Promise<IInventarioBase> {
    return (await apiClient.patch<IInventarioBase>(`${base(inmuebleId)}/espacios/${espacioId}`, { nombre: nombre.trim() })).data
  },

  async quitarEspacio(inmuebleId: string, espacioId: string): Promise<IInventarioBase> {
    return (await apiClient.delete<IInventarioBase>(`${base(inmuebleId)}/espacios/${espacioId}`)).data
  },

  async agregarElemento(inmuebleId: string, espacioId: string, nombre: string): Promise<IInventarioBase> {
    return (
      await apiClient.post<IInventarioBase>(`${base(inmuebleId)}/espacios/${espacioId}/elementos`, { nombre: nombre.trim() })
    ).data
  },

  async renombrarElemento(inmuebleId: string, elementoId: string, nombre: string): Promise<IInventarioBase> {
    return (await apiClient.patch<IInventarioBase>(`${base(inmuebleId)}/elementos/${elementoId}`, { nombre: nombre.trim() })).data
  },

  async quitarElemento(inmuebleId: string, elementoId: string): Promise<IInventarioBase> {
    return (await apiClient.delete<IInventarioBase>(`${base(inmuebleId)}/elementos/${elementoId}`)).data
  },
}
