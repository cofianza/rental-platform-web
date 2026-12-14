/**
 * Prueba sin conexión del módulo de inventario (documento técnico v1.1, numeral 2.3). Página interna, sin enlace en
 * ningún menú: abre sin sesión para que funcione sin internet; subir las fotos pide una cuenta de administrador.
 */

import type { Metadata } from 'next'
import { PruebaSinConexion } from '@/components/inventario-prueba/PruebaSinConexion'

export const metadata: Metadata = {
  title: 'Prueba sin conexión del inventario | Cofianza',
}

export default function PruebaInventarioPage() {
  return <PruebaSinConexion />
}
