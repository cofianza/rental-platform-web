/**
 * Componentes de Inmuebles - HP-174, HP-180
 * Barrel export
 *
 * OJO: no importar de aquí desde una página. Quien importa un solo componente
 * de este barril se lleva todos (la vista del listado incluida). Importe del
 * archivo del componente ('@/components/inmuebles/InmuebleForm').
 */

// Listado
export { InmueblesFilters } from './InmueblesFilters'
export { InmueblesTable } from './InmueblesTable'
export { InmueblesSkeleton } from './InmueblesSkeleton'

// Badges
export { EstadoBadge, EstudiosActivosBadge, TipoBadge, EstratoBadge } from './InmuebleBadges'

// Formulario
export { InmuebleForm } from './InmuebleForm'
export { ImageUploader } from './ImageUploader'
export { PropietarioSelector } from './PropietarioSelector'

// Detalle (HP-180)
export { EstratoIndicator } from './EstratoIndicator'
export { InmuebleDetailSkeleton } from './InmuebleDetailSkeleton'
export { ExpedientesSection } from './ExpedientesSection'
export { HistorialSection } from './HistorialSection'

// Galería (HP-203)
export { GaleriaSection } from './GaleriaSection'

// Widget de solicitudes de visita pendientes (nueva propuesta UI Gerencia 12-may-2026)
export { SolicitudesVisitaWidget } from './SolicitudesVisitaWidget'

// Vista re-skineada de Propiedades y Vitrina para la inmobiliaria (mockup 13_v2)
export { PropiedadesInmobiliariaView } from './PropiedadesInmobiliariaView'

// Preview de plantilla del contrato
export { PlantillaContratoPreview } from './PlantillaContratoPreview'

// Bloqueo creacion de inmueble si perfil incompleto
export { PerfilIncompletoBanner } from './PerfilIncompletoBanner'

// Constantes
export * from './constants'
