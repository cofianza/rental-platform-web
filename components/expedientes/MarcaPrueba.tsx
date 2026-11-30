'use client'

/**
 * Marca de prueba en el detalle del estudio (punto 5 del reporte de la Oficina Virtual; decisión de Gerencia del 30-nov,
 * opción C): el botón para marcar o quitar la marca (administrador y operador, con confirmación y motivo opcional) y el
 * aviso que dice que el estudio no cuenta. Solo el equipo de Cofianza recibe la marca de la API.
 */

import { useId, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { IconInfo } from '@/components/icons'
import { useMarcaPrueba } from '@/hooks/useMarcaPrueba'
import { formatDate } from '@/lib/constants'
import { AYUDA_ETIQUETA_PRUEBA, MAX_MOTIVO_PRUEBA, detalleMarcaPrueba, textosMarcaPrueba } from '@/lib/marcaPrueba'
import type { IMarcaPrueba } from '@/types/expediente'

export function MarcaPruebaBoton({
  expedienteId,
  esPrueba,
  alCambiar,
}: {
  expedienteId: string
  esPrueba: boolean
  /** Recargar el estudio tras el cambio. */
  alCambiar: () => void
}) {
  const [abierto, setAbierto] = useState(false)
  const [motivo, setMotivo] = useState('')
  const { cambiar, guardando } = useMarcaPrueba(expedienteId, alCambiar)
  const textos = textosMarcaPrueba(esPrueba)
  const campoId = useId()
  const ayudaId = useId()

  return (
    <>
      <Button variante="secondary" className="min-h-10" onClick={() => setAbierto(true)}>
        {textos.boton}
      </Button>
      <ConfirmDialog
        isOpen={abierto}
        // El motivo escrito se conserva si falla (o si se cancela): se borra solo cuando el cambio quedó guardado.
        onClose={() => setAbierto(false)}
        onConfirm={async () => {
          if (await cambiar(!esPrueba, motivo)) setMotivo('')
        }}
        title={textos.titulo}
        isLoading={guardando}
        confirmLabel={textos.confirmar}
        message={
          <div className="space-y-3">
            <p>{textos.mensaje}</p>
            <div>
              <label htmlFor={campoId} className="mb-1 block text-sm font-medium text-gray-700">
                Motivo <span className="font-normal text-gray-500">(opcional)</span>
              </label>
              <textarea
                id={campoId}
                aria-describedby={ayudaId}
                value={motivo}
                onChange={(e) => setMotivo(e.target.value)}
                maxLength={MAX_MOTIVO_PRUEBA}
                rows={2}
                disabled={guardando}
                placeholder={esPrueba ? 'Ej.: El estudio es real.' : 'Ej.: Estudio de ejemplo para la demostración.'}
                className="w-full resize-none rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-transparent focus:outline-none focus:ring-2 focus:ring-primary-500 disabled:bg-gray-100"
              />
              <p id={ayudaId} className="mt-1 text-xs text-gray-500">
                Solo lo ve Cofianza: queda en el historial del estudio con su nombre y la fecha.
              </p>
            </div>
          </div>
        }
      />
    </>
  )
}

/** Aviso del detalle de un estudio marcado como prueba: qué significa, quién lo marcó, cuándo y por qué. */
export function MarcaPruebaAviso({ marca }: { marca: IMarcaPrueba }) {
  if (!marca.es_prueba) return null
  const detalle = detalleMarcaPrueba(marca, formatDate)
  return (
    <div role="note" className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm text-amber-900 sm:ml-[52px]">
      <IconInfo size={16} className="mt-0.5 shrink-0" />
      <p className="min-w-0 break-words">
        <span className="font-semibold">{AYUDA_ETIQUETA_PRUEBA}</span> La inmobiliaria o el propietario no lo ven en su lista de estudios.
        {detalle && <span className="block text-amber-800">{detalle}</span>}
      </p>
    </div>
  )
}
