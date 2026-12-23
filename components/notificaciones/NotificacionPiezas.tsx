/**
 * Piezas que comparten la campana (components/layout/NotificationBell.tsx) y el historial
 * (app/(dashboard)/notificaciones/page.tsx): el ícono del aviso, el botón de marcar como leído y las filas de carga.
 * Qué ícono y qué tono le toca a cada tipo lo decide lib/notificaciones.ts (un solo sitio; antes había una tabla
 * copiada en cada archivo).
 */

import type React from 'react'
import type { ComponentType } from 'react'
import {
  IconAlertTriangle,
  IconBell,
  IconBuilding2,
  IconCalendar,
  IconCheck,
  IconCheckCircle,
  IconClipboardList,
  IconClock,
  IconCreditCard,
  IconFileCheck,
  IconFileText,
  IconFolderOpen,
  IconHome,
  IconId,
  IconMail,
  IconPaperclip,
  IconPencil,
  IconPlug,
  IconReceipt,
  IconRefresh,
  IconShield,
  IconShieldCheck,
  IconTrendingUp,
  IconUserCheck,
  IconUserX,
  IconUsers,
  IconWallet,
  IconWhatsapp,
  IconX,
  type IconProps,
} from '@/components/icons'
import { Skeleton } from '@/components/ui/Skeleton'
import { presentacionDeTipo, type IconoNotificacion, type TonoNotificacion } from '@/lib/notificaciones'
import { cn } from '@/lib/utils'

const ICONOS: Record<IconoNotificacion, ComponentType<IconProps>> = {
  AlertTriangle: IconAlertTriangle,
  Bell: IconBell,
  Building2: IconBuilding2,
  Calendar: IconCalendar,
  CheckCircle: IconCheckCircle,
  ClipboardList: IconClipboardList,
  Clock: IconClock,
  CreditCard: IconCreditCard,
  FileCheck: IconFileCheck,
  FileText: IconFileText,
  FolderOpen: IconFolderOpen,
  Home: IconHome,
  Id: IconId,
  Mail: IconMail,
  Paperclip: IconPaperclip,
  Pencil: IconPencil,
  Plug: IconPlug,
  Receipt: IconReceipt,
  Refresh: IconRefresh,
  Shield: IconShield,
  ShieldCheck: IconShieldCheck,
  TrendingUp: IconTrendingUp,
  UserCheck: IconUserCheck,
  UserX: IconUserX,
  Users: IconUsers,
  Wallet: IconWallet,
  Whatsapp: IconWhatsapp,
  X: IconX,
}

const TONOS: Record<TonoNotificacion, string> = {
  exito: 'bg-emerald-50 text-emerald-700',
  aviso: 'bg-amber-50 text-amber-700',
  problema: 'bg-red-50 text-red-600',
  info: 'bg-sky-50 text-sky-700',
  neutro: 'bg-slate-100 text-slate-600',
  pago: 'bg-indigo-50 text-indigo-600',
  firma: 'bg-violet-50 text-violet-600',
  marca: 'bg-primary-50 text-primary-700',
}

/** El ícono del aviso sobre su tono. Decorativo: el título de la fila ya dice lo mismo. */
export function NotificacionIcono({ tipo, className }: { tipo: string; className?: string }) {
  const { icono, tono } = presentacionDeTipo(tipo)
  const Icono = ICONOS[icono]
  return (
    <span aria-hidden className={cn('grid h-9 w-9 shrink-0 place-items-center rounded-lg', TONOS[tono], className)}>
      <Icono size={18} />
    </span>
  )
}

const primerControl = (el: Element | null | undefined) => el?.querySelector<HTMLElement>('a, button')

/**
 * El punto de «sin leer», que también es el botón para marcarlo sin abrir el aviso: al pasar el puntero o enfocarlo
 * muestra el visto; en pantallas táctiles, donde no hay puntero, el visto se ve siempre. `etiqueta` es su nombre
 * completo («Marcar como leída: …»). Al marcar, el botón desaparece: el foco pasa a su fila o, si la fila también se
 * va (`filaSeVa`, en «Sin leer» de la campana), a la siguiente, para que el teclado no pierda el sitio.
 */
export function BotonMarcarLeida({ etiqueta, onClick, filaSeVa = false, className }: {
  etiqueta: string
  onClick: () => void
  filaSeVa?: boolean
  className?: string
}) {
  const marcar = (e: React.MouseEvent<HTMLButtonElement>) => {
    const fila = e.currentTarget.closest('li')
    const destino = filaSeVa
      ? (primerControl(fila?.nextElementSibling) ?? primerControl(fila?.previousElementSibling) ?? fila?.closest<HTMLElement>('[role=dialog]'))
      : primerControl(fila)
    destino?.focus({ preventScroll: true })
    onClick()
  }
  return (
    <button
      type="button"
      onClick={marcar}
      aria-label={etiqueta}
      title="Marcar como leída"
      className={cn(
        'group/leida grid h-10 w-10 shrink-0 place-items-center rounded-full text-primary-700 transition-colors',
        'hover:bg-white hover:shadow-sm hover:ring-1 hover:ring-gray-200',
        // En táctil el visto está siempre: sin el borde de botón parecería que el aviso ya se leyó.
        'pointer-coarse:bg-white pointer-coarse:ring-1 pointer-coarse:ring-gray-300',
        'focus-visible:bg-white focus-visible:-outline-offset-2!',
        className,
      )}
    >
      <span className="h-2 w-2 rounded-full bg-primary-600 group-hover/leida:hidden group-focus-visible/leida:hidden pointer-coarse:hidden" />
      <IconCheck size={16} className="hidden group-hover/leida:block group-focus-visible/leida:block pointer-coarse:block" />
    </button>
  )
}

/** Filas de carga con la forma de un aviso. */
export function NotificacionesCargando({ filas = 4, className }: { filas?: number; className?: string }) {
  return (
    <div role="status" aria-live="polite" className={cn('divide-y divide-gray-100', className)}>
      <span className="sr-only">Cargando notificaciones…</span>
      {Array.from({ length: filas }, (_, i) => (
        <div key={i} className="flex gap-3 px-4 py-3.5">
          <Skeleton className="h-9 w-9 shrink-0 rounded-lg" />
          <div className="flex-1 space-y-2 py-0.5">
            <Skeleton className={cn('h-3.5', i % 2 ? 'w-1/2' : 'w-2/3')} />
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-3 w-16" />
          </div>
        </div>
      ))}
    </div>
  )
}
