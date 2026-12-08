/**
 * /vitrina — Catalogo publico de inmuebles disponibles.
 *
 * PropertyGrid (buscador + filtros + grid + paginacion sincronizada a la URL)
 * es el contenido principal. Su consola de busqueda sube sobre el borde
 * inferior del encabezado: por eso el encabezado lleva mas relleno abajo y el
 * contenido no lleva relleno arriba.
 */

import { Suspense } from 'react'
import type { Metadata } from 'next'
import { PropertyGrid, PropertyGridSkeleton } from '@/components/vitrina/PropertyGrid'
import { PublicNavbar } from '@/components/vitrina/PublicNavbar'
import { PublicFooter } from '@/components/vitrina/PublicFooter'
import { leerVitrinaInicial } from '@/lib/vitrinaInicial'

export const metadata: Metadata = {
  title: 'Vitrina de inmuebles — Cofianza',
  description:
    'Explore apartamentos, casas y oficinas disponibles para arrendar con respaldo de Cofianza — sin codeudor, 100% digital.',
}

export default async function VitrinaPage() {
  // La primera página y los filtros llegan con la página (recordados 20 s), no después del JavaScript.
  const inicial = await leerVitrinaInicial()
  return (
    // font-display: la misma letra (Outfit) de la portada, de donde llega el visitante.
    <div className="min-h-screen bg-white flex flex-col font-display">
      <PublicNavbar />

      {/* Hero compacto */}
      <section className="bg-gradient-to-br from-gray-950 via-gray-900 to-primary-950 text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 pb-24 md:pt-16 md:pb-28">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/10 text-xs font-medium text-white/70 mb-4">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              Inmuebles disponibles en toda Colombia
            </span>
            <h1 className="text-4xl md:text-5xl font-black tracking-tight mb-3">
              Encuentre su próximo hogar.
            </h1>
            <p className="text-lg text-white/60 leading-relaxed">
              Apartamentos, casas y oficinas con respaldo de Cofianza. Cuando encuentre
              uno que le guste, agende la visita y nosotros firmamos como su fiador — sin
              codeudor, sin filas, sin papeleo.
            </p>
          </div>
        </div>
      </section>

      {/* Grid de propiedades */}
      <main className="flex-1">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-10 md:pb-14">
          <Suspense
            fallback={
              // El lugar de la consola (sube sobre el encabezado) y debajo las tarjetas: nada salta al cargar.
              <div className="space-y-6">
                <div className="relative z-10 -mt-12 h-[7.5rem] rounded-2xl border border-gray-200 bg-white shadow-[0_18px_40px_-20px_rgba(2,44,34,0.35)] md:-mt-14 lg:h-[7.75rem]" aria-hidden />
                <div className="h-10" aria-hidden />
                {/* Las mismas tarjetas que pinta PropertyGrid en su primera carga. */}
                <div role="status" aria-live="polite">
                  <span className="sr-only">Cargando inmuebles…</span>
                  <PropertyGridSkeleton />
                </div>
              </div>
            }
          >
            <PropertyGrid inicial={inicial} />
          </Suspense>
        </div>
      </main>

      <PublicFooter />
    </div>
  )
}
