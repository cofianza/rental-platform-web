'use client'

/**
 * Marca o desmarca un estudio como prueba (punto 5 del reporte de la Oficina Virtual). La API decide quién puede
 * (administrador u operador) y responde si cambió algo; aquí solo se envía y se informa el resultado.
 */

import { useCallback, useState } from 'react'
import { toast } from 'sonner'
import { expedienteService } from '@/services/expedienteService'
import { MARCA_CAMBIADA_ACTUALIZANDO, esMarcaCambiada, textosMarcaPrueba } from '@/lib/marcaPrueba'

export function useMarcaPrueba(expedienteId: string, alTerminar?: () => void) {
  const [guardando, setGuardando] = useState(false)

  /** true = quedó como se pidió (también si ya estaba así). */
  const cambiar = useCallback(
    async (esPrueba: boolean, motivo?: string): Promise<boolean> => {
      setGuardando(true)
      try {
        const r = await expedienteService.marcarPrueba(expedienteId, esPrueba, motivo)
        if (r.cambio) toast.success(textosMarcaPrueba(!esPrueba).exito)
        else toast.info(esPrueba ? 'El estudio ya estaba marcado como prueba.' : 'El estudio ya no tenía la marca de prueba.')
        alTerminar?.()
        return true
      } catch (err) {
        // Otra persona la cambió entre tanto (409): lo que se ve está viejo. Se vuelve a cargar el estudio para que el
        // botón y el aviso digan cómo quedó (antes el aviso pedía recargar la página a mano).
        if (esMarcaCambiada(err)) {
          toast.error(MARCA_CAMBIADA_ACTUALIZANDO)
          alTerminar?.()
          return false
        }
        toast.error(err instanceof Error ? err.message : 'No se pudo cambiar la marca del estudio. Intente de nuevo.')
        return false
      } finally {
        setGuardando(false)
      }
    },
    [expedienteId, alTerminar],
  )

  return { cambiar, guardando }
}
