/**
 * Servicio de Solicitudes de Firma - HP-341
 */

import { apiClient } from '@/lib/api'
import type {
  ISolicitudFirma,
  IContratoFirmante,
  ICrearSolicitudFirmaInput,
  IVerificacionIdentidad,
  IVerificacionIdentidadPublica,
} from '@/types/firma'

class FirmaService {
  async crearSolicitud(input: ICrearSolicitudFirmaInput): Promise<ISolicitudFirma & { firma_url: string }> {
    const response = (await apiClient.post(
      '/firma/solicitudes',
      input
    )) as unknown as { success: boolean; data: ISolicitudFirma & { firma_url: string } }
    return response.data
  }

  async getSolicitud(id: string): Promise<ISolicitudFirma> {
    const response = (await apiClient.get(
      `/firma/solicitudes/${id}`
    )) as unknown as { success: boolean; data: ISolicitudFirma }
    return response.data
  }

  async reenviarSolicitud(
    id: string,
    options?: { email_alternativo?: string },
  ): Promise<ISolicitudFirma> {
    const response = (await apiClient.post(
      `/firma/solicitudes/${id}/reenviar`,
      options || {},
    )) as unknown as { success: boolean; data: ISolicitudFirma }
    return response.data
  }

  /**
   * Reenvio "self" disponible al solicitante dueno del expediente. Permite
   * reenviarse el correo de firma al mismo email o a otro alternativo.
   */
  async reenviarSolicitudSelf(
    id: string,
    options?: { email_alternativo?: string },
  ): Promise<ISolicitudFirma> {
    const response = (await apiClient.post(
      `/firma/solicitudes/${id}/reenviar-self`,
      options || {},
    )) as unknown as { success: boolean; data: ISolicitudFirma }
    return response.data
  }

  async cancelarSolicitud(id: string): Promise<void> {
    await apiClient.post(`/firma/solicitudes/${id}/cancelar`)
  }

  async listarPorContrato(contratoId: string): Promise<ISolicitudFirma[]> {
    const response = (await apiClient.get(
      `/contratos/${contratoId}/firma/solicitudes`
    )) as unknown as { success: boolean; data: { solicitudes: ISolicitudFirma[] } }
    return response.data.solicitudes
  }

  // Firmantes multi-parte (arrendatario/arrendador/cofianza) del contrato y la
  // verificación de identidad previa a la firma (Adenda 2 §9).
  async listarFirmantes(
    contratoId: string,
  ): Promise<{ firmantes: IContratoFirmante[]; verificaciones: IVerificacionIdentidad[] }> {
    const response = (await apiClient.get(
      `/contratos/${contratoId}/firma/firmantes`
    )) as unknown as {
      success: boolean
      data: { firmantes: IContratoFirmante[]; verificaciones?: IVerificacionIdentidad[] }
    }
    return { firmantes: response.data.firmantes, verificaciones: response.data.verificaciones ?? [] }
  }

  /** Consulta Auco y concilia las firmas (recupera una firma cuyo aviso se perdió). */
  async actualizarFirmantes(contratoId: string): Promise<void> {
    await apiClient.post(`/contratos/${contratoId}/firma/firmantes/actualizar`)
  }

  /**
   * Adenda 2 §9: el analista registra cómo verificó la identidad. 'suplantacion'
   * cancela el contrato salvo que ya tenga la fianza activa: `cancelado` dice qué pasó.
   */
  async revisarIdentidad(
    contratoId: string,
    verificacionId: string,
    input: { resultado: 'confirmada' | 'suplantacion'; nota: string },
  ): Promise<{ revision: string; cancelado: boolean }> {
    const res = await apiClient.post<{ revision: string; cancelado: boolean }>(
      `/contratos/${contratoId}/firma/firmantes/identidad/${verificacionId}/revisar`,
      input,
    )
    return res.data
  }

  // ── Página pública /verificar-identidad/[token] (Adenda 2 §9) ──

  async getVerificacionIdentidad(token: string): Promise<IVerificacionIdentidadPublica> {
    const res = await apiClient.get<IVerificacionIdentidadPublica>(`/public/verificacion-identidad/${token}`)
    return res.data
  }

  /** 'no_autoriza': Adenda 6.1, casilla 4A al firmar sin marcar (o desiste del cotejo): firma en notaría. */
  async consentimientoIdentidad(token: string, opcion: 'autoriza' | 'analista' | 'no_autoriza'): Promise<{ completada: boolean }> {
    const res = await apiClient.post<{ completada: boolean }>(`/public/verificacion-identidad/${token}/consentimiento`, { opcion })
    return res.data
  }

  /**
   * Un cotejo que no queda aprobado responde 200 con `completada: false` y un motivo. Adenda 6.1: además `aprobado` e
   * `intentos_restantes` (agotados, `completada: true` sin aprobar = notaría).
   */
  async biometriaIdentidad(
    token: string,
    input: { documentImage: string; photo: string },
  ): Promise<{ completada: boolean; motivo: string | null; aprobado?: boolean; intentos_restantes?: number; firma_en_notaria?: boolean }> {
    const res = await apiClient.post<{
      completada: boolean
      motivo: string | null
      aprobado?: boolean
      intentos_restantes?: number
      firma_en_notaria?: boolean
    }>(
      `/public/verificacion-identidad/${token}/biometria`,
      input,
    )
    return res.data
  }

  async continuarIdentidad(token: string): Promise<{ completada: boolean }> {
    const res = await apiClient.post<{ completada: boolean }>(`/public/verificacion-identidad/${token}/continuar`, {})
    return res.data
  }
}

export const firmaService = new FirmaService()
