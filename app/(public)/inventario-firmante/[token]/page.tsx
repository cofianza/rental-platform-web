/**
 * Enlace de quien firma el inventario con el asesor (módulo de inventario v1.1, numeral 6.3). Llega por correo al
 * enviarlo a firmar; la API lo arma como `${FRONTEND_URL}/inventario-firmante/<token>`.
 */

'use client'

import { useParams } from 'next/navigation'
import { InventarioFirmante } from '@/components/inventario/InventarioFirmante'

export default function InventarioFirmantePage() {
  const token = useParams().token as string
  return <InventarioFirmante token={token} />
}
