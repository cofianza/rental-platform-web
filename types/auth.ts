/**
 * Tipos de autenticación - HP-95
 * Interfaces para el sistema de auth con Supabase
 * Alineadas con el backend (HP-94)
 */

import type { PermissionMap } from './permissions'

/**
 * Roles del sistema (alineados con enum rol_usuario en BD)
 * - administrador: Acceso total
 * - operador_analista: Gestión de expedientes
 * - gerencia_consulta: Solo lectura/reportes
 * - propietario: Dueño de inmuebles
 * - inmobiliaria: Empresa inmobiliaria
 */
export type UserRole = 'administrador' | 'operador_analista' | 'gerencia_consulta' | 'propietario' | 'inmobiliaria' | 'solicitante'

/**
 * Rol dentro de la organización (inmobiliaria). Es independiente del UserRole
 * (todos los miembros son rol='inmobiliaria'). Solo viene de /auth/me.
 * - owner: titular (puede haber varios co-titulares)
 * - miembro: staff con permisos de escritura
 * - solo_lectura: viewer
 */
export type RolMiembro = 'owner' | 'miembro' | 'solo_lectura'

/**
 * Usuario básico retornado en login
 * (del auth.user de Supabase)
 */
export interface ILoginUser {
  id: string
  email: string
  rol: UserRole
}

/**
 * Perfil completo del usuario (respuesta de /auth/me y /users)
 * (de la tabla perfiles en Supabase)
 */
export interface IUserProfile {
  id: string
  email: string
  nombre: string
  apellido: string
  nombre_completo?: string // Solo viene de /auth/me (construido en backend)
  telefono?: string | null
  rol: UserRole
  rol_miembro?: RolMiembro | null // Solo /auth/me; null si no es miembro de una org
  es_gerencia_general?: boolean // Solo /auth/me; administrador en GERENCIA_GENERAL_EMAILS
  perfil_completo?: boolean // Solo /auth/me; datos personales mínimos completos
  documento_pendiente?: boolean // Solo /auth/me y solo solicitante; sin tipo/número de documento (H43)
  activo?: boolean
  estado?: 'activo' | 'inactivo'
  created_at: string
  updated_at: string
}

/**
 * Usuario unificado para el store (combina ambos)
 */
export interface IUser {
  id: string
  email: string
  nombre_completo?: string
  rol: UserRole
  rol_miembro?: RolMiembro | null
  /** Tarifa negociada y exceso de cláusulas: solo la Gerencia General (el API da 403 al resto). */
  es_gerencia_general?: boolean
  perfil_completo?: boolean
  /** Solo solicitante: el registro liviano (H43) no pide documento. */
  documento_pendiente?: boolean
  activo?: boolean
}

/**
 * Credenciales de login
 */
export interface ILoginCredentials {
  email: string
  password: string
}

/**
 * Sesión retornada por el backend
 */
export interface ISession {
  access_token: string
  refresh_token: string
  expires_at: number // Unix timestamp
}

/**
 * Respuesta del endpoint /auth/login
 */
export interface ILoginResponse {
  user: ILoginUser
  session: ISession
}

/**
 * Respuesta de POST /auth/enlace-magico/verificar: la sesión que emitió el
 * enlace, AÚN SIN ADOPTAR (la página pide confirmar la cuenta antes), y a
 * dónde seguir (la invitación pendiente, si hay).
 */
export interface IEnlaceMagicoCanje extends ILoginResponse {
  redirect?: string
}

/**
 * Respuesta del endpoint /auth/me
 * (directamente el perfil, sin wrapper)
 */
export type IMeResponse = IUserProfile

/**
 * Perfil extendido — datos editables por el propio usuario en la pantalla
 * "Mi cuenta" (/auth/me/perfil). Para rol='solicitante' merge con la fila
 * vinculada en `solicitantes` (donde el documento es autoritativo).
 */
export interface IMyProfile {
  id: string
  email: string
  nombre: string
  apellido: string
  telefono: string | null
  tipo_documento: 'cc' | 'ce' | 'ppt' | 'pep' | 'ti' | 'nit' | 'pasaporte' | null
  numero_documento: string | null
  rol: UserRole
  avatar_url: string | null
  nombre_representante: string | null
  activo: boolean
  created_at: string
  updated_at: string
}

export interface IUpdateMyProfilePayload {
  nombre: string
  apellido: string
  telefono: string | null
  tipo_documento?: 'cc' | 'ce' | 'ppt' | 'pep' | 'ti' | 'nit' | 'pasaporte' | null
  numero_documento?: string | null
  nombre_representante?: string | null
}

/**
 * Respuesta del endpoint /auth/refresh
 */
export interface IRefreshResponse {
  access_token: string
  refresh_token: string
  expires_at: number
  /** Perfil y permisos: si vienen al abrir la app, checkSession no pide /auth/me ni /auth/permissions. */
  user?: IMeResponse
  permissions?: PermissionMap | null
}

/**
 * Códigos de error de autenticación
 */
export type AuthErrorCode =
  | 'INVALID_CREDENTIALS'
  | 'INACTIVE_ACCOUNT'
  | 'EMAIL_NOT_CONFIRMED'
  | 'NETWORK_ERROR'
  | 'SERVER_ERROR'
  | 'SESSION_EXPIRED'
  | 'RATE_LIMIT_EXCEEDED'

/**
 * Error de autenticación
 */
export interface IAuthError {
  code: AuthErrorCode
  message: string
}

/**
 * Estado del store de autenticación
 */
export interface IAuthState {
  user: IUser | null
  accessToken: string | null
  isAuthenticated: boolean
  isLoading: boolean
  isInitialized: boolean
  error: IAuthError | null
  permissions: import('./permissions').PermissionMap | null
}
