/**
 * DashboardShell - Wrapper que muestra un loader hasta que auth esté inicializado.
 * Evita el flash de sidebar/header con datos vacíos en cada refresh.
 */

'use client'

import { useEffect } from 'react'
import { usePathname } from 'next/navigation'
import { useAuthStore } from '@/stores/auth.store'
import { useNotificationsRealtime } from '@/hooks/useNotificationsRealtime'
import { CofianzaLogo } from '@/components/ui/CofianzaLogo'
import { Sidebar } from './Sidebar'
import { Header } from './Header'
import { DashboardLayoutWrapper } from './DashboardLayoutWrapper'
import { OficinaVirtualShell } from './OficinaVirtualShell'
import { PropietarioShell } from './PropietarioShell'
import { BloqueosPendientesBanner } from '@/components/expedientes/BloqueosPendientesBanner'
import { DatosEmpresaPendientesBanner, muestraAvisoDatosEmpresa } from '@/components/layout/DatosEmpresaPendientesBanner'
import { AvisosServicioBanner } from '@/components/avisos/AvisosServicioBanner'
import { VerPanelBanner } from '@/components/layout/VerPanelBanner'

interface Props {
  children: React.ReactNode
}

export function DashboardShell({ children }: Props) {
  const isInitialized = useAuthStore((state) => state.isInitialized)
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated)
  const rol = useAuthStore((state) => state.user?.rol)
  const pathname = usePathname()

  // Sin sesión válida (cookie vencida, otro dominio o una ruta que el proxy no
  // protege, como /contratos): al login, volviendo aquí. Antes el loader de
  // abajo quedaba girando para siempre.
  // Con navegación completa y no con router.replace: si /login se precargó
  // cuando aún había cookie (el proxy respondió «vaya a /dashboard»), el router
  // reutilizaba ese desvío guardado, volvía aquí y el loader no terminaba nunca
  // (pasaba tras cambiar la contraseña, que cierra todas las sesiones).
  useEffect(() => {
    if (isInitialized && !isAuthenticated) {
      // Con la consulta y el ancla: la pestaña o el filtro que tenía abiertos (?tab=…).
      const { search, hash } = window.location
      window.location.replace(`/login?redirect=${encodeURIComponent(pathname + search + hash)}`)
    }
  }, [isInitialized, isAuthenticated, pathname])

  // Otra pestaña cerró la sesión (o cambió la contraseña) y borró el refresh
  // token, que comparten todas ('hp-rt', la clave de authService). Sin él esta
  // pestaña ya no puede renovar el acceso: antes se quedaba con el panel abierto
  // y cada sección en «Token inválido o expirado», sin ir nunca al ingreso. Se
  // cierra aquí también y el efecto de arriba lleva al login.
  useEffect(() => {
    const alCambiar = (e: StorageEvent) => {
      if (e.key === 'hp-rt' && e.newValue === null) useAuthStore.getState().logout()
    }
    window.addEventListener('storage', alCambiar)
    return () => window.removeEventListener('storage', alCambiar)
  }, [])

  // Suscripcion Realtime + fetch inicial de notificaciones. Se monta una sola
  // vez al entrar al dashboard y limpia al hacer logout (cuando isAuthenticated
  // cambia a false) o al desmontar.
  useNotificationsRealtime()

  // Loader hasta inicializar; y también mientras se cierra sesión (el store ya
  // se limpió pero el redirect a /login todavía no completa). Así evitamos el
  // flash del layout admin (rol queda undefined → caería al Sidebar) y los
  // errores de "Token de acceso requerido" de los fetch de los hijos.
  if (!isInitialized || !isAuthenticated) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <CofianzaLogo size={48} />
          <div className="w-8 h-8 border-4 border-primary-200 border-t-primary-600 rounded-full animate-spin" />
        </div>
      </div>
    )
  }

  // Primera parada de Tab en los tres shells: sin esto el teclado recorría
  // todo el menú (14 a 25 paradas) en cada página. Cada <main> es #contenido.
  const saltar = (
    <a
      href="#contenido"
      className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[60] focus:rounded-lg focus:bg-white focus:px-3 focus:py-2 focus:text-sm focus:font-semibold focus:text-primary-700 focus:shadow-lg"
    >
      Saltar al contenido
    </a>
  )

  // Propietario — layout con sidebar (Gestión · Financiero), mockup 14.
  if (rol === 'propietario') {
    return <>{saltar}<PropietarioShell>{children}</PropietarioShell><VerPanelBanner /></>
  }

  // Inmobiliaria — conserva el shell "Oficina Virtual" con tab bar superior.
  if (rol === 'inmobiliaria') {
    return <>{saltar}<OficinaVirtualShell rol={rol}>{children}</OficinaVirtualShell><VerPanelBanner /></>
  }

  // Layout clásico para admin/operador/gerencia/solicitante.
  return (
    <>
      {saltar}
      <Sidebar />
      <DashboardLayoutWrapper>
        <Header />
        <main id="contenido" tabIndex={-1} className="p-4 lg:p-6 overflow-x-clip focus:outline-none">
          {/* Fallas de WhatsApp, pagos, firma…: las publica el administrador en Configuración. */}
          <AvisosServicioBanner />
          {/* BLQ §2.1: Cofianza también envía enlaces y corrige documentos. */}
          {/* Dentro de un estudio distrae del caso: ya lo dicen el menú y el aviso de la sesión. */}
          {rol === 'administrador' && muestraAvisoDatosEmpresa(pathname) && <DatosEmpresaPendientesBanner />}
          {(rol === 'administrador' || rol === 'operador_analista') && <BloqueosPendientesBanner />}
          {children}
        </main>
        <VerPanelBanner />
      </DashboardLayoutWrapper>
    </>
  )
}
