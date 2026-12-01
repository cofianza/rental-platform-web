/**
 * Integración nuby: aviso en la ficha y en el formulario de un inmueble que se
 * actualiza desde nuby (la API lo dice con `vinculado_nuby`, solo con la
 * integración encendida). Lo que se edite aquí en esos datos lo reemplaza la
 * siguiente copia.
 */

import { IconPlug } from '@/components/icons'

export function AvisoInmuebleNuby({ enFormulario = false }: { enFormulario?: boolean }) {
  return (
    <div role="note" className="flex items-start gap-2 rounded-lg border border-orange-200 bg-orange-50 p-3">
      <IconPlug size={18} className="mt-0.5 shrink-0 text-orange-600" />
      <p className="min-w-0 text-sm text-orange-900">
        <span className="font-medium">Este inmueble se actualiza desde nuby:</span> los datos que llegan de allá
        (dirección, canon, administración, tipo, estrato, área, habitaciones, baños, descripción…)
        {enFormulario ? ' que cambie aquí ' : ' que se cambien en Cofianza '}
        se reemplazan en la siguiente copia con lo que diga nuby, salvo mientras tenga un estudio o un contrato en
        curso. Para cambiarlos, hágalo en nuby.
      </p>
    </div>
  )
}
