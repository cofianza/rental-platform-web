'use client'

/** Piezas compartidas de la pantalla de inventarios (tareas, lista e indicador). */

import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

export const CLASE_CAMPO =
  'min-h-10 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-base text-gray-900 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/30 sm:text-sm'

export function Campo({ id, label, children, className }: { id: string; label: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn('min-w-0', className)}>
      <label htmlFor={id} className="mb-1 block text-xs font-medium text-gray-700">
        {label}
      </label>
      {children}
    </div>
  )
}

export function ErrorConReintento({ mensaje, onReintentar }: { mensaje: string; onReintentar: () => void }) {
  return (
    <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
      <p>{mensaje}</p>
      <button type="button" onClick={onReintentar} className="mt-1 min-h-10 font-medium underline underline-offset-2">
        Reintentar
      </button>
    </div>
  )
}

export function Vacio({ children }: { children: ReactNode }) {
  return <p className="rounded-lg border border-dashed border-gray-300 px-4 py-6 text-center text-sm text-gray-600">{children}</p>
}

/** «Página 2 de 5 · 87 tareas» con Anterior / Siguiente. Con una sola página, nada. */
export function Paginador({
  page,
  totalPages,
  total,
  nombre,
  onPage,
}: {
  page: number
  totalPages: number
  total: number
  nombre: [string, string]
  onPage: (p: number) => void
}) {
  if (totalPages <= 1) return null
  const boton =
    'inline-flex min-h-10 items-center rounded-lg border border-gray-300 bg-white px-3 text-sm font-medium text-gray-700 hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 disabled:opacity-40'
  return (
    <nav aria-label="Páginas" className="flex flex-wrap items-center justify-between gap-2 text-sm text-gray-600">
      <span>
        Página {page} de {totalPages} · {total.toLocaleString('es-CO')} {total === 1 ? nombre[0] : nombre[1]}
      </span>
      <span className="flex gap-2">
        <button type="button" className={boton} disabled={page <= 1} onClick={() => onPage(page - 1)}>
          Anterior
        </button>
        <button type="button" className={boton} disabled={page >= totalPages} onClick={() => onPage(page + 1)}>
          Siguiente
        </button>
      </span>
    </nav>
  )
}

/** «Calle 1 # 2-3, Bogotá». */
export const direccionInmueble = (i: { direccion: string | null; ciudad: string | null }) =>
  [i.direccion?.trim(), i.ciudad?.trim()].filter(Boolean).join(', ') || 'Inmueble sin dirección'

/** La pestaña Inventario del inmueble. */
export const rutaInventariosDelInmueble = (inmuebleId: string) => `/inmuebles/${inmuebleId}?tab=inventario`

/** 7.6: el PDF de la SALIDA espera sus firmas hasta 24 horas desde el cierre; después se genera con las que haya. */
const HORAS_ESPERA_FIRMAS_SALIDA = 24

/**
 * Una SALIDA cerrada cuyo PDF todavía espera las firmas: en la lista va como «Cerrado · esperando firmas» (no como
 * terminada). Pasadas las 24 horas sin PDF, se está generando: va como «Cerrado».
 */
export const salidaEsperandoFirmas = (
  i: { tipo: string; estado: string; pdf_listo?: boolean; cerrado_en: string | null },
  ahoraMs: number,
): boolean =>
  i.tipo === 'salida' &&
  i.estado === 'cerrado' &&
  i.pdf_listo === false &&
  !!i.cerrado_en &&
  ahoraMs < Date.parse(i.cerrado_en) + HORAS_ESPERA_FIRMAS_SALIDA * 3_600_000

export const NOMBRE_SALIDA_ESPERANDO_FIRMAS = 'Cerrado · esperando firmas'
/** Ya firmaron todos y falta guardar el documento firmado para generar el PDF (espera 'archivo' de la API). */
export const NOMBRE_SALIDA_PREPARANDO_PDF = 'Firmado · preparando el PDF'
