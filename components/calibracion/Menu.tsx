'use client'

/**
 * El menú de la calibración, agrupado por tema: una lista a la izquierda en
 * pantallas grandes y un selector en el celular.
 */

import { Fragment } from 'react'
import { IconChevronDown } from '@/components/icons'
import { cn } from '@/lib/utils'
import { GRUPOS, SECCIONES, type GrupoId, type SeccionId } from './parametros'

export type Vista = 'resumen' | SeccionId | 'indicadores' | 'historial'

interface Item {
  id: Vista
  titulo: string
}

/** Lo que hay en cada grupo; «Resumen» va suelto arriba. */
const DE_GRUPO: Record<GrupoId, Item[]> = {
  decision: [],
  cobros: [],
  plazos: [],
  modulos: [],
  control: [],
}
for (const s of SECCIONES) DE_GRUPO[s.grupo].push({ id: s.id, titulo: s.titulo })
DE_GRUPO.control.push({ id: 'indicadores', titulo: 'Indicadores' }, { id: 'historial', titulo: 'Historial de cambios' })

const VISTAS = new Set<string>(['resumen', ...Object.values(DE_GRUPO).flatMap((g) => g.map((i) => i.id))])

/** Los enlaces guardados con los nombres de sección anteriores siguen abriendo donde quedó ese tema. */
const ANTERIORES: Record<string, Vista> = {
  coarrendatarios: 'segundo',
  capacidad: 'deudas',
  precios: 'estudio',
  a5d_motor: 'aprobacion',
  a5d_score: 'puntaje',
  a5d_segundo: 'segundo',
  a5d_mora: 'moras',
  a5d_sustituciones: 'segundo',
  a5d_precio: 'fianza',
  a7: 'reglas',
}
/** La vista que nombra el # de la dirección; null si no nombra ninguna. */
export const vistaDe = (hash: string): Vista | null => (VISTAS.has(hash) ? (hash as Vista) : (ANTERIORES[hash] ?? null))

/** `conValores`: las secciones que hoy tienen algún valor; las demás no se listan (p. ej. «Otros»). */
export function Menu({ vista, conValores, onIr }: { vista: Vista; conValores: Set<SeccionId>; onIr: (v: Vista, alTitulo?: boolean) => void }) {
  const grupos = GRUPOS.map((g) => ({
    ...g,
    items: DE_GRUPO[g.id].filter((i) => i.id === 'indicadores' || i.id === 'historial' || conValores.has(i.id as SeccionId)),
  })).filter((g) => g.items.length > 0)

  const boton = (i: Item) => (
    <button
      type="button"
      onClick={() => onIr(i.id)}
      aria-current={vista === i.id ? 'page' : undefined}
      className={cn(
        'flex min-h-9 w-full items-center rounded-lg px-3 py-1.5 text-left text-sm',
        vista === i.id ? 'bg-primary-50 font-semibold text-primary-800' : 'text-gray-700 hover:bg-gray-100 hover:text-gray-900',
      )}
    >
      {i.titulo}
    </button>
  )

  return (
    <nav
      aria-label="Secciones de la calibración"
      className="min-w-0 lg:sticky lg:top-20 lg:max-h-[calc(100dvh-6rem)] lg:self-start lg:overflow-y-auto lg:overscroll-contain lg:pb-2"
    >
      <label className="block lg:hidden">
        <span className="mb-1 block text-sm font-medium text-gray-700">Sección</span>
        <span className="relative block">
          <select
            value={vista}
            // El foco se queda en el selector: con las flechas se recorren las secciones.
            onChange={(e) => onIr(e.target.value as Vista, false)}
            className="min-h-11 w-full appearance-none rounded-lg border border-gray-300 bg-white py-2 pl-3 pr-10 text-base font-semibold text-gray-900"
          >
            <option value="resumen">Resumen</option>
            {grupos.map((g) => (
              <optgroup key={g.id} label={g.titulo}>
                {g.items.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.titulo}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
          <IconChevronDown size={18} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-gray-500" />
        </span>
      </label>
      <div className="hidden lg:block">
        {boton({ id: 'resumen', titulo: 'Resumen' })}
        {grupos.map((g) => (
          <Fragment key={g.id}>
            <p id={`menu-${g.id}`} className="px-3 pb-1 pt-4 text-xs font-semibold text-gray-600">
              {g.titulo}
            </p>
            <ul aria-labelledby={`menu-${g.id}`}>
              {g.items.map((i) => (
                <li key={i.id}>{boton(i)}</li>
              ))}
            </ul>
          </Fragment>
        ))}
      </div>
    </nav>
  )
}
