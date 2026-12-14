/**
 * Verificación pública del PDF definitivo de un inventario (módulo de inventario v1.1, numeral 8.2). El enlace va
 * impreso en el PDF; la API lo arma como `${FRONTEND_URL}/verificar-inventario/<código>`.
 */

'use client'

import { useParams } from 'next/navigation'
import { VerificacionInventario } from '@/components/inventario/VerificacionInventario'

export default function VerificarInventarioPage() {
  const codigo = useParams().codigo as string
  return <VerificacionInventario codigo={codigo} />
}
