'use client'

/**
 * Contadores (número de medidor, lectura y foto) y llaves (tipo, cantidad y foto) del inventario (5.7 y 5.8). Se guardan en
 * el teléfono al salir de cada campo.
 */

import { useId, useState } from 'react'
import { toast } from 'sonner'
import { IconMinus, IconPlus, IconTrash } from '@/components/icons'
import { Button } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { FotosFila } from '@/components/inventario/FotosInventario'
import type { ContadorVista, FotoVista, LlaveVista } from '@/hooks/useCapturaInventario'
import { MAX_CONTADORES, MAX_LLAVES, NOMBRE_CONTADOR, NOMBRE_LLAVE, TIPOS_CONTADOR, TIPOS_LLAVE } from '@/lib/inventario/reglas'
import type { TipoContador, TipoLlave } from '@/types/inventario'

const LECTURA_MAXIMA = 99_999_999_999
const claseCampo =
  'block w-full rounded-lg border border-gray-300 px-3 py-2 text-base focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/30 sm:text-sm'

interface FotosProps {
  onTomarFoto: (destinoId: string, titulo: string) => void
  onVerFoto: (f: FotoVista) => void
  onQuitarFoto: (f: FotoVista) => void
}

/** Un campo de texto que guarda al salir (no en cada tecla). */
function CampoAlSalir({
  etiqueta,
  valor,
  onGuardar,
  maxLength,
  inputMode,
  placeholder,
  ayuda,
}: {
  etiqueta: string
  valor: string
  onGuardar: (v: string) => boolean | void
  maxLength?: number
  inputMode?: 'text' | 'decimal'
  placeholder?: string
  ayuda?: string
}) {
  const id = useId()
  const [texto, setTexto] = useState(valor)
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
        aria-describedby={ayuda ? `${id}-ayuda` : undefined}
        autoComplete="off"
        onChange={(e) => setTexto(e.target.value)}
        onBlur={() => {
          if (texto.trim() === valor) return
          if (onGuardar(texto.trim()) === false) setTexto(valor)
        }}
        className={claseCampo}
      />
      {ayuda && (
        <p id={`${id}-ayuda`} className="mt-1 text-xs text-gray-600">
          {ayuda}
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

/** «12345,6» → 12345.6. Vacío = sin lectura. Con punto no se sabe si es de miles o decimal: se pide de nuevo. */
function leerLectura(texto: string): number | null | undefined {
  if (texto === '') return null
  if (texto.includes('.')) return undefined
  const n = Number(texto.replace(/\s/g, '').replace(',', '.'))
  if (!Number.isFinite(n) || n < 0 || n > LECTURA_MAXIMA) return undefined
  return n
}

export function ContadoresSeccion({
  contadores,
  editable,
  onGuardar,
  onQuitar,
  ...fotos
}: FotosProps & {
  contadores: ContadorVista[]
  editable: boolean
  onGuardar: (c: { id?: string; tipo: TipoContador; numero_medidor: string | null; lectura: number | null }) => void
  onQuitar: (c: ContadorVista) => Promise<void>
}) {
  return (
    <section aria-labelledby="titulo-contadores" className="space-y-3">
      <div>
        <h2 id="titulo-contadores" className="text-base font-semibold text-gray-900">
          Contadores
        </h2>
        <p className="text-sm text-gray-600">Número de medidor, lectura y una foto del contador donde se lea.</p>
      </div>
      {contadores.length === 0 && <p className="text-sm text-gray-600">Sin contadores.</p>}
      <ul className="space-y-2">
        {contadores.map((c) => {
          const titulo = `Contador de ${NOMBRE_CONTADOR[c.tipo].toLowerCase()}`
          return (
            <li key={c.id} id={`contador-${c.id}`} className="scroll-mt-40 space-y-3 rounded-lg border border-gray-200 bg-white p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-medium text-gray-900">{titulo}</p>
                {editable && (
                  <QuitarBoton
                    etiqueta={`Quitar ${titulo.toLowerCase()}`}
                    aviso="Se quita el contador con sus fotos."
                    onQuitar={() => onQuitar(c)}
                  />
                )}
              </div>
              {editable ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  <CampoAlSalir
                    key={`n-${c.numero_medidor ?? ''}`}
                    etiqueta="Número de medidor"
                    valor={c.numero_medidor ?? ''}
                    maxLength={40}
                    onGuardar={(v) => onGuardar({ id: c.id, tipo: c.tipo, numero_medidor: v || null, lectura: c.lectura })}
                  />
                  <CampoAlSalir
                    key={`l-${c.lectura ?? ''}`}
                    etiqueta="Lectura"
                    valor={lecturaTexto(c.lectura)}
                    inputMode="decimal"
                    ayuda="Solo números, sin puntos; use coma para los decimales."
                    onGuardar={(v) => {
                      const lectura = leerLectura(v)
                      if (lectura === undefined) {
                        toast.error('Escriba la lectura solo con números, sin puntos y con coma para los decimales.')
                        return false
                      }
                      onGuardar({ id: c.id, tipo: c.tipo, numero_medidor: c.numero_medidor, lectura })
                    }}
                  />
                </div>
              ) : (
                <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
                  <dt className="text-gray-600">Número de medidor</dt>
                  <dd className="text-gray-900">{c.numero_medidor ?? 'Sin dato'}</dd>
                  <dt className="text-gray-600">Lectura</dt>
                  <dd className="text-gray-900">{c.lectura === null ? 'Sin dato' : c.lectura.toLocaleString('es-CO')}</dd>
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

export function LlavesSeccion({
  llaves,
  editable,
  onGuardar,
  onQuitar,
  ...fotos
}: FotosProps & {
  llaves: LlaveVista[]
  editable: boolean
  onGuardar: (l: { id?: string; tipo: TipoLlave; descripcion: string | null; cantidad: number }) => void
  onQuitar: (l: LlaveVista) => Promise<void>
}) {
  return (
    <section aria-labelledby="titulo-llaves" className="space-y-3">
      <div>
        <h2 id="titulo-llaves" className="text-base font-semibold text-gray-900">
          Llaves y controles
        </h2>
        <p className="text-sm text-gray-600">Lo que se entrega para abrir el inmueble, con una foto de cada grupo.</p>
      </div>
      {llaves.length === 0 && <p className="text-sm text-gray-600">Sin llaves registradas.</p>}
      <ul className="space-y-2">
        {llaves.map((l) => {
          const nombre = NOMBRE_LLAVE[l.tipo].varios
          const titulo = l.descripcion ? `${nombre} (${l.descripcion})` : nombre
          return (
            <li key={l.id} id={`llave-${l.id}`} className="scroll-mt-40 space-y-3 rounded-lg border border-gray-200 bg-white p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="min-w-0 text-sm font-medium text-gray-900">{titulo}</p>
                {editable && (
                  <QuitarBoton
                    etiqueta={`Quitar ${nombre.toLowerCase()}${l.descripcion ? ` (${l.descripcion})` : ''}`}
                    aviso="Se quitan con sus fotos."
                    onQuitar={() => onQuitar(l)}
                  />
                )}
              </div>
              {editable ? (
                <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
                  <CampoAlSalir
                    key={`d-${l.descripcion ?? ''}`}
                    etiqueta="Para qué son (opcional)"
                    valor={l.descripcion ?? ''}
                    maxLength={80}
                    placeholder="Puerta principal"
                    onGuardar={(v) => onGuardar({ id: l.id, tipo: l.tipo, descripcion: v || null, cantidad: l.cantidad })}
                  />
                  <div className="flex items-center gap-1" role="group" aria-label="Cantidad">
                    <button
                      type="button"
                      onClick={() => onGuardar({ id: l.id, tipo: l.tipo, descripcion: l.descripcion, cantidad: l.cantidad - 1 })}
                      disabled={l.cantidad <= 1}
                      aria-label="Restar 1"
                      className="flex h-11 w-11 items-center justify-center rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50 disabled:opacity-40"
                    >
                      <IconMinus className="h-4 w-4" aria-hidden />
                    </button>
                    <output className="w-10 text-center text-sm font-medium text-gray-900" aria-live="polite">
                      {l.cantidad}
                    </output>
                    <button
                      type="button"
                      onClick={() => onGuardar({ id: l.id, tipo: l.tipo, descripcion: l.descripcion, cantidad: l.cantidad + 1 })}
                      disabled={l.cantidad >= 99}
                      aria-label="Sumar 1"
                      className="flex h-11 w-11 items-center justify-center rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50 disabled:opacity-40"
                    >
                      <IconPlus className="h-4 w-4" aria-hidden />
                    </button>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-gray-900">Cantidad: {l.cantidad}</p>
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
