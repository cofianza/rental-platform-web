import { cn } from '@/lib/utils'
import { ACTION_PREFIX_COLORS } from './constants'

/** Qué se hizo, con el color de su tema. `action`: el código, solo para el color. */
export function ActionBadge({ action, label }: { action: string; label: string }) {
  const color = ACTION_PREFIX_COLORS.find(([prefijo]) => action.startsWith(prefijo))?.[1] ?? 'bg-gray-100 text-gray-800'
  return <span className={cn('inline-block rounded-md px-2 py-0.5 text-xs font-medium', color)}>{label}</span>
}
