'use client'

/**
 * El año del pie. Las páginas públicas son estáticas: el año que trae el HTML es el del día en que se construyó, y el
 * navegador pone el de hoy (para que en enero no siga saliendo el año anterior hasta el siguiente despliegue).
 */

import { useSyncExternalStore } from 'react'

const sinSuscripcion = () => () => {}
const anioDeHoy = () => new Date().getFullYear()

export function AnioActual({ alConstruir }: { alConstruir: number }) {
  return <>{useSyncExternalStore(sinSuscripcion, anioDeHoy, () => alConstruir)}</>
}
