/**
 * Expedientes Components - HP-229, HP-243, HP-263, HP-270, HP-285, HP-295
 * Barrel export
 *
 * OJO: no importar de aquí desde una página. Quien importa un solo componente
 * de este barril se lleva todos (el asistente de creación y la tabla del
 * listado incluidos): así llegaron al detalle del estudio. Importe del archivo
 * del componente ('@/components/expedientes/TimelineSection').
 */

// HP-229: Listado + Bandejas
export * from './constants'
export * from './BandejaTabs'
export * from './ExpedientesListado'
export * from './ExpedienteBadges'
export * from './ExpedientesFilters'
export * from './ExpedientesSkeleton'
export * from './ExpedientesTable'

// HP-243: Vista detalle
export * from './ExpedienteProgressBar'
export * from './TransicionModal'

// HP-263: Comentarios
export * from './ComentariosSection'

// HP-270: Timeline
export * from './TimelineSection'
export * from './WhatsappMensajesSection'
export * from './CorreoMensajesSection'

// HP-285: Asignación responsable
export * from './AsignacionResponsableModal'

// HP-295: Documentos
export * from './DocumentosSection'

// Estudios de riesgo crediticio
export * from './EstudiosSection'
export * from './EstudioSolicitanteCard'
export * from './SolicitarEstudioModal'
export * from './EstudioDetailModal'
export * from './RegistrarResultadoModal'
export * from './ReEvaluacionSection'
// Portabilidad del estudio a otra propiedad (Flujo §4.3)
export * from './ReasignarEstudioModal'
export * from './EstudioHistorialSection'

// HP-334: Autorizacion habeas data
export * from './AutorizacionSection'

// Contratos
export * from './ContratosSection'
export * from './ContratoSolicitanteCard'
export * from './AccionContratoPendienteCard'
export * from './AccionHabilitarEstudioCard'
export * from './AprobarCondicionadoCard'
export * from './CoarrendatarioCard'
export * from './CoarrendatarioPropietarioCard'
export * from './ExpedienteRechazadoBanner'
export * from './PerfilPersonalIncompletoBanner'
// SoportesCondicionadoSection se mantiene exportado solo para uso del flujo de
// re-evaluación (admin/operador). Ya NO se usa en el flujo del solicitante en
// estado condicionado — Gerencia (5-may-2026) movió a un flujo de coarrendatario.
export * from './SoportesCondicionadoSection'
export * from './ContratoEstadoCard'
export * from './EstudioEstadoCard'
export * from './GenerarContratoModal'
export * from './ContratoDetalleModal'
export * from './VersionHistorialSection'
export * from './CompararVersionesModal'
export * from './ContratoTransicionModal'
export * from './ContratoHistorialModal'

// HP-341: Firma electronica
export * from './EnviarFirmaModal'
export * from './FirmaSolicitudesSection'

// Citas previas (visitas)
export * from './CitasSection'

// Expediente externo (invitación)
export * from './ExpedienteExternoModal'

// HP-247: Wizard de creación
export * from './wizard'
