/**
 * Etiqueta «Prueba» de un estudio marcado como prueba (punto 5 del reporte de la Oficina Virtual). Solo la ve el equipo
 * de Cofianza: a los demás roles la API no les manda ni la fila ni la marca.
 */

import { cn } from '@/lib/utils'
import { AYUDA_ETIQUETA_PRUEBA, TEXTO_ETIQUETA_PRUEBA } from '@/lib/marcaPrueba'

export function EtiquetaPrueba({ className }: { className?: string }) {
  return (
    <span
      title={AYUDA_ETIQUETA_PRUEBA}
      className={cn(
        'inline-flex items-center whitespace-nowrap rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800',
        className,
      )}
    >
      {TEXTO_ETIQUETA_PRUEBA}
      {/* Corto: en la lista se lee en cada fila; la explicación completa está en el aviso del detalle. */}
      <span className="sr-only"> (estudio de prueba)</span>
    </span>
  )
}
