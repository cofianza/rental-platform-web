/**
 * Constantes del dominio - Cofianza 2.0
 * Configuración de navegación, estados, formatos y constantes del negocio
 */

// ============================================
// NAVEGACIÓN DEL DASHBOARD
// ============================================

import type { Resource } from '@/types/permissions'
import type { UserRole } from '@/types/auth'

export interface NavItem {
  label: string
  href: string
  icon: string // Nombre del ícono (para usar con librería de íconos)
  description?: string
  resource?: Resource // Recurso asociado para filtrado RBAC
  // Si se especifica, el item solo se muestra si user.rol ∈ requiredRoles.
  // Se combina (AND) con el check de `resource`. Útil para ocultar rutas a
  // roles que técnicamente tienen `read` pero no deben verlas en la nav
  // (ej: solicitante tiene citas.read pero el kanban es solo operativo).
  requiredRoles?: UserRole[]
  // Grupo del sidebar (mockup 15_*: Principal / Operación / Financiero /
  // Administración). El Sidebar renderiza un encabezado por grupo. Ítems sin
  // grupo se muestran planos arriba.
  group?: string
}

/**
 * Cupos de estudios: se gestionan en UN lugar, la sección Pagos de la Oficina Virtual (reporte del 25-nov, punto 9).
 * La ruta se queda en /configuracion: la pasarela de pagos vuelve aquí al terminar una compra (la URL la arma la API)
 * y las notificaciones ya enviadas enlazan a ella.
 */
export const RUTA_CUPOS = '/configuracion/creditos-estudios'

// Grupos del sidebar en el orden de aparición (mockup 15_*).
export const NAV_GROUPS = ['Principal', 'Operación', 'Financiero', 'Administración'] as const

export const NAV_ITEMS: NavItem[] = [
  // ── Principal ──────────────────────────────────────────────
  {
    label: 'Inicio',
    href: '/dashboard',
    icon: 'LayoutDashboard',
    description: 'Vista general y KPIs',
    resource: 'dashboard',
    group: 'Principal',
  },

  // ── Operación ──────────────────────────────────────────────
  // Gestión de aliados (perfiles) — solo administrador. Reusan el recurso
  // 'usuarios' para el chequeo RBAC (el admin lo tiene); el CRUD real se
  // apoya en userService filtrando por rol.
  {
    label: 'Inmobiliarias',
    href: '/inmobiliarias',
    icon: 'Building2',
    description: 'Aliados inmobiliarios: contratos, canon y estado',
    resource: 'usuarios',
    requiredRoles: ['administrador'],
    group: 'Operación',
  },
  {
    label: 'Propietarios',
    href: '/propietarios',
    icon: 'User',
    description: 'Propietarios directos y su portafolio',
    resource: 'usuarios',
    requiredRoles: ['administrador'],
    group: 'Operación',
  },
  {
    label: 'Inquilinos',
    href: '/inquilinos',
    icon: 'UserCheck',
    description: 'Arrendatarios con contrato activo',
    resource: 'usuarios',
    requiredRoles: ['administrador'],
    group: 'Operación',
  },
  {
    // Rename Gerencia 12-may-2026: "Inmuebles" -> "Propiedades y Vitrina".
    // En la nueva propuesta UI ambas funcionalidades viven en una sola
    // pantalla con filter-chips (Todas/En vitrina/Pausadas/Sin publicar).
    // La ruta sigue siendo /inmuebles para preservar deep-links.
    label: 'Propiedades y Vitrina',
    href: '/inmuebles',
    icon: 'Home',
    description: 'Gestión de propiedades y publicación en la vitrina',
    resource: 'inmuebles',
    group: 'Operación',
  },
  {
    // Módulo de inventario v1.1, numerales 9 y 10: tareas, lista e indicador. La inmobiliaria entra por la Oficina
    // Virtual (Inmuebles › Inventarios); el propietario no tiene el módulo.
    label: 'Inventarios',
    href: '/inventarios',
    icon: 'ClipboardList',
    description: 'Inventarios de los inmuebles, sus tareas y el indicador de daños',
    resource: 'inmuebles',
    requiredRoles: ['administrador', 'operador_analista', 'gerencia_consulta'],
    group: 'Operación',
  },
  {
    label: 'Estudios',
    href: '/expedientes',
    icon: 'FolderOpen',
    description: 'Casos de arrendamiento',
    resource: 'expedientes',
    // solicitante: ve sus estudios en /dashboard; el listado operativo
    // (bandejas, analista, exportar) no es para él.
    requiredRoles: ['administrador', 'operador_analista', 'gerencia_consulta', 'propietario', 'inmobiliaria'],
    group: 'Operación',
  },
  {
    // Bandeja de evaluaciones crediticias solo para roles internos: /expedientes
    // no filtra por proveedor/resultado. Inmobiliaria y propietario ya tienen su
    // propio enlace (OficinaVirtualNav / PropietarioShell).
    label: 'Evaluaciones',
    href: '/estudios',
    // U11: otro ícono que «Estudios» (las dos entradas se veían iguales).
    icon: 'Shield',
    description: 'Bandeja de evaluaciones crediticias (centrales de riesgo, resultado y puntaje)',
    resource: 'estudios',
    requiredRoles: ['administrador', 'operador_analista', 'gerencia_consulta'],
    group: 'Operación',
  },
  {
    // Contratos: la ruta /contratos ya existe con su flujo. Se expone en el
    // sidebar para los roles operativos (antes solo se accedía vía expediente).
    label: 'Contratos',
    href: '/contratos',
    icon: 'FileText',
    description: 'Contratos de arrendamiento',
    resource: 'contratos',
    requiredRoles: ['administrador', 'operador_analista', 'gerencia_consulta'],
    group: 'Operación',
  },
  {
    label: 'Citas',
    href: '/citas',
    icon: 'Calendar',
    description: 'Gestione las visitas a sus inmuebles',
    resource: 'citas',
    requiredRoles: ['administrador', 'operador_analista', 'propietario', 'inmobiliaria', 'gerencia_consulta'],
    group: 'Operación',
  },
  {
    // Sin 'administrador': la disponibilidad son los horarios de visita del
    // dueño del inmueble, y el admin no tiene inmuebles propios que agendar.
    // La ruta sigue permitiéndole entrar por deep link (ALLOWED_ROLES en
    // app/(dashboard)/disponibilidad/page.tsx) para soporte.
    label: 'Disponibilidad',
    href: '/disponibilidad',
    icon: 'Clock',
    description: 'Horarios para agendar visitas',
    resource: 'disponibilidad',
    requiredRoles: ['propietario', 'inmobiliaria'],
    group: 'Operación',
  },

  // ── Financiero ─────────────────────────────────────────────
  {
    label: 'Ingresos',
    href: '/ingresos',
    icon: 'DollarSign',
    description: 'Ingresos por afianzamiento e IVA',
    resource: 'reportes',
    requiredRoles: ['administrador'],
    group: 'Financiero',
  },
  {
    // Mora: la ruta /moras ya existe. No hay Resource 'moras', así que se
    // gatea solo por rol.
    label: 'Mora',
    href: '/moras',
    icon: 'AlertTriangle',
    description: 'Cobranza y gestión de mora',
    // gerencia_consulta fuera: la pantalla es una cola de trabajo (registrar,
    // escalar, marcar pagada) y ese rol solo consulta.
    requiredRoles: ['administrador', 'operador_analista'],
    group: 'Financiero',
  },
  {
    // Rename Gerencia 12-may-2026: "Facturación" -> "Pagos a Cofianza".
    // Facturas Factus y datos fiscales; el label refleja la lógica de negocio
    // (la inmobiliaria le paga a Cofianza las evaluaciones y los paquetes). La
    // comisión de intermediación no: la paga el arrendatario a la inmobiliaria.
    label: 'Pagos a Cofianza',
    href: '/facturacion',
    icon: 'Receipt',
    description: 'Facturas y datos fiscales con Cofianza',
    resource: 'facturas',
    // Excluido propietario: la facturacion la maneja la inmobiliaria a su
    // nombre, no el propietario individual. El propietario consulta los
    // pagos y contratos en su expediente; no necesita el panel fiscal.
    // Excluido solicitante: este label habla de lo que la inmobiliaria le
    // paga a Cofianza. El arrendatario paga una sola evaluación, así que
    // tiene su propia entrada (misma ruta, otro nombre).
    requiredRoles: ['administrador', 'operador_analista', 'gerencia_consulta', 'inmobiliaria'],
    group: 'Financiero',
  },
  {
    // Misma ruta que "Pagos a Cofianza", pero con el lenguaje del arrendatario:
    // lo suyo es el pago de su evaluación y la factura correspondiente.
    label: 'Mis pagos y facturas',
    href: '/facturacion',
    icon: 'Receipt',
    description: 'El pago de su evaluación y sus facturas',
    resource: 'facturas',
    requiredRoles: ['solicitante'],
    group: 'Financiero',
  },
  {
    // Rename Gerencia 12-may-2026: "Reportes" -> "Analítica".
    label: 'Analítica',
    href: '/reportes',
    icon: 'BarChart3',
    description: 'Reportes y analítica de su operación',
    resource: 'reportes',
    group: 'Financiero',
  },

  // ── Administración ─────────────────────────────────────────
  {
    label: 'Soporte',
    href: '/soporte',
    icon: 'Inbox',
    description: 'Tickets de soporte funcional',
    resource: 'dashboard',
    // Oculto por ahora (4-nov-2026, entrega a Gerencia): nadie lo usa todavía.
    // Para mostrarlo de nuevo, vuelva a ['administrador']. La ruta /soporte sigue viva.
    requiredRoles: [],
    group: 'Administración',
  },
  {
    label: 'Usuarios',
    href: '/usuarios',
    icon: 'Users',
    description: 'Gestión de usuarios',
    resource: 'usuarios',
    group: 'Administración',
  },
  {
    // Gestión de equipos de las inmobiliarias aliadas (miembros/titulares).
    // Reusa el recurso 'usuarios' para el chequeo RBAC (el admin lo tiene);
    // distinto de /inmobiliarias (perfiles aliados) — aquí se administran los
    // miembros de cada organización multi-tenant.
    // Icono propio (no Building2): en el sidebar colapsado compartía icono con
    // "Inmobiliarias" y las dos entradas eran indistinguibles.
    // Aquí también se autoriza a una inmobiliaria a generar contratos sin matrícula
    // de arrendador (pedido de Gerencia del 30-nov-2026) y se encienden los inventarios
    // (piloto por inmobiliaria): la descripción lo dice.
    label: 'Miembros de inmobiliarias',
    href: '/admin/inmobiliarias',
    icon: 'UserPlus',
    description: 'Titulares, miembros, invitaciones, contratos sin matrícula e inventarios de cada inmobiliaria aliada',
    resource: 'usuarios',
    requiredRoles: ['administrador'],
    group: 'Administración',
  },
  {
    label: 'Bitácora',
    href: '/bitacora',
    icon: 'ClipboardList',
    description: 'Registro de actividad',
    resource: 'bitacora',
    group: 'Administración',
  },
  {
    label: 'Plantillas',
    href: '/plantillas-contrato',
    icon: 'ScrollText',
    description: 'Plantillas de contrato',
    resource: 'plantillas',
    group: 'Administración',
  },
  {
    // Contratos V3 Entrega 4: modelos sugeridos por Cofianza + registro de las cláusulas
    // de las inmobiliarias. Solo administrador: 'configuracion' también lo leen
    // otros roles, pero esta vista es de Cofianza.
    label: 'Cláusulas adicionales',
    href: '/admin/clausulas-adicionales',
    icon: 'FileCheck',
    description: 'Modelos sugeridos y registro de cláusulas adicionales',
    resource: 'configuracion',
    requiredRoles: ['administrador'],
    group: 'Administración',
  },
  {
    // Migración de cartera (spec §2.3.0): en la fase 1 carga un analista de
    // Cofianza, no la inmobiliaria. Sin recurso RBAC propio: se gatea solo por
    // rol, los mismos que admite la API en /admin/migracion.
    label: 'Migración de cartera',
    href: '/admin/migracion',
    icon: 'Upload',
    description: 'Habilitación, carga de lotes, actas y tablero de la cartera migrada',
    requiredRoles: ['administrador', 'operador_analista'],
    group: 'Administración',
  },
  {
    // Adenda 1 §11: parámetros del modelo editables por Gerencia sin desarrollo.
    label: 'Calibración del modelo',
    href: '/admin/calibracion',
    // Icono propio: con 'Settings' se confundía con "Configuración" al colapsar.
    icon: 'Activity',
    description: 'Parámetros de la política de riesgo y su historial',
    resource: 'configuracion',
    requiredRoles: ['administrador'],
    group: 'Administración',
  },
  {
    // Adenda 5 §3: clasificación de los acreedores que reportan las
    // centrales. Sin recurso RBAC propio (gerencia_consulta no tiene
    // configuracion:read): se gatea por rol, los mismos que admite la API en
    // /admin/acreedores (administrador clasifica; gerencia solo consulta).
    label: 'Lista de acreedores',
    href: '/admin/calibracion/acreedores',
    icon: 'Bank',
    description: 'Clasificación de los acreedores que reportan las centrales',
    requiredRoles: ['administrador', 'gerencia_consulta'],
    group: 'Administración',
  },
  {
    label: 'Configuración',
    href: '/configuracion',
    icon: 'Settings',
    description: 'Configuración del sistema',
    resource: 'configuracion',
    group: 'Administración',
  },
]

// ============================================
// ESTADOS DEL SISTEMA
// ============================================

export type EstadoExpediente =
  | 'borrador'
  | 'en_revision'
  | 'informacion_incompleta'
  | 'aprobado'
  | 'rechazado'
  | 'condicionado'
  | 'cerrado'

export type EstadoInmueble = 'disponible' | 'en_estudio' | 'arrendado' | 'no_disponible'

export interface EstadoConfig {
  label: string
  color: string // Clase de Tailwind
  bgColor: string
  textColor: string
  borderColor: string
}

/**
 * Configuración visual de estados de expedientes
 * Con colores consistentes según reglas de negocio
 */
export const ESTADOS_EXPEDIENTE: Record<EstadoExpediente, EstadoConfig> = {
  borrador: {
    label: 'Borrador',
    color: 'gray',
    bgColor: 'bg-gray-100',
    textColor: 'text-gray-700',
    borderColor: 'border-gray-300',
  },
  en_revision: {
    label: 'En revisión',
    color: 'amber',
    bgColor: 'bg-amber-100',
    textColor: 'text-amber-700',
    borderColor: 'border-amber-300',
  },
  informacion_incompleta: {
    label: 'Información incompleta',
    color: 'orange',
    bgColor: 'bg-orange-100',
    textColor: 'text-orange-700',
    borderColor: 'border-orange-300',
  },
  aprobado: {
    label: 'Aprobado',
    color: 'green',
    bgColor: 'bg-green-100',
    textColor: 'text-green-700',
    borderColor: 'border-green-300',
  },
  rechazado: {
    label: 'No aprobado',
    color: 'red',
    bgColor: 'bg-red-100',
    textColor: 'text-red-700',
    borderColor: 'border-red-300',
  },
  // Reporte de Gerencia (21-nov), punto 6: sin «Condicionado». Sin el resultado de la Adenda 5 a mano,
  // el estado junta la revisión de Cofianza y el segundo firmante (etiquetaCondicionado lo precisa).
  condicionado: {
    label: 'En revisión o con segundo firmante',
    color: 'purple',
    bgColor: 'bg-purple-100',
    textColor: 'text-purple-700',
    borderColor: 'border-purple-300',
  },
  cerrado: {
    // "Finalizado" lee mejor que "Cerrado" para el cierre natural (éxito). Los
    // expedientes cancelados muestran "Cancelado" aparte (ver ExpedienteBadge).
    label: 'Finalizado',
    color: 'slate',
    bgColor: 'bg-slate-100',
    textColor: 'text-slate-700',
    borderColor: 'border-slate-300',
  },
}

export const ESTADOS_INMUEBLE: Record<EstadoInmueble, EstadoConfig> = {
  disponible: {
    label: 'Disponible',
    color: 'green',
    bgColor: 'bg-green-100',
    textColor: 'text-green-700',
    borderColor: 'border-green-300',
  },
  en_estudio: {
    label: 'En Estudio',
    color: 'amber',
    bgColor: 'bg-amber-100',
    textColor: 'text-amber-700',
    borderColor: 'border-amber-300',
  },
  arrendado: {
    label: 'Arrendado',
    color: 'blue',
    bgColor: 'bg-blue-100',
    textColor: 'text-blue-700',
    borderColor: 'border-blue-300',
  },
  no_disponible: {
    label: 'No Disponible',
    color: 'gray',
    bgColor: 'bg-gray-100',
    textColor: 'text-gray-700',
    borderColor: 'border-gray-300',
  },
}

// ============================================
// ESTADOS DE CONTRATO
// ============================================

export type EstadoContratoKey =
  | 'borrador'
  | 'en_revision'
  | 'aprobado'
  | 'pendiente_firma'
  | 'firma_incompleta'
  | 'firmado'
  | 'vigente'
  | 'finalizado'
  | 'cancelado'

/** Estado de contrato: además del color de la pastilla, el del punto (listas con «•»). */
export interface EstadoContratoConfig extends EstadoConfig {
  dotColor: string
}

/**
 * Configuración visual de los estados de contrato. Es la ÚNICA fuente del color
 * de cada estado (lista de contratos, pestaña Contratos del estudio, detalle,
 * asistente V3): «Vigente / Fianza activa» siempre en verde y «En firma» en
 * morado. El verde queda para el contrato que ya opera; lo anterior a la
 * firma, en gris o ámbar.
 */
export const ESTADOS_CONTRATO: Record<EstadoContratoKey, EstadoContratoConfig> = {
  borrador: {
    label: 'Borrador',
    color: 'gray',
    bgColor: 'bg-gray-100',
    textColor: 'text-gray-700',
    borderColor: 'border-gray-300',
    dotColor: 'bg-gray-400',
  },
  en_revision: {
    label: 'En revisión',
    color: 'amber',
    bgColor: 'bg-amber-100',
    textColor: 'text-amber-800',
    borderColor: 'border-amber-300',
    dotColor: 'bg-amber-500',
  },
  aprobado: {
    label: 'Aprobado',
    color: 'amber',
    bgColor: 'bg-amber-100',
    textColor: 'text-amber-800',
    borderColor: 'border-amber-300',
    dotColor: 'bg-amber-500',
  },
  pendiente_firma: {
    label: 'Enviado a Firma',
    color: 'purple',
    bgColor: 'bg-purple-100',
    textColor: 'text-purple-700',
    borderColor: 'border-purple-300',
    dotColor: 'bg-purple-600',
  },
  firma_incompleta: {
    label: 'Firma incompleta',
    color: 'red',
    bgColor: 'bg-red-100',
    textColor: 'text-red-700',
    borderColor: 'border-red-300',
    dotColor: 'bg-red-600',
  },
  firmado: {
    label: 'Firmado',
    color: 'green',
    bgColor: 'bg-green-100',
    textColor: 'text-green-700',
    borderColor: 'border-green-300',
    dotColor: 'bg-green-600',
  },
  vigente: {
    label: 'Vigente',
    color: 'green',
    bgColor: 'bg-green-100',
    textColor: 'text-green-700',
    borderColor: 'border-green-300',
    dotColor: 'bg-green-600',
  },
  finalizado: {
    label: 'Finalizado',
    color: 'slate',
    bgColor: 'bg-slate-100',
    textColor: 'text-slate-700',
    borderColor: 'border-slate-300',
    dotColor: 'bg-slate-400',
  },
  cancelado: {
    label: 'Cancelado',
    color: 'red',
    bgColor: 'bg-red-100',
    textColor: 'text-red-700',
    borderColor: 'border-red-300',
    dotColor: 'bg-red-500',
  },
}

/** Clases de la pastilla de un estado de contrato (fondo + texto; con `borde`, también el borde). */
export function tonoContrato(estado: string, borde = false): string {
  const c = ESTADOS_CONTRATO[estado as EstadoContratoKey] ?? ESTADOS_CONTRATO.borrador
  return borde ? `${c.borderColor} ${c.bgColor} ${c.textColor}` : `${c.bgColor} ${c.textColor}`
}

/** Contratos V3 (destinacion no nula): los estados se nombran por la fianza (§11 del módulo). */
const ETIQUETA_V3: Partial<Record<EstadoContratoKey, string>> = {
  pendiente_firma: 'En firma',
  firma_incompleta: 'Firma incompleta',
  vigente: 'Fianza activa',
  finalizado: 'Terminado',
}

/**
 * A dónde lleva un contrato: el V3 (con destinacion) se ve en el asistente del
 * estudio. /contratos/:id también redirige ahí, pero después de una espera.
 */
export function rutaContrato(c: { id: string; destinacion?: string | null; expediente_id?: string | null; origen?: string | null }): string {
  // Los migrados tienen destinación pero no nacen del asistente: se ven en su detalle.
  return c.destinacion && c.expediente_id && c.origen !== 'migracion' ? `/expedientes/${c.expediente_id}/contrato` : `/contratos/${c.id}`
}

/** Etiqueta del estado de un contrato; `v3` = el contrato tiene destinacion (asistente V3). */
export function etiquetaContrato(estado: string, v3: boolean): string {
  const k = estado as EstadoContratoKey
  return (v3 ? ETIQUETA_V3[k] : undefined) ?? ESTADOS_CONTRATO[k]?.label ?? estado
}

// ============================================
// ESTADOS DE ESTUDIO DE RIESGO
// ============================================

export type EstadoEstudioType =
  | 'solicitado'
  | 'pago_pendiente'
  | 'pagado'
  | 'autorizado'
  | 'formulario_enviado'
  | 'formulario_completado'
  | 'documentos_cargados'
  | 'en_proceso'
  | 'completado'
  | 'fallido'
  | 'cancelado'

export type ResultadoEstudioType = 'pendiente' | 'aprobado' | 'rechazado' | 'condicionado'

export const ESTADOS_ESTUDIO: Record<EstadoEstudioType, EstadoConfig> = {
  solicitado: {
    label: 'Solicitado',
    color: 'blue',
    bgColor: 'bg-blue-100',
    textColor: 'text-blue-700',
    borderColor: 'border-blue-300',
  },
  pago_pendiente: {
    label: 'Pago pendiente',
    color: 'orange',
    bgColor: 'bg-orange-100',
    textColor: 'text-orange-700',
    borderColor: 'border-orange-300',
  },
  pagado: {
    label: 'Pagado',
    color: 'teal',
    bgColor: 'bg-teal-100',
    textColor: 'text-teal-700',
    borderColor: 'border-teal-300',
  },
  autorizado: {
    label: 'Autorizado',
    color: 'cyan',
    bgColor: 'bg-cyan-100',
    textColor: 'text-cyan-700',
    borderColor: 'border-cyan-300',
  },
  formulario_enviado: {
    label: 'Enlace enviado',
    color: 'cyan',
    bgColor: 'bg-cyan-100',
    textColor: 'text-cyan-700',
    borderColor: 'border-cyan-300',
  },
  formulario_completado: {
    label: 'Lista para consultar',
    color: 'indigo',
    bgColor: 'bg-indigo-100',
    textColor: 'text-indigo-700',
    borderColor: 'border-indigo-300',
  },
  documentos_cargados: {
    label: 'Lista para consultar',
    color: 'violet',
    bgColor: 'bg-violet-100',
    textColor: 'text-violet-700',
    borderColor: 'border-violet-300',
  },
  en_proceso: {
    label: 'En proceso',
    color: 'amber',
    bgColor: 'bg-amber-100',
    textColor: 'text-amber-700',
    borderColor: 'border-amber-300',
  },
  completado: {
    label: 'Completado',
    color: 'green',
    bgColor: 'bg-green-100',
    textColor: 'text-green-700',
    borderColor: 'border-green-300',
  },
  fallido: {
    label: 'Fallido',
    color: 'red',
    bgColor: 'bg-red-100',
    textColor: 'text-red-700',
    borderColor: 'border-red-300',
  },
  cancelado: {
    label: 'Cancelado',
    color: 'slate',
    bgColor: 'bg-slate-100',
    textColor: 'text-slate-700',
    borderColor: 'border-slate-300',
  },
}

export const ESTADOS_RESULTADO_ESTUDIO: Record<ResultadoEstudioType, EstadoConfig> = {
  pendiente: {
    label: 'Pendiente',
    color: 'gray',
    bgColor: 'bg-gray-100',
    textColor: 'text-gray-700',
    borderColor: 'border-gray-300',
  },
  aprobado: {
    label: 'Aprobado',
    color: 'green',
    bgColor: 'bg-green-100',
    textColor: 'text-green-700',
    borderColor: 'border-green-300',
  },
  rechazado: {
    label: 'No aprobado',
    color: 'red',
    bgColor: 'bg-red-100',
    textColor: 'text-red-700',
    borderColor: 'border-red-300',
  },
  // Sin «Condicionado» (punto 6): con el resultado de la Adenda 5, etiquetaCondicionado.
  condicionado: {
    label: 'En revisión o con segundo firmante',
    color: 'yellow',
    bgColor: 'bg-yellow-100',
    textColor: 'text-yellow-700',
    borderColor: 'border-yellow-300',
  },
}

// ============================================
// FORMATOS Y UTILIDADES
// ============================================

/**
 * Formatea valores monetarios en pesos colombianos (COP)
 * Formato: $1.500.000 (punto como separador de miles, sin decimales)
 *
 * @param value - Valor numérico a formatear
 * @returns String formateado con símbolo $ y separadores de miles
 *
 * @example
 * formatCurrency(1500000) // "$1.500.000"
 * formatCurrency(500000) // "$500.000"
 */
export function formatCurrency(value: number): string {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  })
    .format(value)
    // Intl es-CO pone un espacio duro tras el «$» («$ 1.500.000»); el formato de la casa va sin él.
    .replace(/\u00a0/g, '')
}

/** Dinero corto para tarjetas angostas: «$13,5 M», «$850 mil»; por debajo de mil, completo. */
export function formatMontoCompacto(value: number): string {
  const abs = Math.abs(value)
  // Desde 999.500 el redondeo a miles daría «$1.000 mil».
  if (abs >= 999_500) return `$${(value / 1_000_000).toLocaleString('es-CO', { maximumFractionDigits: 1 })} M`
  if (abs >= 1_000) return `$${Math.round(value / 1_000).toLocaleString('es-CO')} mil`
  return formatCurrency(value)
}

/**
 * 'AAAA-MM-DD' completa, de calendario y con un año razonable (2000-2100): una
 * fecha a medio escribir (el año «0020» mientras se teclea 2025) no pasa.
 */
export function fechaCompleta(v: string | null | undefined): boolean {
  if (!v || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false
  const [y, m, d] = v.split('-').map(Number)
  const t = new Date(Date.UTC(y, m - 1, d))
  return y >= 2000 && y <= 2100 && t.getUTCMonth() === m - 1 && t.getUTCDate() === d
}

/**
 * El único formato de fecha corta de la plataforma: «28 dic 2026», hora de Colombia.
 * Se arma por partes porque Intl es-CO escribe «28 de dic de 2026».
 */
const PARTES_FECHA = new Intl.DateTimeFormat('es-CO', { timeZone: 'America/Bogota', day: 'numeric', month: 'short', year: 'numeric' })
const HORA_CORTA = new Intl.DateTimeFormat('es-CO', { timeZone: 'America/Bogota', hour: 'numeric', minute: '2-digit' })

function fechaPorPartes(d: Date): string {
  const partes = PARTES_FECHA.formatToParts(d)
  const de = (tipo: string) => partes.find((p) => p.type === tipo)?.value ?? ''
  return `${de('day')} ${de('month').replace('.', '')} ${de('year')}`
}

/**
 * Formatea una fecha (ISO con hora o "YYYY-MM-DD") como «28 dic 2026».
 *
 * Cuidado: las strings "YYYY-MM-DD" (date-only, ej. fecha_inicio del contrato)
 * `new Date()` las parsea como UTC midnight. Al formatear con timeZone
 * America/Bogota (UTC-5) se restan 5h y termina mostrando el dia ANTERIOR
 * (ej. "2026-06-02" sale como "1 jun 2026"). Para esas, detectamos el patron
 * y construimos la fecha al mediodia UTC, que en cualquier zona horaria de
 * America cae el mismo dia calendario.
 */
export function formatDate(date: Date | string): string {
  let d: Date
  if (typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
    const [y, m, day] = date.split('-').map(Number)
    d = new Date(Date.UTC(y, m - 1, day, 12, 0, 0))
  } else {
    d = typeof date === 'string' ? new Date(date) : date
  }
  // Una fecha a medio escribir (el año «0020» mientras se teclea 2025) es
  // inválida, e Intl lanza RangeError y tumbaba la pantalla entera.
  if (Number.isNaN(d.getTime())) return '—'
  return fechaPorPartes(d)
}

/**
 * Formatea una fecha con su hora: «28 dic 2026, 7:00 p. m.».
 *
 * Forzamos `timeZone: 'America/Bogota'` (UTC-5) porque sin él Intl usa la
 * timezone del browser y los propietarios fuera de Colombia (p. ej. en
 * México UTC-6) veían las citas con 1 hora menos que el solicitante. La
 * regla del negocio: las horas son siempre Colombia, sin importar dónde
 * viva el usuario.
 */
export function formatDateTime(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date
  if (Number.isNaN(d.getTime())) return '—'
  return `${fechaPorPartes(d)}, ${HORA_CORTA.format(d)}`
}

// ============================================
// CONSTANTES DEL NEGOCIO
// ============================================

/**
 * Tipos de documento válidos en Colombia
 */
export const TIPOS_DOCUMENTO = {
  CC: 'Cédula de Ciudadanía',
  CE: 'Cédula de Extranjería',
  PPT: 'Permiso por Protección Temporal (PPT)',
  PEP: 'Permiso Especial de Permanencia (PEP)',
  NIT: 'NIT',
  PASAPORTE: 'Pasaporte',
} as const

/**
 * Estratos socioeconómicos en Colombia (1-6)
 */
export const ESTRATOS = [1, 2, 3, 4, 5, 6] as const

/**
 * Tipos de inmueble
 */
export const TIPOS_INMUEBLE = {
  APARTAMENTO: 'Apartamento',
  CASA: 'Casa',
  LOCAL: 'Local Comercial',
  OFICINA: 'Oficina',
  BODEGA: 'Bodega',
  LOTE: 'Lote',
} as const

/**
 * Roles del sistema
 */
export const ROLES = {
  ADMINISTRADOR: 'Administrador',
  OPERADOR: 'Operador/Analista',
  GERENCIA: 'Gerencia/Consulta',
} as const

/**
 * Límites del sistema
 */
export const LIMITS = {
  MAX_FILE_SIZE: 10 * 1024 * 1024, // 10MB
  MAX_PHOTOS_PER_PROPERTY: 10,
  ITEMS_PER_PAGE: 20,
} as const

/**
 * URLs de la API
 */
export const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1'

/**
 * Mensajes de error comunes
 */
export const ERROR_MESSAGES = {
  NETWORK_ERROR: 'Error de conexión. Por favor, verifique su conexión a internet.',
  UNAUTHORIZED: 'No tiene autorización para realizar esta acción.',
  NOT_FOUND: 'El recurso solicitado no fue encontrado.',
  SERVER_ERROR: 'Error en el servidor. Por favor, intente de nuevo más tarde.',
  VALIDATION_ERROR: 'Error de validación. Verifique los datos ingresados.',
} as const

// ============================================
// AUTENTICACIÓN (HP-95)
// ============================================

/**
 * Mensajes de error de autenticación
 */
export const AUTH_MESSAGES = {
  INVALID_CREDENTIALS: 'Credenciales inválidas. Verifique su correo y contraseña.',
  INACTIVE_ACCOUNT: 'Su cuenta está inactiva. Contacte al administrador.',
  EMAIL_NOT_CONFIRMED: 'Aún no ha verificado su correo. Revise su bandeja de entrada (y la carpeta de spam).',
  SESSION_EXPIRED: 'Su sesión ha expirado. Por favor, inicie sesión nuevamente.',
  NETWORK_ERROR: 'Error de conexión. Por favor, verifique su conexión a internet.',
  SERVER_ERROR: 'Error en el servidor. Por favor, intente de nuevo más tarde.',
} as const

/**
 * Rutas de autenticación
 */
export const AUTH_ROUTES = {
  LOGIN: '/login',
  REGISTER: '/registro',
  REGISTER_PROPIETARIO: '/registro/propietario',
  REGISTER_INMOBILIARIA: '/registro/inmobiliaria',
  REGISTER_SOLICITANTE: '/registro/solicitante',
  REGISTER_SUCCESS: '/registro/exito',
  VERIFY_EMAIL: '/verificar-email',
  FORGOT_PASSWORD: '/recuperar-contrasena',
  RESET_PASSWORD: '/restablecer-contrasena',
  DASHBOARD: '/dashboard',
} as const

/**
 * Rutas protegidas que requieren autenticación
 */
export const PROTECTED_ROUTES = [
  '/dashboard',
  '/inmuebles',
  '/expedientes',
  '/estudios',
  '/reportes',
  '/facturacion',
  '/usuarios',
  '/configuracion',
] as const

/**
 * Rutas públicas de autenticación (no requieren sesión)
 */
export const PUBLIC_AUTH_ROUTES = [
  '/login',
  '/registro',
  '/registro/propietario',
  '/registro/inmobiliaria',
  '/registro/exito',
  '/verificar-email',
  '/recuperar-contrasena',
  '/restablecer-contrasena',
] as const

/**
 * Contacto de Cofianza para las páginas públicas (enlaces que abre un
 * prospecto sin cuenta). Espejo de configuracion_sistema.empresa (phone,
 * email) y de COMPANY en el API: si cambian allá, cambiar aquí.
 */
export const CONTACTO_COFIANZA = {
  whatsapp: '573019163997',
  whatsappVisible: '+57 301 916 3997',
  email: 'hola@cofianza.co',
  // Correo que se publica en el pie de las páginas públicas.
  emailProspectos: 'hola@cofianza.co',
} as const
