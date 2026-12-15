/**
 * Inventarios del inmueble, su captura, su cierre y su firma (módulo de inventario v1.1, numerales 4, 5, 6.1, 6.2 y 7.6).
 */

import { apiClient, ApiClientError } from '@/lib/api'
import { ERROR_MESSAGES } from '@/lib/constants'
import type {
  CualDocumentoInventario,
  ICompraInventariosIniciada,
  IEstadoCompraInventarios,
  ISaldoInventarios,
  ICambiosInventario,
  ICrearInventario,
  IDatosParaFirmar,
  IDatosRecepcion,
  IFirmaPorEnviar,
  IFotoPorEnviar,
  IFotoSubida,
  IInventarioDetalle,
  IInventarioResumen,
  IRecepcionPorEnviar,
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

  /**
   * 6.1: desde aquí no se edita. Con algo pendiente o con cambios que llegaron mientras tanto, responde 409. CAPTACION y
   * ENTRADA van con la firma (6.2): el contrato del anexo y quién firma. La SALIDA va con la recepción (7.6): si el
   * arrendatario está presente y sus datos. Las dos se envían a firmar al cerrar.
   */
  async cerrar(id: string, datos?: { firma?: IFirmaPorEnviar; recepcion?: IRecepcionPorEnviar }): Promise<IInventarioDetalle> {
    const cuerpo = datos?.firma ? { firma: datos.firma } : datos?.recepcion ? { recepcion: datos.recepcion } : undefined
    return (await apiClient.post<IInventarioDetalle>(`/inventarios/${id}/cerrar`, cuerpo)).data
  },

  /** 7.6: los datos del asesor que recibe y, para precargar, el arrendatario (del último envío o de la entrada). */
  async datosRecepcion(id: string): Promise<IDatosRecepcion> {
    return (await apiClient.get<IDatosRecepcion>(`/inventarios/${id}/firma/recepcion`)).data
  },

  /** 7.6, «Cambiar datos y reenviar» de la SALIDA: anula el envío vivo (si lo hay) y envía otro con estos datos. */
  async reenviarRecepcion(id: string, recepcion: IRecepcionPorEnviar): Promise<IInventarioDetalle> {
    return (await apiClient.post<IInventarioDetalle>(`/inventarios/${id}/firma/recepcion`, recepcion)).data
  },

  /** 6.2: los contratos del inmueble para elegir el del anexo, los datos del asesor y los del último envío. */
  async datosFirma(id: string): Promise<IDatosParaFirmar> {
    return (await apiClient.get<IDatosParaFirmar>(`/inventarios/${id}/firma/datos`)).data
  },

  /** «Corregir y reenviar»: anula el envío vivo (si lo hay) y envía otro con estos datos. */
  async reenviarFirma(id: string, firma: IFirmaPorEnviar): Promise<IInventarioDetalle> {
    return (await apiClient.post<IInventarioDetalle>(`/inventarios/${id}/firma`, firma)).data
  },

  /**
   * Enlace firmado (10 minutos) de un PDF del inventario. Sin `cual`: el definitivo si ya está; si no, el firmado; si
   * no, el que se envió a firmar. Con `cual = 'en_firme'` y el definitivo sin generar: 409 con lo que falta (y la API lo
   * empieza a generar si nada lo espera; el de la SALIDA espera las firmas, 7.6).
   */
  async documentoFirma(
    id: string,
    cual?: CualDocumentoInventario,
  ): Promise<{ url: string; firmado: boolean; documento?: CualDocumentoInventario }> {
    const q = cual ? `?cual=${cual}` : ''
    return (await apiClient.get<{ url: string; firmado: boolean; documento?: CualDocumentoInventario }>(`/inventarios/${id}/firma/documento${q}`)).data
  },

  /** 6.1, caso 7: crea la versión nueva (en captura) que corrige esta, con su motivo. */
  async corregir(id: string, motivo: string): Promise<IInventarioDetalle> {
    return (await apiClient.post<IInventarioDetalle>(`/inventarios/${id}/version`, { motivo })).data
  },

  // ── 11: cobro ──

  /** Saldo de inventarios de la inmobiliaria y lo que cuesta comprar (uno suelto o el paquete). */
  async saldo(): Promise<ISaldoInventarios> {
    return (await apiClient.get<ISaldoInventarios>('/inventarios/cobro/saldo')).data
  },

  /** Abre el pago en la pasarela; al terminar vuelve a la página de este inmueble. */
  async comprar(cantidad: number, inmuebleId: string): Promise<ICompraInventariosIniciada> {
    return (await apiClient.post<ICompraInventariosIniciada>('/inventarios/cobro/compras', { cantidad, inmueble_id: inmuebleId })).data
  },

  /** En qué quedó la compra al volver de la pasarela (si sigue pendiente, la API le pregunta a la pasarela). */
  async estadoCompra(compraId: string): Promise<IEstadoCompraInventarios> {
    return (await apiClient.get<IEstadoCompraInventarios>(`/inventarios/cobro/compras/${compraId}`)).data
  },

  /** Emite (o reintenta) la factura electrónica de una compra pagada. Solo Cofianza. */
  async facturarCompra(compraId: string): Promise<{ id: string; factus_number: string | null; cufe: string | null; estado: string }> {
    return (await apiClient.post<{ id: string; factus_number: string | null; cufe: string | null; estado: string }>(
      `/inventarios/cobro/compras/${compraId}/facturar`,
      {},
    )).data
  },
}
