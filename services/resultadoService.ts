/**
 * La pantalla de resultado del estudio (Adenda 7 §5) y lo que se hace desde
 * ella sin otro flujo: la tarifa mensual alta (§3.2) y la constancia en PDF de
 * una autorización (§5.4). Solo transporta: textos, cifras y reglas son de la API.
 */

import { apiClient } from '@/lib/api'
import type { FiltroLista, IRespuestaListaResultado } from '@/types/listaResultado'
import type { IRespuestaResultado } from '@/types/resultado'

/** Lo que la web lee al elegir o deshacer la tarifa alta. */
export interface ICambioTarifaAlta {
  crc_error?: string | null
}

export const resultadoService = {
  async obtener(expedienteId: string): Promise<IRespuestaResultado> {
    return (await apiClient.get<IRespuestaResultado>(`/expedientes/${expedienteId}/resultado`)).data
  },

  /** La lista de estudios de quien los gestiona (§7). `{vigente: false}`: la lista de siempre. */
  async lista(q: { filtro: FiltroLista; search?: string; page: number; limit: number }): Promise<IRespuestaListaResultado> {
    const params = new URLSearchParams({ filtro: q.filtro, page: String(q.page), limit: String(q.limit) })
    if (q.search?.trim()) params.set('search', q.search.trim())
    return (await apiClient.get<IRespuestaListaResultado>(`/expedientes/lista-resultado?${params}`)).data
  },

  /** La constancia de una autorización firmada, armada al pedirla. */
  async autorizacionPdf(expedienteId: string, autorizacionId: string): Promise<Blob> {
    const response = await apiClient.raw(`/expedientes/${expedienteId}/autorizaciones/${autorizacionId}/pdf`, { cache: 'no-store' })
    return response.blob()
  },

  /**
   * Elegir la tarifa alta con las cifras que la persona vio (la API responde 409 si cambiaron). `crc_error`: la tarifa
   * quedó, pero el certificado no se rehízo (el contrato lo pedirá al día).
   */
  async elegirTarifaAlta(estudioId: string, cifras: { canon_cop: number; tarifa_mensual_pct: number }): Promise<ICambioTarifaAlta> {
    return (await apiClient.post<ICambioTarifaAlta>(`/estudios/${estudioId}/tarifa-alta`, { acepta_arrendatario: true, ...cifras })).data ?? {}
  },

  async deshacerTarifaAlta(estudioId: string): Promise<ICambioTarifaAlta> {
    return (await apiClient.delete<ICambioTarifaAlta>(`/estudios/${estudioId}/tarifa-alta`)).data ?? {}
  },
}
