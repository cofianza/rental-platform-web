/**
 * Textos y reglas del inventario base que la web necesita antes de hablar con la API (módulo de inventario v1.1, 3.2).
 * Los topes repiten los de la API (`inventario-base.plantillas.ts`); la API es la que decide.
 */

import type { TipoInmueble } from '@/types/inmueble'
import type { PlantillaInventario, TipoEspacio } from '@/types/inventarioBase'

export const PLANTILLAS_INVENTARIO: Array<{ id: PlantillaInventario; nombre: string; ayuda: string }> = [
  { id: 'apartamento', nombre: 'Apartamento', ayuda: 'Sala, comedor, cocina, alcobas, baños, balcón, zona de ropas, parqueadero y depósito.' },
  { id: 'casa', nombre: 'Casa', ayuda: 'Como el apartamento, con patio en lugar de balcón.' },
  { id: 'local', nombre: 'Local', ayuda: 'Área del local, baños, depósito y parqueadero.' },
]

export const NOMBRE_TIPO_ESPACIO: Record<TipoEspacio, string> = {
  sala: 'Sala',
  comedor: 'Comedor',
  cocina: 'Cocina',
  alcoba: 'Alcoba',
  bano: 'Baño',
  balcon: 'Balcón',
  patio: 'Patio',
  zona_ropas: 'Zona de ropas',
  parqueadero: 'Parqueadero',
  deposito: 'Depósito',
  area_local: 'Área del local',
  otro: 'Otro (escriba el nombre)',
}

/** Orden de la lista «Agregar espacio». */
export const TIPOS_ESPACIO: TipoEspacio[] = [
  'alcoba',
  'bano',
  'sala',
  'comedor',
  'cocina',
  'balcon',
  'patio',
  'zona_ropas',
  'parqueadero',
  'deposito',
  'area_local',
  'otro',
]

export const MAX_ALCOBAS = 10
export const MAX_BANOS = 10
export const LARGO_MAXIMO_NOMBRE = 80

/** Plantilla sugerida según el tipo del inmueble; el asesor la puede cambiar. */
export function plantillaSugerida(tipo: TipoInmueble | null | undefined): PlantillaInventario {
  if (tipo === 'casa' || tipo === 'casa_finca' || tipo === 'finca') return 'casa'
  if (tipo === 'oficina' || tipo === 'local' || tipo === 'bodega' || tipo === 'parqueadero' || tipo === 'lote') return 'local'
  return 'apartamento'
}

export function acotar(n: number | null | undefined, max: number): number {
  if (typeof n !== 'number' || !Number.isFinite(n)) return 0
  return Math.min(max, Math.max(0, Math.trunc(n)))
}

/** Códigos de la API que significan «lo que se ve está viejo»: se vuelve a cargar. */
export const CODIGOS_RECARGAR = new Set([
  'INVENTARIO_BASE_YA_EXISTE',
  'INVENTARIO_BASE_NO_EXISTE',
  'ESPACIO_NO_ENCONTRADO',
  'ELEMENTO_NO_ENCONTRADO',
])
