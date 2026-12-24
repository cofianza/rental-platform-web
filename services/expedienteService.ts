/**
 * Servicio de Expedientes - HP-229 / HP-243 / HP-263 / HP-270 / HP-285
 * Llamadas a la API para expedientes con transformaciones backend→frontend
 */

import { apiClient, ApiClientError } from '@/lib/api'
import { conteosDelCondicionado } from '@/lib/bandejaCofianza'
import { instanteBogota } from '@/lib/utils'
import { useAuthStore } from '@/stores/auth.store'
import type {
  IExpediente,
  IExpedienteFilters,
  IExpedientesMeta,
  IExpedientesStats,
  IAnalistaOption,
  IInmobiliariaFiltro,
  EstadoExpediente,
  IExpedienteDetalle,
  ITransicionDisponible,
  IEjecutarTransicion,
  IComentarioExpediente,
  ICrearComentario,
  ITimelineEvento,
  ITimelinePagination,
  IHistorialTransicion,
  IEvaluacionRevisionManual,
  IPuntajeRevisionManual,
  ITrabaContrato,
  EstudioFiltro,
  ICambioMarcaPrueba,
} from '@/types/expediente'

/** Respuesta de POST /expedientes/:id/aprobar-condicionado. */
export interface IAprobarCondicionadoResultado {
  /** 'condicionado': verificado el segundo firmante, el estudio queda aprobado con segundo firmante (falta otro válido). */
  expediente: { id: string; numero: string; estado: 'aprobado' | 'condicionado' }
  contrato_id: string | null
  puntaje_revision_manual?: IPuntajeRevisionManual | null
  /**
   * Solo si el estudio quedó aprobado: lo que impide crear el contrato (o null si nada lo impide), con la regla y el
   * texto de la lista y del detalle. Ausente = no quedó aprobado, no se pudo leer, o una API anterior.
   */
  traba_contrato?: ITrabaContrato | null
  /** Con `traba_contrato`: hasta cuándo sirve el resultado y hasta cuándo se puede enviar a firma (ISO). */
  vigencia_hasta?: string | null
  firmar_hasta?: string | null
}

// ============================================
// Helpers
// ============================================

/**
 * Construye query string desde filtros
 */
function buildQueryString(filters: Partial<IExpedienteFilters>): string {
  const params = new URLSearchParams()

  if (filters.search) params.append('search', filters.search)

  // Estados multi-select: enviar como comma-separated
  if (filters.estado && filters.estado.length > 0) {
    params.append('estado', filters.estado.join(','))
  }

  if (filters.analista_id) params.append('analista_id', filters.analista_id)
  if (filters.miembro_responsable_id)
    params.append('miembro_responsable_id', filters.miembro_responsable_id)
  // Filtro «Inmobiliaria» de la cola de Cofianza ('ninguna' = sin inmobiliaria). La API lo rechaza a los demás roles.
  if (filters.inmobiliaria_id) params.append('inmobiliaria_id', filters.inmobiliaria_id)
  if (filters.sin_analista) params.append('sin_analista', 'true')
  if (filters.con_contrato_vivo) params.append('con_contrato_vivo', 'true')
  // «Mostrar estudios de prueba» (solo Cofianza: la API lo rechaza a los demás roles).
  if (filters.incluir_prueba) params.append('incluir_prueba', 'true')
  if (filters.inmueble_id) params.append('inmueble_id', filters.inmueble_id)
  if (filters.fecha_desde) params.append('fecha_desde', instanteBogota(filters.fecha_desde, 'inicio'))
  if (filters.fecha_hasta) params.append('fecha_hasta', instanteBogota(filters.fecha_hasta, 'fin'))
  if (filters.estudio_filtro && filters.estudio_filtro !== 'todos') {
    params.append('estudio_filtro', filters.estudio_filtro)
  }
  if (filters.page) params.append('page', filters.page.toString())
  if (filters.limit) params.append('limit', filters.limit.toString())
  if (filters.sortBy) params.append('sortBy', filters.sortBy)
  if (filters.sortOrder) params.append('sortOrder', filters.sortOrder)

  const queryString = params.toString()
  return queryString ? `?${queryString}` : ''
}

/**
 * Transforma un expediente del backend al formato frontend
 * Backend usa 'numero', frontend usa 'numero_expediente'
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapExpediente<T>(raw: any): T {
  if (!raw) return raw
  const { numero, ...rest } = raw
  // El listado (RPC) arma el inmueble aunque no exista: un estudio sin propiedad
  // llega con un objeto de campos null. Se normaliza a null, como en el detalle.
  if (rest.inmueble && !rest.inmueble.id) rest.inmueble = null
  return { ...rest, numero_expediente: numero } as T
}

/**
 * Transforma un comentario del backend al formato frontend
 * Backend usa 'texto', frontend usa 'contenido'
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapComentario(raw: any): IComentarioExpediente {
  if (!raw) return raw
  const { texto, ...rest } = raw
  return { ...rest, contenido: texto } as IComentarioExpediente
}

// ============================================
// Service
// ============================================

class ExpedienteService {
  /**
   * Obtiene lista paginada de expedientes con filtros
   */
  async getExpedientes(filters: Partial<IExpedienteFilters> = {}): Promise<{
    data: IExpediente[]
    meta: IExpedientesMeta
  }> {
    const queryString = buildQueryString(filters)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const response = (await apiClient.get(`/expedientes${queryString}`)) as any

    const items = (response.data || []).map((item: unknown) =>
      mapExpediente<IExpediente>(item)
    )

    return {
      data: items,
      meta: {
        total: response.pagination?.total || 0,
        page: Number(response.pagination?.page) || 1,
        limit: Number(response.pagination?.limit) || 10,
        totalPages: response.pagination?.totalPages || 0,
      },
    }
  }

  /**
   * Conteo de la lista para cada chip de estudio, en una sola petición
   * (GET /expedientes/conteos, mismo alcance y criterio que la lista). Con una
   * API anterior al endpoint cuenta como antes: una petición por chip, sin
   * «todos» (lo da el total de la lista). La API vieja no responde 404: la ruta
   * cae en GET /:id y su validación de uuid da 400 VALIDATION_ERROR. La API nueva
   * cuenta además `segundo_firmante`, `revision_cofianza` y `bloqueado` (punto 6 del
   * reporte de Gerencia); sin esas claves la lista muestra «Condicionados», como antes.
   */
  async getConteos(): Promise<Partial<Record<EstudioFiltro, number>>> {
    try {
      const response = (await apiClient.get('/expedientes/conteos')) as { data?: Partial<Record<EstudioFiltro, number>> }
      return response.data ?? {}
    } catch (err) {
      const sinEndpoint =
        err instanceof ApiClientError &&
        (err.statusCode === 404 || (err.statusCode === 400 && err.code === 'VALIDATION_ERROR'))
      if (!sinEndpoint) throw err
    }
    const rs = await Promise.all(
      (['requiere_accion', 'sin_estudio', 'en_proceso', 'condicionado', 'aprobado', 'rechazado'] as const).map((f) =>
        this.getExpedientes({ estudio_filtro: f, page: 1, limit: 1 }).then((r) => [f, r.meta.total] as const),
      ),
    )
    return Object.fromEntries(rs)
  }

  /**
   * Obtiene estadísticas/contadores por estado
   */
  async getStats(filtro?: { inmobiliaria_id?: string }): Promise<IExpedientesStats> {
    // Con el filtro «Inmobiliaria» (solo Cofianza) las pestañas cuentan solo esa organización, como la lista.
    const qs = filtro?.inmobiliaria_id ? `?inmobiliaria_id=${encodeURIComponent(filtro.inmobiliaria_id)}` : ''
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const response = (await apiClient.get(`/expedientes/stats${qs}`)) as any

    const por_estado: Record<EstadoExpediente, number> = {
      borrador: 0,
      en_revision: 0,
      informacion_incompleta: 0,
      aprobado: 0,
      rechazado: 0,
      condicionado: 0,
      cerrado: 0,
    }

    if (response.data?.stats) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      response.data.stats.forEach((stat: any) => {
        por_estado[stat.estado as EstadoExpediente] = stat.count
      })
    }

    return {
      total: response.data?.total || 0,
      por_estado,
      ...conteosDelCondicionado(response.data),
    }
  }

  /**
   * Obtiene lista de analistas para dropdown de filtro
   * (usuarios con rol operador_analista o administrador).
   *
   * Solo admin/operador tienen permiso real — para el resto evitamos la
   * request y devolvemos [] (antes el 403 ensuciaba la consola aunque
   * se atrapaba el error).
   */
  async getAnalistas(): Promise<IAnalistaOption[]> {
    const rol = useAuthStore.getState().user?.rol
    if (rol !== 'administrador' && rol !== 'operador_analista') {
      return []
    }
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const response = (await apiClient.get('/users/operators')) as any

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return (response.data || []).map((u: any) => ({
        id: u.id,
        nombre: `${u.nombre} ${u.apellido || ''}`.trim(),
      }))
    } catch {
      return []
    }
  }

  /**
   * Las organizaciones para el filtro «Inmobiliaria» de la cola de Cofianza (id, nombre, si está cerrada), por
   * nombre. Solo roles internos (la API responde 403 a los demás).
   */
  async getInmobiliariasFiltro(): Promise<IInmobiliariaFiltro[]> {
    const response = (await apiClient.get('/expedientes/inmobiliarias')) as { data?: IInmobiliariaFiltro[] }
    return response.data ?? []
  }

  // ============================================
  // HP-243: Vista Detalle del Expediente
  // ============================================

  /**
   * Activa el modo «ver como» (solo administrador): la API deja la traza en la
   * bitácora y responde a quién se simula según el dueño real del estudio.
   * Va SIN la cabecera X-Ver-Como (con ella la API rechaza toda escritura).
   */
  async activarVerComo(id: string, rol: 'inmobiliaria' | 'propietario'): Promise<{ rol: 'inmobiliaria' | 'propietario'; nombre: string }> {
    const response = await apiClient.post<{ rol: 'inmobiliaria' | 'propietario'; nombre: string }>(`/expedientes/${id}/ver-como`, { rol })
    return response.data
  }

  /**
   * Obtiene el detalle completo de un expediente
   */
  async getExpedienteDetalle(id: string): Promise<IExpedienteDetalle> {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const response = (await apiClient.get(`/expedientes/${id}`)) as any
    return mapExpediente<IExpedienteDetalle>(response.data)
  }

  /**
   * Asigna (o quita, con miembroId=null) el MIEMBRO responsable del expediente
   * (multi-tenant Fase 3.1, owner-only). Distinto de asignarResponsable, que
   * asigna el ANALISTA interno (analista_id). Backend valida owner + miembro.
   */
  async asignarMiembroResponsable(
    id: string,
    miembroId: string | null,
  ): Promise<{ expediente_id: string; miembro_responsable_id: string | null }> {
    const res = await apiClient.patch<{
      expediente_id: string
      miembro_responsable_id: string | null
    }>(`/expedientes/${id}/responsable`, { miembro_id: miembroId })
    return res.data
  }

  /**
   * Obtiene las transiciones disponibles para el estado actual del expediente
   * Backend retorna: { transiciones_disponibles: [{ estado, label }] }
   * Frontend espera: ITransicionDisponible[] con { estado_destino, etiqueta }
   */
  async getTransicionesDisponibles(id: string): Promise<ITransicionDisponible[]> {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const response = (await apiClient.get(
      `/expedientes/${id}/available-transitions`
    )) as any

    // Backend devuelve { data: { expediente_id, estado_actual, transiciones_disponibles } }
    const transiciones = response.data?.transiciones_disponibles || []

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return transiciones.map((t: any) => ({
      estado_destino: t.estado as EstadoExpediente,
      etiqueta: t.label as string,
      requiere_comentario: true, // Siempre obligatorio
    }))
  }

  /**
   * Ejecuta una transición de estado en el expediente
   * Frontend envía: { estado_destino, comentario }
   * Backend espera: { nuevo_estado, comentario }
   */
  async ejecutarTransicion(
    id: string,
    data: IEjecutarTransicion
  ): Promise<IExpedienteDetalle> {
    // Transformar campo: estado_destino → nuevo_estado
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const response = (await apiClient.post(
      `/expedientes/${id}/transitions`,
      {
        nuevo_estado: data.estado_destino,
        comentario: data.comentario,
        ...(data.etiqueta ? { etiqueta: data.etiqueta } : {}),
        ...(data.documentos_consultados ? { documentos_consultados: data.documentos_consultados } : {}),
        ...(data.evaluacion ? { evaluacion: data.evaluacion } : {}),
        ...(data.motivo ? { motivo: data.motivo } : {}),
        ...(data.motivos?.length ? { motivos: data.motivos } : {}),
        ...(data.motivo_detalle ? { motivo_detalle: data.motivo_detalle } : {}),
        ...(data.condicion_adicional ? { condicion_adicional: true } : {}),
        ...(data.nota_identidad ? { nota_identidad: data.nota_identidad } : {}),
      }
    )) as any

    return mapExpediente<IExpedienteDetalle>(response.data)
  }

  /**
   * Adenda 1 contratos (respuesta 21): un administrador cierra el estudio sin acta de
   * entrega, con motivo (mínimo 10 caracteres). El API responde 403 a otros roles.
   */
  async cerrarSinActa(id: string, motivo: string): Promise<IExpedienteDetalle> {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const response = (await apiClient.post(`/expedientes/${id}/cerrar-sin-acta`, { motivo })) as any
    return mapExpediente<IExpedienteDetalle>(response.data)
  }

  /**
   * Punto 5 del reporte de la Oficina Virtual: marca o desmarca el estudio como prueba (no cuenta en contadores,
   * listados ni métricas). Solo administrador u operador; no borra nada ni cambia el estado. Motivo opcional.
   */
  async marcarPrueba(id: string, esPrueba: boolean, motivo?: string): Promise<ICambioMarcaPrueba> {
    const response = await apiClient.patch<ICambioMarcaPrueba>(`/expedientes/${id}/prueba`, {
      es_prueba: esPrueba,
      ...(motivo?.trim() ? { motivo: motivo.trim() } : {}),
    })
    return response.data
  }

  /**
   * Adenda de precios §7.3-7.4: la Gerencia General autoriza el canon por
   * encima del tope (techo del contrato), con motivo. El API responde 403
   * SOLO_GERENCIA_GENERAL a otros roles.
   */
  async autorizarExcepcionTope(id: string, canonAutorizadoCop: number, motivo: string): Promise<void> {
    await apiClient.post(`/expedientes/${id}/excepcion-tope`, { canon_autorizado_cop: canonAutorizadoCop, motivo })
  }

  /**
   * Asigna o reasigna el responsable del expediente (HP-285)
   */
  async asignarResponsable(
    id: string,
    analistaId: string,
    /** «Tomar»: 409 EXPEDIENTE_YA_ASIGNADO si otro analista ya lo tomó. */
    soloSiLibre = false,
  ): Promise<IExpedienteDetalle> {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const response = (await apiClient.post(
      `/expedientes/${id}/assignments`,
      { analista_id: analistaId, ...(soloSiLibre ? { solo_si_libre: true } : {}) }
    )) as any

    return mapExpediente<IExpedienteDetalle>(response.data)
  }

  // ============================================
  // HP-263: Comentarios internos
  // ============================================

  /**
   * Obtiene los comentarios de un expediente
   * Backend devuelve `texto`, frontend usa `contenido`
   */
  async getComentarios(expedienteId: string): Promise<IComentarioExpediente[]> {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const response = (await apiClient.get(
      `/expedientes/${expedienteId}/comments`
    )) as any

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (response.data || []).map((c: any) => mapComentario(c))
  }

  /**
   * Crea un nuevo comentario en el expediente
   * Frontend envía `contenido` → Backend espera `texto`
   */
  async crearComentario(
    expedienteId: string,
    data: ICrearComentario
  ): Promise<IComentarioExpediente> {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const response = (await apiClient.post(
      `/expedientes/${expedienteId}/comments`,
      { texto: data.contenido }
    )) as any

    return mapComentario(response.data)
  }

  /**
   * Edita un comentario existente (solo el autor puede)
   */
  async editarComentario(
    expedienteId: string,
    commentId: string,
    data: { contenido: string }
  ): Promise<IComentarioExpediente> {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const response = (await apiClient.put(
      `/expedientes/${expedienteId}/comments/${commentId}`,
      { texto: data.contenido }
    )) as any

    return mapComentario(response.data)
  }

  /**
   * Elimina un comentario (admin cualquiera, operador solo propios)
   */
  async eliminarComentario(
    expedienteId: string,
    commentId: string
  ): Promise<void> {
    await apiClient.delete(
      `/expedientes/${expedienteId}/comments/${commentId}`
    )
  }

  // ============================================
  // HP-270: Timeline de eventos
  // ============================================

  /** Estado de cada WhatsApp del estudio (solo Cofianza). */
  async getWhatsappMensajes(expedienteId: string): Promise<IWhatsappMensaje[]> {
    const response = (await apiClient.get(`/expedientes/${expedienteId}/whatsapp`)) as unknown as { data: IWhatsappMensaje[] }
    return response.data ?? []
  }

  async getCorreos(expedienteId: string): Promise<ICorreoMensaje[]> {
    const response = (await apiClient.get(`/expedientes/${expedienteId}/correos`)) as unknown as { data: ICorreoMensaje[] }
    return response.data ?? []
  }

  /**
   * Obtiene el timeline unificado de eventos del expediente
   * Soporta paginación y filtro por tipo
   */
  async getTimeline(
    expedienteId: string,
    params?: { page?: number; limit?: number; tipo?: string }
  ): Promise<{ data: ITimelineEvento[]; pagination: ITimelinePagination }> {
    const qs = new URLSearchParams()
    if (params?.page) qs.append('page', params.page.toString())
    if (params?.limit) qs.append('limit', params.limit.toString())
    if (params?.tipo) qs.append('tipo', params.tipo)
    const queryString = qs.toString()
    const url = `/expedientes/${expedienteId}/timeline${queryString ? `?${queryString}` : ''}`

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const response = (await apiClient.get(url)) as any

    return {
      data: response.data || [],
      pagination: response.pagination || { page: 1, limit: 50, total: 0, totalPages: 0 },
    }
  }

  /**
   * Obtiene el historial de transiciones de estado del expediente
   * Endpoint: GET /expedientes/:id/transitions
   */
  async getHistorialTransiciones(expedienteId: string): Promise<IHistorialTransicion[]> {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const response = (await apiClient.get(
      `/expedientes/${expedienteId}/transitions`
    )) as any

    return response.data?.historial || []
  }

  // ============================================
  // HP-247: Creacion de expediente
  // ============================================

  /**
   * Verifica si un inmueble tiene un expediente activo
   */
  async checkActiveExpediente(inmuebleId: string): Promise<{
    hasActiveExpediente: boolean
    expediente: { id: string; numero: string; estado: string } | null
    /** Adenda 3 V2 §6.1: el asistente ofrece el coarrendatario desde el inicio. */
    coarrendatarioDesdeInicio: boolean
  }> {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const response = (await apiClient.get(
      `/expedientes/check-inmueble/${inmuebleId}`
    )) as any

    return {
      hasActiveExpediente: response.data?.hasActiveExpediente || false,
      expediente: response.data?.expediente || null,
      coarrendatarioDesdeInicio: response.data?.coarrendatario_desde_inicio === true,
    }
  }

  /**
   * Devuelve el expediente activo del solicitante autenticado sobre el inmueble dado.
   * Usado por <MeInteresaCTA> para decidir UX (botón crear vs link "Ver mi solicitud").
   * Backend filtra por solicitantes.creado_por = req.user.id (rol solicitante).
   * Siempre devuelve 200; null si no hay expediente activo.
   */
  async miExpedientePorInmueble(inmuebleId: string): Promise<{
    expediente: { id: string; numero: string; estado: string } | null
  }> {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const response = (await apiClient.get(
      `/expedientes/mi-expediente-por-inmueble/${inmuebleId}`
    )) as any
    return { expediente: response.data?.expediente || null }
  }

  /**
   * Crea un nuevo expediente
   */
  async createExpediente(data: {
    /** Sin inmueble (solo Cofianza): canon_objetivo_cop + destinacion_objetivo. */
    inmueble_id?: string
    canon_objetivo_cop?: number
    destinacion_objetivo?: 'vivienda' | 'comercial'
    solicitante_id: string
    analista_id?: string
    miembro_responsable_id?: string
    notas?: string
  }): Promise<IExpedienteDetalle> {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const response = (await apiClient.post('/expedientes', data)) as any
    return mapExpediente<IExpedienteDetalle>(response.data)
  }

  /**
   * Crear expediente externo (invitación por email, salta cita)
   */
  async crearExpedienteExterno(data: {
    inmueble_id: string
    email_invitacion: string
    notas?: string
  }): Promise<IExpediente> {
    const response = await apiClient.post<IExpediente>('/expedientes/externo', data)
    return response.data
  }

  /**
   * Habilita el estudio crediticio para un expediente — Paso 3 del flujo.
   * Dispara el RPC fn_habilitar_estudio_expediente (crea placeholder en
   * estudios + timeline + email al solicitante). No requiere body — los
   * datos del contrato (duracion + fecha) se piden post-aprobacion.
   */
  async habilitarEstudio(
    expedienteId: string,
  ): Promise<{
    expediente: { id: string; numero: string; estudio_habilitado: true }
    estudio: { id: string; estado: string; resultado: string }
  }> {
    const response = await apiClient.patch<{
      expediente: { id: string; numero: string; estudio_habilitado: true }
      estudio: { id: string; estado: string; resultado: string }
    }>(`/expedientes/${expedienteId}/habilitar-estudio`, {})
    return response.data
  }

  /**
   * Paso 4 del asistente (Flujo de Gerencia, módulo de estudios, §7): una sola
   * llamada que habilita el estudio, omite la cita si el backend la exige (el
   * flujo del §3 no contempla visita) y aplica la forma de pago elegida en el
   * paso 3. El enlace de autorización lo dispara la forma de pago: la opción C
   * lo manda antes de cobrar (§6.3) y las A y B al confirmarse el pago.
   */
  async iniciarEstudio(
    expedienteId: string,
    input: {
      forma_pago: 'credito' | 'inmobiliaria' | 'prospecto'
      notas?: string
    },
  ): Promise<{
    expediente: { id: string; numero: string }
    estudio: { id: string }
    forma_pago: 'credito' | 'inmobiliaria' | 'prospecto'
    cita_omitida: boolean
    /** Opción B: checkout de Mercado Pago que el gestor debe abrir para pagar. */
    payment_link_url?: string | null
  }> {
    const response = await apiClient.post<{
      expediente: { id: string; numero: string }
      estudio: { id: string }
      forma_pago: 'credito' | 'inmobiliaria' | 'prospecto'
      cita_omitida: boolean
      payment_link_url?: string | null
    }>(`/expedientes/${expedienteId}/iniciar-estudio`, input)
    return response.data
  }

  /**
   * Tarea 3.2: marca la cita como omitida (visita ya coordinada por fuera),
   * lo que permite habilitar el estudio sin exigir una cita 'realizada'.
   */
  /**
   * Lo que impide aprobar el condicionado ahora (`bloqueo`, null si nada lo impide) y cómo queda el estudio al
   * aprobarlo (`desenlaceAlAprobar`): con 'aprobado_segundo_firmante', aprobar no lleva al contrato. null = la regla
   * no lo decide (queda aprobado); undefined = la API no lo pudo leer, o es una anterior.
   */
  async bloqueoAprobacion(expedienteId: string): Promise<{
    bloqueo: { codigo: string; motivo: string } | null
    desenlaceAlAprobar: 'aprobado' | 'aprobado_segundo_firmante' | null | undefined
  }> {
    const response = await apiClient.get<{
      bloqueo: { codigo: string; motivo: string } | null
      desenlace_al_aprobar?: 'aprobado' | 'aprobado_segundo_firmante' | null
    }>(`/expedientes/${expedienteId}/aprobacion-bloqueo`)
    return { bloqueo: response.data.bloqueo, desenlaceAlAprobar: response.data.desenlace_al_aprobar }
  }

  /** Adenda 4 §10: el ingreso verificado vigente, su efecto en las dos reglas y los soportes admitidos. */
  async leerIngresoVerificado(expedienteId: string): Promise<IIngresoVerificado> {
    const response = await apiClient.get<IIngresoVerificado>(`/expedientes/${expedienteId}/ingreso-verificado`)
    return response.data
  }

  /**
   * Adenda 4 §10: el analista registra el ingreso verificado en la revisión
   * manual. Si con él el estudio no cumple, la API responde 409
   * INGRESO_VERIFICADO_RECHAZA (details: IRechazoIngresoVerificado) sin guardar;
   * con `confirmar_rechazo` lo guarda y el estudio queda no aprobado (§4 y §7).
   * Si el soporte no corresponde a la situación laboral declarada (§10), 409
   * SOPORTE_NO_CORRESPONDE: no se admite.
   */
  async registrarIngresoVerificado(
    expedienteId: string,
    body: { monto: number; tipo_soporte: string; fecha_soporte: string; confirmar_rechazo?: boolean },
  ): Promise<IIngresoVerificado> {
    const response = await apiClient.post<IIngresoVerificado>(`/expedientes/${expedienteId}/ingreso-verificado`, body)
    return response.data
  }

  /** El administrador le recuerda al analista un estudio condicionado (uno cada 2 horas). */
  async recordarAnalista(expedienteId: string): Promise<{ enviado_a: number }> {
    const response = await apiClient.post<{ enviado_a: number }>(`/expedientes/${expedienteId}/recordatorio-analista`, {})
    return response.data
  }

  async omitirCita(
    expedienteId: string,
    motivo?: string,
  ): Promise<{ expediente: { id: string; numero: string; cita_omitida: true } }> {
    const response = await apiClient.post<{
      expediente: { id: string; numero: string; cita_omitida: true }
    }>(`/expedientes/${expedienteId}/omitir-cita`, { motivo })
    return response.data
  }

  /**
   * Caso opuesto: el propietario decide tras la visita no proceder con el
   * candidato. Marca el expediente como rechazado para estudio y notifica al
   * solicitante por email + in-app.
   */
  async rechazarEstudio(
    expedienteId: string,
    motivo?: string,
  ): Promise<{
    expediente: { id: string; numero: string; estudio_rechazado: true; motivo: string | null }
  }> {
    const response = await apiClient.post<{
      expediente: { id: string; numero: string; estudio_rechazado: true; motivo: string | null }
    }>(`/expedientes/${expedienteId}/rechazar-estudio`, { motivo })
    return response.data
  }

  async getMotivosAprobacion(expedienteId: string): Promise<Record<string, string>> {
    const res = await apiClient.get<Record<string, string>>(`/expedientes/${expedienteId}/motivos-aprobacion`)
    return res.data
  }

  /**
   * Aprobar manualmente un expediente que el buró dejó condicionado: el
   * propietario revisa la documentación adicional pedida (codeudor, póliza,
   * etc.) y, si decide proceder, llama a este endpoint con la duración +
   * fecha de inicio del contrato. Transiciona el expediente a 'aprobado'
   * y dispara la generación del contrato.
   */
  async aprobarCondicionado(
    expedienteId: string,
    revision: {
      /** Sin lista de motivos (API anterior). Con `motivos`, el API arma el fundamento. */
      fundamento?: string
      motivos?: string[]
      motivo_detalle?: string
      documentos_consultados: string[]
      evaluacion: IEvaluacionRevisionManual
      /** Política §15: sin historial en ninguna central, el analista verificó una fuente de capacidad. */
      fuente_capacidad_verificada?: boolean
      /** Adenda 4 §9: aprobó exigiendo algo más (tarifa no automática). */
      condicion_adicional?: boolean
      /** Cómo hizo el analista la verificación que la API exige explicar (identidad del solicitante o segundo firmante). */
      nota_identidad?: string
    },
    datosContrato?: { duracion_contrato_meses: number; fecha_inicio_contrato: string },
  ): Promise<IAprobarCondicionadoResultado> {
    // Sin datosContrato: solo aprueba (transición a 'aprobado'); el contrato se
    // genera luego desde la pestaña Contratos con el formulario completo.
    const response = await apiClient.post<IAprobarCondicionadoResultado>(`/expedientes/${expedienteId}/aprobar-condicionado`, {
      ...revision,
      ...(datosContrato ?? {}),
    })
    return response.data
  }

  /**
   * Genera y envía al solicitante un enlace público para cargar su
   * documentación adicional (estudio condicionado). No requiere que el
   * solicitante tenga cuenta.
   */
  async enviarEnlaceDocumentos(expedienteId: string): Promise<{ ok: true; email_destino: string }> {
    const response = await apiClient.post<{ ok: true; email_destino: string }>(
      `/expedientes/${expedienteId}/soportes/enviar-enlace`,
      {},
    )
    return response.data
  }

  /**
   * Genera el contrato para un expediente ya aprobado por el buró.
   * Recibe los datos del contrato (duración + fecha) — antes los pedía
   * el orchestrator con defaults; ahora los decide el propietario.
   */
  async generarContratoExpediente(
    expedienteId: string,
    datosContrato: { duracion_contrato_meses: number; fecha_inicio_contrato: string },
  ): Promise<{
    expediente: { id: string; numero: string; estado: 'aprobado' }
    contrato_id: string | null
  }> {
    const response = await apiClient.post<{
      expediente: { id: string; numero: string; estado: 'aprobado' }
      contrato_id: string | null
    }>(`/expedientes/${expedienteId}/generar-contrato`, datosContrato)
    return response.data
  }
}

// Instancia singleton
export const expedienteService = new ExpedienteService()

export type EvaluadoIngreso = 'empleado' | 'independiente' | 'pensionado'

/** details del 409 INGRESO_VERIFICADO_RECHAZA: solo lo que no se cumple, y los máximos. */
export interface IRechazoIngresoVerificado {
  dti_pct?: number
  canon_ingreso_pct?: number
  maximos: { dti_pct: number; canon_ingreso_pct: number }
}

export interface IIngresoVerificado {
  /** false con ADENDA4 apagado: el bloque no rige y la sección no se muestra. */
  habilitado: boolean
  vigente: { monto: number; tipo_soporte: string; fecha_soporte: string; vence_el: string } | null
  evaluacion: { dti_pct: number | null; canon_ingreso_pct: number | null; cumple: boolean } | null
  /** U26: los máximos de la Política (ausente en APIs anteriores). */
  maximos?: { dti_pct: number; canon_ingreso_pct: number }
  situacion_laboral: string | null
  tipos: Array<{ clave: string; evaluado: EvaluadoIngreso; etiqueta: string }>
}

export interface IWhatsappMensaje {
  id: string
  plantilla: string | null
  telefono_mascara: string | null
  estado: 'aceptado' | 'enviado' | 'entregado' | 'leido' | 'fallido'
  error_codigo: number | null
  error_titulo: string | null
  enviado_en: string
  entregado_en: string | null
  leido_en: string | null
  fallido_en: string | null
}

export interface ICorreoMensaje {
  id: string
  asunto: string | null
  destino_mascara: string | null
  estado: 'aceptado' | 'enviado' | 'demorado' | 'entregado' | 'rebotado' | 'fallido' | 'spam'
  error_tipo: string | null
  error_detalle: string | null
  enviado_en: string
  entregado_en: string | null
  fallido_en: string | null
}
