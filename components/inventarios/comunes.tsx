'use client'

/** Piezas compartidas de la pantalla de inventarios (tareas, lista e indicador). */

import Link from 'next/link'
import type { ReactNode } from 'react'
import { IconBuilding2, IconClipboardList } from '@/components/icons'
import { buttonClasses } from '@/components/ui/Button'
import { usePuedeEditar } from '@/hooks/usePuedeEditar'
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

/** La lista de inmuebles: cada inventario se toma desde la pestaña «Inventario» de su inmueble. */
export const RUTA_INMUEBLES = '/inmuebles'

/**
 * Tareas: cuándo salen solas (el barrido de la API, cada 15 min; la salida solo con la entrada en firme) y por dónde se
 * toma un inventario sin esperar una (la inmobiliaria sin nada todavía).
 */
export const GUIA_TAREAS =
  'Las tareas aparecen solas, unos minutos después de cada hecho: una de captación al registrar un inmueble para arrendar, una de entrada al firmarse un contrato y una de salida al acercarse el fin del período del contrato o al registrarse su terminación, si el inmueble ya tiene su inventario de entrada en firme. Para tomar un inventario sin esperar una tarea, abra el inmueble y entre a su pestaña «Inventario». Cada inventario descuenta uno de sus inventarios disponibles; si no tiene, ahí mismo puede comprarlos.'

/** Inventarios: por dónde se toma el primero. */
export const GUIA_INVENTARIOS =
  'Los inventarios se toman desde cada inmueble: ábralo y entre a su pestaña «Inventario». Ahí arma el inventario base y, con el celular, toma el inventario con sus fotos. Cada inventario descuenta uno de sus inventarios disponibles; si no tiene, ahí mismo puede comprarlos.'

/** Quien no puede tomarlos (miembro de solo lectura): no se le indica hacer lo que la pestaña no le deja. */
export const GUIA_SOLO_LECTURA =
  'Las tareas y los inventarios aparecen aquí a medida que se crean. Los inventarios los toma, con el celular, un miembro de su inmobiliaria que pueda editar, desde la pestaña «Inventario» de cada inmueble.'

/** Vacío de la inmobiliaria que todavía no tiene nada: dice qué hacer y lleva a sus inmuebles. */
export function VacioConGuia({ titulo, guia }: { titulo: string; guia: string }) {
  const puedeEditar = usePuedeEditar()
  return (
    <div className="rounded-lg border border-dashed border-gray-300 px-4 py-6 text-center">
      <IconClipboardList className="mx-auto h-8 w-8 text-gray-400" aria-hidden />
      <p className="mt-2 text-sm font-medium text-gray-900">{titulo}</p>
      <p className="mx-auto mt-1 max-w-prose text-left text-sm text-gray-600 sm:text-center">
        {puedeEditar ? guia : GUIA_SOLO_LECTURA}
      </p>
      <Link href={RUTA_INMUEBLES} className={buttonClasses('primary', 'sm', 'mt-4 min-h-10')}>
        <IconBuilding2 className="h-4 w-4" aria-hidden />
        Ir a sus inmuebles
      </Link>
    </div>
  )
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
    'inline-flex min-h-10 items-center rounded-lg border border-gray-300 bg-white px-3 text-sm font-semibold text-gray-700 hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 disabled:opacity-40'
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
