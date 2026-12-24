import type { IAuditLog, IAuditLogFila, IAuditLogFilters, IAuditLogTextos } from '@/types/bitacora'

/** Un código en palabras («foto_agregada» → «Foto agregada»), para lo que llegue sin su texto. */
export function enPalabras(codigo: string): string {
  const t = codigo.replace(/_/g, ' ').trim()
  return t.charAt(0).toUpperCase() + t.slice(1)
}

/** Si la lista está filtrada. La página y el orden no filtran. */
export const hayFiltros = (f: IAuditLogFilters): boolean => Boolean(f.userId || f.action || f.entityType || f.dateFrom || f.dateTo)

/** La fila con todos sus textos: los de la API o, si la que responde todavía no los manda, los mínimos para leerla. */
export function conTextos(fila: IAuditLogFila & Partial<IAuditLogTextos>): IAuditLog {
  return {
    accion_texto: enPalabras(fila.accion),
    entidad_texto: enPalabras(fila.entidad),
    registro: null,
    actor: { texto: fila.usuario_nombre || 'Sistema', detalle: null },
    resumen: null,
    cambios: [],
    datos: [],
    ...fila,
  }
}
