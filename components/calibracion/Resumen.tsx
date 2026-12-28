'use client'

/**
 * Lo primero que ve la Gerencia: el recorrido con el que se decide un estudio,
 * paso a paso y con los números de hoy (cada uno abre su diálogo), y después lo
 * que se cobra y los plazos que más se consultan.
 */

import type { ReactNode } from 'react'
import type { IParametroCalibracion } from '@/services/calibracionService'
import { IconArrowRight, IconInfo } from '@/components/icons'
import { cn } from '@/lib/utils'
import { EscalaDecision, EscalaPersona } from './EscalaDecision'
import { ListaParametros } from './ParametroFila'
import { a5dEncendida, a7Encendida, conUnidad, metaDe, NOTA_PRIMA_HOY, rigeHoy, verboParametro, type SeccionId, type Valores } from './parametros'

interface Props {
  params: IParametroCalibracion[]
  valores: Valores
  onAbrir: (clave: string) => void
  onIr: (v: SeccionId) => void
}

const COBROS = ['PRECIO_ESTUDIO_INDIVIDUAL', 'TARIFA_VIA_AUTOMATICA', 'TARIFA_VIA_NO_AUTOMATICA', 'TARIFA_IVA']
// Adenda 5: una prima y una tarifa únicas en lugar de las dos tarifas.
const COBROS_A5D = ['PRECIO_ESTUDIO_INDIVIDUAL', 'PRIMA_VINCULACION', 'TARIFA_MENSUAL', 'TARIFA_IVA']
const PLAZOS = ['CANON_MAX_TRANSITORIO', 'DIAS_EXPIRACION_ESTUDIO', 'DIAS_CADUCIDAD_ESTUDIO', 'DIAS_VIGENCIA_RESULTADO', 'DIAS_EXPIRACION_FIRMA']

/** «las Adendas 3, 4, 5 y 7 encendidas», según los interruptores. */
function adendasEncendidas(v: Valores): string {
  const n = [
    ['3', v.ADENDA3_V2],
    ['4', v.ADENDA4],
    ['5', v.ADENDA5_DEF],
    ['7', a7Encendida(v) ? 1 : 0],
  ].flatMap(([adenda, valor]) => (valor === 1 ? [adenda as string] : []))
  if (n.length === 0) return 'Con todas las Adendas apagadas'
  if (n.length === 1) return `Con la Adenda ${n[0]} encendida`
  return `Con las Adendas ${n.slice(0, -1).join(', ')} y ${n[n.length - 1]} encendidas`
}

/** La prima de hoy no se calibra aquí: se dice para que nadie la busque en el panel. */
export function NotaPrima() {
  return (
    <p className="flex items-start gap-2 rounded-lg bg-gray-50 p-3 text-sm text-gray-700">
      <IconInfo size={16} className="mt-0.5 shrink-0 text-gray-500" />
      <span>{NOTA_PRIMA_HOY}</span>
    </p>
  )
}

function Ir({ a, onIr, children }: { a: SeccionId; onIr: (v: SeccionId) => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={() => onIr(a)}
      className="-mx-1 inline-flex min-h-10 items-center gap-1 rounded-md px-1 text-left text-sm font-medium text-primary-700 hover:text-primary-800 hover:underline"
    >
      {children}
      <IconArrowRight size={14} className="shrink-0" />
    </button>
  )
}

function Paso({ n, titulo, ir, children }: { n: number; titulo: string; ir?: ReactNode; children: ReactNode }) {
  return (
    <li className="grid grid-cols-[1.75rem_minmax(0,1fr)] gap-x-3 px-4 py-5 sm:px-5">
      <span aria-hidden className="flex h-7 w-7 items-center justify-center rounded-full bg-primary-50 text-sm font-semibold tabular-nums text-primary-800">
        {n}
      </span>
      <div className="min-w-0">
        <h3 className="pt-0.5 text-base font-semibold text-gray-900 text-balance">{titulo}</h3>
        <div className="mt-2 text-sm leading-8 text-gray-700 sm:leading-7">{children}</div>
        {ir && <div className="mt-1">{ir}</div>}
      </div>
    </li>
  )
}

/** Con la Adenda 5: el recorrido completo, con los números de hoy dentro de cada frase. */
function Recorrido({ params, valores, onAbrir, onIr }: Props) {
  const num = (clave: string) => {
    const p = params.find((x) => x.clave === clave)
    if (!p) return null
    const texto = conUnidad(p.valor, p)
    return (
      <button
        type="button"
        onClick={() => onAbrir(clave)}
        aria-label={`${verboParametro(p)}: ${metaDe(clave, valores).nombre}, ${texto}`}
        // El área que se toca es más alta que la ficha, sin separar los renglones.
        className="relative mx-0.5 inline-block whitespace-nowrap rounded-md border border-gray-300 bg-white px-1.5 leading-6 font-semibold tabular-nums text-gray-900 before:absolute before:-inset-x-1 before:-inset-y-2 hover:border-primary-600 hover:bg-primary-50 hover:text-primary-800"
      >
        {texto}
      </button>
    )
  }
  const lista = 'max-w-prose list-disc space-y-1.5 pl-5 marker:text-gray-400'
  const a7 = a7Encendida(valores)

  return (
    <ol className="divide-y divide-gray-100 rounded-xl border border-gray-200 bg-white">
      <Paso n={1} titulo="Primero, lo que rechaza siempre" ir={<Ir a="moras" onIr={onIr}>Ver las reglas de moras</Ir>}>
        <p className="mb-1.5">Basta una de estas causas para rechazar a la persona:</p>
        <ul className={lista}>
          <li>
            Una coincidencia confirmada en listas restrictivas. Si hay otra persona en el estudio, queda bloqueado hasta que se retire a quien la tiene.
          </li>
          <li>Un proceso de restitución de inmueble registrado por Cofianza.</li>
          <li>Un puntaje de la central menor que {num('UMBRAL_SCORE_RECHAZO')}.</li>
          <li>Una mora vigente con un banco o una financiera, por cualquier monto.</li>
          <li>
            Una mora de {num('DIAS_MORA_RECIENTE_RECHAZO')} o más con un banco o una financiera, hace {num('MESES_VENTANA_MORA_FINANCIERA')} o menos,
            aunque ya esté pagada.
          </li>
          <li>Una deuda castigada, en cobro jurídico o de dudoso recaudo.</li>
          <li>
            Una mora de telefonía, comercio o servicios públicos que pesa mucho frente al canon, cuyo saldo no informa ninguna central, o sin{' '}
            {num('MIN_OBLIGACIONES_FINANCIERAS_AL_DIA')} al día con un banco o una financiera que la respalde.
          </li>
          <li>Cuotas por más del {num('DTI_MAXIMO')} de un ingreso verificado.</li>
        </ul>
      </Paso>

      <Paso n={2} titulo="Después, el puntaje de la persona" ir={<Ir a="puntaje" onIr={onIr}>Ver cómo se calcula el puntaje</Ir>}>
        <div className="leading-normal">
          <EscalaPersona valores={valores} onAbrir={onAbrir} params={params} titulo="Va de 0 a 100" />
        </div>
      </Paso>

      <Paso n={3} titulo="Para aprobarse sin segundo firmante, también necesita" ir={<Ir a="aprobacion" onIr={onIr}>Ver quién se aprueba</Ir>}>
        <ul className={lista}>
          <li>Un puntaje de la central de {num('SCORE_MINIMO_SOLO')} o más.</li>
          <li>Al menos {num('HISTORIAL_FINANCIERO_MINIMO_SOLO')} con un banco o una financiera en su historial.</li>
          <li>Ninguna mora de telefonía, comercio o servicios públicos que pida segundo firmante.</li>
        </ul>
      </Paso>

      <Paso n={4} titulo="Si le falta algo, un segundo firmante" ir={<Ir a="segundo" onIr={onIr}>Ver las reglas del segundo firmante</Ir>}>
        <p className="max-w-prose">
          Hay {num('VIGENCIA_CONDICION_COARRENDATARIO_DIAS')} para presentarlo. Cuenta si llega a {num('PUNTAJE_MINIMO_COARRENDATARIO')} y no tiene
          causas de rechazo. Según su puntaje, le suma al titular {num('BONO_COARRENDATARIO_70_79')}, {num('BONO_COARRENDATARIO_80_89')} o{' '}
          {num('BONO_COARRENDATARIO_90_100')}. El estudio se aprueba si la suma llega a {num('UMBRAL_APROBADO')}; si vence el plazo, se rechaza.
        </p>
      </Paso>

      <Paso n={5} titulo="Al final, hasta qué canon se aprueba" ir={<Ir a="ingreso" onIr={onIr}>Ver el ingreso y el canon máximo</Ir>}>
        <ul className={lista}>
          <li>
            El canon máximo es el {num('CANON_INGRESO_MAXIMO')} del ingreso del titular: el que estima la central, ya ajustado, o el verificado con
            documentos.
            {a7 && <> Con segundo firmante aprobado, se suman los dos ingresos. Se redondea hacia arriba al múltiplo de {num('REDONDEO_CANON_MAXIMO')}.</>}
          </li>
          <li>Si el canon pedido es mayor, se aprueba «hasta canon de» ese máximo.</li>
          {a7 && valores.TOLERANCIA_TARIFA_ALTA > 0 && (
            <li>
              Si va sin segundo firmante y se pasa del máximo en {num('TOLERANCIA_TARIFA_ALTA')} o menos, la inmobiliaria puede elegir la tarifa mensual
              alta: se aprueba por el canon pedido.
            </li>
          )}
          <li>Si no se pudo estimar el ingreso, no hay canon máximo: se aprueba por el canon pedido.</li>
          <li>Por encima de {num('CANON_MAX_TRANSITORIO')} decide la Gerencia General.</li>
        </ul>
      </Paso>
    </ol>
  )
}

function Bloque({ titulo, ayuda, primero, ir, children }: { titulo: string; ayuda?: string; primero?: boolean; ir?: ReactNode; children: ReactNode }) {
  return (
    <section>
      <div className={cn('flex flex-wrap items-center justify-between gap-x-4', ayuda ? 'mb-3' : 'mb-1.5')}>
        <div className="min-w-0">
          <h2 tabIndex={primero ? -1 : undefined} className="text-lg font-bold text-gray-900 text-balance focus:outline-none">
            {titulo}
          </h2>
          {ayuda && <p className="mt-0.5 max-w-prose text-sm text-gray-600">{ayuda}</p>}
        </div>
        {ir}
      </div>
      {children}
    </section>
  )
}

export function Resumen({ params, valores, onAbrir, onIr }: Props) {
  const a5d = a5dEncendida(valores)
  const de = (claves: string[]) =>
    claves.map((c) => params.find((p) => p.clave === c)).filter((p): p is IParametroCalibracion => !!p && rigeHoy(metaDe(p.clave), valores))

  return (
    <div className="space-y-8">
      <Bloque
        primero
        titulo="Cómo se decide un estudio"
        ayuda={`${adendasEncendidas(valores)}. Toque un número para abrirlo.`}
        ir={<Ir a="reglas" onIr={onIr}>Ver las reglas encendidas</Ir>}
      >
        {a5d ? (
          <Recorrido params={params} valores={valores} onAbrir={onAbrir} onIr={onIr} />
        ) : (
          <div className="rounded-xl border border-gray-200 bg-white px-4 py-4 sm:px-5">
            <EscalaDecision valores={valores} onAbrir={onAbrir} params={params} />
          </div>
        )}
      </Bloque>

      <Bloque titulo="Lo que se cobra" ir={<Ir a={a5d ? 'fianza' : 'estudio'} onIr={onIr}>{a5d ? 'Ver el precio de la fianza' : 'Ver el precio del estudio'}</Ir>}>
        <ListaParametros items={de(a5d ? COBROS_A5D : COBROS)} valores={valores} onAbrir={onAbrir} />
        {!a5d && (
          <div className="mt-3">
            <NotaPrima />
          </div>
        )}
      </Bloque>

      <Bloque titulo="Tope de canon y plazos principales" ir={<Ir a="plazos" onIr={onIr}>Ver autorización y vigencias</Ir>}>
        <ListaParametros items={de(PLAZOS)} valores={valores} onAbrir={onAbrir} />
      </Bloque>
    </div>
  )
}
