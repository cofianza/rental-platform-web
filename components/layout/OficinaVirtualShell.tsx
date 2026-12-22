/**
 * Shell de layout de la inmobiliaria (el propietario tiene PropietarioShell) — reemplaza Sidebar+Header
 * por una barra superior con logo, notificaciones y avatar, seguida de la barra de secciones de la
 * Oficina Virtual (OficinaVirtualNav).
 *
 * (Gerencia 12-may-2026, mockups 13_*propietario.html y 13_*_v2.html.)
 *
 * El bloque de usuario (arriba a la derecha) muestra el nombre de la
 * inmobiliaria (razón social) + su logo si lo subió, y es un menú desplegable
 * con accesos a Analítica / Configuración / Datos de mi inmobiliaria / Mi cuenta / Cerrar sesión.
 * El logo y la razón social se leen del perfil arrendador (que ya resuelve al
 * perfil canónico de la organización), no del usuario logueado.
 *
 * Reporte de la Oficina Virtual (25-nov): Analítica y Configuración salieron de la barra y van en este menú
 * (punto 9); la franja «Su Oficina Virtual» ya no va aquí, sobre todas las secciones, sino solo en Inicio (punto 12).
 */

'use client'

import { esStorageSupabase } from '@/lib/imagenes'
import Image from 'next/image'
import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useAuthStore } from '@/stores/auth.store'
import { CofianzaLogo } from '@/components/ui/CofianzaLogo'
import { IconLogOut, IconChevronDown, IconSettings, IconBuilding2, IconUser, IconBarChart3 } from '@/components/icons'
import { useAuth } from '@/hooks/useAuth'
import { perfilArrendadorService } from '@/services/perfilArrendadorService'
import { NotificationBell } from './NotificationBell'
import { OficinaVirtualNav } from './OficinaVirtualNav'
import { BloqueosPendientesBanner } from '@/components/expedientes/BloqueosPendientesBanner'
import { PerfilPersonalIncompletoBanner } from '@/components/expedientes/PerfilPersonalIncompletoBanner'
import { AvisosServicioBanner } from '@/components/avisos/AvisosServicioBanner'
import { RUTA_DATOS_INMOBILIARIA } from '@/lib/datosArrendador'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { inventariosConPendientes } from '@/lib/inventario/almacen'
import { esDeLaCuenta } from '@/lib/inventario/cuenta'

const SUBTITULO_MIEMBRO = {
  owner: 'Titular',
  miembro: 'Miembro del equipo',
  solo_lectura: 'Solo lectura (consulta)',
} as const

interface Props {
  rol: 'propietario' | 'inmobiliaria'
  children: React.ReactNode
}

export function OficinaVirtualShell({ rol, children }: Props) {
  const user = useAuthStore((s) => s.user)
  const { logout } = useAuth()
  const pathname = usePathname()
  const enRuta = (href: string) => pathname === href || pathname.startsWith(`${href}/`)

  // Logo + razón social de la organización (perfil arrendador canónico).
  // Fail-silent: si no hay datos (perfil sin completar), caemos al nombre del
  // usuario + iniciales.
  const [logoUrl, setLogoUrl] = useState<string | null>(null)
  const [razonSocial, setRazonSocial] = useState<string | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  // Inventarios con fotos o cambios de esta cuenta sin enviar en este celular: se avisa antes de cerrar sesión.
  const [avisoSinEnviar, setAvisoSinEnviar] = useState(false)

  const cerrarSesion = async () => {
    setMenuOpen(false)
    if (rol === 'inmobiliaria' && user?.id) {
      // Con tope: si el almacenamiento del celular no responde, se cierra igual (lo pendiente no se borra al salir).
      const lista = await Promise.race([
        inventariosConPendientes().catch(() => []),
        new Promise<Awaited<ReturnType<typeof inventariosConPendientes>>>((r) => setTimeout(() => r([]), 2_000)),
      ])
      if (lista.some((i) => esDeLaCuenta(i.usuario_id, user.id))) {
        setAvisoSinEnviar(true)
        return
      }
    }
    logout()
  }

  useEffect(() => {
    let cancelado = false
    perfilArrendadorService
      .getMe()
      .then((p) => {
        if (cancelado) return
        setLogoUrl(p.logo_url)
        setRazonSocial(p.razon_social)
      })
      .catch(() => {})
    return () => {
      cancelado = true
    }
  }, [])

  // Cerrar el menú al hacer click fuera o con Escape.
  useEffect(() => {
    if (!menuOpen) return
    const onClickFuera = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false)
    }
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false)
    }
    document.addEventListener('mousedown', onClickFuera)
    document.addEventListener('keydown', onEsc)
    return () => {
      document.removeEventListener('mousedown', onClickFuera)
      document.removeEventListener('keydown', onEsc)
    }
  }, [menuOpen])

  const nombreUsuario = user?.nombre_completo || user?.email || 'Usuario'
  // Para inmobiliaria preferimos la razón social (el nombre de la empresa).
  const displayName = (razonSocial && razonSocial.trim()) || nombreUsuario
  const iniciales = displayName
    .split(' ')
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2)
  const subtitulo =
    rol === 'inmobiliaria'
      ? (user?.rol_miembro && SUBTITULO_MIEMBRO[user.rol_miembro]) || 'Inmobiliaria'
      : 'Cuenta propietario'

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top brand bar */}
      <header className="sticky top-0 z-30 bg-white border-b border-gray-200 shadow-sm">
        <div className="max-w-7xl mx-auto h-16 px-4 sm:px-6 flex items-center justify-between gap-4">
          <Link href="/dashboard" className="flex items-center gap-2 shrink-0">
            <CofianzaLogo size={32} withText textClassName="text-xl" />
          </Link>

          <div className="flex items-center gap-3">
            <NotificationBell />

            {/* Menú de cuenta/organización: nombre + logo, clickable */}
            <div className="relative" ref={menuRef}>
              <button
                type="button"
                onClick={() => setMenuOpen((o) => !o)}
                className="flex items-center gap-2.5 rounded-full sm:rounded-xl p-0.5 sm:pl-3 sm:pr-1.5 sm:py-1 hover:bg-gray-50 transition-colors"
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                aria-label="Menú de la cuenta"
              >
                <span className="hidden sm:flex flex-col text-right leading-tight">
                  <span className="text-sm font-semibold text-gray-900 truncate max-w-45">
                    {displayName}
                  </span>
                  <span className="text-[11px] text-gray-500">{subtitulo}</span>
                </span>
                {logoUrl ? (
                  <Image
                    src={logoUrl}
                    alt={displayName}
                    width={36}
                    height={36}
                    unoptimized={!esStorageSupabase(logoUrl)}
                    className="w-9 h-9 rounded-full object-cover border border-gray-200 bg-white"
                  />
                ) : (
                  <span className="w-9 h-9 rounded-full bg-primary-100 flex items-center justify-center text-primary-700 font-bold text-sm">
                    {iniciales || '?'}
                  </span>
                )}
                <IconChevronDown
                  size={16}
                  className={`hidden sm:block text-gray-500 transition-transform ${menuOpen ? 'rotate-180' : ''}`}
                />
              </button>

              {menuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-60 bg-white rounded-xl shadow-lg border border-gray-200 py-1.5 z-40"
                >
                  {/* Encabezado del menú: nombre + subtítulo (útil en móvil donde se oculta al lado del avatar) */}
                  <div className="px-3 py-2 border-b border-gray-100 mb-1">
                    <p className="text-sm font-semibold text-gray-900 truncate">{displayName}</p>
                    <p className="text-[11px] text-gray-500">{subtitulo}</p>
                  </div>

                  {/* Analítica y Configuración salieron de la barra de secciones (reporte del 25-nov, punto 9). */}
                  <MenuLink
                    href="/reportes"
                    actual={enRuta('/reportes')}
                    onClick={() => setMenuOpen(false)}
                    icon={<IconBarChart3 size={16} />}
                  >
                    Analítica
                  </MenuLink>
                  <MenuLink
                    href="/configuracion"
                    actual={pathname === '/configuracion'}
                    onClick={() => setMenuOpen(false)}
                    icon={<IconSettings size={16} />}
                  >
                    Configuración
                  </MenuLink>
                  {rol === 'inmobiliaria' && (
                    <MenuLink
                      href={RUTA_DATOS_INMOBILIARIA}
                      actual={enRuta(RUTA_DATOS_INMOBILIARIA)}
                      onClick={() => setMenuOpen(false)}
                      icon={<IconBuilding2 size={16} />}
                    >
                      Datos de mi inmobiliaria
                    </MenuLink>
                  )}
                  <MenuLink
                    href="/configuracion/cuenta"
                    actual={enRuta('/configuracion/cuenta')}
                    onClick={() => setMenuOpen(false)}
                    icon={<IconUser size={16} />}
                  >
                    Mi cuenta
                  </MenuLink>

                  <div className="my-1 border-t border-gray-100" />

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => void cerrarSesion()}
                    className="w-full min-h-10 flex items-center gap-2.5 px-3 py-2 text-sm text-gray-700 hover:bg-coral-50 hover:text-coral-700 transition-colors"
                  >
                    <IconLogOut size={16} />
                    Cerrar sesión
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Barra de secciones. La franja «Su Oficina Virtual» va solo en Inicio (punto 12). */}
      <OficinaVirtualNav />

      <main id="contenido" tabIndex={-1} className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 focus:outline-none">
        <AvisosServicioBanner />
        <PerfilPersonalIncompletoBanner user={user} />
        <BloqueosPendientesBanner />
        {children}
      </main>

      <ConfirmDialog
        isOpen={avisoSinEnviar}
        onClose={() => setAvisoSinEnviar(false)}
        onConfirm={() => logout()}
        title="Hay inventarios sin enviar"
        message="En este celular hay fotos o cambios de inventarios que todavía no llegan a Cofianza. Se quedan guardados aquí y se envían cuando vuelva a entrar con esta cuenta y abra cada inventario con señal; con otra cuenta no se envían. Si puede, ábralos con señal antes de cerrar sesión."
        confirmLabel="Cerrar sesión igual"
        cancelLabel="Volver"
        focoEnCancelar
      />
    </div>
  )
}

function MenuLink({
  href,
  actual = false,
  onClick,
  icon,
  children,
}: {
  href: string
  /** La pantalla abierta es esta (Analítica, Configuración…: ya no tienen pestaña en la barra). */
  actual?: boolean
  onClick: () => void
  icon: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <Link
      href={href}
      role="menuitem"
      aria-current={actual ? 'page' : undefined}
      onClick={onClick}
      className={`flex min-h-10 items-center gap-2.5 px-3 py-2 text-sm transition-colors hover:bg-gray-50 hover:text-primary-700 ${actual ? 'font-semibold text-primary-700' : 'text-gray-700'}`}
    >
      <span className="text-gray-500">{icon}</span>
      {children}
    </Link>
  )
}
