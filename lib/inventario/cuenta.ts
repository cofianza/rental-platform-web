/**
 * De qué cuenta es lo que la captura del inventario guarda en este navegador. Sin señal no se le puede preguntar a
 * Cofianza quién tiene la sesión abierta: la copia guardada se muestra solo a la última cuenta que entró aquí. Se anota
 * al entrar y al abrir la aplicación con sesión, y se borra al cerrar sesión.
 */

import { borrarCopiasSinPendientes } from './almacen'
import { olvidarPaginasGuardadas } from './sinConexion'

const CLAVE = 'cofianza-inventario-cuenta'
const ESPERA_LIMPIEZA_MS = 2000

export function anotarCuenta(usuarioId: string): void {
  try {
    localStorage.setItem(CLAVE, usuarioId)
  } catch {
    // Almacenamiento bloqueado: sin señal no se mostrará la copia guardada.
  }
}

export function cuentaAnotada(): string | null {
  try {
    return localStorage.getItem(CLAVE)
  } catch {
    return null
  }
}

/** La copia guardada es de `cuenta` (sin cuenta conocida no es de nadie). */
export const esDeLaCuenta = (usuarioId: string | null | undefined, cuenta: string | null | undefined): boolean =>
  Boolean(usuarioId) && usuarioId === cuenta

/**
 * Al cerrar sesión: nadie queda anotado, se borran las copias de los inventarios que no tienen nada por enviar y la
 * página guardada para abrir sin señal. Lo que falta por enviar se queda en el teléfono hasta que esa misma cuenta
 * vuelva a entrar; a otra no se le muestra ni se le envía. No tarda más de 2 s: cerrar sesión no espera más.
 */
export async function limpiarInventariosAlSalir(): Promise<void> {
  try {
    localStorage.removeItem(CLAVE)
  } catch {
    // Almacenamiento bloqueado: no había nada anotado.
  }
  const limpieza = Promise.allSettled([borrarCopiasSinPendientes(), olvidarPaginasGuardadas()])
  await Promise.race([limpieza, new Promise((r) => setTimeout(r, ESPERA_LIMPIEZA_MS))])
}
