// ============================================
// Dashboard Service — HP-359
// Consume endpoints de HP-358
// ============================================

import { apiClient } from '@/lib/api'
import { coalesceRequest } from '@/lib/requestCoalesce'
import { useAuthStore } from '@/stores/auth.store'

// ── Types ───────────────────────────────────

export interface DashboardSummary {
  totalExpedientesActivos: number
  expedientesPorEstado: Record<string, number>
  tasaAprobacion: number
  tiempoPromedioResolucionDias: number
  ingresosDelPeriodo: number
  /** Estudios con decisión en el periodo (backends viejos no lo mandan). */
  decididosDelPeriodo?: number
  /**
   * Bloque 4: las cifras de `tasaAprobacion`, con la misma definición de /estudios y /reportes: aprobados /
   * decididos, con decididos = aprobados + con segundo firmante + rechazados (no aprobables) + bloqueados por
   * listas. `en_revision` (de Cofianza) va fuera de la tasa. Ausente con una API anterior: la tasa se muestra como antes.
   */
  desglose_aprobacion?: {
    aprobados: number
    con_segundo_firmante: number
    rechazados: number
    bloqueados: number
    decididos: number
    en_revision: number
  }
}

export interface ExpedientePorEstado {
  estado: string
  count: number
}

export interface DashboardFilters {
  dateFrom?: string
  dateTo?: string
}

export interface PortfolioStats {
  propiedades_activas: number
  inquilinos_cartera: number
  canon_mensual: number
  /** Adenda 6 §9: contratos de la cartera cancelados y en otro estado (para explicar un cero). Una API anterior no los manda. */
  contratos_cancelados?: number
  contratos_no_cancelados?: number
  /** Reporte de la Oficina Virtual (25-nov), punto 7: los terminados. Una API anterior no los manda. */
  contratos_finalizados?: number
}

// ── Admin overview (Centro de Control) ──────

/** Spec migración §4.1: cartera originada en la plataforma y migrada, por separado. */
export type OrigenContrato = 'plataforma' | 'migracion'
export interface TotalesOrigen {
  contratos: number
  canon: number
  /** Tarifa mensual causada (sin IVA) de los que entran en el mes. */
  tarifa: number
  iva: number
  /** Migración §6 (4.1) / §9.5: el riesgo de cada producto, sin mezclarlo (backends viejos no lo mandan). */
  moraActivaCount?: number
  moraActivaMonto?: number
  siniestralidad?: number
  zonaRiesgoCount?: number
  zonaRiesgoExposicion?: number
  exposicionMaxima?: number
}
export type TotalesPorOrigen = Record<OrigenContrato, TotalesOrigen>

export interface AdminOverviewKpis {
  inmobiliariasActivas: number
  contratosActivos: number
  canonTotalMensual: number
  siniestralidad: number
  moraActivaCount: number
  moraActivaMonto: number
  zonaRiesgoCount: number
  zonaRiesgoExposicion: number
  ingresosFianzas: number
  ivaRecaudado: number
  /** Contratos activos que no entran en ingresosFianzas: sin estudio completado o sin dato. */
  contratosSinTarifa?: number
  exposicionMaxima: number
  vitrinaPublicados: number
  vitrinaProspectos: number
  capitalLibre: number | null
  // Capital disponible total (para mostrar "de $X" bajo capital libre).
  capitalDisponible: number | null
  desembolsado: number
  ticketsAbiertos: number
  vitrinaVisitasMes: number
  porOrigen?: TotalesPorOrigen
}

export interface AdminOverviewConfig {
  // Promedio de la tarifa mensual por contrato activo (COP, sin IVA): cada contrato tiene la suya.
  valorAfianzamientoMensual: number
  // TARIFA_IVA: la tarifa de la fianza causa IVA (Adenda 1 de contratos).
  ivaGarantiaPorcentaje: number
}

export interface AdminOverviewContratoItem {
  id: string
  origen?: OrigenContrato
  inquilino: string
  inmueble: string
  mes: number
  fechaFin: string | null
  canon: number
}

export interface AdminOverviewMoraItem {
  id: string
  ticketNumero: string
  contratoId: string
  inquilino: string
  inmueble: string
  fase: number
  dias: number
  monto: number
}

export interface AdminOverviewActividadItem {
  id: string
  /** Quién lo hizo: una cuenta, una persona desde su enlace o el sistema. */
  usuario: string
  accion: string
  /** La acción en palabras; una API anterior no lo manda. */
  accionTexto?: string
  entidad: string
  /** Para enlazar la fila al estudio o contrato (backends viejos no lo mandan). */
  entidadId?: string | null
  fecha: string
}

export interface AdminOverviewHistItem {
  mes: string
  ct: number
  mr: number
  r: number
}

export interface AdminOverview {
  kpis: AdminOverviewKpis
  config: AdminOverviewConfig
  histSiniestralidad: AdminOverviewHistItem[]
  /** Migración §9.5: el histórico de la cartera originada y de la migrada por separado. */
  histSiniestralidadPorOrigen?: Record<OrigenContrato, AdminOverviewHistItem[]>
  contratosPorVencer: AdminOverviewContratoItem[]
  contratosZonaRiesgo: AdminOverviewContratoItem[]
  moraActiva: AdminOverviewMoraItem[]
  actividadReciente: AdminOverviewActividadItem[]
  /** Adenda 3 V2 §9: contadores de «no soy yo». null o ausente = sin dato. */
  noSoyYo?: {
    total30d: number
    escalados30d: number
    porAsesor: Array<{ id: string; nombre: string; total: number }>
    porInmobiliaria: Array<{ id: string; nombre: string; total: number }>
    cedulasReincidentes: number
  } | null
  meta: {
    metricasNoDisponibles: string[]
    /** Cuándo calculó la API las cifras (las guarda 5 min). */
    generadoEn?: string
  }
}

export interface TesoreriaConfig {
  capitalDisponible: number
  reservaMinima: number
}

// ── Secciones del Centro de Control ─────────

export interface InmobiliariaRow {
  id: string
  nombre: string
  nit: string | null
  contacto: string | null
  cargoContacto: string | null
  telefono: string | null
  ciudad: string | null
  estado: string
  desde: string
  contratosActivos: number
  /** De los activos, los que llegaron por migración de cartera. */
  contratosMigrados?: number
  canonTotal: number
  moraActivaCount: number
  /** Créditos de estudio de la organización. */
  estudios: { comprados: number; usados: number; disponibles: number; ultimaCompra: string | null }
}

export interface PropietarioRow {
  id: string
  nombre: string
  cedula: string | null
  telefono: string | null
  ciudad: string | null
  estado: string
  desde: string
  contratosActivos: number
  canonTotal: number
  moraActivaCount: number
  /** Estudios pagados (evaluaciones completadas) de sus inmuebles. */
  estudiosPagados: number
  ultimoPagoEstudio: string | null
}

export interface InquilinoRow {
  contratoId: string
  origen?: OrigenContrato
  expedienteId: string
  inquilino: string
  cedula: string | null
  telefono: string | null
  inmueble: string
  municipio: string | null
  canon: number
  score: number | null
  resultado: string | null
  mes: number
  pago: 'mora' | 'al_dia'
  coarrendatario: string | null
  fechaFin: string | null
  email: string | null
  ocupacion: string | null
  actividadEconomica: string | null
  ingresos: number | null
  empresa: string | null
  tipoPersona: string | null
  /** Color de las fichas: lo decide el API con los cortes vigentes. Opcional: un API anterior no lo manda. */
  scoreTono?: TonoFicha | null
  /** Canon sobre ingresos declarados (%). */
  cargaPct?: number | null
  cargaTono?: TonoFicha | null
}

export type TonoFicha = 'verde' | 'amarillo' | 'rojo'

export interface ContratoAdminRow {
  id: string
  origen?: OrigenContrato
  inmueble: string
  inquilino: string
  propietario: string
  canon: number
  inicio: string | null
  fin: string | null
  mes: number
  estado: string
  porVencer: boolean
  pago: 'mora' | 'al_dia'
  motivoCierre: string | null
}

export interface VitrinaPublicadoRow {
  id: string
  codigo: string | null
  inmueble: string
  tipo: string | null
  canon: number
  municipio: string | null
  publicado: string
  estado: string
  visitas: number // vistas desde que se publicó (histórico)
  contactos: number // interesados "Me interesa" sin cuenta
}

export interface VitrinaProspectoRow {
  expedienteId: string
  nombre: string
  telefono: string | null
  inmueble: string
  fecha: string
  fuente: string
  estado: string
  notas: string | null
}

export interface VitrinaData {
  publicados: VitrinaPublicadoRow[]
  prospectos: VitrinaProspectoRow[]
  /** Vistas del mes en curso (hora Colombia): el mismo número del Resumen. */
  visitasMes: number
}

export interface IngresoContratoRow {
  contratoId: string
  origen?: OrigenContrato
  inquilino: string
  inmueble: string
  canon: number
  afianzamiento: number
  iva: number
  total: number
}

/** Contrato activo que no entra en el mes, con el porqué. */
export interface IngresoExcluidoRow {
  contratoId: string
  origen?: OrigenContrato
  inquilino: string
  inmueble: string
  canon: number
  fechaInicio: string | null
  motivo: 'inicia_despues' | 'sin_estudio' | 'sin_dato'
}

export interface IngresosData {
  valorAfianzamientoMensual: number
  ivaGarantiaPorcentaje: number
  totalAfianzamiento: number
  totalIva: number
  totalBruto: number
  porContrato: IngresoContratoRow[]
  excluidos?: IngresoExcluidoRow[]
  porOrigen?: TotalesPorOrigen
}

// ── Detalle de aliado (inmobiliaria/propietario) ────────────

export interface PerfilInmuebleRow {
  id: string
  codigo: string | null
  direccion: string | null
  ciudad: string | null
  estado: string | null
}

export interface PerfilContratoRow {
  id: string
  inmueble: string
  inquilino: string
  canon: number
  estado: string
  fechaInicio: string | null
  fechaFin: string | null
  mes: number
  pago: 'mora' | 'al_dia'
}

export interface PerfilDetalle {
  id: string
  rol: string
  nombre: string
  nit: string | null
  documento: string | null
  telefono: string | null
  ciudad: string | null
  direccion: string | null
  estado: string
  desde: string
  representante: string | null
  matriculaArrendador: string | null
  /** Inmobiliaria autorizada por Cofianza a contratar sin matrícula y sin número registrado. */
  matriculaPendiente?: boolean
  recaudo: {
    whatsapp: string | null
    email: string | null
    banco: string | null
    tipoCuenta: string | null
    numeroCuenta: string | null
    titularNombre: string | null
    titularNit: string | null
  }
  resumen: {
    inmuebles: number
    contratosActivos: number
    canonActivo: number
    moraActiva: number
  }
  inmuebles: PerfilInmuebleRow[]
  contratos: PerfilContratoRow[]
}

// ── Mis Inmuebles (propietario) ─────────────────────────────

export interface HistorialInquilino {
  inquilino: string
  desde: string | null
  hasta: string | null
  estado: string
}

export interface MiInmueble {
  id: string
  codigo: string | null
  direccion: string | null
  ciudad: string | null
  tipo: string | null
  canon: number
  habitaciones: number | null
  banos: number | null
  area: number | null
  estado: string
  visibleVitrina: boolean
  fotoFachadaUrl: string | null
  inquilino: string | null
  expedienteId: string | null
  contratoId: string | null
  venceContrato: string | null
  garantiaActiva: boolean
  pago: 'al_dia' | 'mora' | null
  historial: HistorialInquilino[]
  /** Estudios en curso (Flujo §4.2). Informativo: no bloquea nada. */
  estudiosActivos?: number
  /** Reservado: candidato aprobado con el contrato en proceso, aún sin firmar. */
  reservado?: boolean
}

export interface MisInmueblesData {
  /** contratosCancelados / contratosNoCancelados (Adenda 6 §9): opcionales, una API anterior no los manda. */
  resumen: {
    total: number
    arrendados: number
    disponibles: number
    enVitrina: number
    ingresoMes: number
    contratosCancelados?: number
    contratosNoCancelados?: number
    /** Punto 7 del reporte de la Oficina Virtual: los terminados. Una API anterior no los manda. */
    contratosFinalizados?: number
  }
  inmuebles: MiInmueble[]
}

// ── Analítica de cartera (inmobiliaria) ─────────────────────

export interface MiCarteraAnalitica {
  salud: {
    contratosActivos: number
    /** Con cartera migrada: la de la cartera originada (la migrada va en `migrada`, §9.5). */
    morosidadPct: number
    moraActiva: number
    diasPromedioMora: number
    canonGestionado: number
    contratosMigrados?: number
    canonMigrado?: number
    migrada?: { moraActiva: number; morosidadPct: number }
  }
  estudios: {
    total: number
    aprobados: number
    /** La API puede no enviarlo: entonces no se muestra. */
    scorePromedio?: number | null
    decisiones30d: {
      aprobados: number
      /** Bloque 4: aprobados con segundo firmante (decididos, no aprobados). Ausente con una API anterior. */
      con_segundo_firmante?: number
      /** Bloque 4: bloqueados por listas restrictivas (decididos). Ausente con una API anterior. */
      bloqueados?: number
      /** P26: en decisión (lo que revisa Cofianza y todavía no resuelve); fuera de la tasa. */
      condicionados: number
      rechazados: number
      /** Decididos: aprobados + con segundo firmante + rechazados + bloqueados (con una API anterior, aprobados + rechazados). */
      total: number
      /** Aprobados sobre decididos, con la decisión efectiva (igual que el informe y el dashboard). */
      tasaAprobacion: number
    }
  }
}

// ── Service ─────────────────────────────────

class DashboardService {
  async getSummary(filters?: DashboardFilters): Promise<DashboardSummary> {
    const params = new URLSearchParams()
    if (filters?.dateFrom) params.set('dateFrom', filters.dateFrom)
    if (filters?.dateTo) params.set('dateTo', filters.dateTo)

    const query = params.toString()
    const url = `/dashboard/summary${query ? `?${query}` : ''}`
    const res = await apiClient.get<DashboardSummary>(url)
    return res.data
  }

  async getExpedientesPorEstado(filters?: DashboardFilters): Promise<ExpedientePorEstado[]> {
    const params = new URLSearchParams()
    if (filters?.dateFrom) params.set('dateFrom', filters.dateFrom)
    if (filters?.dateTo) params.set('dateTo', filters.dateTo)

    const query = params.toString()
    const url = `/dashboard/expedientes-por-estado${query ? `?${query}` : ''}`
    const res = await apiClient.get<ExpedientePorEstado[]>(url)
    return res.data
  }

  async getPortfolioStats(): Promise<PortfolioStats> {
    // El Inicio la pide a la vez desde «Primeros pasos» y desde la franja «Su Oficina Virtual» → 1 petición.
    // Solo se comparte mientras está en vuelo, y la clave lleva la cuenta: nunca pasa de una sesión a otra.
    const clave = `portfolio-stats:${useAuthStore.getState().user?.id ?? ''}`
    const res = await coalesceRequest(clave, () => apiClient.get<PortfolioStats>('/dashboard/portfolio-stats'))
    return res.data
  }

  /** `refrescar`: se salta la caché de 5 min de la API (botón «Actualizar»). */
  async getAdminOverview(refrescar = false): Promise<AdminOverview> {
    const res = await apiClient.get<AdminOverview>(`/dashboard/admin/overview${refrescar ? '?refrescar=1' : ''}`)
    return res.data
  }

  async getTesoreria(): Promise<TesoreriaConfig> {
    const res = await apiClient.get<TesoreriaConfig>('/dashboard/admin/tesoreria')
    return res.data
  }

  async updateTesoreria(input: TesoreriaConfig): Promise<TesoreriaConfig> {
    const res = await apiClient.put<TesoreriaConfig>('/dashboard/admin/tesoreria', input)
    return res.data
  }

  async getInmobiliarias(): Promise<InmobiliariaRow[]> {
    const res = await apiClient.get<InmobiliariaRow[]>('/dashboard/admin/inmobiliarias')
    return res.data
  }

  async getPropietarios(): Promise<PropietarioRow[]> {
    const res = await apiClient.get<PropietarioRow[]>('/dashboard/admin/propietarios')
    return res.data
  }

  async getInquilinos(): Promise<InquilinoRow[]> {
    const res = await apiClient.get<InquilinoRow[]>('/dashboard/admin/inquilinos')
    return res.data
  }

  async getContratosAdmin(): Promise<ContratoAdminRow[]> {
    const res = await apiClient.get<ContratoAdminRow[]>('/dashboard/admin/contratos')
    return res.data
  }

  async getVitrinaAdmin(): Promise<VitrinaData> {
    const res = await apiClient.get<VitrinaData>('/dashboard/admin/vitrina')
    return res.data
  }

  async getIngresosAdmin(): Promise<IngresosData> {
    const res = await apiClient.get<IngresosData>('/dashboard/admin/ingresos')
    return res.data
  }

  async getPerfilDetalle(id: string): Promise<PerfilDetalle> {
    const res = await apiClient.get<PerfilDetalle>(`/dashboard/admin/perfiles/${id}/detalle`)
    return res.data
  }

  async getMisInmuebles(): Promise<MisInmueblesData> {
    const res = await apiClient.get<MisInmueblesData>('/dashboard/mis-inmuebles')
    return res.data
  }

  async getMiCarteraAnalitica(): Promise<MiCarteraAnalitica> {
    const res = await apiClient.get<MiCarteraAnalitica>('/dashboard/mi-cartera-analitica')
    return res.data
  }
}

export const dashboardService = new DashboardService()
