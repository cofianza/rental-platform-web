import type { IAuditLogFilters } from '@/types/bitacora'

/** Color de cada acción por el comienzo de su código: el primero que coincida gana. El texto lo manda la API. */
export const ACTION_PREFIX_COLORS: Array<[string, string]> = [
  // Lo que falló o se detuvo
  ['login_failed', 'bg-red-100 text-red-800'],
  ['whatsapp_fallido', 'bg-red-100 text-red-800'],
  ['estudio_provider_failed', 'bg-red-100 text-red-800'],
  ['estudio_fallido', 'bg-red-100 text-red-800'],
  ['estudio_autorizacion_bloqueada', 'bg-red-100 text-red-800'],
  ['estudio_listas_confirmadas', 'bg-red-100 text-red-800'],
  ['coarrendatario_rechazo', 'bg-red-100 text-red-800'],
  ['inventario_firma_fallida', 'bg-red-100 text-red-800'],
  ['migracion_lote_cancelado', 'bg-red-100 text-red-800'],
  ['migracion_contrato_excluido', 'bg-red-100 text-red-800'],
  ['migracion_listas_confirmada', 'bg-red-100 text-red-800'],
  ['tarifa_linea_anulada', 'bg-red-100 text-red-800'],
  // Sesión y panel de otra cuenta
  ['enlace_magico', 'bg-blue-100 text-blue-800'],
  ['login_', 'bg-blue-100 text-blue-800'],
  ['logout', 'bg-blue-100 text-blue-800'],
  ['password_', 'bg-blue-100 text-blue-800'],
  ['ver_', 'bg-blue-100 text-blue-800'],
  // Cuentas y equipos
  ['user_', 'bg-yellow-100 text-yellow-800'],
  ['miembro_', 'bg-yellow-100 text-yellow-800'],
  ['inmobiliaria_', 'bg-yellow-100 text-yellow-800'],
  ['integracion_', 'bg-yellow-100 text-yellow-800'],
  ['cupos_', 'bg-yellow-100 text-yellow-800'],
  // Estudios
  ['expediente_', 'bg-primary-100 text-primary-800'],
  ['revision_', 'bg-primary-100 text-primary-800'],
  ['comment_', 'bg-primary-100 text-primary-800'],
  ['assignment_', 'bg-primary-100 text-primary-800'],
  ['coarrendatario_', 'bg-primary-100 text-primary-800'],
  ['solicitante_', 'bg-primary-100 text-primary-800'],
  // Documentos
  ['documento_', 'bg-amber-100 text-amber-800'],
  // Autorización y evaluación
  ['estudio_', 'bg-purple-100 text-purple-800'],
  ['certificado_', 'bg-purple-100 text-purple-800'],
  ['autorizacion_', 'bg-purple-100 text-purple-800'],
  ['biometria_', 'bg-purple-100 text-purple-800'],
  // Contratos y firma
  ['contrato_', 'bg-indigo-100 text-indigo-800'],
  ['firma_', 'bg-indigo-100 text-indigo-800'],
  // Dinero
  ['pago_', 'bg-green-100 text-green-800'],
  ['factura_', 'bg-green-100 text-green-800'],
  ['saldo_', 'bg-green-100 text-green-800'],
  ['prima_', 'bg-green-100 text-green-800'],
  ['tarifa_', 'bg-green-100 text-green-800'],
  ['mora_', 'bg-orange-100 text-orange-800'],
  ['migracion_', 'bg-teal-100 text-teal-800'],
  // Inmuebles, visitas e inventarios
  ['inmueble_', 'bg-cyan-100 text-cyan-800'],
  ['foto', 'bg-cyan-100 text-cyan-800'],
  ['inventario_', 'bg-cyan-100 text-cyan-800'],
  ['cita_', 'bg-cyan-100 text-cyan-800'],
  ['disponibilidad_', 'bg-cyan-100 text-cyan-800'],
  ['interesado_', 'bg-cyan-100 text-cyan-800'],
]

export const ITEMS_PER_PAGE_OPTIONS = [10, 25, 50]

export const DEFAULT_FILTERS: IAuditLogFilters = {
  page: 1,
  limit: 25,
  userId: '',
  action: '',
  entityType: '',
  dateFrom: '',
  dateTo: '',
  sortOrder: 'desc',
}
