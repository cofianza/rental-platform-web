/**
 * Inventarios del inmueble, su captura, su cierre y su firma (módulo de inventario v1.1, numerales 4, 5, 6.1, 6.2 y 7.6).
 */

import { apiClient, ApiClientError } from '@/lib/api'
import { ERROR_MESSAGES } from '@/lib/constants'
import { leerPaginacion } from '@/lib/paginacion'
import type {
  CambioTareaInventario,
  CualDocumentoInventario,
  IFiltrosListaInventarios,
  IFiltrosTareasInventario,
  IIndicadorDanos,
  IInventarioDeLista,
  IPagina,
  IPersonaInventario,
  ITareaInventario,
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

/** `?a=1&b=2` sin los vacíos. */
function consulta(params: object): string {
  const q = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== '') q.set(k, String(v))
  const t = q.toString()
  return t ? `?${t}` : ''
}

/**
 * Tiempo máximo de cada envío de la captura (cambios, foto y copia del inventario). Con señal débil una petición puede
 * quedarse colgada sin fallar: al vencer, el navegador la corta y queda como sin red (se reintenta y muestra «Reintentar»).
 */
const LIMITE_ENVIO_MS = 60_000

function conLimite(): RequestInit {
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
    return { signal: AbortSignal.timeout(LIMITE_ENVIO_MS) }
  }
  // Navegadores sin AbortSignal.timeout (Safari anterior a la 16).
  const control = new AbortController()
  setTimeout(() => control.abort(), LIMITE_ENVIO_MS)
  return { signal: control.signal }
}

async function pagina<T>(endpoint: string, limit: number): Promise<IPagina<T>> {
  const r = await apiClient.get<T[]>(endpoint)
  return { filas: r.data ?? [], ...leerPaginacion(r, limit) }
}

export const inventariosService = {
  async listar(inmuebleId: string): Promise<IInventarioResumen[]> {
    return (await apiClient.get<IInventarioResumen[]>(`/inventarios/inmueble/${inmuebleId}`)).data ?? []
  },

  async obtener(id: string): Promise<IInventarioDetalle> {
    return (await apiClient.get<IInventarioDetalle>(`/inventarios/${id}`, conLimite())).data
  },

  async crear(datos: ICrearInventario): Promise<IInventarioDetalle> {
    return (await apiClient.post<IInventarioDetalle>('/inventarios', datos)).data
  },

  async enviarCambios(id: string, cambios: ICambiosInventario): Promise<IResultadoCambios> {
    return (await apiClient.post<IResultadoCambios>(`/inventarios/${id}/cambios`, cambios, conLimite())).data
  },

  /** Una foto por petición: los campos y el archivo JPEG. El navegador lo dice la cabecera, no la página. */
  async subirFoto(id: string, foto: IFotoPorEnviar, archivo: Blob): Promise<IFotoSubida> {
    const form = new FormData()
    for (const [campo, valor] of Object.entries(foto)) if (valor !== undefined) form.append(campo, String(valor))
    form.append('foto', archivo, `${foto.id}.jpg`)
    // El mismo límite cubre la subida y la lectura de la respuesta.
    const respuesta = await apiClient.raw(`/inventarios/${id}/fotos`, { method: 'POST', body: form, ...conLimite() })
    try {
      return ((await respuesta.json()) as { data: IFotoSubida }).data
    } catch {
      // La respuesta se cortó (o venció el límite): se reintenta (la API reconoce la misma foto y no la duplica).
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

  // ── 9 y 10: tareas, lista con filtros e indicador ──

  /** 10.1: las tareas del inmueble (las pendientes primero, por vencimiento). */
  async tareasDelInmueble(inmuebleId: string): Promise<ITareaInventario[]> {
    return (await apiClient.get<ITareaInventario[]>(`/inventarios/inmueble/${inmuebleId}/tareas`)).data ?? []
  },

  /** Quién del equipo puede ser responsable de las tareas de este inmueble (titulares y miembros que lo ven). */
  async responsables(inmuebleId: string): Promise<IPersonaInventario[]> {
    return (await apiClient.get<IPersonaInventario[]>(`/inventarios/inmueble/${inmuebleId}/responsables`)).data ?? []
  },

  /** 9.2: cambiar el responsable, marcar «No aplica» (con motivo) o reabrir una marcada «No aplica». */
  async cambiarTarea(tareaId: string, cambio: CambioTareaInventario): Promise<ITareaInventario> {
    return (await apiClient.patch<ITareaInventario>(`/inventarios/tareas/${tareaId}`, cambio)).data
  },

  /** 9.5: las tareas de la cartera (Cofianza: todas). */
  async tareas(filtros: IFiltrosTareasInventario): Promise<IPagina<ITareaInventario>> {
    return pagina<ITareaInventario>(`/inventarios/tareas${consulta(filtros)}`, filtros.limit)
  },

  /** 10.2: los inventarios de la cartera con filtros (sin las versiones reemplazadas, salvo que se pidan). */
  async lista(filtros: IFiltrosListaInventarios): Promise<IPagina<IInventarioDeLista>> {
    return pagina<IInventarioDeLista>(`/inventarios${consulta(filtros)}`, filtros.limit)
  },

  /** 10.2: quienes iniciaron inventarios de la cartera, para el filtro por asesor. */
  async asesores(): Promise<IPersonaInventario[]> {
    return (await apiClient.get<IPersonaInventario[]>('/inventarios/asesores')).data ?? []
  },

  /** 10.3: el % de salidas con diferencias por inmobiliaria. Solo Cofianza. */
  async indicador(): Promise<IIndicadorDanos> {
    return (await apiClient.get<IIndicadorDanos>('/inventarios/indicador')).data
  },
}
