// ============================================
// Public Properties Service — HP-366
// No auth required for getters — `registrarInteres` SÍ requiere auth.
// ============================================

import { API_BASE_URL } from '@/lib/constants'
import { apiClient } from '@/lib/api'

// ── Types ───────────────────────────────────

export interface PublicProperty {
  id: string
  /** Código que le puso su dueño (p. ej. «APT-001»); se puede buscar. Opcional: una API anterior no lo manda. */
  codigo?: string | null
  tipo: string
  ciudad: string
  barrio: string | null
  /** null: inmueble sin estrato (p. ej. los que llegan de una integración). */
  estrato: number | null
  area_m2: number | null
  /** 0 = sin dato (o no aplica): no se muestra. */
  habitaciones: number
  banos: number
  /** null: no se sabe (p. ej. un inmueble que llegó de nuby sin ese dato). */
  parqueadero: boolean | null
  parqueaderos: number
  parqueadero_moto?: boolean | null
  valor_arriendo: number
  administracion: number
  descripcion: string | null
  foto_fachada_url: string | null
  fotos?: { id: string; url: string; descripcion: string | null; orden: number }[]
  created_at: string
  // Identidad pública de la inmobiliaria dueña (nombre comercial + logo). null
  // para propietarios individuales o si no hay nada que mostrar.
  inmobiliaria?: { nombre: string | null; logo_url: string | null } | null
}

export interface PublicPropertyFilters {
  ciudades: string[]
  tipos: string[]
  estratos: number[]
  /** Barrios con inmuebles publicados y cuántos tiene cada uno (sugerencias del buscador). Una API anterior no lo manda. */
  ubicaciones?: { ciudad: string; barrio: string | null; total: number }[]
}

export interface PublicPropertiesQuery {
  page?: number
  limit?: number
  ciudad?: string
  tipo?: string
  estrato?: number
  precio_min?: number
  precio_max?: number
  habitaciones?: number
  barrio?: string
  banos?: number
  parqueadero?: boolean
  area_min?: number
  search?: string
  sortBy?: 'created_at' | 'valor_arriendo'
  sortOrder?: 'asc' | 'desc'
}

interface PaginationMeta {
  total: number
  page: number
  limit: number
  totalPages: number
}

// ── Fetch helper (no auth) ──────────────────

/**
 * Opciones para leer desde el servidor (revisión de optimización 7-dic, D6 y D7):
 * - `revalidar` (segundos): Next guarda la respuesta ese tiempo y la comparte entre visitas.
 * - `esperaMs`: la página no espera a una API lenta; pasado ese tiempo la lectura falla y el
 *   navegador la pide como siempre.
 * Sin opciones, cada visita pregunta a la API (lo de siempre).
 */
export interface LecturaServidor {
  revalidar?: number
  esperaMs?: number
}

async function publicFetch<T>(path: string, opciones: LecturaServidor = {}): Promise<{ data: T; meta?: PaginationMeta }> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...(opciones.revalidar ? { next: { revalidate: opciones.revalidar } } : { cache: 'no-store' as const }),
    ...(opciones.esperaMs ? { signal: AbortSignal.timeout(opciones.esperaMs) } : {}),
  })
  if (!res.ok) {
    // El status viaja en el error: el detalle distingue «ya no existe» (404)
    // de una falla pasajera (429/5xx), que no debe verse como «no existe».
    throw Object.assign(new Error(`Error ${res.status}: ${res.statusText}`), { status: res.status })
  }
  const json = await res.json()
  return { data: json.data, meta: json.meta }
}

// ── Service ─────────────────────────────────

export async function getPublicProperties(
  query: PublicPropertiesQuery = {},
  opciones: LecturaServidor = {},
): Promise<{
  data: PublicProperty[]
  meta: PaginationMeta
}> {
  const params = new URLSearchParams()
  if (query.page) params.set('page', String(query.page))
  if (query.limit) params.set('limit', String(query.limit))
  if (query.ciudad) params.set('ciudad', query.ciudad)
  if (query.tipo) params.set('tipo', query.tipo)
  if (query.estrato) params.set('estrato', String(query.estrato))
  if (query.precio_min) params.set('precio_min', String(query.precio_min))
  if (query.precio_max) params.set('precio_max', String(query.precio_max))
  if (query.habitaciones) params.set('habitaciones', String(query.habitaciones))
  if (query.barrio) params.set('barrio', query.barrio)
  if (query.banos) params.set('banos', String(query.banos))
  if (query.parqueadero) params.set('parqueadero', '1')
  if (query.area_min) params.set('area_min', String(query.area_min))
  if (query.search) params.set('search', query.search)
  if (query.sortBy) params.set('sortBy', query.sortBy)
  if (query.sortOrder) params.set('sortOrder', query.sortOrder)

  const qs = params.toString()
  const result = await publicFetch<PublicProperty[]>(`/public/properties${qs ? `?${qs}` : ''}`, opciones)
  return {
    data: result.data ?? [],
    meta: result.meta ?? { total: 0, page: 1, limit: 12, totalPages: 0 },
  }
}

export async function getPublicPropertyById(id: string): Promise<PublicProperty> {
  const result = await publicFetch<PublicProperty>(`/public/properties/${id}`)
  return result.data
}

export interface RegistrarInteresPublicoInput {
  nombre: string
  telefono: string
  /** Opcional: si viene vacío no se envía. */
  email?: string
  mensaje?: string
  acepta: boolean
}

/**
 * Registra el interés de un visitante SIN cuenta (lead). No requiere auth.
 * El backend guarda el contacto y avisa al dueño/inmobiliaria.
 */
export async function registrarInteresPublico(
  propertyId: string,
  input: RegistrarInteresPublicoInput,
): Promise<void> {
  const res = await fetch(`${API_BASE_URL}/public/properties/${propertyId}/interes`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...input, email: input.email?.trim() || undefined }),
  })
  if (!res.ok) {
    let msg = 'No se pudo enviar su interés. Intente de nuevo.'
    try {
      const json = await res.json()
      msg = json?.message || msg
    } catch {
      /* respuesta sin cuerpo JSON */
    }
    throw new Error(msg)
  }
}

export async function getPublicPropertyFilters(opciones: LecturaServidor = {}): Promise<PublicPropertyFilters> {
  const result = await publicFetch<PublicPropertyFilters>('/public/properties/filters', opciones)
  return result.data ?? { ciudades: [], tipos: [], estratos: [] }
}

/**
 * Registra una visita anónima al detalle de un inmueble público. Best-effort:
 * el backend devuelve 204 y si falla (red, BD), no propagamos el error porque
 * es analítica y no debe afectar la UX del visitante.
 */
export async function registrarVisitaInmueble(propertyId: string): Promise<void> {
  try {
    await fetch(`${API_BASE_URL}/public/properties/${propertyId}/visita`, {
      method: 'POST',
      keepalive: true, // permite enviar aunque el usuario navegue rápido
    })
  } catch {
    // Silencio intencional: analítica no debe romper el detalle del inmueble.
  }
}

// ── Interés (autenticado, rol solicitante) ────

export interface RegistrarInteresResult {
  expediente: {
    id: string
    numero: string
    estado: 'borrador'
    estudio_habilitado: boolean
    source: 'vitrina_publica'
  }
  siguiente_paso: 'agendar_cita'
}

/**
 * Registra el interés del solicitante autenticado en un inmueble. Crea el
 * expediente vía POST /vitrina/interest. NO crea cita — eso lo hace el caller
 * (ej. <MeInteresaCTA>) en un segundo paso si el flujo lo requiere.
 */
export async function registrarInteres(propertyId: string): Promise<RegistrarInteresResult> {
  const res = await apiClient.post<RegistrarInteresResult>('/vitrina/interest', {
    property_id: propertyId,
  })
  return res.data
}
