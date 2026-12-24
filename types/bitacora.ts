/** Una fila tal como se guardó. */
export interface IAuditLogFila {
  id: string
  usuario_id: string | null
  usuario_nombre: string | null
  accion: string
  entidad: string
  entidad_id: string | null
  detalle: Record<string, unknown> | null
  ip: string | null
  created_at: string
}

/** Cómo se lee la fila. Los textos los arma la API: aquí solo se muestran. */
export interface IAuditLogTextos {
  accion_texto: string
  entidad_texto: string
  /** De qué es («Estudio N.° 2026-0001 · Ana Pérez») y a qué pantalla lleva. */
  registro: { texto: string; ruta: string | null } | null
  /** Quién lo hizo: una cuenta, una persona desde su enlace o el sistema. */
  actor: { texto: string; detalle: string | null }
  /** Lo esencial en una línea. */
  resumen: string | null
  cambios: { campo: string; antes: string | null; despues: string | null }[]
  datos: { etiqueta: string; valor: string }[]
}

export type IAuditLog = IAuditLogFila & IAuditLogTextos

export interface IAuditLogFilters {
  page: number
  limit: number
  userId: string
  action: string
  entityType: string
  dateFrom: string
  dateTo: string
  sortOrder: 'asc' | 'desc'
}

interface IOpcion {
  valor: string
  texto: string
}

/** Las opciones de los filtros: toda acción y tipo de registro que existen, y las cuentas que han hecho algo. */
export interface IAuditLogOpciones {
  acciones: { grupo: string; opciones: IOpcion[] }[]
  entidades: IOpcion[]
  usuarios: IOpcion[]
}

export interface IAuditLogsMeta {
  total: number
  page: number
  limit: number
  totalPages: number
}

export interface IAuditLogsResponse {
  success: boolean
  data: (IAuditLogFila & Partial<IAuditLogTextos>)[]
  meta?: IAuditLogsMeta
  /** Formato anterior de la API; ver lib/paginacion. */
  pagination?: IAuditLogsMeta
}

export interface IAuditStats {
  byAction: { action: string; count: number }[]
  byDay: { date: string; count: number }[]
  total: number
}

export interface IAuditStatsResponse {
  success: boolean
  data: IAuditStats
}

export interface IAuditLogsState {
  logs: IAuditLog[]
  meta: IAuditLogsMeta | null
  filters: IAuditLogFilters
  isLoading: boolean
  error: string | null
  selectedLog: IAuditLog | null
}
