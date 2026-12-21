'use client'

import { useEffect, useRef, useState } from 'react'
import { correoSugerido } from '@/lib/correoParecido'

/**
 * «¿Quiso decir ana@gmail.com?» debajo de un campo de correo cuyo dominio parece mal escrito (lib/correoParecido).
 * Va en el mismo contenedor del campo: al usar la sugerencia, el foco vuelve a él. Espera a que se deje de escribir:
 * «gmail.co» es media palabra, no un error. Con `disabled` (enviando o solo lectura) no sale: ya no cambiaría nada.
 */
export function SugerenciaCorreo({
  correo,
  onUsar,
  disabled,
}: {
  correo: string | null | undefined
  onUsar: (correo: string) => void
  disabled?: boolean
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [quieto, setQuieto] = useState<string | null>(null)
  useEffect(() => {
    const t = setTimeout(() => setQuieto(correo ?? null), 700)
    return () => clearTimeout(t)
  }, [correo])

  const sugerido = !disabled && quieto !== null && quieto === correo ? correoSugerido(correo) : null

  return (
    <div ref={ref} role="status">
      {sugerido && (
        <p className="mt-1 text-xs text-amber-800">
          ¿Quiso decir <strong className="break-words font-semibold">{sugerido}</strong>?{' '}
          <button
            type="button"
            onClick={() => {
              onUsar(sugerido)
              ref.current?.parentElement?.querySelector<HTMLInputElement>('input[type="email"]')?.focus()
            }}
            className="inline-flex min-h-10 items-center font-semibold text-primary-700 underline underline-offset-2 hover:text-primary-800"
          >
            Usar este correo
          </button>
        </p>
      )}
    </div>
  )
}
