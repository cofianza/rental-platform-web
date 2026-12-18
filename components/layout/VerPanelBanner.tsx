'use client'

/**
 * Barra del modo «ver el panel» (lib/verPanel.ts): fija abajo en los tres
 * shells, para que el administrador nunca olvide que mira la cuenta de otro y
 * pueda volver con un clic. Abajo y no arriba: los shells y varias páginas
 * calculan sus elementos pegajosos desde el borde superior (top-16).
 *
 * Publica su alto en `--alto-ver-panel` (en <html>): el espacio que deja al
 * final del contenido lo usa, y las barras fijas o pegajosas de abajo de las
 * pantallas (cambios sin guardar, botones del formulario del inmueble, la
 * columna del propietario) se suben con `bottom-[var(--alto-ver-panel,0px)]`.
 * Una barra nueva fija abajo debe hacer lo mismo.
 */

import { useEffect, useRef } from 'react'
import { leerPanelGuardado, panelActivo, useVerPanel } from '@/lib/verPanel'
import { verPanelService } from '@/services/verPanelService'
import { IconArrowLeft, IconEye } from '@/components/icons'

export function VerPanelBanner() {
  const panel = useVerPanel((s) => s.panel)
  const barraRef = useRef<HTMLDivElement>(null)

  // Atrás/Adelante con la página guardada por el navegador (bfcache): si lo
  // guardado en la pestaña ya no coincide con la vista en memoria (se entró o
  // se salió del panel después), se recarga para que la página sea la correcta.
  useEffect(() => {
    const alMostrar = (e: PageTransitionEvent) => {
      if (e.persisted && (leerPanelGuardado()?.perfilId ?? null) !== (panelActivo()?.perfilId ?? null)) {
        window.location.reload()
      }
    }
    window.addEventListener('pageshow', alMostrar)
    return () => window.removeEventListener('pageshow', alMostrar)
  }, [])

  useEffect(() => {
    const raiz = document.documentElement
    const barra = barraRef.current
    if (!panel || !barra) {
      raiz.style.removeProperty('--alto-ver-panel')
      return
    }
    const medir = () => raiz.style.setProperty('--alto-ver-panel', `${Math.ceil(barra.getBoundingClientRect().height)}px`)
    medir()
    const observador = new ResizeObserver(medir)
    observador.observe(barra)
    return () => {
      observador.disconnect()
      raiz.style.removeProperty('--alto-ver-panel')
    }
  }, [panel])

  if (!panel) return null
  const deLaCuenta = panel.rol === 'inmobiliaria' ? 'de la inmobiliaria' : 'del propietario'

  return (
    <>
      <div aria-hidden="true" className="h-[var(--alto-ver-panel,6rem)]" />
      <div
        ref={barraRef}
        role="region"
        aria-label={`Panel de ${panel.nombre}, solo lectura`}
        className="fixed inset-x-0 bottom-0 z-[45] border-t-2 border-amber-300 bg-amber-50/95 shadow-[0_-4px_16px_rgba(0,0,0,0.08)] backdrop-blur"
      >
        <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-2.5 sm:px-6">
          <IconEye className="h-5 w-5 shrink-0 text-amber-700" aria-hidden="true" />
          <p className="min-w-0 flex-1 text-sm text-amber-900">
            {/* En el celular, corto: el nombre en una línea. */}
            <span className="flex min-w-0 items-baseline gap-1 sm:hidden">
              <span className="shrink-0">Panel de</span>
              <strong className="truncate font-semibold" title={panel.nombre}>
                «{panel.nombre}»
              </strong>
            </span>
            <span className="block sm:hidden text-xs text-amber-800">Solo lectura</span>
            <span className="hidden sm:inline">
              Está viendo el panel {deLaCuenta} <strong className="font-semibold break-words">«{panel.nombre}»</strong>.{' '}
              <strong className="font-semibold">Solo lectura:</strong> no se guarda ningún cambio.
            </span>
          </p>
          <button
            type="button"
            onClick={() => verPanelService.salir()}
            className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-lg border border-amber-400 bg-white px-3 text-sm font-medium text-amber-900 hover:bg-amber-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 sm:px-4"
          >
            <IconArrowLeft className="h-4 w-4" aria-hidden="true" />
            Salir del panel
          </button>
        </div>
      </div>
    </>
  )
}
