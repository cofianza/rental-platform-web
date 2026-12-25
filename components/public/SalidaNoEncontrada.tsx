'use client'

/**
 * Salidas del 404: con sesión abierta en este navegador, el panel; sin ella, la vitrina y el inicio.
 *
 * Es de cliente a propósito: la página 404 raíz no puede leer la cookie en el servidor (ver lib/sesionMarcador.ts).
 * En el HTML estático salen las salidas públicas; al cargar, quien tiene sesión ve «Volver al panel».
 */

import { useSyncExternalStore } from 'react'
import Link from 'next/link'
import { haySesionEnEsteNavegador } from '@/lib/sesionMarcador'

const sinSuscripcion = () => () => {}

export function SalidaNoEncontrada() {
  const conSesion = useSyncExternalStore(sinSuscripcion, haySesionEnEsteNavegador, () => false)

  if (conSesion) {
    return (
      <Link
        href="/dashboard"
        className="inline-flex items-center px-5 py-2.5 rounded-lg bg-primary-700 text-white font-semibold hover:bg-primary-800"
      >
        Volver al panel
      </Link>
    )
  }
  return (
    <>
      <Link
        href="/vitrina"
        className="inline-flex items-center px-5 py-2.5 rounded-lg bg-primary-700 text-white font-semibold hover:bg-primary-800"
      >
        Ver inmuebles
      </Link>
      <Link
        href="/"
        className="inline-flex items-center px-5 py-2.5 rounded-lg border border-gray-300 bg-white text-gray-700 font-medium hover:bg-gray-50"
      >
        Ir al inicio
      </Link>
    </>
  )
}
