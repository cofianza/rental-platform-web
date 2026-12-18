/**
 * Shell del propietario — sidebar (Gestión · Financiero) + barra superior,
 * según mockup htmls/14_COFIANZA_Oficina_Virtual_PROPIETARIOv2.html.
 * Reemplaza el shell de tabs (OficinaVirtualShell) solo para el propietario;
 * la inmobiliaria conserva su shell de tabs.
 */

'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import type { IconProps } from '@/components/icons'
import {
  IconHome,
  IconUsers,
  IconSearch,
  IconFileText,
  IconAlertTriangle,
  IconBank,
  IconBarChart3,
  IconLogOut,
  IconSettings,
  IconClipboardList,
  IconCalendar,
  IconClock
} from '@/components/icons'
import { useAuthStore } from '@/stores/auth.store'
import { useAuth } from '@/hooks/useAuth'
import { useInteresadosNuevos } from '@/hooks/useInteresadosNuevos'
import { CofianzaLogo } from '@/components/ui/CofianzaLogo'
import { NotificationBell } from './NotificationBell'
import { BloqueosPendientesBanner } from '@/components/expedientes/BloqueosPendientesBanner'
import { AvisosServicioBanner } from '@/components/avisos/AvisosServicioBanner'

interface NavItem {
  label: string
  href: string
  Icon: React.ComponentType<IconProps>
  exact?: boolean
}
interface NavGroup {
  group: string
  items: NavItem[]
}

// "Mis inmuebles" es el home del propietario (vista de tarjetas en /dashboard).
// El resto enlaza a páginas existentes (decisión: reusar lo que ya hay).
const NAV: NavGroup[] = [
  {
    group: 'Gestión',
    items: [
      { label: 'Mis inmuebles', href: '/dashboard', Icon: IconHome, exact: true },
      // Interesados de la vitrina (leads sin cuenta) sobre sus inmuebles.
      { label: 'Interesados', href: '/interesados', Icon: IconUsers },
      // Lista scopeada en el backend: el propietario solo ve expedientes de
      // SUS inmuebles. Orden del flujo: inmueble → expediente → estudio → contrato.
      { label: 'Estudios', href: '/expedientes', Icon: IconClipboardList },
      // Agenda de visitas (kanban). Antes solo se veía dentro de cada expediente.
      { label: 'Visitas', href: '/citas', Icon: IconCalendar },
      // Sin esto, los horarios se quedaban en el default L-V 9-17 sin donde cambiarlos.
      { label: 'Horarios de visita', href: '/disponibilidad', Icon: IconClock },
      // Igual que el botón de cada inmueble: abre el asistente. Antes llevaba a
      // /estudios, otra lista de lo mismo que «Estudios».
      { label: 'Evaluar candidato', href: '/expedientes/nuevo', Icon: IconSearch },
      { label: 'Contratos', href: '/contratos', Icon: IconFileText },
    ],
  },
  {
    group: 'Financiero',
    items: [
      { label: 'Reportar mora', href: '/moras', Icon: IconAlertTriangle },
      { label: 'Mis pagos', href: '/facturacion', Icon: IconBank },
      { label: 'Mi rentabilidad', href: '/reportes', Icon: IconBarChart3 },
    ],
  },
  {
    group: 'Cuenta',
    items: [
      // Acceso a Mi cuenta (correo/teléfono donde llegan las notificaciones),
      // Mis datos de propietario (datos para contratos y documentos legales) — antes el propietario no
      // tenía cómo llegar a /configuracion desde su panel.
      { label: 'Configuración', href: '/configuracion', Icon: IconSettings },
    ],
  },
]

const FLAT = NAV.flatMap((g) => g.items)

export function PropietarioShell({ children }: { children: React.ReactNode }) {
  const user = useAuthStore((s) => s.user)
  const { logout } = useAuth()
  const pathname = usePathname()
  const interesadosNuevos = useInteresadosNuevos(true)

  const nombre = user?.nombre_completo || user?.email || 'Usuario'
  const iniciales = nombre
    .split(' ')
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2)

  const coincide = (it: NavItem) =>
    it.exact ? pathname === it.href : pathname === it.href || pathname.startsWith(it.href + '/')
  // Gana el enlace más específico: en /expedientes/nuevo no se encienden
  // a la vez «Estudios» y «Evaluar candidato».
  const isActive = (it: NavItem) =>
    coincide(it) &&
    !NAV.some((g) => g.items.some((o) => o !== it && o.href.startsWith(it.href + '/') && coincide(o)))

  return (
    <div className="flex min-h-screen flex-col bg-ink-50/40">
      {/* Barra superior */}
      <header className="sticky top-0 z-30 border-b border-ink-200 bg-white">
        <div className="flex h-16 items-center justify-between gap-4 px-4 sm:px-6">
          <Link href="/dashboard" className="flex shrink-0 items-center gap-2">
            <CofianzaLogo size={32} withText textClassName="text-xl" />
          </Link>
          <div className="flex items-center gap-3">
            <NotificationBell />
            <div className="hidden flex-col text-right leading-tight sm:flex">
              <span className="max-w-[180px] truncate text-sm font-semibold text-ink-900">{nombre}</span>
              <span className="text-[11px] font-medium text-primary-700">Propietario</span>
            </div>
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary-100 text-sm font-bold text-primary-700">
              {iniciales || '?'}
            </div>
            <button
              type="button"
              onClick={logout}
              aria-label="Cerrar sesión"
              title="Cerrar sesión"
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-medium text-ink-500 transition-colors hover:bg-ink-50 hover:text-coral-700"
            >
              <IconLogOut size={16} />
            </button>
          </div>
        </div>
      </header>

      {/* Nav horizontal (móvil) */}
      <nav
        className="sticky top-16 z-20 flex gap-1 overflow-x-auto border-b border-ink-200 bg-white px-2 lg:hidden"
        aria-label="Navegación"
      >
        {FLAT.map((it) => {
          const Icon = it.Icon
          return (
            <Link
              key={it.href}
              href={it.href}
              aria-current={isActive(it) ? 'page' : undefined}
              className={`flex items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-2.5 text-xs font-semibold transition-colors ${
                isActive(it)
                  ? 'border-primary-600 text-primary-700'
                  : 'border-transparent text-ink-500 hover:text-ink-800'
              }`}
            >
              <Icon size={14} /> {it.label}
              {it.href === '/interesados' && interesadosNuevos > 0 && (
                <span className="ml-1 inline-flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-coral-500 px-1.5 text-[10px] font-bold text-ink-900">{interesadosNuevos}</span>
              )}
            </Link>
          )
        })}
      </nav>

      <div className="flex flex-1">
        {/* Sidebar (desktop) */}
        <aside className="sticky top-16 hidden h-[calc(100vh-4rem)] w-56 shrink-0 overflow-y-auto border-r border-ink-200 bg-white pt-4 pb-[calc(1rem+var(--alto-ver-panel,0px))] lg:block">
          {NAV.map((g) => (
            <div key={g.group} className="mb-2">
              <div className="mb-1.5 px-4 text-[10px] font-bold uppercase tracking-wider text-ink-500">
                {g.group}
              </div>
              {g.items.map((it) => {
                const Icon = it.Icon
                const active = isActive(it)
                return (
                  <Link
                    key={it.href}
                    href={it.href}
                    aria-current={active ? 'page' : undefined}
                    className={`flex items-center gap-2.5 border-l-[3px] px-4 py-2.5 text-sm transition-colors ${
                      active
                        ? 'border-primary-600 bg-primary-50 font-semibold text-primary-700'
                        : 'border-transparent font-medium text-ink-600 hover:bg-ink-50 hover:text-ink-900'
                    }`}
                  >
                    <Icon size={17} /> {it.label}
                    {it.href === '/interesados' && interesadosNuevos > 0 && (
                      <span className="ml-1 inline-flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-coral-500 px-1.5 text-[10px] font-bold text-ink-900">{interesadosNuevos}</span>
                    )}
                  </Link>
                )
              })}
            </div>
          ))}
        </aside>

        {/* Contenido */}
        <main id="contenido" tabIndex={-1} className="min-w-0 flex-1 px-4 py-6 sm:px-7 focus:outline-none">
          <div className="mx-auto max-w-[1200px]">
            <AvisosServicioBanner />
            <BloqueosPendientesBanner />
            {children}
          </div>
        </main>
      </div>
    </div>
  )
}
