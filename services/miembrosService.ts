// ============================================
// Miembros de la inmobiliaria — gestión de equipo + canje público de invitación
// ============================================

import { apiClient } from '@/lib/api'

/** owner = titular (puede haber varios = co-titulares). miembro = staff. solo_lectura = viewer. */
export type RolMiembro = 'owner' | 'miembro' | 'solo_lectura'

export interface Miembro {
  id: string
  /** perfil_id (null si la invitación está pendiente). */
  perfil_id: string | null
  email: string | null
  rol_miembro: RolMiembro
  estado: 'activo' | 'invitado' | 'revocado'
  nombre: string | null
  apellido: string | null
  invitado_en: string
  es_yo: boolean
  /** Estudios de la organización asignados a este miembro y todavía en curso. */
  estudios_activos?: number
}

export interface MiembrosResponse {
  organizacion: { id: string; nombre: string }
  soy_owner: boolean
  /** Si true, todos los miembros ven toda la cartera; si false, cada miembro ve solo lo suyo. */
  miembros_ven_todo: boolean
  /** Titular único de una inmobiliaria vacía: «Salir» la cierra. */
  puede_cerrar?: boolean
  miembros: Miembro[]
}

export interface InvitacionMiembroInfo {
  email: string
  estado: 'invitado' | 'activo' | 'revocado'
  organizacion: string
  invitador: string | null
  /** true -> el invitado ya tiene cuenta (debe iniciar sesión); false -> debe registrarse. */
  tiene_cuenta: boolean
  /** true -> el correo ya tiene una cuenta que no es de inmobiliaria: no puede unirse a un equipo. */
  cuenta_otro_rol?: boolean
}

export interface InmobiliariaAdmin {
  id: string
  nombre: string
  estado: string
  owner_perfil_id: string | null
  owner_nombre: string | null
  miembros_ven_todo: boolean
  miembros_activos: number
  invitaciones_pendientes: number
  created_at: string
  /** 1.6: afianzadora/aseguradora que usaba la inmobiliaria al registrarse
   *  (dato de conversión). null si no lo reportó. */
  afianzadora_actual?: string | null
  afianzadora_tipo?: 'afianzadora' | 'aseguradora' | 'ninguna' | null
  /** Contratos V3 §7.2: modalidad de la fianza que fija el convenio; null = no fija. */
  modalidad_fianza_defecto?: ModalidadFianza | null
  /** Cofianza la autorizó a generar contratos sin matrícula de arrendador; cuándo y quién (nombre). */
  contratos_sin_matricula?: boolean
  contratos_sin_matricula_en?: string | null
  contratos_sin_matricula_por?: string | null
  /** No se pudo leer la autorización (la web no la muestra como «No autorizada»). */
  contratos_sin_matricula_no_leida?: boolean
  /** Piloto del módulo de inventario: encendido para esta inmobiliaria; cuándo y quién (nombre) lo encendió. */
  inventario_habilitado?: boolean
  inventario_habilitado_en?: string | null
  inventario_habilitado_por?: string | null
  /** No se pudo leer si está encendido (la web no lo muestra como «Apagado»). */
  inventario_habilitado_no_leido?: boolean
  /** Piloto de la conexión con nuby: encendida para esta inmobiliaria; cuándo y quién (nombre) la encendió. */
  nuby_habilitado?: boolean
  nuby_habilitado_en?: string | null
  nuby_habilitado_por?: string | null
  /** No se pudo leer si está encendida (la web no la muestra como «Apagada»). */
  nuby_habilitado_no_leido?: boolean
}

export type AutorizacionSinMatricula = Pick<
  InmobiliariaAdmin,
  'contratos_sin_matricula' | 'contratos_sin_matricula_en' | 'contratos_sin_matricula_por'
>

export type PilotoInventarios = Pick<
  InmobiliariaAdmin,
  'inventario_habilitado' | 'inventario_habilitado_en' | 'inventario_habilitado_por'
>

export type PilotoNuby = Pick<InmobiliariaAdmin, 'nuby_habilitado' | 'nuby_habilitado_en' | 'nuby_habilitado_por'>

export type ModalidadFianza = 'trasladada' | 'tradicional'

export interface AdminMiembrosResponse {
  organizacion: { id: string; nombre: string }
  miembros_ven_todo: boolean
  miembros: Miembro[]
}

// ── Autenticado (owner / miembro) ──────────────────────────────

/** `conCierre`: solo la página de Equipo, que ofrece cerrar la inmobiliaria vacía (cuesta una revisión extra). */
export async function listMiembros(opts: { conCierre?: boolean } = {}): Promise<MiembrosResponse> {
  const res = await apiClient.get<MiembrosResponse>(`/inmobiliaria/miembros${opts.conCierre ? '?puede_cerrar=1' : ''}`)
  return res.data
}

export async function invitarMiembro(
  email: string,
  rol_miembro: 'miembro' | 'solo_lectura' = 'miembro',
): Promise<{ message: string; reenviada: boolean }> {
  const res = await apiClient.post<{ message: string; reenviada: boolean }>(
    '/inmobiliaria/miembros/invitar',
    { email, rol_miembro },
  )
  return res.data
}

export async function reenviarMiembro(id: string): Promise<{ message: string }> {
  const res = await apiClient.post<{ message: string }>(`/inmobiliaria/miembros/${id}/reenviar`, {})
  return res.data
}

export async function revocarMiembro(id: string): Promise<{ message: string }> {
  const res = await apiClient.delete<{ message: string }>(`/inmobiliaria/miembros/${id}`)
  return res.data
}

/** Cambia el rol de un miembro activo (owner-only): promover a co-titular, degradar o solo lectura. */
export async function cambiarRolMiembro(id: string, rol_miembro: RolMiembro): Promise<{ message: string }> {
  const res = await apiClient.patch<{ message: string }>(`/inmobiliaria/miembros/${id}/rol`, { rol_miembro })
  return res.data
}

/** Salir de la organización (cualquier miembro activo, incl. solo lectura). */
export async function salirDeMiInmobiliaria(): Promise<{ message: string }> {
  const res = await apiClient.post<{ message: string }>('/inmobiliaria/miembros/salir', {})
  return res.data
}

// ── Administración de plataforma (rol administrador) ──────────

export async function adminListInmobiliarias(): Promise<InmobiliariaAdmin[]> {
  const res = await apiClient.get<InmobiliariaAdmin[]>('/admin/inmobiliarias')
  return res.data
}

/** Convenio de la inmobiliaria (Contratos V3 §7.2). */
export async function adminActualizarConvenio(
  orgId: string,
  modalidad_fianza_defecto: ModalidadFianza | null,
): Promise<{ modalidad_fianza_defecto: ModalidadFianza | null }> {
  const res = await apiClient.patch<{ modalidad_fianza_defecto: ModalidadFianza | null }>(
    `/admin/inmobiliarias/${orgId}`,
    { modalidad_fianza_defecto },
  )
  return res.data
}

/** Autoriza (o deja de autorizar) a la inmobiliaria a generar contratos sin matrícula de arrendador (solo administrador). */
export async function adminCambiarContratosSinMatricula(orgId: string, autorizado: boolean): Promise<AutorizacionSinMatricula> {
  const res = await apiClient.patch<AutorizacionSinMatricula>(`/admin/inmobiliarias/${orgId}/contratos-sin-matricula`, {
    autorizado,
  })
  return res.data
}

/**
 * Enciende (o apaga) el módulo de inventario para la inmobiliaria (piloto; solo administrador). Errores: 409
 * INMOBILIARIA_CERRADA (encender una cerrada), 409 INVENTARIO_PILOTO_CAMBIADO (cambió en otra sesión), 503
 * INVENTARIO_PILOTO_NO_DISPONIBLE.
 */
export async function adminCambiarInventarios(orgId: string, habilitado: boolean): Promise<PilotoInventarios> {
  const res = await apiClient.patch<PilotoInventarios>(`/admin/inmobiliarias/${orgId}/inventario`, { habilitado })
  return res.data
}

/**
 * Enciende (o apaga) la conexión con nuby para la inmobiliaria (piloto; solo administrador). Errores: 409
 * INMOBILIARIA_CERRADA (encender una cerrada), 409 NUBY_NO_DISPONIBLE (apagada en toda la plataforma), 409
 * NUBY_PILOTO_CAMBIADO (cambió en otra sesión), 503 NUBY_PILOTO_NO_DISPONIBLE.
 */
export async function adminCambiarNuby(orgId: string, habilitado: boolean): Promise<PilotoNuby> {
  const res = await apiClient.patch<PilotoNuby>(`/admin/inmobiliarias/${orgId}/nuby`, { habilitado })
  return res.data
}

/** Adenda de precios §4.3: beneficio del 50 % acumulado sin liquidar (solo lectura). */
export interface BeneficioIntermediacion {
  id: string
  expediente_id: string
  expediente_numero: string | null
  contrato_numero: string | null
  base_cop: number
  pct: number
  valor_cop: number
  origen: 'credito' | 'directo'
  compra_contracargada: boolean
  causado_en: string
  liquidado_en: string | null
}

export interface BeneficiosResponse {
  totales: Array<{ inmobiliaria_id: string; inmobiliaria_nombre: string | null; cantidad: number; total_cop: number }>
  detalle: BeneficioIntermediacion[]
}

export async function adminListBeneficios(orgId: string): Promise<BeneficiosResponse> {
  const res = await apiClient.get<BeneficiosResponse>(`/admin/beneficios-intermediacion?inmobiliaria_id=${orgId}`)
  return res.data
}

export async function adminListMiembros(orgId: string): Promise<AdminMiembrosResponse> {
  const res = await apiClient.get<AdminMiembrosResponse>(`/admin/inmobiliarias/${orgId}/miembros`)
  return res.data
}

export async function adminCambiarRolMiembro(
  orgId: string,
  miembroId: string,
  rol_miembro: RolMiembro,
): Promise<{ message: string }> {
  const res = await apiClient.patch<{ message: string }>(
    `/admin/inmobiliarias/${orgId}/miembros/${miembroId}/rol`,
    { rol_miembro },
  )
  return res.data
}

export async function adminRevocarMiembro(orgId: string, miembroId: string): Promise<{ message: string }> {
  const res = await apiClient.delete<{ message: string }>(
    `/admin/inmobiliarias/${orgId}/miembros/${miembroId}`,
  )
  return res.data
}

export async function setMiembrosVenTodo(value: boolean): Promise<{ miembros_ven_todo: boolean }> {
  const res = await apiClient.patch<{ miembros_ven_todo: boolean }>(
    '/inmobiliaria/miembros/config',
    { miembros_ven_todo: value },
  )
  return res.data
}

// ── Público (por token) ────────────────────────────────────────

export async function getInvitacionMiembro(token: string): Promise<InvitacionMiembroInfo> {
  const res = await apiClient.get<InvitacionMiembroInfo>(`/public/invitacion-miembro/${token}`)
  return res.data
}

export async function aceptarInvitacionMiembro(
  token: string,
): Promise<{ message: string; redirect: string }> {
  const res = await apiClient.post<{ message: string; redirect: string }>(
    `/public/invitacion-miembro/${token}/aceptar`,
    {},
  )
  return res.data
}

export async function registrarMiembro(
  token: string,
  body: { nombre: string; apellido: string; password: string; telefono?: string },
): Promise<{ message: string; email: string }> {
  const res = await apiClient.post<{ message: string; email: string }>(
    `/public/invitacion-miembro/${token}/registrar`,
    body,
  )
  return res.data
}
