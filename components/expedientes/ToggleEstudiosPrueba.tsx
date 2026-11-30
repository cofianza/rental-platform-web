'use client'

/**
 * «Mostrar estudios de prueba» de la lista de Cofianza (punto 5 del reporte de la Oficina Virtual). Apagado por defecto:
 * la lista no trae los estudios marcados como prueba. Encendido, los trae con la etiqueta «Prueba»; las pestañas nunca
 * los cuentan. Mismo aspecto que «Asignados a mí».
 */

import { cn } from '@/lib/utils'
import { TEXTO_MOSTRAR_PRUEBA } from '@/lib/marcaPrueba'

export function ToggleEstudiosPrueba({ activo, onToggle }: { activo: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={activo}
      onClick={onToggle}
      className={cn(
        'flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border px-3 text-sm font-medium transition-colors',
        activo ? 'border-amber-300 bg-amber-50 text-amber-800' : 'border-gray-200 text-gray-600 hover:bg-gray-100',
      )}
    >
      <span
        aria-hidden="true"
        className={cn('relative inline-flex h-5 w-9 items-center rounded-full transition-colors', activo ? 'bg-amber-600' : 'bg-gray-300')}
      >
        <span className={cn('inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform', activo ? 'translate-x-4' : 'translate-x-1')} />
      </span>
      {TEXTO_MOSTRAR_PRUEBA}
    </button>
  )
}
