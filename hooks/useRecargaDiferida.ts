'use client'

/**
 * Releer una página un momento después de un cambio que la API termina aparte (cierra el contrato, mueve el estudio
 * tras la consulta). Si la persona está escribiendo o tiene un diálogo abierto, la recarga espera: al llegar, la página
 * puede cambiar de pantalla y se perdería lo escrito.
 */

import { useCallback, useEffect, useRef } from 'react'

const MS_REINTENTO = 5_000
const MS_ESCRIBIO_HACE_POCO = 60_000

export function useRecargaDiferida(recargar: () => unknown): (esperas: readonly number[]) => void {
  const pendientes = useRef(new Set<ReturnType<typeof setTimeout>>())
  const ultimaEscritura = useRef(0)

  const cancelar = useCallback(() => {
    pendientes.current.forEach(clearTimeout)
    pendientes.current.clear()
  }, [])

  useEffect(() => {
    const anotar = () => {
      ultimaEscritura.current = Date.now()
    }
    document.addEventListener('input', anotar, true)
    return () => {
      document.removeEventListener('input', anotar, true)
      cancelar()
    }
  }, [cancelar])

  /** Una recarga por cada espera (ms). Un aviso nuevo reemplaza a los anteriores: no se apilan. */
  return useCallback(
    (esperas) => {
      const ocupada = () =>
        Date.now() - ultimaEscritura.current < MS_ESCRIBIO_HACE_POCO ||
        !!document.activeElement?.matches('input, textarea, select') ||
        !!document.querySelector('[aria-modal="true"]')
      const programar = (ms: number) => {
        const t = setTimeout(() => {
          pendientes.current.delete(t)
          if (ocupada()) programar(MS_REINTENTO)
          else void recargar()
        }, ms)
        pendientes.current.add(t)
      }
      cancelar()
      esperas.forEach(programar)
    },
    [cancelar, recargar],
  )
}
