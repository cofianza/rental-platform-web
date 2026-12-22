/**
 * Dashboard Operativo — HP-359
 * KPIs reales, gráfica de dona, listado de pendientes con acciones rápidas
 */

'use client'

import { PrimerosPasosWidget } from '@/components/dashboard/PrimerosPasosWidget'
import { useState, useEffect, useCallback, useRef } from 'react'
import Link from 'next/link'
import { PageHeader, KPICard, Badge } from '@/components/ui'
import {
  IconFolderOpen, IconCheck, IconClock, IconDollarSign,
  IconChevronRight, IconRefresh, IconCalendar, IconReceipt, IconX,
  IconAlertTriangle, IconArrowRight, IconCreditCard,
} from '@/components/icons'
import { dashboardService } from '@/services/dashboardService'
import { expedienteService } from '@/services/expedienteService'
import { citaService } from '@/services/citaService'
import { pagoEstudioService } from '@/services/pagoEstudioService'
import { estudioService } from '@/services/estudioService'
import { contratoService } from '@/services/contratoService'
import { fechaCondicion, mensajeCondicionCoarrendatario } from '@/components/expedientes/textoVisible'
import { desgloseDeCifras, fraseDesgloseAprobacion, tasaLegible } from '@/lib/conteosEstudios'
import { sinAccionSegundoFirmante } from '@/lib/etapaEstudio'
import type { ICondicionCoarrendatario } from '@/types/estudio'
import { usePermissions } from '@/hooks/usePermissions'
import { useUltimaPeticion } from '@/hooks/useUltimaPeticion'
import { useAuthStore } from '@/stores/auth.store'
import { formatCurrency, formatDate, ESTADOS_EXPEDIENTE } from '@/lib/constants'
import type { DashboardSummary, ExpedientePorEstado } from '@/services/dashboardService'
import type { IExpediente } from '@/types/expediente'
import { AccionesPendientesWidget } from '@/components/dashboard/AccionesPendientesWidget'
import { TareasInicio } from '@/components/dashboard/TareasInicio'
import { PagosCofianzaAviso } from '@/components/dashboard/PagosCofianzaAviso'
import { OficinaVirtualHero } from '@/components/dashboard/OficinaVirtualHero'
import { MisInmueblesPropietario } from '@/components/dashboard/MisInmueblesPropietario'
import { NotaApelacion } from '@/components/expedientes/NotaApelacion'
// Vista "Centro de Control" (Resumen) del administrador, mockup
// htmls/15_COFIANZA_Dashboard_Interno_v2.html. Las demás secciones se movieron
// a rutas del sidebar; el dashboard del admin muestra solo el Resumen.
import { ResumenSection } from '@/components/dashboard/secciones/ResumenSection'
import { formatNumeroEstudio } from '@/lib/utils'

// ── Date filter presets ─────────────────────────────────────

const DATE_PRESETS = [
  { label: 'Hoy', getValue: () => { const d = new Date(); return { dateFrom: startOfDay(d), dateTo: d.toISOString() } } },
  { label: 'Semana', getValue: () => { const d = new Date(); d.setDate(d.getDate() - 7); return { dateFrom: startOfDay(d), dateTo: new Date().toISOString() } } },
  { label: 'Mes', getValue: () => { const d = new Date(); return { dateFrom: new Date(d.getFullYear(), d.getMonth(), 1).toISOString(), dateTo: d.toISOString() } } },
  { label: 'Trimestre', getValue: () => { const d = new Date(); d.setMonth(d.getMonth() - 3); return { dateFrom: startOfDay(d), dateTo: new Date().toISOString() } } },
] as const

function startOfDay(d: Date): string {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).toISOString()
}

// ── Donut chart colors per estado ───────────────────────────

const ESTADO_COLORS: Record<string, string> = {
  borrador: '#9ca3af',
  en_revision: '#f59e0b',
  informacion_incompleta: '#f97316',
  aprobado: '#22c55e',
  rechazado: '#ef4444',
  condicionado: '#a855f7',
  cerrado: '#64748b',
}

const AUTO_REFRESH_MS = 5 * 60 * 1000 // 5 minutes

// Alcance de "Pendientes prioritarios". "Míos" solo aplica al analista, que es
// quien tiene expedientes asignados a su nombre.
const ALCANCES: Array<{ key: 'todos' | 'mios' | 'sin_asignar'; label: string }> = [
  { key: 'todos', label: 'Todos' },
  { key: 'mios', label: 'Míos' },
  { key: 'sin_asignar', label: 'Sin asignar' },
]

// ── Page Component ──────────────────────────────────────────

export default function DashboardPage() {
  const { hasRole } = usePermissions()
  const userId = useAuthStore((s) => s.user?.id)
  const isAdmin = hasRole('administrador')
  const isOperador = hasRole('operador_analista')
  const isPropietario = hasRole('propietario')
  const isInmobiliaria = hasRole('inmobiliaria')
  const isSolicitante = hasRole('solicitante')
  const isExternalUser = isPropietario || isInmobiliaria || isSolicitante
  // La vista operativa (KPIs + dona + pendientes) solo se renderiza para
  // operador_analista / gerencia_consulta. Admin, solicitante y externos
  // retornan antes, así que NO deben disparar los fetches ni el auto-refresh.
  const needsOperativo = !isAdmin && !isSolicitante && !isExternalUser

  // State
  const [summary, setSummary] = useState<DashboardSummary | null>(null)
  // Las cifras de la tasa de aprobación, si la API las manda (misma definición que /estudios y /reportes).
  const desgloseTasa = desgloseDeCifras(summary?.desglose_aprobacion)
  const [porEstado, setPorEstado] = useState<ExpedientePorEstado[]>([])
  const [pendientes, setPendientes] = useState<IExpediente[]>([])
  const [loading, setLoading] = useState(true)
  const [sectionErrors, setSectionErrors] = useState<Record<string, string>>({})
  const [activePreset, setActivePreset] = useState(2) // "Mes" by default
  // El analista no sabía qué de esta lista era suyo ni qué estaba huérfano:
  // veía los 10 estudios más viejos de toda la plataforma y tenía que irse a
  // /expedientes a activar "Mis estudios" para responder esa pregunta.
  const [alcance, setAlcance] = useState<'todos' | 'mios' | 'sin_asignar'>('todos')
  const refreshTimer = useRef<ReturnType<typeof setInterval> | null>(null)

  // ── Fetch data ──────────────────────────────────────────

  // Cambiar de periodo o de alcance mientras carga: la respuesta vieja se
  // descarta en vez de pisar la del filtro vigente.
  const iniciarPeticion = useUltimaPeticion()
  const fetchAll = useCallback(async (showLoading = true) => {
    const vigente = iniciarPeticion()
    if (showLoading) setLoading(true)
    const errors: Record<string, string> = {}
    // El rango se calcula en cada carga: si se fijaba al abrir la página,
    // "Actualizar" y el auto-refresco pedían siempre hasta esa hora y los
    // estudios nuevos no entraban.
    const filters = DATE_PRESETS[activePreset].getValue()

    // Fetch all 3 sections in parallel, errors are isolated per section
    const [summaryResult, estadoResult, pendientesResult] = await Promise.allSettled([
      dashboardService.getSummary(filters),
      dashboardService.getExpedientesPorEstado(filters),
      expedienteService.getExpedientes({
        search: '',
        // 'condicionado' entra aquí porque la bandeja de expedientes ya lo
        // cuenta como "Requieren acción": tener dos definiciones distintas de
        // pendiente hacía que el dashboard y la bandeja no cuadraran.
        estado: ['borrador', 'en_revision', 'informacion_incompleta', 'condicionado'],
        analista_id: alcance === 'mios' ? (userId ?? '') : '',
        // "Sin asignar" lo filtra el API: antes se pedían 30 y se filtraba aquí,
        // y con los 30 más viejos ya asignados la tarjeta decía que no había.
        sin_analista: alcance === 'sin_asignar',
        page: 1,
        limit: 10,
        sortBy: 'created_at',
        sortOrder: 'asc',
      }),
    ])
    if (!vigente()) return

    if (summaryResult.status === 'fulfilled') {
      setSummary(summaryResult.value)
    } else {
      errors.summary = 'Error al cargar indicadores'
    }

    if (estadoResult.status === 'fulfilled') {
      setPorEstado(estadoResult.value)
    } else {
      errors.chart = 'Error al cargar la gráfica'
    }

    if (pendientesResult.status === 'fulfilled') {
      setPendientes(pendientesResult.value.data)
    } else {
      errors.pendientes = 'Error al cargar pendientes'
    }

    setSectionErrors(errors)
    setLoading(false)
  }, [activePreset, alcance, userId, iniciarPeticion])

  useEffect(() => {
    if (!needsOperativo) return
    fetchAll()
  }, [fetchAll, needsOperativo])

  // Auto-refresh every 5 minutes (solo para la vista operativa)
  useEffect(() => {
    if (!needsOperativo) return
    refreshTimer.current = setInterval(() => {
      if (document.hidden) return // pestaña oculta: no se refresca
      fetchAll(false) // silent refresh without loading skeleton
    }, AUTO_REFRESH_MS)
    return () => {
      if (refreshTimer.current) clearInterval(refreshTimer.current)
    }
  }, [fetchAll, needsOperativo])

  // ── Filter handlers ─────────────────────────────────────

  const handlePresetClick = (index: number) => {
    setActivePreset(index)
  }

  // ── Render ──────────────────────────────────────────────

  // Vista "Centro de Control" para administrador (mockup 15_*): solo el
  // Resumen. Las demás secciones (Inmobiliarias, Propietarios, etc.) ahora
  // viven como rutas del sidebar, no como tabs.
  if (isAdmin) {
    return (
      <div className="space-y-6">
        <AvisoCuentaIncompleta />
        <ResumenSection />
      </div>
    )
  }

  // Vista simplificada para solicitante
  if (isSolicitante) {
    return <SolicitanteDashboard />
  }

  // Propietario: vista "Mis inmuebles" con sidebar (mockup 14) — tarjetas de
  // propiedad con inquilino/contrato/pago reales + solicitudes de visita.
  if (isPropietario) {
    return (
      <div className="space-y-6">
        <AccionesPendientesWidget />
        <MisInmueblesPropietario />
      </div>
    )
  }

  // Inmobiliaria: el Inicio es una lista de tareas (reporte de la Oficina Virtual del 25-nov, puntos 9 a 12):
  // primero lo pendiente, una línea por grupo y cada estudio una sola vez (TareasInicio); después la franja «Su
  // Oficina Virtual», que ya no va en el shell de todas las secciones. Los cupos se gestionan en Pagos y la lista de
  // «Estudios activos» repetía los estudios de los grupos: ya no van aquí.
  if (isExternalUser) {
    return (
      <div className="space-y-6">
        {/* El h1 de la página es el de los pendientes: va primero (los primeros pasos y la franja llevan h2). */}
        <TareasInicio />
        {/* Lo que el titular le debe a Cofianza por la tarifa mensual, con el camino directo para pagarlo. */}
        <PagosCofianzaAviso />
        <PrimerosPasosWidget />
        <OficinaVirtualHero />
      </div>
    )
  }

  // Primera carga: esqueletos. Al cambiar de periodo o alcance se dejan las
  // cifras a la vista (atenuadas) hasta que llegan las nuevas.
  const cargaInicial = loading && summary === null
  const recargando = loading && !cargaInicial

  // Vista completa para admin/operador/gerencia
  return (
    <div className="space-y-6">
      <PageHeader
        title="Inicio"
        subtitle="Indicadores operativos"
      />

      <AvisoCuentaIncompleta />

      {/* Date filter bar */}
      <div className="flex items-center gap-2 flex-wrap">
        <IconCalendar size={16} className="text-gray-500" />
        {DATE_PRESETS.map((preset, idx) => (
          <button
            key={preset.label}
            onClick={() => handlePresetClick(idx)}
            className={`px-3 py-1.5 text-xs font-medium rounded-full transition-colors ${
              activePreset === idx
                ? 'bg-primary-700 text-white'
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
            }`}
          >
            {preset.label}
          </button>
        ))}
        <button
          onClick={() => fetchAll()}
          disabled={loading}
          className="ml-auto inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-gray-600 bg-gray-100 rounded-full hover:bg-gray-200 disabled:opacity-50"
        >
          <IconRefresh size={14} className={loading ? 'animate-spin' : ''} />
          Actualizar
        </button>
      </div>

      {/* KPI Cards */}
      {cargaInicial ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="bg-white rounded-lg shadow-sm border border-gray-200 p-5 animate-pulse">
              <div className="h-4 w-24 bg-gray-200 rounded mb-3" />
              <div className="h-8 w-16 bg-gray-200 rounded mb-2" />
              <div className="h-3 w-32 bg-gray-200 rounded" />
            </div>
          ))}
        </div>
      ) : sectionErrors.summary ? (
        <SectionError message={sectionErrors.summary} onRetry={() => fetchAll()} />
      ) : summary ? (
        <div className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 transition-opacity ${recargando ? 'opacity-60' : ''}`} aria-busy={recargando}>
          {/* Es el total abierto hoy: no depende del periodo elegido. */}
          <KPICard
            title="Estudios abiertos (hoy)"
            value={summary.totalExpedientesActivos}
            icon={IconFolderOpen}
            accentColor="bg-primary-600"
          />
          <KPICard
            title="Tasa de aprobación"
            value={tasaLegible(summary.tasaAprobacion)}
            icon={IconCheck}
            accentColor="bg-green-600"
            // Bloque 4: el mismo desglose de /estudios y /reportes, si la API manda las cifras.
            detalle={desgloseTasa ? fraseDesgloseAprobacion(desgloseTasa) : undefined}
          />
          <KPICard
            title="Tiempo promedio"
            value={`${summary.tiempoPromedioResolucionDias} días`}
            icon={IconClock}
            accentColor="bg-amber-600"
          />
          <KPICard
            title="Ingresos del periodo"
            value={formatCurrency(summary.ingresosDelPeriodo)}
            icon={IconDollarSign}
            accentColor="bg-blue-600"
          />
        </div>
      ) : null}

      {/* Main content: Chart + Pendientes */}
      <div className={`grid grid-cols-1 lg:grid-cols-3 gap-6 transition-opacity ${recargando ? 'pointer-events-none opacity-60' : ''}`} aria-busy={recargando}>
        {/* Donut Chart — 1 col */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 sm:p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Estudios por estado</h2>
          {cargaInicial ? (
            <div className="flex items-center justify-center h-64 animate-pulse">
              <div className="w-48 h-48 bg-gray-200 rounded-full" />
            </div>
          ) : sectionErrors.chart ? (
            <SectionError message={sectionErrors.chart} onRetry={() => fetchAll()} />
          ) : (
            <DonutChart data={porEstado} />
          )}
        </div>

        {/* Pendientes — 2 col */}
        <div className="lg:col-span-2 bg-white rounded-lg shadow-sm border border-gray-200">
          <div className="px-4 sm:px-6 py-4 border-b border-gray-200 flex flex-wrap items-center gap-3">
            <h2 className="text-lg font-semibold text-gray-900 mr-auto">Pendientes prioritarios</h2>
            {/* Filtro de alcance: sin él, "pendientes" era un montón indistinto
                de toda la plataforma y el analista no veía ni lo suyo ni lo
                huérfano. */}
            <div className="flex max-w-full items-center gap-1 overflow-x-auto" role="group" aria-label="Alcance">
              {ALCANCES.filter((a) => a.key !== 'mios' || isOperador).map((a) => (
                <button
                  key={a.key}
                  onClick={() => setAlcance(a.key)}
                  aria-pressed={alcance === a.key}
                  className={`shrink-0 whitespace-nowrap px-3 py-2 sm:py-1.5 text-xs font-medium rounded-full transition-colors ${
                    alcance === a.key
                      ? 'bg-primary-700 text-white'
                      : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                  }`}
                >
                  {a.label}
                </button>
              ))}
            </div>
            <Link
              href={alcance === 'mios' && userId ? `/expedientes?analista_id=${userId}` : '/expedientes'}
              className="text-sm text-primary-600 hover:text-primary-700 font-medium"
            >
              Ver todos
            </Link>
          </div>
          {cargaInicial ? (
            <div className="divide-y divide-gray-100">
              {[1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="px-4 sm:px-6 py-4 animate-pulse">
                  <div className="h-4 w-32 bg-gray-200 rounded mb-2" />
                  <div className="h-3 w-48 bg-gray-200 rounded" />
                </div>
              ))}
            </div>
          ) : sectionErrors.pendientes ? (
            <div className="p-6">
              <SectionError message={sectionErrors.pendientes} onRetry={() => fetchAll()} />
            </div>
          ) : pendientes.length === 0 ? (
            <div className="text-center py-12">
              <IconCheck size={40} className="mx-auto text-green-300 mb-3" />
              <p className="text-sm text-gray-500">
                {alcance === 'mios'
                  ? 'No tiene estudios pendientes'
                  : alcance === 'sin_asignar'
                    ? 'No hay estudios sin responsable'
                    : 'No hay estudios pendientes'}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-gray-100">
              {pendientes.map((exp) => (
                <Link
                  key={exp.id}
                  href={`/expedientes/${exp.id}`}
                  className="flex items-center justify-between gap-2 px-4 sm:px-6 py-3 hover:bg-gray-50 transition-colors"
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 mb-0.5">
                      <span className="text-sm font-medium text-gray-900">
                        {exp.numero_expediente ? `Estudio ${formatNumeroEstudio(exp.numero_expediente)}` : 'Estudio sin número'}
                      </span>
                      <Badge estado={exp.estado} />
                    </div>
                    <p className="text-xs text-gray-500 truncate">
                      {exp.solicitante
                        ? exp.solicitante.nombre
                        : 'Sin solicitante'}
                      {exp.inmueble?.direccion ? ` · ${exp.inmueble.direccion}` : ''}
                    </p>
                    <p className="text-[10px] text-gray-500 mt-0.5">
                      {formatDate(exp.created_at)}
                      {/* Sin este aviso, un estudio huérfano se veía igual que
                          uno ya asignado y se quedaba parado sin que nadie lo
                          notara. */}
                      {exp.analista ? (
                        ` · ${exp.analista.nombre} ${exp.analista.apellido}`
                      ) : (
                        <span className="text-red-600 font-medium"> · Sin responsable</span>
                      )}
                    </p>
                  </div>
                  <IconChevronRight size={16} className="text-gray-500 shrink-0" />
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>

    </div>
  )
}

// ── Solicitante Dashboard ────────────────────────────────────

const PROCESS_STEPS = [
  { id: 'expediente', label: 'Estudio', description: 'Su estudio está registrado' },
  { id: 'cita', label: 'Visita', description: 'Agende una visita al inmueble' },
  { id: 'estudio', label: 'Evaluación', description: 'Evaluación crediticia en proceso' },
  { id: 'aprobado', label: 'Resultado', description: 'Resultado de la evaluación' },
  { id: 'contrato', label: 'Contrato', description: 'Generación y revisión del contrato' },
  { id: 'firma', label: 'Firma', description: 'Firma electrónica del contrato' },
  { id: 'vigente', label: 'Listo', description: 'Contrato vigente' },
]

/** Revisión UX del 2-dic: el contrato va a nombre de su segundo firmante; su camino termina en el resultado. */
const PASOS_FUERA_DEL_CONTRATO = PROCESS_STEPS.slice(0, PROCESS_STEPS.findIndex((p) => p.id === 'contrato'))
const DESCRIPCION_FUERA_DEL_CONTRATO = 'Usted no forma parte del contrato. No tiene que hacer nada más.'

function getProcessStep(expedienteEstado: string, citaRealizada: boolean): number {
  // Si todavia no hay cita realizada, el solicitante esta en el paso de "Cita previa"
  // (excepto si el expediente ya esta en un estado terminal o avanzado)
  if (!citaRealizada && (expedienteEstado === 'borrador' || expedienteEstado === 'en_revision' || expedienteEstado === 'informacion_incompleta')) {
    return 1 // Cita previa
  }

  // Una vez la cita esta realizada, seguimos el flujo normal
  switch (expedienteEstado) {
    case 'borrador': return 2 // cita realizada, tocaria estudio
    case 'en_revision': return 2 // estudio en proceso
    case 'informacion_incompleta': return 2
    case 'aprobado': return 4
    case 'condicionado': return 3
    case 'rechazado': return 3
    case 'cerrado': return 6
    default: return 0
  }
}

/** Info de la cita "activa" de un expediente para el dashboard del solicitante. */
type CitaActivaEstado = 'solicitada' | 'confirmada' | 'realizada'
interface CitaActivaInfo {
  estado: CitaActivaEstado
  fecha: string | null // fecha_confirmada || fecha_propuesta, ISO
  estudioHabilitado: boolean // para banner "esperando que habiliten su evaluación"
  /** «No habilitar» tras la visita: el estudio no continúa (aviso «Estudio no continúa»). */
  estudioRechazado: boolean
}

/** Elige la cita más relevante para mostrar: prioriza realizada > confirmada > solicitada. */
function resolverCitaActiva(
  citas: Array<{
    estado: string
    fecha_propuesta: string | null
    fecha_confirmada: string | null
    expediente?: { estudio_habilitado: boolean; estudio_rechazado?: boolean } | null
  }>,
): CitaActivaInfo | null {
  const activas = citas.filter((c) => c.estado === 'realizada' || c.estado === 'confirmada' || c.estado === 'solicitada')
  if (activas.length === 0) return null
  const prioridad: Record<string, number> = { realizada: 3, confirmada: 2, solicitada: 1 }
  activas.sort((a, b) => prioridad[b.estado] - prioridad[a.estado])
  const pick = activas[0]
  return {
    estado: pick.estado as CitaActivaEstado,
    fecha: pick.fecha_confirmada || pick.fecha_propuesta,
    estudioHabilitado: pick.expediente?.estudio_habilitado ?? false,
    estudioRechazado: !!pick.expediente?.estudio_rechazado,
  }
}

/** "23 abr 2026, 3:00 p. m." en zona Bogotá (independiente del browser). */
function formatCitaFecha(iso: string | null): string {
  if (!iso) return 'Fecha por confirmar'
  return new Date(iso).toLocaleString('es-CO', {
    timeZone: 'America/Bogota',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  })
}

/** Info del pago del estudio por expediente (cuando ya aplica). */
interface PagoEstudioInfo {
  estado: string // 'sin_definir' | 'pendiente' | 'procesando' | 'completado' | 'fallido' | 'cancelado' | 'asumido_inmobiliaria'
  linkPago: string | null // payment_link_url de Mercado Pago si existe
  /** 'gestor' (opción B): paga quien tramita, el arrendatario no paga nada. */
  paga: 'gestor' | 'arrendatario' | null
  /** Total al prospecto, con el IVA incluido (Adenda de precios §1.2). */
  monto: string
}

/**
 * Equipo de Cofianza (administrador, analista, gerencia): aviso de que a su
 * cuenta le faltan datos personales. No bloquea nada. Solo `false` lo muestra
 * (undefined = el dato aún no llegó).
 */
function AvisoCuentaIncompleta() {
  const incompleta = useAuthStore((s) => s.user?.perfil_completo === false)
  if (!incompleta) return null
  return (
    <div className="flex items-start gap-3 p-5 bg-amber-50 border border-amber-200 rounded-lg">
      <IconAlertTriangle size={20} className="text-amber-600 mt-0.5 shrink-0" />
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-amber-900">A su cuenta le faltan datos</p>
        <p className="text-xs text-amber-800 mt-1">
          Complete su teléfono y su documento de identidad (tipo y número) para dejar su cuenta al día.
        </p>
        <Link
          href="/configuracion/cuenta?returnTo=%2Fdashboard"
          className="inline-flex items-center gap-1.5 mt-3 px-3 py-1.5 bg-amber-600 text-white text-xs font-medium rounded hover:bg-amber-700 transition-colors"
        >
          Completar en Mi cuenta
          <IconArrowRight size={14} />
        </Link>
      </div>
    </div>
  )
}

/** Al prospecto, con el estudio en revisión y sin un texto más preciso de la API. Nunca «condicionado»: es el estado interno. */
const TEXTO_EN_REVISION_PROSPECTO = 'Su estudio está en revisión. Ábralo para ver qué sigue.'

function SolicitanteDashboard() {
  const [expedientes, setExpedientes] = useState<IExpediente[]>([])
  const [citasByExpediente, setCitasByExpediente] = useState<Record<string, CitaActivaInfo | null>>({})
  const [pagoByExpediente, setPagoByExpediente] = useState<Record<string, PagoEstudioInfo | null>>({})
  // Adenda 3 §6: la fecha límite de la condición de coarrendatario (solo condicionados).
  const [condicionByExpediente, setCondicionByExpediente] = useState<Record<string, ICondicionCoarrendatario | null>>({})
  // «Aprobado con segundo firmante» sin nada que hacer (Cofianza verifica a la otra persona): el texto de la API.
  const [revisionByExpediente, setRevisionByExpediente] = useState<Record<string, string | null>>({})
  // El contrato va a nombre de su segundo firmante y él no forma parte (la meta del listado de contratos).
  const [fueraByExpediente, setFueraByExpediente] = useState<Record<string, boolean>>({})
  const [loadingExp, setLoadingExp] = useState(true)
  // Los banners esperan citas y pagos; sin esto saldría un falso "Agendar
  // visita" mientras llegan las citas.
  const [loadingBanners, setLoadingBanners] = useState(true)
  const [expError, setExpError] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  // H43: el registro ya no pide documento. Solo `true` muestra el aviso
  // (undefined = aún no llegó el dato → no se muestra).
  const documentoPendiente = useAuthStore((s) => s.user?.documento_pendiente === true)

  useEffect(() => {
    // 20 y no 5: esta lista ES "mis solicitudes" del arrendatario (el listado
    // /expedientes es la bandeja operativa del equipo y no es para él).
    expedienteService.getExpedientes({ page: 1, limit: 20, sortBy: 'created_at', sortOrder: 'desc' })
      .then(async (res) => {
        setExpedientes(res.data)
        // La lista se pinta ya: antes esperaba citas y luego pagos en serie
        // (tres oleadas detrás de un solo esqueleto).
        setLoadingExp(false)
        const citasMap: Record<string, CitaActivaInfo | null> = {}
        const pagoMap: Record<string, PagoEstudioInfo | null> = {}
        const condicionMap: Record<string, ICondicionCoarrendatario | null> = {}
        const revisionMap: Record<string, string | null> = {}
        const fueraMap: Record<string, boolean> = {}
        await Promise.all([
          ...res.data.map(async (exp) => {
            try {
              const citas = await citaService.getCitasByExpediente(exp.id)
              citasMap[exp.id] = resolverCitaActiva(citas)
            } catch {
              citasMap[exp.id] = null
            }
          }),
          // Estado del pago (CTA "Pagar ahora") solo con el paso de cita
          // resuelto. exp.cita_realizada (RPC) ya cubre la cita realizada, la
          // OMITIDA (3.2) y la invitación, así que no espera a las citas.
          ...res.data.map(async (exp) => {
            if (!exp.cita_realizada) {
              pagoMap[exp.id] = null
              return
            }
            try {
              const estado = await pagoEstudioService.getEstado(exp.id)
              pagoMap[exp.id] = {
                estado: estado.estado,
                linkPago: estado.pago?.payment_link_url || null,
                paga: estado.paga,
                monto: `${estado.monto_formateado} COP${estado.iva > 0 ? ' (IVA incluido)' : ''}`,
              }
            } catch {
              pagoMap[exp.id] = null
            }
          }),
          ...res.data
            .filter((exp) => exp.estado === 'condicionado')
            .map(async (exp) => {
              try {
                const { data } = await estudioService.getEstudiosForExpediente(exp.id, 1, 10)
                condicionMap[exp.id] = data.find((e) => e.condicion_coarrendatario)?.condicion_coarrendatario ?? null
                const sinAccion = data.find((e) => e.estado !== 'cancelado' && sinAccionSegundoFirmante(e))
                revisionMap[exp.id] = sinAccion ? sinAccion.siguiente_accion_texto?.trim() || TEXTO_EN_REVISION_PROSPECTO : null
              } catch {
                condicionMap[exp.id] = null
                revisionMap[exp.id] = null
              }
            }),
          ...res.data
            .filter((exp) => exp.estado === 'aprobado' || (exp.estado === 'cerrado' && !exp.estado_pre_cancelacion))
            .map(async (exp) => {
              try {
                const { meta } = await contratoService.getContratosForExpediente(exp.id, { limit: 20 })
                fueraMap[exp.id] = meta.fuera_del_contrato === true
              } catch {
                fueraMap[exp.id] = false
              }
            }),
        ])
        setCitasByExpediente(citasMap)
        setPagoByExpediente(pagoMap)
        setCondicionByExpediente(condicionMap)
        setRevisionByExpediente(revisionMap)
        setFueraByExpediente(fueraMap)
      })
      .catch(() => setExpError(true))
      .finally(() => {
        setLoadingExp(false)
        setLoadingBanners(false)
      })
  }, [reloadKey])

  // Clasificar expedientes según el estado de su cita activa, para apilar banners.
  const estadoActivo = (exp: IExpediente) =>
    exp.estado === 'borrador' || exp.estado === 'en_revision' || exp.estado === 'informacion_incompleta'

  // Excluir los expedientes con la cita OMITIDA (3.2) o creados por invitación:
  // exp.cita_realizada (RPC) ya considera esos casos — sin esto, el banner le
  // pediría al solicitante agendar una visita que se decidió omitir.
  const expedientesSinCita = expedientes.filter(
    (exp) => estadoActivo(exp) && !citasByExpediente[exp.id] && !exp.cita_realizada,
  )
  // Los banners de cita pendiente se omiten si la cita ya quedo resuelta por
  // otra via (omitida 3.2 / invitacion): exp.cita_realizada del RPC.
  const expedientesCitaSolicitada = expedientes.filter(
    (exp) => estadoActivo(exp) && !exp.cita_realizada && citasByExpediente[exp.id]?.estado === 'solicitada',
  )
  const expedientesCitaConfirmada = expedientes.filter(
    (exp) => estadoActivo(exp) && !exp.cita_realizada && citasByExpediente[exp.id]?.estado === 'confirmada',
  )
  // Cita realizada pero aún no habilitan la evaluación: el solicitante
  // depende de una acción externa — mostramos banner ámbar sutil. Si ya
  // decidieron no habilitarla, no hay nada que esperar (lo dice su tarjeta).
  const expedientesEsperandoHabilitacion = expedientes.filter(
    (exp) =>
      estadoActivo(exp) &&
      citasByExpediente[exp.id]?.estado === 'realizada' &&
      citasByExpediente[exp.id]?.estudioHabilitado === false &&
      !citasByExpediente[exp.id]?.estudioRechazado,
  )
  // Estudio habilitado + pago pendiente: acción activa del solicitante.
  // pagoByExpediente solo se llena cuando la cita quedo resuelta (realizada u
  // omitida/invitacion) y el estado del pago se pudo consultar — basta con el
  // estado del pago, sin re-exigir la fila de cita (que no existe al omitir).
  // Opción B (paga === 'gestor'): el cobro es de quien tramita; el
  // arrendatario no paga nada y el detalle se lo dice.
  const expedientesPagoPendiente = expedientes.filter(
    (exp) =>
      estadoActivo(exp) &&
      pagoByExpediente[exp.id]?.paga !== 'gestor' &&
      (pagoByExpediente[exp.id]?.estado === 'pendiente' ||
        pagoByExpediente[exp.id]?.estado === 'fallido'),
  )
  // §6.3: eslabón nuevo, ANTES del pago. El gestor ya decidió que el pago lo
  // hace el arrendatario, pero primero tiene que firmar el habeas data — el
  // enlace de pago ni siquiera existe todavía. Sin este banner el prospecto
  // pasaba de "esperando habilitación" a "paga", que es el orden viejo.
  const expedientesEsperandoAutorizacion = expedientes.filter(
    (exp) => estadoActivo(exp) && pagoByExpediente[exp.id]?.estado === 'esperando_autorizacion',
  )

  return (
    <div className="space-y-6">
      <PageHeader
        title="Mi Panel de Arrendatario"
        subtitle="Consulte el estado de sus estudios de arrendamiento"
      />

      {documentoPendiente && (
        <div className="flex items-start gap-3 p-5 bg-amber-50 border border-amber-200 rounded-lg">
          <IconAlertTriangle size={20} className="text-amber-600 mt-0.5 shrink-0" />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-amber-900">Complete su documento</p>
            <p className="text-xs text-amber-800 mt-1">
              Agregue su tipo y número de documento de identidad. Lo necesitamos para que autorice la consulta de su estudio.
            </p>
            <Link
              href="/configuracion/cuenta?returnTo=%2Fdashboard"
              className="inline-flex items-center gap-1.5 mt-3 px-3 py-1.5 bg-amber-600 text-white text-xs font-medium rounded hover:bg-amber-700 transition-colors"
            >
              Completar en Mi cuenta
              <IconArrowRight size={14} />
            </Link>
          </div>
        </div>
      )}

      {/* Banners apilados: uno por expediente + estado de cita.
          Naranja/gradient: sin cita → CTA "Agendar cita".
          Azul: cita solicitada → esperando confirmación del propietario.
          Verde: cita confirmada → fecha lista para la visita.
          Ámbar: cita realizada pero el propietario aún no habilita la evaluación.
          Ámbar: ya se definió el pago pero el arrendatario aún no autoriza (§6.3).
          Primario/gradient: ya autorizó y el pago está pendiente → CTA "Pagar estudio".
          Si el pago está completado o asumido, no mostramos banner; el stepper de la card toma el relevo. */}
      {!loadingBanners && (expedientesSinCita.length + expedientesCitaSolicitada.length + expedientesCitaConfirmada.length + expedientesEsperandoHabilitacion.length + expedientesEsperandoAutorizacion.length + expedientesPagoPendiente.length) > 0 && (
        <div className="space-y-3">
          {/* Sin cita */}
          {expedientesSinCita.map((exp) => (
            <div key={`sin-${exp.id}`} className="relative overflow-hidden bg-gradient-to-r from-primary-700 to-cyan-700 rounded-xl p-4 sm:p-6 text-white shadow-lg">
              <div className="absolute -top-8 -right-8 w-40 h-40 bg-white/10 rounded-full blur-3xl pointer-events-none" />
              <div className="absolute -bottom-6 -left-6 w-32 h-32 bg-cyan-300/20 rounded-full blur-3xl pointer-events-none" />
              <div className="relative flex flex-col md:flex-row items-start md:items-center gap-4">
                <div className="w-14 h-14 rounded-full bg-white/20 backdrop-blur-sm border border-white/30 flex items-center justify-center shrink-0">
                  <IconCalendar size={28} className="text-white" />
                </div>
                <div className="flex-1 min-w-0">
                  <h3 className="text-lg font-bold mb-1">Tiene una visita pendiente por agendar</h3>
                  <p className="text-sm text-white/90">
                    Antes de continuar con su evaluación crediticia, agende una visita al inmueble. Quien administra el inmueble confirmará la fecha.
                  </p>
                </div>
                <Link
                  href={`/expedientes/${exp.id}`}
                  className="w-full md:w-auto flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-primary-700 bg-white rounded-lg hover:bg-primary-50 shadow-md transition-all shrink-0"
                >
                  <IconCalendar size={16} />
                  {/* Decía "Ver detalles de la cita" en el banner de la cita que
                      todavía no existe: el prospecto no sabía si ya la había
                      pedido o si aún tenía que agendarla. */}
                  Agendar visita
                </Link>
              </div>
            </div>
          ))}

          {/* Cita solicitada — azul */}
          {expedientesCitaSolicitada.map((exp) => {
            const cita = citasByExpediente[exp.id]!
            return (
              <div key={`sol-${exp.id}`} className="bg-blue-50 border border-blue-200 rounded-xl p-5 shadow-sm">
                <div className="flex flex-col md:flex-row items-start md:items-center gap-4">
                  <div className="w-12 h-12 rounded-full bg-blue-100 border border-blue-200 flex items-center justify-center shrink-0">
                    <IconClock size={22} className="text-blue-700" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="text-base font-semibold text-blue-900 mb-0.5">
                      Solicitud de visita enviada
                    </h3>
                    <p className="text-sm text-blue-800">
                      Quien administra el inmueble revisará su fecha propuesta. Le notificaremos cuando la confirme.
                    </p>
                    <p className="text-xs text-blue-700 mt-1">
                      Fecha propuesta: <strong>{formatCitaFecha(cita.fecha)}</strong>
                    </p>
                  </div>
                  <Link
                    href={`/expedientes/${exp.id}`}
                    className="w-full md:w-auto flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-blue-800 bg-white border border-blue-300 rounded-lg hover:bg-blue-50 shadow-sm transition-colors shrink-0"
                  >
                    Ver detalles de la cita
                  </Link>
                </div>
              </div>
            )
          })}

          {/* §6.3: primero autorizar, después pagar — ámbar, sin CTA de pago
              (todavía no hay nada que pagar y ofrecerlo sería cobrar antes de
              autorizar, justo lo que el requisito prohíbe). */}
          {expedientesEsperandoAutorizacion.map((exp) => (
            <div key={`aut-${exp.id}`} className="bg-amber-50 border border-amber-200 rounded-xl p-5 shadow-sm">
              <div className="flex flex-col md:flex-row items-start md:items-center gap-4">
                <div className="w-12 h-12 rounded-full bg-amber-100 border border-amber-200 flex items-center justify-center shrink-0">
                  <IconClock size={22} className="text-amber-700" />
                </div>
                <div className="flex-1 min-w-0">
                  <h3 className="text-base font-semibold text-amber-900 mb-0.5">
                    Firme su autorización para continuar
                  </h3>
                  <p className="text-sm text-amber-800">
                    Le enviamos por correo y WhatsApp el enlace para autorizar la consulta en centrales de riesgo.
                    Apenas lo firme le llega el enlace de pago del estudio.
                  </p>
                </div>
                <Link
                  href={`/expedientes/${exp.id}`}
                  className="w-full md:w-auto flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-amber-800 bg-white border border-amber-300 rounded-lg hover:bg-amber-50 shadow-sm transition-colors shrink-0"
                >
                  Ver mi estudio
                </Link>
              </div>
            </div>
          ))}

          {/* Evaluación habilitada, pago pendiente → CTA "Pagar ahora" (gradient primario) */}
          {expedientesPagoPendiente.map((exp) => {
            const pago = pagoByExpediente[exp.id]
            const esFallido = pago?.estado === 'fallido'
            return (
              <div key={`pago-${exp.id}`} className="relative overflow-hidden bg-gradient-to-r from-primary-700 to-cyan-700 rounded-xl p-4 sm:p-6 text-white shadow-lg">
                <div className="absolute -top-8 -right-8 w-40 h-40 bg-white/10 rounded-full blur-3xl pointer-events-none" />
                <div className="absolute -bottom-6 -left-6 w-32 h-32 bg-cyan-300/20 rounded-full blur-3xl pointer-events-none" />
                <div className="relative flex flex-col md:flex-row items-start md:items-center gap-4">
                  <div className="w-14 h-14 rounded-full bg-white/20 backdrop-blur-sm border border-white/30 flex items-center justify-center shrink-0">
                    <IconCreditCard size={28} className="text-white" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="text-lg font-bold mb-1">
                      {esFallido ? 'No pudimos procesar su pago' : 'Pague su estudio'}
                    </h3>
                    <p className="text-sm text-white/90">
                      {esFallido
                        ? 'Hubo un problema con el pago anterior. Intente de nuevo para continuar con su estudio.'
                        : `Total: ${pago?.monto}. Al confirmarse el pago iniciamos su evaluación crediticia.`}
                    </p>
                  </div>
                  {pago?.linkPago ? (
                    <a
                      href={pago.linkPago}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full md:w-auto flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-primary-700 bg-white rounded-lg hover:bg-primary-50 shadow-md transition-all shrink-0"
                    >
                      {esFallido ? 'Reintentar pago' : 'Pagar ahora'}
                      <IconArrowRight size={16} />
                    </a>
                  ) : (
                    <Link
                      href={`/expedientes/${exp.id}`}
                      className="w-full md:w-auto flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-primary-700 bg-white rounded-lg hover:bg-primary-50 shadow-md transition-all shrink-0"
                    >
                      Ver detalles del pago
                    </Link>
                  )}
                </div>
              </div>
            )
          })}

          {/* Cita realizada, estudio pendiente de habilitar — ámbar sutil */}
          {expedientesEsperandoHabilitacion.map((exp) => (
            <div key={`esp-${exp.id}`} className="bg-amber-50 border border-amber-200 rounded-xl p-5 shadow-sm">
              <div className="flex flex-col md:flex-row items-start md:items-center gap-4">
                <div className="w-12 h-12 rounded-full bg-amber-100 border border-amber-200 flex items-center justify-center shrink-0">
                  <IconClock size={22} className="text-amber-700" />
                </div>
                <div className="flex-1 min-w-0">
                  <h3 className="text-base font-semibold text-amber-900 mb-0.5">
                    Esperando que habiliten su evaluación
                  </h3>
                  <p className="text-sm text-amber-800">
                    Su visita ya se realizó. Cuando quien administra el inmueble habilite su evaluación, le escribiremos con el siguiente paso.
                  </p>
                </div>
                <Link
                  href={`/expedientes/${exp.id}`}
                  className="w-full md:w-auto flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-amber-800 bg-white border border-amber-300 rounded-lg hover:bg-amber-50 shadow-sm transition-colors shrink-0"
                >
                  Ver mi estudio
                </Link>
              </div>
            </div>
          ))}

          {/* Cita confirmada — verde */}
          {expedientesCitaConfirmada.map((exp) => {
            const cita = citasByExpediente[exp.id]!
            return (
              <div key={`conf-${exp.id}`} className="bg-green-50 border border-green-200 rounded-xl p-5 shadow-sm">
                <div className="flex flex-col md:flex-row items-start md:items-center gap-4">
                  <div className="w-12 h-12 rounded-full bg-green-100 border border-green-200 flex items-center justify-center shrink-0">
                    <IconCheck size={22} className="text-green-700" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="text-base font-semibold text-green-900 mb-0.5">
                      ¡Cita confirmada!
                    </h3>
                    <p className="text-sm text-green-800">
                      Lo esperamos el <strong>{formatCitaFecha(cita.fecha)}</strong>.
                    </p>
                  </div>
                  <Link
                    href={`/expedientes/${exp.id}`}
                    className="w-full md:w-auto flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-green-800 bg-white border border-green-300 rounded-lg hover:bg-green-50 shadow-sm transition-colors shrink-0"
                  >
                    Ver detalles de la cita
                  </Link>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Active processes */}
      {loadingExp ? (
        <div className="bg-white rounded-lg border border-gray-200 p-4 sm:p-8 animate-pulse" role="status" aria-label="Cargando sus estudios…">
          <div className="h-6 w-48 max-w-full bg-gray-200 rounded mb-4" />
          <div className="h-4 w-full bg-gray-200 rounded mb-2" />
          <div className="h-4 w-3/4 bg-gray-200 rounded" />
        </div>
      ) : expError ? (
        <div className="bg-red-50 border border-red-200 rounded-lg p-6 text-center">
          <p className="text-sm text-red-800 mb-3">No pudimos cargar sus estudios. Puede ser un problema de conexión.</p>
          <button
            type="button"
            onClick={() => {
              setLoadingExp(true)
              setLoadingBanners(true)
              setExpError(false)
              setReloadKey((k) => k + 1)
            }}
            className="rounded-lg border border-red-300 bg-white px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-100"
          >
            Reintentar
          </button>
        </div>
      ) : expedientes.length === 0 ? (
        <div className="bg-white rounded-lg border border-gray-200 p-8 text-center">
          <IconFolderOpen size={48} className="mx-auto text-gray-300 mb-4" />
          <h3 className="text-lg font-semibold text-gray-900 mb-2">Sin estudios activos</h3>
          <p className="text-sm text-gray-500 mb-4">Aún no tiene estudios de arrendamiento. Explore la vitrina para encontrar su próximo hogar.</p>
          <Link href="/" className="inline-flex items-center gap-2 px-4 py-2 bg-primary-700 text-white font-medium rounded-lg hover:bg-primary-800 transition-colors">
            Explorar inmuebles
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {expedientes.map((exp) => {
            // exp.cita_realizada (RPC) incluye la cita omitida (3.2) y los
            // expedientes por invitación; el map local cubre el refresco fino.
            const citaRealizada = !!exp.cita_realizada || citasByExpediente[exp.id]?.estado === 'realizada'
            // Cerrado DESPUÉS de "no aprobable" no es una cancelación: sin esto el
            // prospecto leía "Cancelado" (y veía el stepper) en vez del cierre §10.
            const cerradoNoAprobable = exp.estado === 'cerrado' && exp.estado_pre_cancelacion === 'rechazado'
            const isCancelled = exp.estado === 'cerrado' && !!exp.estado_pre_cancelacion && !cerradoNoAprobable
            // Si fue cancelado, calculamos los pasos completados desde el
            // estado pre-cancelacion. Asi el solicitante ve hasta donde
            // llego el proceso antes de que el propietario lo cancelara.
            const currentStep = isCancelled && exp.estado_pre_cancelacion
              ? getProcessStep(exp.estado_pre_cancelacion, citaRealizada)
              : getProcessStep(exp.estado, citaRealizada)
            const isRejected = exp.estado === 'rechazado' || cerradoNoAprobable
            const isConditioned = exp.estado === 'condicionado'
            const condicion = condicionByExpediente[exp.id]
            const textoRevision = revisionByExpediente[exp.id] ?? null
            // Decidieron no habilitar la evaluación: el stepper «en curso» mentía.
            const noContinua = estadoActivo(exp) && !!citasByExpediente[exp.id]?.estudioRechazado
            // Fuera del contrato: los pasos hasta el resultado, todos completos. Mientras se lee el contrato de un
            // aprobado o cerrado, sin barra (si no, se veía «Contrato» un instante).
            const fuera = !!fueraByExpediente[exp.id]
            const leyendoContrato = loadingBanners && (exp.estado === 'aprobado' || (exp.estado === 'cerrado' && !exp.estado_pre_cancelacion))
            const pasos = fuera ? PASOS_FUERA_DEL_CONTRATO : PROCESS_STEPS
            const pasoBarra = fuera ? pasos.length : currentStep
            const pasoMovil = Math.min(pasoBarra, pasos.length - 1)

            return (
              <Link
                key={exp.id}
                href={`/expedientes/${exp.id}`}
                className="block bg-white rounded-lg border border-gray-200 p-4 sm:p-6 hover:border-primary-300 hover:shadow-sm transition-all"
              >
                {/* Header */}
                <div className="flex items-start justify-between gap-2 mb-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <span className="font-semibold text-gray-900">{exp.numero_expediente ? `Estudio ${formatNumeroEstudio(exp.numero_expediente)}` : 'Estudio'}</span>
                      {isCancelled ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-700 border border-red-200">
                          Cancelado
                        </span>
                      ) : (
                        <Badge
                          estado={cerradoNoAprobable ? 'rechazado' : exp.estado}
                          label={
                            noContinua
                              ? 'No continúa'
                              : // Flujo §10: al prospecto, «No aprobable por ahora» (no el «No aprobado» de la Oficina Virtual).
                                isRejected
                                ? 'No aprobable por ahora'
                                : exp.estado === 'borrador'
                                ? 'En preparación'
                                : // Sin nada que hacer mientras Cofianza verifica: el mismo nombre del detalle.
                                  isConditioned && textoRevision
                                  ? 'En revisión'
                                  : undefined
                          }
                        />
                      )}
                    </div>
                    <p className="text-sm text-gray-500 break-words">
                      {exp.inmueble?.direccion || exp.inmueble?.titulo || 'Inmueble por definir'}
                      {exp.inmueble?.ciudad ? `, ${exp.inmueble.ciudad}` : ''}
                    </p>
                  </div>
                  <IconChevronRight size={20} className="text-gray-500 mt-1 shrink-0" />
                </div>

                {/* Stepper */}
                {isRejected ? (
                  <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                    <p className="text-sm text-slate-900 font-medium">No aprobable por ahora</p>
                    <p className="text-xs text-slate-700 mt-0.5">No es una decisión definitiva sobre usted: puede volver a solicitarlo más adelante o escribirnos para revisar su caso.</p>
                    <NotaApelacion className="mt-1.5" />
                  </div>
                ) : noContinua ? (
                  <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                    <p className="text-sm text-slate-900 font-medium">Su estudio no continúa</p>
                    <p className="text-xs text-slate-700 mt-0.5">
                      Después de la visita, quien administra el inmueble decidió no habilitar su evaluación. No se consultó ninguna central de riesgo.
                    </p>
                  </div>
                ) : isConditioned ? (
                  <div className="bg-amber-50 border border-amber-200 rounded-lg p-3">
                    {textoRevision ? (
                      // La API dice que no tiene que hacer nada: ni «Necesita un coarrendatario» ni un plazo para agregarlo.
                      <>
                        <p className="text-sm text-amber-800 font-medium">En revisión</p>
                        <p className="text-xs text-amber-700 mt-0.5">{textoRevision}</p>
                      </>
                    ) : condicion && !condicion.vencida ? (
                      <>
                        <p className="text-sm text-amber-800 font-medium">{condicion.obligatoria ? 'Necesita un coarrendatario' : 'Está cerca'}</p>
                        <p className="text-xs text-amber-700 mt-0.5">
                          {/* Adenda 4 V3 §8 y R3: con la obligatoria o con R2 el literal no aplica (decide un analista). */}
                          {mensajeCondicionCoarrendatario(condicion)} Plazo para agregarlo: hasta el {fechaCondicion(condicion.vence_en)}.
                        </p>
                      </>
                    ) : (
                      <>
                        {/* Nunca «condicionado» a un prospecto: es el estado interno. */}
                        <p className="text-sm text-amber-800 font-medium">En revisión</p>
                        <p className="text-xs text-amber-700 mt-0.5">{TEXTO_EN_REVISION_PROSPECTO}</p>
                      </>
                    )}
                  </div>
                ) : leyendoContrato ? (
                  <div className="h-14" aria-hidden="true" />
                ) : (
                  <>
                  {/* Movil: barra + 'Paso X de N'; los 7 circulos con etiquetas de 9px no se leen en 360px */}
                  <div className="sm:hidden">
                    <div className="h-1.5 rounded-full bg-gray-200" role="progressbar" aria-valuemin={0} aria-valuemax={pasos.length} aria-valuenow={pasoMovil + 1}>
                      <div className="h-1.5 rounded-full bg-primary-600" style={{ width: `${Math.round(((pasoMovil + 1) / pasos.length) * 100)}%` }} />
                    </div>
                    <p className="mt-2 text-sm font-semibold text-gray-900">Paso {pasoMovil + 1} de {pasos.length} · {pasos[pasoMovil]?.label}</p>
                    <p className="text-xs text-gray-500">{fuera ? DESCRIPCION_FUERA_DEL_CONTRATO : pasos[pasoMovil]?.description}</p>
                  </div>
                  <div className="hidden sm:flex items-center gap-1">
                    {pasos.map((step, idx) => {
                      const isComplete = idx < pasoBarra
                      const isCurrent = idx === pasoBarra
                      const isFailed = isCancelled && !isComplete
                      return (
                        <div key={step.id} className="flex items-center flex-1">
                          <div className="flex flex-col items-center flex-1">
                            <div
                              className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition-colors ${
                                isComplete
                                  ? 'bg-primary-700 text-white'
                                  : isCurrent && !isFailed
                                    ? 'bg-primary-100 text-primary-700 ring-2 ring-primary-600'
                                    : isFailed
                                      ? 'bg-red-100 text-red-600 ring-2 ring-red-300'
                                      : 'bg-gray-100 text-gray-500'
                              }`}
                            >
                              {isComplete ? (
                                <IconCheck size={14} />
                              ) : isFailed ? (
                                <IconX size={12} />
                              ) : (
                                idx + 1
                              )}
                            </div>
                            <span className={`text-xs mt-1 text-center leading-tight ${
                              isCurrent && !isFailed ? 'text-primary-700 font-semibold'
                                : isFailed ? 'text-red-600 font-medium'
                                : 'text-gray-500'
                            }`}>
                              {step.label}
                            </span>
                          </div>
                          {idx < pasos.length - 1 && (
                            <div className={`h-0.5 w-full mx-0.5 mt-[-12px] ${
                              isComplete ? 'bg-primary-600'
                                : isFailed ? 'bg-red-200'
                                : 'bg-gray-200'
                            }`} />
                          )}
                        </div>
                      )
                    })}
                  </div>
                  </>
                )}
              </Link>
            )
          })}
        </div>
      )}

      {/* Quick links */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Link href="/facturacion" className="flex items-center gap-3 bg-white rounded-lg border border-gray-200 p-4 hover:border-primary-300 transition-colors">
          <IconReceipt size={20} className="text-primary-600" />
          <div>
            <p className="text-sm font-medium text-gray-900">Mis pagos y facturas</p>
            <p className="text-xs text-gray-500">El pago de su estudio y sus facturas</p>
          </div>
        </Link>
        <Link href="/vitrina" className="flex items-center gap-3 bg-white rounded-lg border border-gray-200 p-4 hover:border-primary-300 transition-colors">
          <IconFolderOpen size={20} className="text-primary-600" />
          <div>
            <p className="text-sm font-medium text-gray-900">Explorar vitrina</p>
            <p className="text-xs text-gray-500">Buscar más inmuebles</p>
          </div>
        </Link>
      </div>
    </div>
  )
}

// ── Section Error ───────────────────────────────────────────

function SectionError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="text-center py-8">
      <p className="text-sm text-red-600 mb-2">{message}</p>
      <button
        onClick={onRetry}
        className="inline-flex items-center gap-1.5 text-sm text-primary-600 hover:text-primary-700"
      >
        <IconRefresh size={14} />
        Reintentar
      </button>
    </div>
  )
}

// ── Donut Chart (SVG) ───────────────────────────────────────

function DonutChart({ data }: { data: ExpedientePorEstado[] }) {
  if (data.length === 0) {
    return (
      <div className="flex items-center justify-center h-64">
        <p className="text-sm text-gray-500">Sin datos para el periodo</p>
      </div>
    )
  }

  const total = data.reduce((sum, d) => sum + d.count, 0)
  if (total === 0) {
    return (
      <div className="flex items-center justify-center h-64">
        <p className="text-sm text-gray-500">Sin estudios en el periodo</p>
      </div>
    )
  }

  const cx = 100
  const cy = 100
  const radius = 70
  const innerRadius = 45
  const visibles = data
    .filter((d) => d.count > 0)
    .sort((a, b) => b.count - a.count)
  // Ángulo inicial = -90 (arriba) + lo que ocupan los segmentos anteriores.
  const segments = visibles.map((d, i) => {
    const previos = visibles.slice(0, i).reduce((suma, x) => suma + x.count, 0)
    const angle = (d.count / total) * 360
    const startAngle = -90 + (previos / total) * 360
    return { ...d, startAngle, angle }
  })

  return (
    <div className="flex flex-col items-center gap-4">
      <svg viewBox="0 0 200 200" className="w-48 h-48" role="img" aria-label="Distribución de estudios por estado">
        {segments.map((seg) => {
          const color = ESTADO_COLORS[seg.estado] || '#9ca3af'
          return (
            <DonutSegment
              key={seg.estado}
              cx={cx}
              cy={cy}
              radius={radius}
              innerRadius={innerRadius}
              startAngle={seg.startAngle}
              angle={seg.angle}
              color={color}
            />
          )
        })}
        {/* Center text */}
        <text x={cx} y={cy - 6} textAnchor="middle" className="fill-gray-900 text-2xl font-bold" fontSize="24">
          {total}
        </text>
        <text x={cx} y={cy + 12} textAnchor="middle" className="fill-gray-500" fontSize="10">
          estudios
        </text>
      </svg>

      {/* Legend */}
      <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 w-full">
        {segments.map((seg) => {
          const estadoConfig = ESTADOS_EXPEDIENTE[seg.estado as keyof typeof ESTADOS_EXPEDIENTE]
          return (
            <div key={seg.estado} className="flex items-center gap-2">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: ESTADO_COLORS[seg.estado] || '#9ca3af' }}
              />
              <span className="text-xs text-gray-600 truncate">
                {estadoConfig?.label || seg.estado}
              </span>
              <span className="text-xs font-semibold text-gray-900 ml-auto">{seg.count}</span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

// ── SVG Donut Segment ───────────────────────────────────────

function DonutSegment({
  cx, cy, radius, innerRadius, startAngle, angle, color,
}: {
  cx: number; cy: number; radius: number; innerRadius: number
  startAngle: number; angle: number; color: string
}) {
  if (angle >= 360) {
    // Full circle
    return (
      <>
        <circle cx={cx} cy={cy} r={radius} fill={color} />
        <circle cx={cx} cy={cy} r={innerRadius} fill="white" />
      </>
    )
  }

  const toRad = (deg: number) => (deg * Math.PI) / 180
  const x1 = cx + radius * Math.cos(toRad(startAngle))
  const y1 = cy + radius * Math.sin(toRad(startAngle))
  const x2 = cx + radius * Math.cos(toRad(startAngle + angle))
  const y2 = cy + radius * Math.sin(toRad(startAngle + angle))
  const ix1 = cx + innerRadius * Math.cos(toRad(startAngle + angle))
  const iy1 = cy + innerRadius * Math.sin(toRad(startAngle + angle))
  const ix2 = cx + innerRadius * Math.cos(toRad(startAngle))
  const iy2 = cy + innerRadius * Math.sin(toRad(startAngle))
  const largeArc = angle > 180 ? 1 : 0

  const d = [
    `M ${x1} ${y1}`,
    `A ${radius} ${radius} 0 ${largeArc} 1 ${x2} ${y2}`,
    `L ${ix1} ${iy1}`,
    `A ${innerRadius} ${innerRadius} 0 ${largeArc} 0 ${ix2} ${iy2}`,
    'Z',
  ].join(' ')

  return <path d={d} fill={color} />
}
