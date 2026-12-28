'use client'

/**
 * Un valor en su diálogo: qué hace, cuánto vale hoy, a cuánto pasa y qué
 * cambiaría (el ejemplo y la escala se recalculan con lo que se escribe).
 * Guardar aplica de una vez a todo lo que se procese después: por eso el pie
 * dice «Pasa de X a Y» al lado del botón (es la confirmación). El API valida
 * rango, coherencia entre valores y permiso; su mensaje se muestra aquí mismo.
 */

import { useRef, useState, type ReactNode } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/Button'
import { Modal, ModalAcciones } from '@/components/ui/Modal'
import { calibracionService, type IHistorialCalibracion, type IParametroCalibracion } from '@/services/calibracionService'
import { IconAlertTriangle, IconChevronDown, IconLoader, IconLock } from '@/components/icons'
import { formatDate } from '@/lib/constants'
import { cn } from '@/lib/utils'
import { CambioItem } from './Historial'
import { EscalaPuntaje, ESCALA_CLAVES } from './EscalaDecision'
import { TablaAnclajes } from './Adenda5'
import {
  a5dEncendida,
  aCampo,
  adendaPendiente,
  alEncender,
  coherenciaA5d,
  conUnidad,
  deCampo,
  esClaveAncla,
  excepcionesDe,
  humanizar,
  interruptorSinCompletar,
  MES_APAGADO,
  metaDe,
  rigeHoy,
  type Unidad,
  type Valores,
} from './parametros'

interface Props {
  p: IParametroCalibracion
  valores: Valores
  params: IParametroCalibracion[]
  historial: IHistorialCalibracion[]
  onClose: () => void
  /** Recarga los valores; el diálogo espera a que termine para cerrar con la fila ya al día. */
  onGuardado: () => Promise<void>
}

/** Una viñeta «condición → qué pasa», dicha como frase. */
function Excepcion({ texto }: { texto: string }) {
  const i = texto.indexOf(' → ')
  if (i < 0) return <li>{texto}</li>
  return (
    <li>
      <span className="font-medium text-gray-900">{texto.slice(0, i)}:</span> {texto.slice(i + 3)}
    </li>
  )
}

export function EditarParametro({ p, valores, params, historial, onClose, onGuardado }: Props) {
  const meta = metaDe(p.clave, valores)
  const { unidad } = meta
  // Los de dos valores y los de lista corta se eligen con botones.
  const opciones = unidad === 'onoff' || unidad === 'criterio' ? [1, 0] : meta.opciones
  const [valor, setValor] = useState(String(aCampo(p.valor, unidad)))
  // Safari y Firefox de escritorio muestran type="month" como texto: lo escrito
  // vive aparte para no borrarlo a medias; `valor` solo toma un mes completo.
  const [mesTxt, setMesTxt] = useState(
    unidad === 'mes' && p.valor < MES_APAGADO ? `${String(p.valor).slice(0, 4)}-${String(p.valor).slice(4)}` : '',
  )
  const [motivo, setMotivo] = useState('')
  const [error, setError] = useState<string | null>(null)
  const valorRef = useRef<HTMLInputElement>(null)
  const motivoRef = useRef<HTMLTextAreaElement>(null)
  const [guardando, setGuardando] = useState(false)

  const fijo = p.min === p.max
  const soloLectura = fijo || p.editable === false
  // El API dice cuáles exigen motivo; un API anterior no lo manda y vale lo de esta pantalla.
  const exigeMotivo = p.exige_motivo ?? !!meta.motivo
  const nuevo = deCampo(Number(valor), unidad)
  const valido = valor.trim() !== '' && Number.isFinite(nuevo)
  const cambiado = !soloLectura && valido && nuevo !== p.valor
  const enRango = valido && nuevo >= p.min && nuevo <= p.max
  // Mientras escribe: en lugar de confirmar un valor que no se va a poder guardar.
  const impedimento = cambiado ? revisarValor() : null
  // Con lo escrito, si sirve: el ejemplo y la escala muestran qué cambiaría.
  const propuestos: Valores = cambiado && !impedimento ? { ...valores, [p.clave]: nuevo } : valores
  const ejemplo = unidad === 'onoff' ? null : meta.ejemplo?.(propuestos)
  const anteriores = historial.filter((h) => h.clave === p.clave).slice(0, 5)
  const excepciones = excepcionesDe(meta, valores)

  // Por qué no aplica hoy: su adenda apagada (lo nuevo), la Adenda 5 encendida (lo que retira) o la nota de siempre.
  const aplicaHoy = rigeHoy(meta, valores)
  const pendiente = adendaPendiente(meta, valores)
  const despues = alEncender(p.clave, valores)
  const porQueNoAplica = pendiente
    ? `Aplica al encender la ${pendiente}: hoy no cambia ningún resultado.`
    : meta.saleConA5d && a5dEncendida(valores)
      ? `Dejó de aplicar con la Adenda 5: ${meta.saleConA5d}.`
      : `Hoy no cambia ningún resultado${meta.notaRige ? `: ${meta.notaRige}` : ''}.`
  const notaEnCurso = meta.enCurso ? meta.nota : undefined
  const advertencia = p.advertencia ? humanizar(p.advertencia, valores) : ''

  const poner = (v: string) => {
    setValor(v)
    setError(null)
  }

  /** Lo que impide guardar el valor escrito; el motivo se revisa aparte, al guardar. */
  function revisarValor(): string | null {
    if (!valido)
      return unidad === 'mes' ? 'Elija un mes, o «Dejar sin activar».' : 'Escriba solo el número, sin puntos de miles (por ejemplo 3500000).'
    // Resta puntos: el signo menos se olvida fácil.
    if (p.clave === 'PENAL_REAL_TOLERADA' && nuevo > 0) return 'Escriba el número con el signo menos (por ejemplo -5): estos puntos se restan.'
    if (!enRango) return `Debe estar entre ${conUnidad(p.min, p)} y ${conUnidad(p.max, p)}.`
    if (p.entero && !Number.isInteger(nuevo)) return 'Debe ser un número entero.'
    if (unidad === 'mes' && nuevo < MES_APAGADO && (nuevo % 100 < 1 || nuevo % 100 > 12)) return 'Elija un mes válido.'
    if (meta.opciones && !meta.opciones.includes(nuevo)) return `Elija ${meta.opciones.map((o) => conUnidad(o, p)).join(', ')}.`
    return coherenciaA5d(p.clave, nuevo, valores)
  }
  const faltaMotivo = exigeMotivo && !motivo.trim()

  async function guardar() {
    const e = revisarValor()
    if (e) {
      setError(e)
      return valorRef.current?.focus()
    }
    if (faltaMotivo) {
      setError('Escriba el motivo: este cambio lo exige.')
      return motivoRef.current?.focus()
    }
    setError(null)
    setGuardando(true)
    try {
      await calibracionService.actualizar(p.clave, nuevo, motivo.trim() || undefined)
      toast.success(`${meta.nombre}: ${conUnidad(nuevo, p)}`)
      await onGuardado()
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar')
    } finally {
      setGuardando(false)
    }
  }

  const apaga = unidad === 'onoff' && cambiado && nuevo === 0
  const accion = unidad === 'onoff' && cambiado ? (nuevo === 1 ? 'Encender' : 'Apagar') : 'Guardar cambio'
  // La confirmación no puede decir «desde ya» de un valor que hoy no decide nada.
  const cuandoAplica = aplicaHoy
    ? meta.enCurso
      ? 'Aplica apenas lo guarde, también a lo que ya está en curso.'
      : 'Aplica apenas lo guarde.'
    : pendiente
      ? `Queda guardado: aplica cuando se encienda la ${pendiente}.`
      : 'Queda guardado para cuando aplique: hoy no cambia ningún resultado.'
  const bloqueo =
    interruptorSinCompletar(p) ??
    (!fijo
      ? 'Solo la Gerencia General puede cambiar este valor.'
      : meta.rige === 'nunca'
        ? 'Este valor está fijo: ya no se usa y no se puede cambiar.'
        : 'Este valor está fijo: no se puede cambiar desde este panel.')

  const pie = soloLectura ? (
    <ModalAcciones>
      <Button variante="secondary" onClick={onClose}>
        Cerrar
      </Button>
    </ModalAcciones>
  ) : (
    <div className="space-y-2.5">
      {error || impedimento ? (
        <p role={error ? 'alert' : undefined} className="flex items-start gap-2 text-sm text-red-700">
          <IconAlertTriangle size={16} className="mt-0.5 shrink-0" />
          <span>{error ?? impedimento}</span>
        </p>
      ) : (
        cambiado && (
          <p className="text-sm text-gray-700">
            Pasa de <span className="font-semibold tabular-nums text-gray-900">{conUnidad(p.valor, p)}</span> a{' '}
            <span className="font-semibold tabular-nums text-primary-800">{conUnidad(nuevo, p)}</span>. {cuandoAplica}
          </p>
        )
      )}
      <ModalAcciones>
        <Button variante="secondary" onClick={onClose} disabled={guardando}>
          Cancelar
        </Button>
        <Button variante={apaga ? 'danger' : 'primary'} onClick={guardar} disabled={guardando || (valido && !cambiado)}>
          {guardando && <IconLoader size={16} className="animate-spin" />}
          {accion}
        </Button>
      </ModalAcciones>
    </div>
  )

  return (
    <Modal isOpen onClose={guardando ? () => {} : onClose} title={meta.nombre} size="lg" footer={pie}>
      <div className="space-y-5 text-sm text-gray-700">
        <div className="max-w-prose space-y-3">
          <p className="leading-relaxed">{meta.queHace || humanizar(p.descripcion, valores)}</p>
          {excepciones.length > 0 && (
            <div>
              <h3 className="font-semibold text-gray-900">{meta.tituloExcepciones ?? (excepciones.length === 1 ? 'La excepción' : 'Las excepciones')}</h3>
              <ul className="mt-1 list-disc space-y-1 pl-5 marker:text-gray-400">
                {excepciones.map((e) => (
                  <Excepcion key={e} texto={e} />
                ))}
              </ul>
            </div>
          )}
          {!aplicaHoy && (
            <p className="rounded-lg bg-gray-100 p-3 text-gray-700">
              {porQueNoAplica}
              {!soloLectura && ' Se puede dejar listo para cuando aplique.'}
            </p>
          )}
          {aplicaHoy && meta.notaRige && (
            <p>
              <span className="font-semibold text-gray-900">Cuándo aplica:</span> {meta.notaRige.replace(/\.$/, '')}.
            </p>
          )}
          {meta.nota && !meta.enCurso && <p>{meta.nota}</p>}
          {despues && (
            <p>
              <span className="font-semibold text-gray-900">Al encender la {despues.adenda}:</span> {despues.texto}
            </p>
          )}
        </div>

        <div className="rounded-xl border border-gray-200 p-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <p className="font-medium text-gray-800">Valor de hoy</p>
              <p className="mt-1 flex min-h-11 items-center text-xl font-semibold tabular-nums text-gray-900">{conUnidad(p.valor, p)}</p>
              <p className="mt-1 text-xs text-gray-600">
                {[
                  p.valor !== p.valorDefault && `Valor inicial: ${conUnidad(p.valorDefault, p)}.`,
                  anteriores[0]
                    ? `Último cambio: ${formatDate(anteriores[0].created_at)}.`
                    : p.actualizado_en && `Último cambio: ${formatDate(p.actualizado_en)}.`,
                ]
                  .filter(Boolean)
                  .join(' ')}
              </p>
            </div>
            {soloLectura ? (
              <p className="flex items-start gap-2 self-center text-gray-700">
                <IconLock size={16} className="mt-0.5 shrink-0 text-gray-500" />
                {bloqueo}
              </p>
            ) : (
              <div>
                {opciones ? (
                  <Opciones etiqueta="Valor nuevo" opciones={opciones} elegido={nuevo} texto={(o) => conUnidad(o, p)} onElegir={(o) => poner(String(o))} />
                ) : unidad === 'mes' ? (
                  <>
                    <label htmlFor={`valor-${p.clave}`} className="block font-medium text-gray-800">
                      Primer mes que cobra la plataforma
                    </label>
                    <input
                      ref={valorRef}
                      id={`valor-${p.clave}`}
                      type="month"
                      aria-invalid={!!impedimento || !valido}
                      placeholder="AAAA-MM"
                      value={mesTxt}
                      onChange={(e) => {
                        setMesTxt(e.target.value)
                        const m = /^(\d{4})-?(\d{2})$/.exec(e.target.value.trim())
                        poner(m ? `${m[1]}${m[2]}` : '')
                      }}
                      className="mt-1 min-h-11 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-base"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setMesTxt('')
                        poner(String(MES_APAGADO))
                      }}
                      className="-mx-1 inline-flex min-h-10 items-center rounded-md px-1 font-medium text-primary-700 hover:underline"
                    >
                      Dejar sin activar
                    </button>
                  </>
                ) : (
                  <>
                    <label htmlFor={`valor-${p.clave}`} className="block font-medium text-gray-800">
                      Valor nuevo
                    </label>
                    <div className="mt-1 flex items-center gap-2">
                      {(unidad === 'cop' || unidad === 'factor') && <span className="text-base text-gray-600">{unidad === 'cop' ? '$' : '×'}</span>}
                      <input
                        ref={valorRef}
                        id={`valor-${p.clave}`}
                        type="number"
                        inputMode="decimal"
                        step={p.entero ? 1 : 0.01}
                        min={aCampo(p.min, unidad)}
                        max={aCampo(p.max, unidad)}
                        value={valor}
                        onChange={(e) => poner(e.target.value)}
                        aria-invalid={!!impedimento || !valido}
                        aria-describedby={`rango-${p.clave}`}
                        className="min-h-11 w-full min-w-0 rounded-lg border border-gray-300 bg-white px-3 py-2 text-lg font-semibold tabular-nums text-gray-900"
                      />
                      <span className="shrink-0 text-gray-600">{sufijo(unidad, nuevo)}</span>
                    </div>
                    <p id={`rango-${p.clave}`} className="mt-1 text-xs text-gray-600">
                      De {conUnidad(p.min, p)} a {conUnidad(p.max, p)}.
                      {unidad === 'cop' && cambiado && <span className="font-semibold text-gray-800"> Quedaría en {conUnidad(nuevo, p)}.</span>}
                    </p>
                  </>
                )}
              </div>
            )}
          </div>
          {ejemplo && (
            <p className="mt-4 border-t border-gray-100 pt-3 leading-relaxed">
              <span className="font-semibold text-gray-900">Ejemplo.</span> {ejemplo}
            </p>
          )}
        </div>

        {/* Con un valor que cruza a su pareja la escala no se puede dibujar: el error lo dice al guardar. */}
        {propuestos !== valores && ESCALA_CLAVES.includes(p.clave) && (
          <Vista titulo="Así quedaría">
            <EscalaPuntaje valores={propuestos} resaltar={p.clave} />
          </Vista>
        )}
        {esClaveAncla(p.clave) && (
          <Vista titulo={propuestos !== valores ? 'Así quedaría la tabla' : 'Así está la tabla hoy'}>
            <TablaAnclajes valores={propuestos} params={params} resaltar={p.clave} />
          </Vista>
        )}

        {(advertencia || notaEnCurso || (!soloLectura && meta.matriz)) && (
          <div className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-amber-900">
            <IconAlertTriangle size={16} className="mt-0.5 shrink-0" />
            <div className="min-w-0 space-y-1.5">
              <p className="font-semibold">{soloLectura ? 'Tenga en cuenta' : 'Antes de guardar'}</p>
              {notaEnCurso && <p>{notaEnCurso}</p>}
              {advertencia && <p>{advertencia}</p>}
              {!soloLectura && meta.matriz && (
                <p>
                  Pida a Tecnología que pruebe los casos de referencia, para confirmar que ningún resultado importante cambia. El panel no lo
                  bloquea.
                </p>
              )}
            </div>
          </div>
        )}

        {!soloLectura && (
          <label className="block font-medium text-gray-800">
            Motivo {exigeMotivo ? '(obligatorio)' : '(opcional)'}
            <textarea
              ref={motivoRef}
              aria-required={exigeMotivo || undefined}
              aria-invalid={(!!error && !impedimento && faltaMotivo) || undefined}
              aria-describedby={`motivo-${p.clave}`}
              value={motivo}
              onChange={(e) => {
                setMotivo(e.target.value)
                setError(null)
              }}
              maxLength={500}
              rows={2}
              className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm font-normal text-gray-900"
            />
            <span id={`motivo-${p.clave}`} className="block text-xs font-normal text-gray-600">
              Queda en el historial, con la fecha y su nombre.
            </span>
          </label>
        )}

        {anteriores.length > 0 && (
          <details className="group rounded-lg border border-gray-200">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 px-4 py-2 font-semibold text-gray-800 [&::-webkit-details-marker]:hidden">
              Cambios anteriores ({anteriores.length})
              <IconChevronDown size={18} className="shrink-0 text-gray-500 transition-transform group-open:rotate-180 motion-reduce:transition-none" />
            </summary>
            <ul className="divide-y divide-gray-100 border-t border-gray-100">
              {anteriores.map((h) => (
                <CambioItem key={h.id} h={h} params={params} conNombre={false} />
              ))}
            </ul>
          </details>
        )}
      </div>
    </Modal>
  )
}

/** Encendido o apagado, el mayor o el menor, 30 / 60 / 90 / 120: se elige con botones y abre en el valor de hoy. */
function Opciones({
  etiqueta,
  opciones,
  elegido,
  texto,
  onElegir,
}: {
  etiqueta: string
  opciones: number[]
  elegido: number
  texto: (o: number) => string
  onElegir: (o: number) => void
}) {
  return (
    <div role="group" aria-label={etiqueta}>
      <p className="font-medium text-gray-800">{etiqueta}</p>
      <div className="mt-1 grid grid-cols-2 gap-2">
        {opciones.map((o) => (
          <button
            key={o}
            type="button"
            aria-pressed={elegido === o}
            onClick={() => onElegir(o)}
            className={cn(
              'min-h-11 whitespace-nowrap rounded-lg border px-3 py-2 font-semibold tabular-nums',
              elegido === o ? 'border-primary-600 bg-primary-50 text-primary-800' : 'border-gray-300 bg-white text-gray-700 hover:bg-gray-50',
            )}
          >
            {texto(o)}
          </button>
        ))}
      </div>
    </div>
  )
}

function Vista({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <div>
      <h3 className="mb-2 font-semibold text-gray-900">{titulo}</h3>
      {children}
    </div>
  )
}

/** La unidad al lado del campo: «pts», «%», «días»… ($ va antes). */
function sufijo(unidad: Unidad, n: number): string {
  const uno = n === 1
  return (
    (
      {
        pct: '%',
        puntos: 'pts',
        horas: uno ? 'hora' : 'horas',
        dias: uno ? 'día' : 'días',
        dias_habiles: uno ? 'día hábil' : 'días hábiles',
        meses: uno ? 'mes' : 'meses',
        anios: uno ? 'año' : 'años',
        veces: uno ? 'vez' : 'veces',
        consultas: uno ? 'consulta' : 'consultas',
        obligaciones: uno ? 'obligación' : 'obligaciones',
        personas: uno ? 'persona' : 'personas',
        fraccion: '% del canon',
        fraccion_saldo: '% del saldo',
      } as Partial<Record<Unidad, string>>
    )[unidad] ?? ''
  )
}
