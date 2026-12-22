'use client'

/**
 * ¿El solicitante quedó fuera del contrato? Pasa cuando el estudio se aprobó con el contrato a nombre de su segundo
 * firmante (revisión UX del 2-dic). Lo dice la API en la meta del listado de contratos del estudio
 * (`fuera_del_contrato`, solo al solicitante): aquí solo se lee.
 * undefined = no aplica o todavía se está leyendo; si la lectura falla, false (las tarjetas de siempre).
 */

import { useEffect, useState } from 'react'
import { contratoService } from '@/services/contratoService'

export function useFueraDelContrato(expedienteId: string, activo: boolean, version = 0): boolean | undefined {
  const [leido, setLeido] = useState<{ id: string; fuera: boolean } | null>(null)

  useEffect(() => {
    if (!activo) return
    let vivo = true
    contratoService.getContratosForExpediente(expedienteId, { limit: 20 }).then(
      ({ meta }) => { if (vivo) setLeido({ id: expedienteId, fuera: meta.fuera_del_contrato === true }) },
      () => { if (vivo) setLeido({ id: expedienteId, fuera: false }) },
    )
    return () => { vivo = false }
  }, [expedienteId, activo, version])

  if (!activo || leido?.id !== expedienteId) return undefined
  return leido.fuera
}
