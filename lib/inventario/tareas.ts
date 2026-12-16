/**
 * Textos de las tareas de inventario (módulo de inventario v1.1, numeral 9), de la lista con filtros (10.2) y del
 * indicador de daños (10.3). La API decide todo (qué tarea hay, su plazo, si está vencida, el porcentaje); aquí solo
 * se escribe. Pura.
 */

import { formatDate } from '@/lib/constants'
import type {
  FiltroTareasInventario,
  ITareaInventario,
  SituacionTareaInventario,
  TipoTareaInventario,
} from '@/types/inventario'

export const NOMBRE_TIPO_TAREA: Record<TipoTareaInventario, string> = {
  captacion: 'Captación',
  entrada: 'Entrada',
  salida: 'Salida',
}

/** «Inventario de captación». */
export const tituloTarea = (t: Pick<ITareaInventario, 'tipo'>) => `Inventario de ${NOMBRE_TIPO_TAREA[t.tipo].toLowerCase()}`

export const NOMBRE_SITUACION_TAREA: Record<SituacionTareaInventario, string> = {
  pendiente: 'Pendiente',
  vencida: 'Vencida',
  hecha: 'Hecha',
  no_aplica: 'No aplica',
}

export const COLOR_SITUACION_TAREA: Record<SituacionTareaInventario, string> = {
  pendiente: 'bg-sky-50 text-sky-800 ring-sky-200',
  vencida: 'bg-red-50 text-red-800 ring-red-200',
  hecha: 'bg-primary-50 text-primary-800 ring-primary-200',
  no_aplica: 'bg-gray-50 text-gray-600 ring-gray-200',
}

/**
 * Las pestañas de la lista de tareas, en el orden en que se muestran. «Por hacer» (las abiertas) incluye las vencidas:
 * no se llama «Pendientes» porque al lado está «Vencidas».
 */
export const FILTROS_TAREAS: Array<{ id: FiltroTareasInventario; nombre: string }> = [
  { id: 'abiertas', nombre: 'Por hacer' },
  { id: 'vencidas', nombre: 'Vencidas' },
  { id: 'hechas', nombre: 'Hechas' },
  { id: 'no_aplica', nombre: 'No aplica' },
  { id: 'todas', nombre: 'Todas' },
]

export const esFiltroTareas = (v: string | null | undefined): v is FiltroTareasInventario =>
  FILTROS_TAREAS.some((f) => f.id === v)

const delContrato = (t: Pick<ITareaInventario, 'contrato'>) => (t.contrato?.numero ? `del contrato ${t.contrato.numero}` : 'del contrato')

/**
 * De dónde salió la tarea, con su fecha: «Inmueble registrado el 01/12/2026», «Entrega del contrato CTO-1 el
 * 05/12/2026», «El período del contrato CTO-1 termina el 31/12/2026», «Terminación del contrato CTO-1 el 10/12/2026».
 */
export function textoOrigen(t: Pick<ITareaInventario, 'origen' | 'fecha_referencia' | 'contrato' | 'fecha_de'>): string {
  const fecha = formatDate(t.fecha_referencia)
  switch (t.origen) {
    case 'inmueble_registrado':
      return `Inmueble registrado el ${fecha}`
    case 'contrato_firmado':
      // 9.2: la entrega registrada en el contrato o su inicio; sin ninguna, la API usa la firma y lo dice en `fecha_de`.
      if (t.fecha_de === 'firma') return `Firma ${delContrato(t)} el ${fecha}`
      if (t.fecha_de === 'inicio') return `Inicio ${delContrato(t)} el ${fecha}`
      return `Entrega ${delContrato(t)} el ${fecha}`
    case 'fin_de_periodo':
      return `El período ${delContrato(t)} termina el ${fecha}`
    case 'terminacion':
      return `Terminación ${delContrato(t)} el ${fecha}`
  }
}

/**
 * El plazo es para INICIAR el inventario (6.7 y 7.5): «Plazo para iniciarlo: hasta el 03/12/2026» / «Iniciado el
 * 02/12/2026» / «Venció el plazo para iniciarlo el 03/12/2026» / «Hecha el 04/12/2026» / «No aplica».
 */
export function textoPlazo(t: Pick<ITareaInventario, 'situacion' | 'vence_el' | 'iniciada_el' | 'cerrada_en'>): string {
  switch (t.situacion) {
    case 'pendiente':
      return t.iniciada_el ? `Iniciado el ${formatDate(t.iniciada_el)}` : `Plazo para iniciarlo: hasta el ${formatDate(t.vence_el)}`
    case 'vencida':
      return t.iniciada_el
        ? `Iniciado el ${formatDate(t.iniciada_el)}; el plazo era hasta el ${formatDate(t.vence_el)}`
        : `Venció el plazo para iniciarlo el ${formatDate(t.vence_el)}`
    case 'hecha':
      return t.cerrada_en ? `Hecha el ${formatDate(t.cerrada_en)}` : 'Hecha'
    case 'no_aplica':
      return t.cerrada_en ? `Marcada «No aplica» el ${formatDate(t.cerrada_en)}` : 'No aplica'
  }
}

/** Un número con un decimal a la colombiana: «12,5». */
const decimal = (n: number) => n.toLocaleString('es-CO', { minimumFractionDigits: 0, maximumFractionDigits: 1 })

/** «12,5 %». */
export const porcentaje = (n: number) => `${decimal(n)} %`

/**
 * 10.3: cuánto se aparta una inmobiliaria del promedio de todas: «3,2 puntos sobre el promedio», «1,5 puntos bajo el
 * promedio», «En el promedio».
 */
export function textoDiferenciaPromedio(puntos: number): string {
  if (puntos === 0) return 'En el promedio'
  const n = Math.abs(puntos)
  const unidad = n === 1 ? 'punto' : 'puntos'
  return puntos > 0 ? `${decimal(n)} ${unidad} sobre el promedio` : `${decimal(n)} ${unidad} bajo el promedio`
}
