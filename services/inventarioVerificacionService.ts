/**
 * Verificación pública del PDF definitivo de un inventario (módulo de inventario v1.1, numeral 8.2): con el código que
 * trae el PDF, la API devuelve su huella SHA-256 y lo mínimo para reconocerlo. Sin sesión.
 */

import { apiClient } from '@/lib/api'
import type { IVerificacionInventario } from '@/types/inventario'

export const inventarioVerificacionService = {
  async verificar(codigo: string): Promise<IVerificacionInventario> {
    return (await apiClient.get<IVerificacionInventario>(`/public/inventario-verificacion/${encodeURIComponent(codigo)}`)).data
  },
}
