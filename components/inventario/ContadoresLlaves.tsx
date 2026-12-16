'use client'

/**
 * Contadores (número de medidor, lectura y foto) y llaves (tipo, cantidad y foto) del inventario (5.7 y 5.8). Lo escrito
 * se guarda en el celular mientras se escribe y al salir de cada campo. En la SALIDA y la INSPECCION (7.3 y 7.4) cada
 * contador muestra la lectura de la entrada y la diferencia, y cada juego de llaves de la entrada se cuenta (lo devuelto
 * frente a lo entregado); lo que venía de la entrada no se quita.
 */

import { useId, useState } from 'react'
import { IconAlertTriangle, IconInfo, IconMinus, IconPlus, IconTrash } from '@/components/icons'
import { Button } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { FotosFila } from '@/components/inventario/FotosInventario'
import { ObservacionesEntrada } from '@/components/inventario/SalidaInventario'
import { useGuardadoAlEscribir, type ContadorVista, type FotoVista, type LlaveVista } from '@/hooks/useCapturaInventario'
import {
  MAX_CONTADORES,
  MAX_LLAVES,
  MENSAJE_LECTURA,
  NOMBRE_CONTADOR,
  NOMBRE_LLAVE,
  SIN_LLAVES_ENTRADA,
  TIPOS_CONTADOR,
  TIPOS_LLAVE,
  leerLectura,
  numeroCo,
} from '@/lib/inventario/reglas'
import { cn } from '@/lib/utils'
import type { TipoContador, TipoLlave } from '@/types/inventario'

const MAX_CANTIDAD_LLAVES = 99
const claseCampo =
  'block w-full rounded-lg border border-gray-300 px-3 py-2 text-base focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/30 sm:text-sm'

interface FotosProps {
  onTomarFoto: (destinoId: string, titulo: string) => void
  onVerFoto: (f: FotoVista) => void
  onQuitarFoto: (f: FotoVista) => void
}

/**
 * Un campo de texto que se guarda mientras se escribe (un momento después de la última tecla), al salir y al ocultarse
 * la página. Lo que llega de Cofianza se muestra, salvo mientras se escribe aquí. Si lo escrito no vale (`validar`), no
 * se borra: el aviso queda debajo hasta que se corrija.
 */
function CampoAlSalir({
  etiqueta,
  valor,
  onGuardar,
  validar,
  maxLength,
  inputMode,
  placeholder,
  ayuda,
}: {
  etiqueta: string
  valor: string
  onGuardar: (v: string) => void
  /** Por qué no se puede guardar lo escrito (null = se puede). */
  validar?: (v: string) => string | null
  maxLength?: number
  inputMode?: 'text' | 'decimal'
  placeholder?: string
  ayuda?: string
}) {
  const id = useId()
  const [texto, setTexto] = useState(valor)
  const [error, setError] = useState<string | null>(null)
  const [escribiendo, setEscribiendo] = useState(false)
  const [visto, setVisto] = useState(valor)
  if (valor !== visto) {
    setVisto(valor)
    if (!escribiendo) {
      setTexto(valor)
      setError(null)
    }
  }
  const guardar = () => {
    const limpio = texto.trim()
    const motivo = validar?.(limpio) ?? null
    setError(motivo)
    if (!motivo && limpio !== valor) onGuardar(limpio)
  }
  const { programar, ya } = useGuardadoAlEscribir(guardar)
  const describe = [ayuda ? `${id}-ayuda` : '', error ? `${id}-error` : ''].filter(Boolean).join(' ')
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-xs font-medium text-gray-600">
        {etiqueta}
      </label>
      <input
        id={id}
        type="text"
        value={texto}
        maxLength={maxLength}
        inputMode={inputMode}
        placeholder={placeholder}
        aria-describedby={describe || undefined}
        aria-invalid={error ? true : undefined}
        autoComplete="off"
        onFocus={() => setEscribiendo(true)}
        onChange={(e) => {
          setTexto(e.target.value)
          // Ya corregido, el aviso se va enseguida (sin esperar a que se guarde).
          if (error) setError(validar?.(e.target.value.trim()) ?? null)
          programar()
        }}
        onBlur={() => {
          setEscribiendo(false)
          ya()
        }}
        className={cn(claseCampo, error && 'border-red-500 focus:border-red-500 focus:ring-red-500/30')}
      />
      {ayuda && (
        <p id={`${id}-ayuda`} className="mt-1 text-xs text-gray-600">
          {ayuda}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="mt-1 flex items-start gap-1 text-xs font-medium text-red-700" role="alert">
          <IconAlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
          {error}
        </p>
      )}
    </div>
  )
}

function QuitarBoton({ etiqueta, aviso, onQuitar }: { etiqueta: string; aviso: string; onQuitar: () => Promise<void> }) {
  const [abierto, setAbierto] = useState(false)
  return (
    <>
      <button
        type="button"
        onClick={() => setAbierto(true)}
        aria-label={etiqueta}
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-gray-500 hover:bg-red-50 hover:text-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
      >
        <IconTrash className="h-4 w-4" aria-hidden />
      </button>
      <ConfirmDialog
        isOpen={abierto}
        onClose={() => setAbierto(false)}
        onConfirm={async () => {
          await onQuitar()
          setAbierto(false)
        }}
        title={`¿${etiqueta}?`}
        message={aviso}
        confirmLabel="Quitar"
        variant="danger"
        focoEnCancelar
      />
    </>
  )
}

const lecturaTexto = (n: number | null) => (n === null ? '' : String(n).replace('.', ','))

const validarLectura = (v: string) => (leerLectura(v) === undefined ? MENSAJE_LECTURA : null)

/** 7.3: la lectura de la entrada y, con la de hoy, la diferencia (caso 13: 12.430 → 12.910 = 480). */
function FrenteALaEntrada({ c, onVerFoto }: { c: ContadorVista; onVerFoto: (f: FotoVista) => void }) {
  if (!c.entrada) return <p className="text-xs text-gray-600">No estaba en la entrada.</p>
  return (
    <div className="space-y-2 rounded-lg bg-gray-50 px-3 py-2">
      <p className="text-xs text-gray-700">
        <span className="font-medium text-gray-900">En la entrada:</span>{' '}
        {c.entrada.lectura === null ? 'sin lectura' : `lectura ${numeroCo(c.entrada.lectura)}`}
        {c.entrada.numero_medidor ? ` · medidor ${c.entrada.numero_medidor}` : ''}
        {c.diferencia !== null && c.diferencia !== undefined && (
          <>
            {' · '}
            <span className="font-medium text-gray-900">Diferencia: {numeroCo(c.diferencia, true)}</span>
          </>
        )}
      </p>
      <ObservacionesEntrada observaciones={c.observaciones_entrada} nombre={`Contador de ${NOMBRE_CONTADOR[c.tipo].toLowerCase()}`} onVerFoto={onVerFoto} />
    </div>
  )
}

export function ContadoresSeccion({
  contadores,
  comparativo = false,
  editable,
  onGuardar,
  onQuitar,
  ...fotos
}: FotosProps & {
  contadores: ContadorVista[]
  /** SALIDA o INSPECCION (7.3). */
  comparativo?: boolean
  editable: boolean
  /** Un contador nuevo (sin `id`) o un cambio: lo que no viene queda como estaba. */
  onGuardar: (c: { id?: string; tipo: TipoContador; numero_medidor?: string | null; lectura?: number | null }) => void
  onQuitar: (c: ContadorVista) => Promise<void>
}) {
  return (
    <section aria-labelledby="titulo-contadores" className="space-y-3">
      <div>
        <h2 id="titulo-contadores" className="text-base font-semibold text-gray-900">
          Contadores
        </h2>
        <p className="text-sm text-gray-600">
          {comparativo
            ? 'La lectura de hoy y una foto del contador donde se lea: se compara con la de la entrada.'
            : editable
              ? 'Número de medidor, lectura y una foto donde se lea. Si el inmueble no tiene alguno de estos contadores, quítelo con la papelera.'
              : 'Número de medidor, lectura y una foto del contador donde se lea.'}
        </p>
      </div>
      {contadores.length === 0 && <p className="text-sm text-gray-600">Sin contadores.</p>}
      <ul className="space-y-2">
        {contadores.map((c) => {
          const tipo = NOMBRE_CONTADOR[c.tipo].toLowerCase()
          const titulo = `Contador de ${tipo}`
          return (
            <li key={c.id} id={`contador-${c.id}`} className="scroll-mt-40 space-y-3 rounded-lg border border-gray-200 bg-white p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-medium text-gray-900">{titulo}</p>
                {editable && !c.entrada && (
                  <QuitarBoton
                    etiqueta={`Quitar el contador de ${tipo}`}
                    aviso="Se quita el contador con sus fotos."
                    onQuitar={() => onQuitar(c)}
                  />
                )}
              </div>
              {comparativo && <FrenteALaEntrada c={c} onVerFoto={fotos.onVerFoto} />}
              {editable ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  {/* Cada campo manda solo lo suyo: el otro queda como esté guardado (no como lo mostraba la pantalla). */}
                  {/* 7.3: en la salida y la inspección el medidor es el de la entrada (la API no lo cambia); solo se lee. */}
                  {comparativo && c.entrada ? (
                    <div className="text-sm">
                      <p className="font-medium text-gray-700">Número de medidor</p>
                      <p className="mt-1 text-gray-900">{c.numero_medidor ?? 'Sin dato'}</p>
                      <p className="mt-1 text-xs text-gray-600">Es el de la entrada: aquí no se cambia.</p>
                    </div>
                  ) : (
                    <CampoAlSalir
                      etiqueta="Número de medidor"
                      valor={c.numero_medidor ?? ''}
                      maxLength={40}
                      onGuardar={(v) => onGuardar({ id: c.id, tipo: c.tipo, numero_medidor: v || null })}
                    />
                  )}
                  <CampoAlSalir
                    etiqueta={comparativo ? 'Lectura de hoy' : 'Lectura'}
                    valor={lecturaTexto(c.lectura)}
                    inputMode="decimal"
                    ayuda="Solo números, sin puntos de miles. Decimales con coma."
                    validar={validarLectura}
                    onGuardar={(v) => {
                      const lectura = leerLectura(v)
                      // «12430,50» es la misma lectura que «12430,5»: no se guarda de nuevo.
                      if (lectura !== undefined && lectura !== c.lectura) onGuardar({ id: c.id, tipo: c.tipo, lectura })
                    }}
                  />
                </div>
              ) : (
                <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
                  <dt className="text-gray-600">Número de medidor</dt>
                  <dd className="text-gray-900">{c.numero_medidor ?? 'Sin dato'}</dd>
                  <dt className="text-gray-600">Lectura</dt>
                  <dd className="text-gray-900">{c.lectura === null ? 'Sin dato' : numeroCo(c.lectura)}</dd>
                </dl>
              )}
              <FotosFila
                fotos={c.fotos}
                editable={editable}
                nombre={titulo}
                onTomar={() => fotos.onTomarFoto(c.id, titulo)}
                onVer={fotos.onVerFoto}
                onQuitar={fotos.onQuitarFoto}
              />
            </li>
          )
        })}
      </ul>
      {editable && contadores.length < MAX_CONTADORES && (
        <AgregarTipo
          etiqueta="Agregar contador"
          opciones={TIPOS_CONTADOR.map((t) => ({ id: t, nombre: NOMBRE_CONTADOR[t] }))}
          onElegir={(tipo) => onGuardar({ tipo, numero_medidor: null, lectura: null })}
        />
      )}
    </section>
  )
}

function AgregarTipo<T extends string>({
  etiqueta,
  opciones,
  onElegir,
}: {
  etiqueta: string
  opciones: Array<{ id: T; nombre: string }>
  onElegir: (t: T) => void
}) {
  const [abierto, setAbierto] = useState(false)
  if (!abierto) {
    return (
      <Button variante="secondary" tamano="sm" className="min-h-11" onClick={() => setAbierto(true)}>
        <IconPlus className="h-4 w-4" aria-hidden />
        {etiqueta}
      </Button>
    )
  }
  return (
    <div className="rounded-lg border border-gray-200 bg-gray-50 p-3" role="group" aria-label={etiqueta}>
      <p className="mb-2 text-xs font-medium text-gray-600">{etiqueta}: elija el tipo</p>
      <div className="flex flex-wrap gap-2">
        {opciones.map((o) => (
          <Button
            key={o.id}
            variante="secondary"
            tamano="sm"
            className="min-h-11"
            onClick={() => {
              onElegir(o.id)
              setAbierto(false)
            }}
          >
            {o.nombre}
          </Button>
        ))}
        <Button variante="secondary" tamano="sm" className="min-h-11" onClick={() => setAbierto(false)}>
          Cancelar
        </Button>
      </div>
    </div>
  )
}

/** Un número que sube y baja de a uno. `null` = todavía sin contar (se muestra «—»: el primer toque lo fija). */
function Contador({
  etiqueta,
  valor,
  minimo,
  onCambiar,
}: {
  etiqueta: string
  valor: number | null
  minimo: number
  onCambiar: (n: number) => void
}) {
  const id = useId()
  return (
    <div className="flex items-center gap-3">
      <span id={id} className="text-xs font-medium text-gray-600">
        {etiqueta}
      </span>
      <div className="flex items-center gap-1" role="group" aria-labelledby={id}>
        <button
          type="button"
          onClick={() => onCambiar(valor === null ? minimo : valor - 1)}
          disabled={valor !== null && valor <= minimo}
          aria-label="Restar 1"
          className="flex h-11 w-11 items-center justify-center rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50 disabled:opacity-40"
        >
          <IconMinus className="h-4 w-4" aria-hidden />
        </button>
        <output className="w-10 text-center text-sm font-medium text-gray-900" aria-live="polite">
          {valor ?? '—'}
          {valor === null && <span className="sr-only">sin contar</span>}
        </output>
        <button
          type="button"
          onClick={() => onCambiar(valor === null ? Math.max(minimo, 1) : valor + 1)}
          disabled={valor !== null && valor >= MAX_CANTIDAD_LLAVES}
          aria-label="Sumar 1"
          className="flex h-11 w-11 items-center justify-center rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50 disabled:opacity-40"
        >
          <IconPlus className="h-4 w-4" aria-hidden />
        </button>
      </div>
    </div>
  )
}

/** 7.4: entregadas, devueltas y, si faltan, cuántas (en la SALIDA quedan como diferencia). */
function textoDevueltas(l: LlaveVista, salida: boolean): string {
  if (!l.entrada) return ''
  const entregadas = `Entregadas en la entrada: ${l.entrada.cantidad}.`
  if (l.cantidad === null) return `${entregadas} ${salida ? 'Falta contar las devueltas.' : 'Falta contar las que hay hoy.'}`
  if (l.faltan) return `${entregadas} ${l.faltan === 1 ? 'Falta 1' : `Faltan ${l.faltan}`}${salida ? ': queda como faltante.' : '.'}`
  return `${entregadas} ${salida ? 'Se devolvió todo lo entregado.' : 'Está todo lo entregado.'}`
}

export function LlavesSeccion({
  llaves,
  comparativo = false,
  salida = false,
  editable,
  onGuardar,
  onQuitar,
  avisarSinLlaves = false,
  ...fotos
}: FotosProps & {
  llaves: LlaveVista[]
  /** SALIDA o INSPECCION (7.4): las de la entrada se cuentan. */
  comparativo?: boolean
  /** SALIDA: lo que falta queda como diferencia (7.8). */
  salida?: boolean
  editable: boolean
  /** Un juego nuevo (sin `id`) o un cambio: lo que no viene queda como estaba. */
  onGuardar: (l: { id?: string; tipo: TipoLlave; descripcion?: string | null; cantidad?: number | null }) => void
  onQuitar: (l: LlaveVista) => Promise<void>
  /** 7.4: una ENTRADA (o ingreso) sin llaves no deja con qué comparar en la salida: se avisa, no se bloquea. */
  avisarSinLlaves?: boolean
}) {
  return (
    <section aria-labelledby="titulo-llaves" className="space-y-3">
      <div>
        <h2 id="titulo-llaves" className="text-base font-semibold text-gray-900">
          Llaves y controles
        </h2>
        <p className="text-sm text-gray-600">
          {salida
            ? 'Cuente lo que se devuelve de lo que se entregó en la entrada, con una foto de cada grupo devuelto.'
            : comparativo
              ? 'Cuente las que hay hoy de las que se entregaron en la entrada, con una foto de cada grupo.'
              : 'Lo que se entrega para abrir el inmueble, con una foto de cada grupo.'}
        </p>
      </div>
      {llaves.length === 0 &&
        (avisarSinLlaves ? (
          <p className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
            <IconInfo className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            {SIN_LLAVES_ENTRADA}
          </p>
        ) : (
          <p className="text-sm text-gray-600">Sin llaves registradas.</p>
        ))}
      <ul className="space-y-2">
        {llaves.map((l) => {
          const nombre = NOMBRE_LLAVE[l.tipo].varios
          const titulo = l.descripcion ? `${nombre} (${l.descripcion})` : nombre
          const deLaEntrada = comparativo && Boolean(l.entrada)
          const resumen = deLaEntrada ? textoDevueltas(l, salida) : ''
          return (
            <li key={l.id} id={`llave-${l.id}`} className="scroll-mt-40 space-y-3 rounded-lg border border-gray-200 bg-white p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="min-w-0 text-sm font-medium text-gray-900">{titulo}</p>
                {editable && !l.entrada && (
                  <QuitarBoton
                    etiqueta={`Quitar ${nombre.toLowerCase()}${l.descripcion ? ` (${l.descripcion})` : ''}`}
                    aviso="Se quitan con sus fotos."
                    onQuitar={() => onQuitar(l)}
                  />
                )}
              </div>
              {resumen && (
                <p className={cn('rounded-lg px-3 py-2 text-xs', l.faltan ? 'bg-red-50 text-red-800' : 'bg-gray-50 text-gray-700')}>
                  {resumen}
                </p>
              )}
              {deLaEntrada && (
                <ObservacionesEntrada observaciones={l.observaciones_entrada} nombre={titulo} onVerFoto={fotos.onVerFoto} />
              )}
              {editable && deLaEntrada && l.entrada ? (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  <Contador
                    etiqueta={salida ? 'Devueltas' : 'Hoy'}
                    valor={l.cantidad}
                    minimo={0}
                    onCambiar={(cantidad) => onGuardar({ id: l.id, tipo: l.tipo, cantidad })}
                  />
                  {l.cantidad !== l.entrada.cantidad && (
                    <Button
                      variante="secondary"
                      tamano="sm"
                      className="min-h-11"
                      onClick={() => onGuardar({ id: l.id, tipo: l.tipo, cantidad: l.entrada?.cantidad ?? null })}
                    >
                      {salida ? 'Se devolvió todo lo entregado' : 'Está todo lo entregado'} ({l.entrada.cantidad})
                    </Button>
                  )}
                </div>
              ) : editable ? (
                <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
                  <CampoAlSalir
                    etiqueta="Para qué son (opcional)"
                    valor={l.descripcion ?? ''}
                    maxLength={80}
                    placeholder="Puerta principal"
                    onGuardar={(v) => onGuardar({ id: l.id, tipo: l.tipo, descripcion: v || null })}
                  />
                  <Contador
                    etiqueta="Cantidad"
                    valor={l.cantidad ?? 1}
                    minimo={1}
                    onCambiar={(cantidad) => onGuardar({ id: l.id, tipo: l.tipo, cantidad })}
                  />
                </div>
              ) : deLaEntrada ? (
                <p className="text-sm text-gray-900">
                  {salida ? 'Devueltas' : 'Hoy'}: {l.cantidad ?? 'sin contar'}
                </p>
              ) : (
                <p className="text-sm text-gray-900">Cantidad: {l.cantidad ?? 'sin dato'}</p>
              )}
              <FotosFila
                fotos={l.fotos}
                editable={editable}
                nombre={titulo}
                onTomar={() => fotos.onTomarFoto(l.id, titulo)}
                onVer={fotos.onVerFoto}
                onQuitar={fotos.onQuitarFoto}
              />
            </li>
          )
        })}
      </ul>
      {editable && llaves.length < MAX_LLAVES && (
        <AgregarTipo
          etiqueta="Agregar llaves o controles"
          opciones={TIPOS_LLAVE.map((t) => ({ id: t, nombre: NOMBRE_LLAVE[t].varios }))}
          onElegir={(tipo) => onGuardar({ tipo, descripcion: null, cantidad: 1 })}
        />
      )}
    </section>
  )
}
