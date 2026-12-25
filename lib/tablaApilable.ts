import type { CSSProperties } from 'react'

/**
 * Títulos de las columnas para `.tabla-apilable` (app/globals.css): en el celular cada fila es una ficha y
 * cada dato lleva delante el título de su columna. Un título que no es texto (o va vacío) no pone nada.
 *
 *   <table className="tabla-apilable w-full" style={titulosApilables(['Fecha', 'Total', ''])}>
 */
export function titulosApilables(titulos: ReadonlyArray<unknown>): CSSProperties {
  return Object.fromEntries(
    titulos.map((t, i) => [`--c${i + 1}`, JSON.stringify(typeof t === 'string' ? t : '')]),
  ) as CSSProperties
}
