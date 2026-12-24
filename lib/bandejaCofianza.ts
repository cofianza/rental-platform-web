/**
 * Las pestañas en que la cola de Cofianza (/expedientes, BandejaTabs) parte el estado «condicionado»: «En revisión de
 * Cofianza», «Con segundo firmante» y «Bloqueados por listas». La API las cuenta en GET /expedientes/stats con la regla
 * del chip del mismo nombre, y la lista de cada una se pide con estado=condicionado (conserva el orden por prioridad
 * del analista y deja fuera los ya cerrados) y ese chip. Si la API no lo sabe (null) o es anterior (sin el campo), las
 * dos últimas no se muestran y la primera vuelve a ser todo el estado condicionado y se llama «Condicionados», para no
 * decir lo que no es. Pura.
 */

import type { EstadoExpediente } from '@/lib/constants'
import type { EstudioFiltro, IExpedientesStats } from '@/types/expediente'

/** Las tres clases del condicionado: la clave de su conteo y el chip de su lista. */
const CLASES = ['revision_cofianza', 'segundo_firmante', 'bloqueado'] as const
export type ClaseCondicionado = (typeof CLASES)[number]

/** Los conteos que trajo GET /expedientes/stats. Solo un número sirve: otra cosa es «no se sabe» (null); la que no vino, no se agrega. */
export function conteosDelCondicionado(data: Record<string, unknown> | null | undefined): Pick<IExpedientesStats, ClaseCondicionado> {
  const c: Pick<IExpedientesStats, ClaseCondicionado> = {}
  for (const clase of CLASES) {
    if (data && clase in data) c[clase] = typeof data[clase] === 'number' ? data[clase] : null
  }
  return c
}

/** Lo que define una pestaña de la cola: el estado y, en las que parten el condicionado, su clase. */
export interface BandejaDeLaCola {
  estado: EstadoExpediente | null
  clase?: ClaseCondicionado
  /** Solo se muestra con contador mayor que 0 o activa (casi siempre vacía). */
  siHay?: boolean
}

/** ¿Es la pestaña elegida? Las del condicionado comparten el estado: las distingue el chip de la lista. */
export function esBandejaActiva(b: BandejaDeLaCola, bandeja: EstadoExpediente | null, filtro: EstudioFiltro | undefined): boolean {
  if (b.estado !== bandeja) return false
  if (!b.clase) return true
  // Sin el chip de una de las otras dos (también con todo el estado condicionado) es la primera.
  return b.clase === (filtro === 'segundo_firmante' || filtro === 'bloqueado' ? filtro : 'revision_cofianza')
}

/** El número de la pestaña; null = no se sabe (nunca un 0 falso). */
export function conteoDeBandeja(b: BandejaDeLaCola, stats: IExpedientesStats): number | null {
  if (b.estado === null) return stats.total
  if (!b.clase) return stats.por_estado[b.estado] || 0
  const n = stats[b.clase]
  if (typeof n === 'number') return n
  // Sin el conteo de la revisión, esa pestaña es todo el estado condicionado.
  return b.clase === 'revision_cofianza' ? stats.por_estado.condicionado || 0 : null
}

/** ¿Se ve la pestaña? La elegida, siempre: así se sabe qué filtra. */
export function seVeLaBandeja(b: BandejaDeLaCola, stats: IExpedientesStats | null, activa: boolean): boolean {
  if (activa) return true
  // «Con segundo firmante» y «Bloqueados por listas», solo si la API las cuenta.
  if (b.clase && b.clase !== 'revision_cofianza' && typeof stats?.[b.clase] !== 'number') return false
  return !b.siHay || (!!stats && !!conteoDeBandeja(b, stats))
}

/** La API dio el conteo de la revisión de Cofianza (un número; null o ausente = no se sabe). */
export function revisionCofianzaDisponible(stats: Pick<IExpedientesStats, 'revision_cofianza'> | null | undefined): boolean {
  return typeof stats?.revision_cofianza === 'number'
}

/** El chip con que se pide la lista de una bandeja: solo las del condicionado llevan uno, y la revisión solo si la API la cuenta. */
export function estudioFiltroDeBandeja(
  bandeja: EstadoExpediente | null,
  stats: Pick<IExpedientesStats, 'revision_cofianza'> | null | undefined,
  clase: ClaseCondicionado = 'revision_cofianza',
): EstudioFiltro {
  if (bandeja !== 'condicionado') return 'todos'
  return clase !== 'revision_cofianza' || revisionCofianzaDisponible(stats) ? clase : 'todos'
}

/**
 * Con «En revisión de Cofianza» elegida, el chip que le corresponde cuando cambia lo que se sabe (llegan
 * los contadores, o la URL traía solo el estado). null = no hay nada que corregir: otra bandeja, contadores
 * sin llegar, o un chip que no es de esa pestaña (p. ej. «Con segundo firmante» o «Turno del gestor»).
 */
export function corregirFiltroDeBandeja(
  bandeja: EstadoExpediente | null,
  stats: Pick<IExpedientesStats, 'revision_cofianza'> | null | undefined,
  actual: EstudioFiltro | undefined,
): EstudioFiltro | null {
  if (bandeja !== 'condicionado' || !stats) return null
  const filtro = estudioFiltroDeBandeja(bandeja, stats)
  const vigente = actual ?? 'todos'
  if (vigente !== 'todos' && vigente !== 'revision_cofianza') return null
  return vigente === filtro ? null : filtro
}
