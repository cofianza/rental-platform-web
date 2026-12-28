'use client'

/**
 * Lo que se entiende mejor dibujado que como lista de valores (reglas de la
 * Adenda 5): la tabla que convierte el puntaje de la central en puntos, cómo se
 * trata cada mora no financiera y quién queda de titular si hay dos personas.
 */

import type { IParametroCalibracion } from '@/services/calibracionService'
import { cn } from '@/lib/utils'
import { anclajes, claveAncla, fmt, metaDe, N_ANCLAJES, puntosDeScore, verboParametro, type Valores } from './parametros'

/**
 * La tabla que convierte el score en puntos. Con `onAbrir`, cada número abre
 * su diálogo; sin él (vista previa del diálogo) se resalta `resaltar`.
 */
export function TablaAnclajes({
  valores,
  params,
  onAbrir,
  resaltar,
}: {
  valores: Valores
  params: IParametroCalibracion[]
  onAbrir?: (clave: string) => void
  resaltar?: string
}) {
  const t = anclajes(valores)
  if (!t) return null
  const de = (clave: string) => params.find((p) => p.clave === clave)
  // Ejemplo: el punto medio entre las filas 3 y 4 (si la tabla está en orden).
  const [a, b] = [t[2], t[3]]
  const ejemplo = b.score > a.score ? Math.round((a.score + b.score) / 2) : null

  const celda = (clave: string, entero: boolean) => {
    const p = de(clave)
    const valor = valores[clave]
    const texto = fmt(valor, entero)
    const inicial = p && p.valor !== p.valorDefault ? fmt(p.valorDefault, entero) : null
    if (!onAbrir)
      return (
        <span
          className={cn(
            'inline-block rounded-md px-1.5 py-0.5 font-bold tabular-nums',
            resaltar === clave ? 'bg-primary-700 text-white' : 'text-gray-900',
          )}
        >
          {texto}
        </span>
      )
    return (
      <span className="inline-flex flex-col items-start">
        <button
          type="button"
          onClick={() => onAbrir(clave)}
          aria-label={`${verboParametro(p)}: ${metaDe(clave).nombre} (${texto})`}
          className="inline-flex min-h-10 min-w-12 items-center justify-center rounded-lg border border-gray-300 bg-white px-2.5 font-semibold tabular-nums text-gray-900 hover:border-primary-500 hover:bg-primary-50 hover:text-primary-800"
        >
          {texto}
        </button>
        {inicial && <span className="mt-0.5 text-xs text-gray-600">Valor inicial: {inicial}</span>}
      </span>
    )
  }

  return (
    <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
      <table className="w-full text-sm">
        <caption className="sr-only">Tabla que convierte el puntaje de la central en puntos</caption>
        <thead>
          <tr className="border-b border-gray-200 text-left text-xs font-semibold text-gray-600">
            <th scope="col" className="w-16 px-4 py-2 font-semibold sm:px-5">
              Fila
            </th>
            <th scope="col" className="px-2 py-2 font-semibold">
              Puntaje de la central
            </th>
            <th scope="col" className="px-4 py-2 font-semibold sm:px-5">
              Puntos (de 50)
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">
          {Array.from({ length: N_ANCLAJES }, (_, i) => i + 1).map((n) => (
            <tr key={n} className={cn(onAbrir ? 'align-top' : 'align-middle')}>
              <th scope="row" className={cn('px-4 font-medium tabular-nums text-gray-600 sm:px-5', onAbrir ? 'pb-2 pt-[1.125rem]' : 'py-1.5')}>
                {n}
              </th>
              <td className={cn('px-2', onAbrir ? 'py-2' : 'py-1')}>
                <span className="inline-flex flex-wrap items-baseline gap-x-1.5">
                  {celda(claveAncla(n, 'SCORE'), true)}
                  {n === 1 && <span className="text-xs text-gray-600">o menos</span>}
                  {n === N_ANCLAJES && <span className="text-xs text-gray-600">o más</span>}
                </span>
              </td>
              <td className={cn('px-4 sm:px-5', onAbrir ? 'py-2' : 'py-1')}>{celda(claveAncla(n, 'PUNTOS'), false)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {onAbrir && (
        <div className="space-y-1.5 border-t border-gray-100 px-4 py-3 text-sm text-gray-600 sm:px-5">
          <p>Entre dos filas, los puntos se reparten en línea recta.</p>
          {ejemplo !== null && (
            <p className="max-w-prose">
              <span className="font-semibold text-gray-700">Ejemplo:</span> un puntaje de la central de {ejemplo} queda entre la fila 3 y la 4, y
              recibe {fmt(Math.round(puntosDeScore(t, ejemplo) * 10) / 10)} puntos de 50.
            </p>
          )}
        </div>
      )}
    </div>
  )
}

const pct = (f: number) => `${fmt(f * 100)} %`

/** Los puntos que deja una mora en el factor «comportamiento de pago»: «da 0 puntos», «resta 5 puntos». */
const enComportamiento = (n: number) => `${n < 0 ? 'resta' : 'da'} ${fmt(Math.abs(n), true)} ${Math.abs(n) === 1 ? 'punto' : 'puntos'} en comportamiento de pago`

/** Arriba de «Moras»: cómo queda cada caso con los valores vigentes. `puntosEnBanda` llega con las tablas del motor. */
export function BandasMora({ valores, puntosEnBanda }: { valores: Valores; puntosEnBanda?: number }) {
  const v = valores
  if ([v.BANDA_TELCO_TOLERADA, v.BANDA_TELCO_RECHAZO, v.BANDA_REAL_TOLERADA, v.BANDA_REAL_RECHAZO].some((x) => typeof x !== 'number')) return null
  const grupos = [
    {
      titulo: 'Solo telefonía, televisión o internet',
      tol: v.BANDA_TELCO_TOLERADA,
      rech: v.BANDA_TELCO_RECHAZO,
      tolerada: 0,
    },
    {
      titulo: 'Con comercio, servicios públicos u otro sector',
      tol: v.BANDA_REAL_TOLERADA,
      rech: v.BANDA_REAL_RECHAZO,
      tolerada: v.PENAL_REAL_TOLERADA,
    },
  ]
  const n = v.MIN_OBLIGACIONES_FINANCIERAS_AL_DIA
  return (
    <section aria-labelledby="bandas-mora" className="rounded-xl border border-gray-200 bg-white px-4 py-4 sm:px-5">
      <h3 id="bandas-mora" className="text-base font-semibold text-gray-900">
        Qué pasa con cada mora vigente
      </h3>
      <p className="mt-1 max-w-prose text-sm text-gray-600">
        Con un banco o una financiera, siempre se rechaza. Las demás se suman y se comparan con el canon pedido o, si es menor, con el canon máximo de la persona:
      </p>
      <div className="mt-3 grid gap-4 sm:grid-cols-2">
        {grupos.map((g) => (
          <div key={g.titulo}>
            <p className="mb-1.5 text-sm font-semibold text-gray-800">{g.titulo}</p>
            <ul className="space-y-1.5 text-sm">
              <li className="grid grid-cols-[0.625rem_minmax(0,1fr)] gap-x-2">
                <span className="mt-1.5 h-2.5 w-2.5 rounded-full bg-primary-600" />
                <span>
                  <span className="font-semibold tabular-nums text-gray-900">Menos de {pct(g.tol)}:</span>{' '}
                  <span className="text-gray-600">se tolera; {enComportamiento(g.tolerada)}.</span>
                </span>
              </li>
              <li className="grid grid-cols-[0.625rem_minmax(0,1fr)] gap-x-2">
                <span className="mt-1.5 h-2.5 w-2.5 rounded-full bg-amber-400" />
                <span>
                  <span className="font-semibold tabular-nums text-gray-900">
                    De {pct(g.tol)} a {pct(g.rech)}:
                  </span>{' '}
                  <span className="text-gray-600">pide segundo firmante{puntosEnBanda !== undefined && `; ${enComportamiento(puntosEnBanda)}`}.</span>
                </span>
              </li>
              <li className="grid grid-cols-[0.625rem_minmax(0,1fr)] gap-x-2">
                <span className="mt-1.5 h-2.5 w-2.5 rounded-full bg-red-500" />
                <span>
                  <span className="font-semibold tabular-nums text-gray-900">Más de {pct(g.rech)}:</span>{' '}
                  <span className="text-gray-600">se rechaza.</span>
                </span>
              </li>
            </ul>
          </div>
        ))}
      </div>
      <p className="mt-4 max-w-prose text-sm text-gray-600">
        Si al menos una es de comercio, servicios públicos u otro sector, todas se miden con esos topes. También se rechaza si ninguna central informa cuánto debe, y a quien
        tenga una de estas moras y menos de {n} {n === 1 ? 'obligación financiera vigente' : 'obligaciones financieras vigentes'} y al día.
      </p>
      <p className="mt-2 max-w-prose text-sm text-gray-600">
        <span className="font-semibold text-gray-700">Vía rápida:</span> con puntaje de la central desde {v.VIA_RAPIDA_SCORE} y{' '}
        {v.VIA_RAPIDA_MIN_OBLIG_FIN} {v.VIA_RAPIDA_MIN_OBLIG_FIN === 1 ? 'obligación financiera' : 'obligaciones financieras'} al día, las moras de
        telefonía, televisión e internet no cuentan ni piden ese respaldo.
      </p>
    </section>
  )
}

/** En «Segundo firmante»: quién firma como titular si el estudio tiene dos personas (Adenda 6 §3). */
export function QuienEsTitular() {
  return (
    <section aria-labelledby="quien-es-titular" className="rounded-xl border border-gray-200 bg-white px-4 py-4 sm:px-5">
      <h3 id="quien-es-titular" className="text-base font-semibold text-gray-900">
        Quién queda de titular si hay dos personas
      </h3>
      <p className="mt-1 max-w-prose text-sm text-gray-600">
        Si alguna tiene una coincidencia en listas restrictivas, el estudio queda bloqueado hasta que se retire a esa persona. Si no:
      </p>
      <ul className="mt-2 max-w-prose list-disc space-y-1.5 pl-5 text-sm text-gray-600 marker:text-gray-400">
        <li>
          <span className="font-medium text-gray-900">Las dos se aprueban por su cuenta:</span> la que cubre el canon pedido. Si lo cubren las dos,
          la de mayor puntaje; si ninguna, la de mayor canon máximo. En empate, el solicitante.
        </li>
        <li>
          <span className="font-medium text-gray-900">Solo una se aprueba por su cuenta:</span> esa persona.
        </li>
        <li>
          <span className="font-medium text-gray-900">Ninguna:</span> la de mayor puntaje entre las no rechazadas. Si con ella el estudio no se
          aprueba y con la otra sí, la otra.
        </li>
      </ul>
    </section>
  )
}
