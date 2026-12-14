/**
 * Reglas y textos de la captura de un inventario (módulo de inventario v1.1, numeral 5).
 *
 * `pendientesDeCierre` repite la de la API (`src/modules/inventarios/inventarios.reglas.ts`) para mostrar sin
 * conexión lo que falta para cerrar. Si cambia una regla, cambian las dos; con conexión manda la de la API.
 */

import type {
  EstadoElemento,
  EstadoInventario,
  IPendiente,
  Limpieza,
  TipoContador,
  TipoInventario,
  TipoLlave,
  TipoQueSeInicia,
} from '@/types/inventario'

export const NOMBRE_TIPO_INVENTARIO: Record<TipoInventario, string> = {
  captacion: 'Captación',
  entrada: 'Entrada',
  ingreso_total: 'Ingreso Cofianza Total',
  inspeccion: 'Inspección',
  salida: 'Salida',
}

/** 4: quién firma cada uno (se muestra al elegir el tipo). */
export const TIPOS_QUE_SE_INICIAN: Array<{ id: TipoQueSeInicia; nombre: string; ayuda: string }> = [
  { id: 'captacion', nombre: 'Captación', ayuda: 'Al recibir el inmueble del propietario. Lo firma el propietario.' },
  { id: 'entrada', nombre: 'Entrada', ayuda: 'Al entregar el inmueble al arrendatario. Lo firma el arrendatario.' },
]

export const NOMBRE_ESTADO_INVENTARIO: Record<EstadoInventario, string> = {
  borrador: 'En captura',
  en_firma: 'En firma',
  en_observaciones: 'Con observaciones',
  en_firme: 'En firme',
  sin_firma: 'Sin firma',
  cerrado: 'Cerrado',
  reemplazado: 'Reemplazado',
}

export const ESTADOS_ELEMENTO: Array<{ id: EstadoElemento; nombre: string }> = [
  { id: 'bueno', nombre: 'Bueno' },
  { id: 'regular', nombre: 'Regular' },
  { id: 'malo', nombre: 'Malo' },
  { id: 'no_funciona', nombre: 'No funciona' },
]

export const LIMPIEZAS: Array<{ id: Limpieza; nombre: string }> = [
  { id: 'limpio', nombre: 'Limpio' },
  { id: 'requiere_limpieza', nombre: 'Requiere limpieza' },
]

export const NOMBRE_CONTADOR: Record<TipoContador, string> = { agua: 'Agua', energia: 'Energía', gas: 'Gas' }
export const TIPOS_CONTADOR: TipoContador[] = ['agua', 'energia', 'gas']

export const NOMBRE_LLAVE: Record<TipoLlave, { uno: string; varios: string }> = {
  llave: { uno: 'Llave', varios: 'Llaves' },
  control: { uno: 'Control', varios: 'Controles' },
  tarjeta: { uno: 'Tarjeta', varios: 'Tarjetas' },
}
export const TIPOS_LLAVE: TipoLlave[] = ['llave', 'control', 'tarjeta']

/** Los mismos topes de la API. */
export const MAX_CONTADORES = 10
export const MAX_LLAVES = 30
export const MAX_FOTOS_POR_DESTINO = 20

/** 5.5: un elemento Regular, Malo o No funciona, o que requiere limpieza, necesita al menos una foto propia. */
export function necesitaFotoPropia(e: { estado: EstadoElemento | null; limpieza: Limpieza | null }): boolean {
  return (e.estado !== null && e.estado !== 'bueno') || e.limpieza === 'requiere_limpieza'
}

export interface InventarioParaCierre {
  espacios: Array<{
    id: string
    nombre: string
    fotos: number
    elementos: Array<{ id: string; nombre: string; estado: EstadoElemento | null; limpieza: Limpieza | null; revisado: boolean; fotos: number }>
  }>
  contadores: Array<{ id: string; tipo: TipoContador; numero_medidor: string | null; lectura: number | null; fotos: number }>
  llaves: Array<{ id: string; tipo: TipoLlave; descripcion: string | null; fotos: number }>
}

const enumerar = (partes: string[]) =>
  partes.length <= 1 ? partes.join('') : `${partes.slice(0, -1).join(', ')} y ${partes[partes.length - 1]}`

/** Lo que falta para cerrar, en el orden en que se recorre. Vacío = se puede cerrar. Igual a la API. */
export function pendientesDeCierre(inv: InventarioParaCierre, fotosMinimasEspacio: number): IPendiente[] {
  const pendientes: IPendiente[] = []
  for (const espacio of inv.espacios) {
    for (const el of espacio.elementos) {
      const donde = `${espacio.nombre} · ${el.nombre}`
      if (!el.revisado) {
        pendientes.push({ tipo: 'elemento_sin_revisar', texto: `${donde}: sin revisar`, espacio_id: espacio.id, elemento_id: el.id })
      } else if (necesitaFotoPropia(el) && el.fotos === 0) {
        pendientes.push({ tipo: 'elemento_sin_foto', texto: `${donde}: necesita una foto`, espacio_id: espacio.id, elemento_id: el.id })
      }
    }
    const faltan = fotosMinimasEspacio - espacio.fotos
    if (faltan > 0) {
      pendientes.push({
        tipo: 'espacio_sin_fotos',
        texto: `${espacio.nombre}: ${faltan === 1 ? 'falta 1 foto general' : `faltan ${faltan} fotos generales`}`,
        espacio_id: espacio.id,
      })
    }
  }
  for (const c of inv.contadores) {
    const falta = [
      ...(c.numero_medidor ? [] : ['el número de medidor']),
      ...(c.lectura === null ? ['la lectura'] : []),
      ...(c.fotos > 0 ? [] : ['la foto']),
    ]
    if (falta.length > 0) {
      pendientes.push({
        tipo: 'contador_incompleto',
        texto: `Contador de ${NOMBRE_CONTADOR[c.tipo].toLowerCase()}: falta ${enumerar(falta)}`,
        contador_id: c.id,
      })
    }
  }
  for (const l of inv.llaves) {
    if (l.fotos === 0) {
      const nombre = l.descripcion ? `${NOMBRE_LLAVE[l.tipo].varios} (${l.descripcion})` : NOMBRE_LLAVE[l.tipo].varios
      pendientes.push({ tipo: 'llave_sin_foto', texto: `${nombre}: falta la foto`, llave_id: l.id })
    }
  }
  return pendientes
}

/** «1 foto» / «3 fotos». */
export const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`

/** La ruta de la captura de un inventario (fuera del panel, para abrir sin conexión). */
export const rutaCaptura = (id: string) => `/captura-inventario/${id}`
