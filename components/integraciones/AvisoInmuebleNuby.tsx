/**
 * Integración nuby: aviso en la ficha y en el formulario de un inmueble que se
 * actualiza desde nuby (la API lo dice con `vinculado_nuby`, solo con la
 * integración encendida). Lo que se edite aquí en esos datos lo reemplaza una
 * copia siguiente.
 */

'use client'

import { IconPlug } from '@/components/icons'
import { useAuth } from '@/hooks/useAuth'

export function AvisoInmuebleNuby({ enFormulario = false }: { enFormulario?: boolean }) {
  const { user } = useAuth()
  // Cofianza no tiene nuby: a sus roles se les dice que lo cambia la inmobiliaria.
  const esInmobiliaria = user?.rol === 'inmobiliaria'
  return (
    <div role="note" className="flex items-start gap-2 rounded-lg border border-orange-200 bg-orange-50 p-3">
      <IconPlug size={18} className="mt-0.5 shrink-0 text-orange-600" />
      <p className="min-w-0 text-sm text-orange-900">
        <span className="font-medium">Este inmueble se actualiza desde nuby.</span> Si {enFormulario ? 'cambia aquí' : 'se cambia en Cofianza'}{' '}
        alguno de los datos que llegan de allá (dirección, canon, administración, tipo, estrato, área, habitaciones,
        baños, descripción…), una copia siguiente lo reemplaza con lo que diga nuby, salvo mientras el inmueble tenga
        un estudio, una reserva, un contrato o cartera migrada en curso.{' '}
        {esInmobiliaria ? 'Para cambiarlos, hágalo en nuby.' : 'La inmobiliaria debe cambiarlos en nuby.'}
      </p>
    </div>
  )
}
