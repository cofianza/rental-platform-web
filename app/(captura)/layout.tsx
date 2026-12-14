/**
 * Captura del inventario en el inmueble (módulo de inventario v1.1, numeral 5): pide sesión (proxy.ts), pero va sin
 * el panel. La página se guarda en el teléfono para abrir sin señal, y el panel depende de la conexión.
 */

import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Inventario | Cofianza',
  robots: { index: false, follow: false },
}

export default function CapturaLayout({ children }: { children: React.ReactNode }) {
  return <div className="min-h-dvh bg-gray-50">{children}</div>
}
