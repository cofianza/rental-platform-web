'use client'

import { createContext, useContext, useState, type ReactNode } from 'react'

/**
 * Sube cada vez que el detalle del estudio vuelve a cargar (tras una acción o
 * un aviso en segundo plano). Las tarjetas lo ponen en las dependencias de su
 * carga: se refrescan en sitio, sin desmontarse (antes se remontaba todo y las
 * tarjetas desaparecían un momento). Fuera del detalle vale 0 y no hace nada.
 */
export const ExpedienteRefrescoContext = createContext(0)

export const useRefrescoExpediente = () => useContext(ExpedienteRefrescoContext)

/**
 * Revisión de optimización 7-dic (E6): lo plegado («Pasos anteriores» del Resumen) no vuelve a pedir
 * sus datos por cada carga del estudio. Mientras `activo` es false, sus tarjetas ven la última versión
 * que vieron a la vista; al mostrarse reciben la actual y se refrescan UNA vez (solo si hubo cargas
 * mientras tanto). Siguen montadas: nada se vuelve a montar ni salta. Un cambio en sus props sí las
 * relee, y sus propios temporizadores (p. ej. el sondeo de un pago) no cambian.
 *
 * Solo para lo que no tiene acciones urgentes: una tarjeta con botones del paso actual tiene que estar al
 * día cuando se ve. Tampoco alrededor de una tarjeta cuyo estado lee la página (p. ej. `onSigueVivo` del
 * segundo firmante, o el contador de pendientes de Documentos): congelada, la página leería un dato viejo.
 */
export function RefrescoSoloVisible({ activo, children }: { activo: boolean; children: ReactNode }) {
  const version = useRefrescoExpediente()
  const [vista, setVista] = useState(version)
  // Estado derivado durante el render (patrón de React): a la vista, sigue a la versión actual.
  if (activo && vista !== version) setVista(version)
  return (
    <ExpedienteRefrescoContext.Provider value={activo ? version : vista}>{children}</ExpedienteRefrescoContext.Provider>
  )
}
