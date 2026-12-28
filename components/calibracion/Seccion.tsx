'use client'

/**
 * Una sección de la calibración: primero el dibujo que explica el tema (si lo
 * tiene) y después sus valores por subtema. Los que no cambian nada con las
 * reglas encendidas hoy van plegados al final; siguen editables para dejarlos
 * listos.
 */

import type { ReactNode } from 'react'
import type { IParametroCalibracion, ITablasPuntaje } from '@/services/calibracionService'
import { IconChevronDown } from '@/components/icons'
import { BandasMora, QuienEsTitular, TablaAnclajes } from './Adenda5'
import { ComoSeCalcula, ComoSeCalculaA5D } from './ComoSeCalcula'
import { EscalaCentral, EscalaDecision, EscalaPersona } from './EscalaDecision'
import { ListaParametros } from './ParametroFila'
import { NotaPrima } from './Resumen'
import { a5dEncendida, anclajes, esClaveAncla, metaDe, rigeHoy, seccionDe, SECCIONES, subtemaDe, type SeccionId, type Valores } from './parametros'

export function Encabezado({ titulo, ayuda }: { titulo: string; ayuda: string }) {
  return (
    <div className="mb-5">
      <h2 tabIndex={-1} className="text-xl font-bold text-gray-900 text-balance focus:outline-none">
        {titulo}
      </h2>
      <p className="mt-1 max-w-prose text-sm text-gray-600">{ayuda}</p>
    </div>
  )
}

interface Props {
  id: SeccionId
  params: IParametroCalibracion[]
  valores: Valores
  tablas: ITablasPuntaje | null
  onAbrir: (clave: string) => void
  onReintentarTablas: () => Promise<void>
}

export function Seccion({ id, params, valores, tablas, onAbrir, onReintentarTablas }: Props) {
  const s = SECCIONES.find((x) => x.id === id)!
  const a5d = a5dEncendida(valores)
  const propios = params.filter((p) => seccionDe(p.clave) === id)
  const vigentes = propios.filter((p) => rigeHoy(metaDe(p.clave), valores))
  const inactivos = propios.filter((p) => !rigeHoy(metaDe(p.clave), valores))
  const subtemas = [...new Set(vigentes.map((p) => subtemaDe(p.clave)))]
  // La tabla del puntaje de la central se dibuja entera; sin sus 14 valores (un API anterior), va como lista.
  const enTabla = (clave: string) => esClaveAncla(clave) && anclajes(valores) !== null
  const panel = 'rounded-xl border border-gray-200 bg-white px-4 py-4 sm:px-5'

  let dibujo: ReactNode = null
  if (id === 'aprobacion')
    dibujo = (
      <div className={panel}>
        {a5d ? (
          <div className="space-y-8">
            <EscalaPersona valores={valores} onAbrir={onAbrir} params={params} />
            <EscalaCentral valores={valores} onAbrir={onAbrir} params={params} />
          </div>
        ) : (
          <EscalaDecision valores={valores} onAbrir={onAbrir} params={params} />
        )}
      </div>
    )
  else if (id === 'puntaje')
    dibujo = (
      <section aria-labelledby="como-se-calcula" className={panel}>
        <h3 id="como-se-calcula" className="mb-3 text-base font-semibold text-gray-900">
          Cómo se calcula
        </h3>
        {a5d ? (
          <ComoSeCalculaA5D valores={valores} tablas={tablas} onReintentar={onReintentarTablas} />
        ) : (
          <ComoSeCalcula valores={valores} tablas={tablas} onReintentar={onReintentarTablas} />
        )}
      </section>
    )
  else if (id === 'moras' && a5d) dibujo = <BandasMora valores={valores} puntosEnBanda={tablas?.a5d.mora_en_banda} />
  else if (id === 'fianza' && !a5d) dibujo = <NotaPrima />

  return (
    <section>
      <Encabezado titulo={s.titulo} ayuda={s.ayuda} />
      <div className="space-y-7">
        {dibujo}
        {subtemas.map((sub) => {
          const items = vigentes.filter((p) => subtemaDe(p.clave) === sub)
          return (
            <div key={sub}>
              {sub && <h3 className="mb-2 text-base font-semibold text-gray-900">{sub}</h3>}
              {items.some((p) => enTabla(p.clave)) ? (
                <TablaAnclajes valores={valores} params={params} onAbrir={onAbrir} />
              ) : (
                <ListaParametros items={items} valores={valores} onAbrir={onAbrir} />
              )}
            </div>
          )
        })}
        {id === 'segundo' && a5d && <QuienEsTitular />}
        {inactivos.length > 0 && (
          <details open={vigentes.length === 0} className="group">
            <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-lg text-sm text-gray-600 hover:text-gray-900 [&::-webkit-details-marker]:hidden">
              <IconChevronDown size={18} className="shrink-0 text-gray-500 transition-transform group-open:rotate-180 motion-reduce:transition-none" />
              <span>
                <span className="font-semibold text-gray-800">No aplican hoy ({inactivos.length}).</span> Con las reglas encendidas, no cambian
                ningún resultado.
              </span>
            </summary>
            <ListaParametros items={inactivos} valores={valores} onAbrir={onAbrir} className="mt-2" />
          </details>
        )}
      </div>
    </section>
  )
}
