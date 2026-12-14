/**
 * Inventario base del inmueble (módulo de inventario, documento técnico v1.1, numeral 3): los espacios y elementos
 * de cada inmueble, que se reutilizan en cada inventario. Forma de la respuesta de `GET /inventario-base/:inmuebleId`.
 */

export type PlantillaInventario = 'apartamento' | 'casa' | 'local'

export type TipoEspacio =
  | 'sala'
  | 'comedor'
  | 'cocina'
  | 'alcoba'
  | 'bano'
  | 'balcon'
  | 'patio'
  | 'zona_ropas'
  | 'parqueadero'
  | 'deposito'
  | 'area_local'
  | 'otro'

export interface IElementoBase {
  id: string
  nombre: string
  orden: number
}

export interface IEspacioBase {
  id: string
  tipo: TipoEspacio
  nombre: string
  orden: number
  elementos: IElementoBase[]
}

export interface IInventarioBase {
  inmueble_id: string
  plantilla: PlantillaInventario
  created_at: string
  updated_at: string
  espacios: IEspacioBase[]
}

export interface ICrearInventarioBase {
  plantilla: PlantillaInventario
  alcobas: number
  banos: number
}
