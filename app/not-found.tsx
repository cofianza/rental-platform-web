/**
 * 404 de toda la app en español (antes caía en el de Next, en inglés y sin salida).
 * Con sesión (cookie marcador hp-session) la salida es el panel, no la landing: lo decide SalidaNoEncontrada en el
 * navegador. Aquí no se leen cookies: hacerlo en el servidor volvía dinámicas todas las rutas (lib/sesionMarcador.ts).
 */

import { SalidaNoEncontrada } from '@/components/public/SalidaNoEncontrada'

export default function PaginaNoEncontrada() {
  return (
    <main className="min-h-screen bg-gray-50 flex flex-col items-center justify-center px-4 text-center">
      <p className="text-sm font-semibold text-primary-600 mb-2">404</p>
      <h1 className="font-display text-2xl font-semibold text-gray-900 mb-2">No encontramos esta página</h1>
      <p className="text-gray-600 mb-6">El enlace puede estar mal escrito o la página ya no existe.</p>
      <div className="flex flex-wrap justify-center gap-3">
        <SalidaNoEncontrada />
      </div>
    </main>
  )
}
