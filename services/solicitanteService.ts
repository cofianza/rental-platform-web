/**
 * Servicio de Solicitantes - HP-247
 * Llamadas a la API para solicitantes/applicants
 */

import { apiClient } from '@/lib/api'
import type {
  ISolicitante,
  ISolicitanteCreateData,
  ISolicitanteResponse,
  TipoDocumento,
} from '@/types/solicitante'

class SolicitanteService {
  /**
   * Busca un solicitante por tipo y numero de documento
   * Retorna null si no se encuentra
   */
  async searchByDocument(
    tipoDocumento: TipoDocumento,
    numeroDocumento: string,
    /** Cofianza: el inmueble del estudio. La API busca en la cartera de ese inmueble (su inmobiliaria o propietario). */
    inmuebleId?: string
  ): Promise<ISolicitante | null> {
    try {
      const cartera = inmuebleId ? `&inmueble_id=${encodeURIComponent(inmuebleId)}` : ''
      const response = (await apiClient.get(
        `/applicants/search?document_type=${tipoDocumento}&document_number=${encodeURIComponent(numeroDocumento)}${cartera}`
      )) as unknown as ISolicitanteResponse

      return response.data || null
    } catch (err) {
      // Si es 404, el solicitante no existe
      if (err instanceof Error && 'statusCode' in err && (err as { statusCode: number }).statusCode === 404) {
        return null
      }
      throw err
    }
  }

  /**
   * Lista solicitantes (backend scopea: inmobiliaria/propietario solo ven los
   * que registraron). Usado para el quick-pick de "ya registrados".
   */
  async list(params?: { limit?: number; search?: string; inmuebleId?: string }): Promise<ISolicitante[]> {
    const qs = new URLSearchParams()
    if (params?.limit) qs.set('limit', String(params.limit))
    if (params?.search) qs.set('search', params.search)
    // Cofianza: solo los de la cartera del inmueble del estudio (su inmobiliaria o propietario).
    if (params?.inmuebleId) qs.set('inmueble_id', params.inmuebleId)
    const response = await apiClient.get<ISolicitante[]>(`/applicants?${qs.toString()}`)
    return response.data ?? []
  }

  /**
   * Actualiza un solicitante existente (PATCH). El backend valida que
   * inmobiliaria/propietario solo editen los que registraron.
   */
  async updateSolicitante(id: string, data: Partial<ISolicitanteCreateData>): Promise<ISolicitante> {
    const response = (await apiClient.patch(
      `/applicants/${id}`,
      data
    )) as unknown as ISolicitanteResponse
    return response.data as ISolicitante
  }

  /**
   * Crea un nuevo solicitante
   */
  async createSolicitante(
    data: ISolicitanteCreateData,
    /** Cofianza: el inmueble del estudio. La API reutiliza o crea la ficha en la cartera de ese inmueble. */
    inmuebleId?: string
  ): Promise<ISolicitante> {
    const response = (await apiClient.post(
      '/applicants',
      inmuebleId ? { ...data, inmueble_id: inmuebleId } : data
    )) as unknown as ISolicitanteResponse

    return response.data
  }

  /**
   * Obtiene un solicitante por ID
   */
  async getSolicitanteById(id: string): Promise<ISolicitante> {
    const response = (await apiClient.get(
      `/applicants/${id}`
    )) as unknown as ISolicitanteResponse

    return response.data
  }
}

// Instancia singleton
export const solicitanteService = new SolicitanteService()
