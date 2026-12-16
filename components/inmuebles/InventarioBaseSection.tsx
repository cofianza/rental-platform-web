/**
 * Pestaña «Inventario» del inmueble: su inventario base (módulo de inventario, documento técnico v1.1, numeral 3).
 * Se crea desde una plantilla (Apartamento, Casa o Local) con las alcobas y baños que indique el asesor, y después se
 * agregan, renombran o quitan espacios y elementos. Quien solo puede ver (Gerencia, miembro de solo lectura) lo ve sin
 * controles; la API es la que decide quién puede cambiarlo.
 */

'use client'

import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent, type RefObject } from 'react'
import { toast } from 'sonner'
import {
  IconCheck,
  IconChevronDown,
  IconClipboardList,
  IconMinus,
  IconPencil,
  IconPlus,
  IconRefresh,
  IconTrash,
  IconX,
} from '@/components/icons'
import { Button } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { Skeleton } from '@/components/ui/Skeleton'
import { useInventarioBase } from '@/hooks/useInventarioBase'
import { formatDateTime } from '@/lib/constants'
import {
  LARGO_MAXIMO_NOMBRE,
  MAX_ALCOBAS,
  MAX_BANOS,
  NOMBRE_TIPO_ESPACIO,
  PLANTILLAS_INVENTARIO,
  TIPOS_ESPACIO,
  acotar,
  plantillaSugerida,
} from '@/lib/inventarioBase'
import { cn } from '@/lib/utils'
import type { TipoInmueble } from '@/types/inmueble'
import type { IEspacioBase, PlantillaInventario, TipoEspacio } from '@/types/inventarioBase'

const CAMPO =
  'w-full min-w-0 rounded-lg border border-gray-300 px-3 py-2 text-base text-gray-900 sm:text-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20 disabled:bg-gray-50'
const BOTON_ICONO =
  'inline-flex size-10 shrink-0 items-center justify-center rounded-lg text-gray-500 hover:bg-gray-100 hover:text-gray-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 disabled:opacity-50'

interface Props {
  inmuebleId: string
  tipoInmueble: TipoInmueble | null
  habitaciones?: number | null
  banos?: number | null
  puedeEditar: boolean
  /** Avisa si hay inventario base con espacios (sin él no se inicia una captación ni una entrada). */
  onBase?: (hay: boolean) => void
}

type Confirmacion = { tipo: 'espacio'; espacio: IEspacioBase } | { tipo: 'base' } | null

const plural = (n: number, uno: string, varios: string) => `${n.toLocaleString('es-CO')} ${n === 1 ? uno : varios}`

export function InventarioBaseSection({ inmuebleId, tipoInmueble, habitaciones, banos, puedeEditar, onBase }: Props) {
  const inv = useInventarioBase(inmuebleId)
  const [confirmar, setConfirmar] = useState<Confirmacion>(null)
  const [abiertos, setAbiertos] = useState<Set<string>>(new Set())
  // Cargando o con error no se sabe: no se avisa nada.
  const hayBase = inv.error || (inv.cargando && !inv.base) ? null : (inv.base?.espacios.length ?? 0) > 0
  useEffect(() => {
    if (hayBase !== null) onBase?.(hayBase)
  }, [hayBase, onBase])

  if (inv.cargando && !inv.base) {
    return (
      <div className="space-y-3" aria-busy="true">
        <Skeleton className="h-6 w-48" />
        <Skeleton className="h-14 w-full" />
        <Skeleton className="h-14 w-full" />
        <Skeleton className="h-14 w-full" />
      </div>
    )
  }

  if (inv.error) {
    return (
      <div className="flex flex-col items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-4" role="alert">
        <p className="text-sm text-red-800">{inv.error}</p>
        <Button variante="secondary" tamano="sm" className="min-h-10" onClick={() => void inv.recargar()}>
          <span className="inline-flex items-center gap-1.5">
            <IconRefresh size={14} /> Reintentar
          </span>
        </Button>
      </div>
    )
  }

  if (!inv.base) {
    return puedeEditar ? (
      <CrearInventario
        tipoInmueble={tipoInmueble}
        habitaciones={habitaciones}
        banos={banos}
        guardando={inv.guardando}
        onCrear={inv.crear}
      />
    ) : (
      <div className="flex flex-col items-center px-4 py-10 text-center">
        <IconClipboardList size={40} className="mb-3 text-gray-400" />
        <p className="text-sm font-medium text-gray-900">Este inmueble todavía no tiene inventario base.</p>
        <p className="mt-1 text-sm text-gray-600">Lo puede crear quien tenga permiso para editar el inmueble.</p>
      </div>
    )
  }

  const { base } = inv
  const totalElementos = base.espacios.reduce((n, e) => n + e.elementos.length, 0)
  const nombrePlantilla = PLANTILLAS_INVENTARIO.find((p) => p.id === base.plantilla)?.nombre ?? base.plantilla
  const todosAbiertos = base.espacios.length > 0 && base.espacios.every((e) => abiertos.has(e.id))

  const alternar = (id: string) =>
    setAbiertos((prev) => {
      const s = new Set(prev)
      if (s.has(id)) s.delete(id)
      else s.add(id)
      return s
    })

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-sm font-medium text-gray-900">Inventario base</h3>
          <p className="mt-0.5 text-sm text-gray-600">
            Plantilla {nombrePlantilla} · {plural(base.espacios.length, 'espacio', 'espacios')} ·{' '}
            {plural(totalElementos, 'elemento', 'elementos')}
          </p>
          <p className="mt-0.5 text-xs text-gray-500">Última modificación: {formatDateTime(base.updated_at)}</p>
        </div>
        {base.espacios.length > 0 && (
          <Button
            variante="secondary"
            tamano="sm"
            className="min-h-10"
            onClick={() => setAbiertos(todosAbiertos ? new Set() : new Set(base.espacios.map((e) => e.id)))}
          >
            {todosAbiertos ? 'Cerrar todos' : 'Abrir todos'}
          </Button>
        )}
      </div>

      {base.espacios.length === 0 ? (
        <p className="rounded-lg border border-dashed border-gray-300 px-4 py-6 text-center text-sm text-gray-600">
          El inventario base no tiene espacios.{puedeEditar ? ' Agregue el primero abajo.' : ''}
        </p>
      ) : (
        <ul className="space-y-2">
          {base.espacios.map((espacio) => (
            <EspacioItem
              key={espacio.id}
              espacio={espacio}
              abierto={abiertos.has(espacio.id)}
              onAlternar={() => alternar(espacio.id)}
              puedeEditar={puedeEditar}
              guardando={inv.guardando}
              onRenombrar={(nombre) => inv.renombrarEspacio(espacio.id, nombre)}
              onQuitar={() => setConfirmar({ tipo: 'espacio', espacio })}
              onAgregarElemento={(nombre) => inv.agregarElemento(espacio.id, nombre)}
              onRenombrarElemento={inv.renombrarElemento}
              onQuitarElemento={inv.quitarElemento}
            />
          ))}
        </ul>
      )}

      {puedeEditar && (
        <>
          <AgregarEspacio guardando={inv.guardando} onAgregar={inv.agregarEspacio} />
          <div className="border-t border-gray-200 pt-4">
            <Button
              variante="secondary"
              tamano="sm"
              className="min-h-10"
              disabled={inv.guardando}
              onClick={() => setConfirmar({ tipo: 'base' })}
            >
              <span className="inline-flex items-center gap-1.5 text-red-700">
                <IconTrash size={14} /> Borrar inventario base
              </span>
            </Button>
            <p className="mt-1 text-xs text-gray-500">Para empezar de nuevo con otra plantilla.</p>
          </div>
        </>
      )}

      <ConfirmDialog
        isOpen={confirmar !== null}
        onClose={() => setConfirmar(null)}
        variant="danger"
        isLoading={inv.guardando}
        title={
          confirmar?.tipo === 'espacio' ? `¿Quitar «${confirmar.espacio.nombre}»?` : '¿Borrar el inventario base?'
        }
        message={
          confirmar?.tipo === 'espacio'
            ? confirmar.espacio.elementos.length > 0
              ? `También se quitan sus ${plural(confirmar.espacio.elementos.length, 'elemento', 'elementos')}.`
              : 'El espacio no tiene elementos.'
            : 'Se borran todos los espacios y elementos de este inmueble. Después puede crearlo de nuevo desde una plantilla. Los inventarios ya hechos no cambian, pero el próximo no traerá precargado el estado del anterior.'
        }
        confirmLabel={confirmar?.tipo === 'espacio' ? 'Quitar espacio' : 'Borrar inventario base'}
        onConfirm={async () => {
          if (!confirmar) return
          const ok = confirmar.tipo === 'espacio' ? await inv.quitarEspacio(confirmar.espacio.id, confirmar.espacio.nombre) : await inv.borrar()
          if (ok) setConfirmar(null)
        }}
      />
    </div>
  )
}

// ── Crear desde plantilla ────────────────────────────────────

function CrearInventario({
  tipoInmueble,
  habitaciones,
  banos,
  guardando,
  onCrear,
}: {
  tipoInmueble: TipoInmueble | null
  habitaciones?: number | null
  banos?: number | null
  guardando: boolean
  onCrear: (d: { plantilla: PlantillaInventario; alcobas: number; banos: number }) => Promise<boolean>
}) {
  const ids = { plantilla: useId(), alcobas: useId(), banos: useId() }
  const [plantilla, setPlantilla] = useState<PlantillaInventario>(() => plantillaSugerida(tipoInmueble))
  const [alcobas, setAlcobas] = useState(() => acotar(habitaciones, MAX_ALCOBAS))
  const [numBanos, setNumBanos] = useState(() => acotar(banos, MAX_BANOS))
  const esLocal = plantilla === 'local'

  return (
    <form
      className="space-y-5"
      onSubmit={(e: FormEvent) => {
        e.preventDefault()
        void onCrear({ plantilla, alcobas: esLocal ? 0 : alcobas, banos: numBanos })
      }}
    >
      <div>
        <h3 className="text-sm font-medium text-gray-900">Inventario base</h3>
        <p className="mt-1 text-sm text-gray-600">
          Son los espacios y elementos del inmueble que se usarán en sus inventarios. Elija la plantilla más parecida;
          después puede agregar, cambiar el nombre o quitar espacios y elementos.
        </p>
      </div>

      <fieldset>
        <legend className="mb-2 block text-sm font-medium text-gray-700">Plantilla</legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {PLANTILLAS_INVENTARIO.map((p) => (
            <label
              key={p.id}
              className={cn(
                'cursor-pointer rounded-lg border px-4 py-3 transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary-500 has-[:disabled]:cursor-default has-[:disabled]:opacity-50',
                plantilla === p.id ? 'border-primary-600 bg-primary-50' : 'border-gray-300 bg-white hover:bg-gray-50',
              )}
            >
              <input
                type="radio"
                name={ids.plantilla}
                value={p.id}
                checked={plantilla === p.id}
                onChange={() => setPlantilla(p.id)}
                disabled={guardando}
                className="sr-only"
              />
              <span className={cn('flex items-center gap-2 text-sm font-medium', plantilla === p.id ? 'text-primary-800' : 'text-gray-900')}>
                {plantilla === p.id && <IconCheck size={14} />}
                {p.nombre}
              </span>
              <span className="mt-0.5 block text-xs text-gray-600">{p.ayuda}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="flex flex-wrap gap-6">
        {!esLocal && (
          <Contador
            id={ids.alcobas}
            etiqueta="Alcobas"
            valor={alcobas}
            max={MAX_ALCOBAS}
            menos="Una alcoba menos"
            mas="Una alcoba más"
            onCambio={setAlcobas}
            deshabilitado={guardando}
          />
        )}
        <Contador
          id={ids.banos}
          etiqueta="Baños"
          valor={numBanos}
          max={MAX_BANOS}
          menos="Un baño menos"
          mas="Un baño más"
          onCambio={setNumBanos}
          deshabilitado={guardando}
        />
      </div>

      <Button type="submit" disabled={guardando}>
        {guardando ? 'Creando…' : 'Crear inventario base'}
      </Button>
    </form>
  )
}

function Contador({
  id,
  etiqueta,
  valor,
  max,
  menos,
  mas,
  onCambio,
  deshabilitado,
}: {
  id: string
  etiqueta: string
  valor: number
  max: number
  menos: string
  mas: string
  onCambio: (n: number) => void
  deshabilitado: boolean
}) {
  return (
    <div>
      <span id={id} className="mb-1 block text-sm font-medium text-gray-700">
        {etiqueta}
      </span>
      <div role="group" aria-labelledby={id} className="inline-flex items-center rounded-lg border border-gray-300">
        <button
          type="button"
          className={cn(BOTON_ICONO, 'size-10 rounded-r-none')}
          aria-label={menos}
          disabled={deshabilitado || valor <= 0}
          onClick={() => onCambio(Math.max(0, valor - 1))}
        >
          <IconMinus size={16} />
        </button>
        <output aria-live="polite" className="w-10 text-center text-sm font-medium tabular-nums text-gray-900">
          {valor}
          <span className="sr-only"> {etiqueta.toLocaleLowerCase('es-CO')}</span>
        </output>
        <button
          type="button"
          className={cn(BOTON_ICONO, 'size-10 rounded-l-none')}
          aria-label={mas}
          disabled={deshabilitado || valor >= max}
          onClick={() => onCambio(Math.min(max, valor + 1))}
        >
          <IconPlus size={16} />
        </button>
      </div>
    </div>
  )
}

// ── Espacio con sus elementos ────────────────────────────────

function EspacioItem({
  espacio,
  abierto,
  onAlternar,
  puedeEditar,
  guardando,
  onRenombrar,
  onQuitar,
  onAgregarElemento,
  onRenombrarElemento,
  onQuitarElemento,
}: {
  espacio: IEspacioBase
  abierto: boolean
  onAlternar: () => void
  puedeEditar: boolean
  guardando: boolean
  onRenombrar: (nombre: string) => Promise<boolean>
  onQuitar: () => void
  onAgregarElemento: (nombre: string) => Promise<boolean>
  onRenombrarElemento: (id: string, nombre: string) => Promise<boolean>
  onQuitarElemento: (id: string) => Promise<boolean>
}) {
  const idLista = useId()
  const [editando, setEditando] = useState(false)
  const lapiz = useRef<HTMLButtonElement>(null)
  const campoNuevo = useRef<HTMLInputElement>(null)

  const cerrarEditor = () => {
    setEditando(false)
    // El foco vuelve al lápiz (el campo que lo tenía desaparece).
    requestAnimationFrame(() => lapiz.current?.focus())
  }

  const quitarElemento = async (id: string, nombre: string) => {
    if (!(await onQuitarElemento(id))) return
    campoNuevo.current?.focus()
    toast.success(`Se quitó «${nombre}».`, {
      action: { label: 'Deshacer', onClick: () => void onAgregarElemento(nombre) },
    })
  }

  return (
    <li className="rounded-lg border border-gray-200">
      <div className="flex items-center gap-2 px-2 py-1.5">
        {editando ? (
          <EditorNombre
            inicial={espacio.nombre}
            etiqueta="Nombre del espacio"
            guardando={guardando}
            onGuardar={async (n) => {
              if (await onRenombrar(n)) cerrarEditor()
            }}
            onCancelar={cerrarEditor}
          />
        ) : (
          <>
            <button
              type="button"
              onClick={onAlternar}
              aria-expanded={abierto}
              aria-controls={idLista}
              className="flex min-h-10 min-w-0 flex-1 items-center gap-2 rounded-lg px-2 py-1 text-left hover:bg-gray-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
            >
              <IconChevronDown size={16} className={cn('shrink-0 text-gray-500 transition-transform', abierto ? '' : '-rotate-90')} />
              <span className="min-w-0 flex-1 break-words text-sm font-medium text-gray-900">{espacio.nombre}</span>
              <span className="shrink-0 text-xs text-gray-500">{plural(espacio.elementos.length, 'elemento', 'elementos')}</span>
            </button>
            {puedeEditar && (
              <>
                <button
                  ref={lapiz}
                  type="button"
                  className={BOTON_ICONO}
                  aria-label={`Cambiar el nombre de ${espacio.nombre}`}
                  title="Cambiar el nombre"
                  disabled={guardando}
                  onClick={() => setEditando(true)}
                >
                  <IconPencil size={16} />
                </button>
                <button
                  type="button"
                  className={cn(BOTON_ICONO, 'hover:text-red-700')}
                  aria-label={`Quitar ${espacio.nombre}`}
                  title="Quitar espacio"
                  disabled={guardando}
                  onClick={onQuitar}
                >
                  <IconTrash size={16} />
                </button>
              </>
            )}
          </>
        )}
      </div>

      <div id={idLista} hidden={!abierto} className="border-t border-gray-100 px-3 pb-3 pt-2">
        {espacio.elementos.length === 0 ? (
          <p className="py-1 text-sm text-gray-600">Sin elementos.</p>
        ) : (
          <ul className="divide-y divide-gray-100">
            {espacio.elementos.map((el) => (
              <ElementoItem
                key={el.id}
                nombre={el.nombre}
                puedeEditar={puedeEditar}
                guardando={guardando}
                onRenombrar={(n) => onRenombrarElemento(el.id, n)}
                onQuitar={() => void quitarElemento(el.id, el.nombre)}
              />
            ))}
          </ul>
        )}
        {puedeEditar && (
          <AgregarElemento espacio={espacio.nombre} guardando={guardando} campoRef={campoNuevo} onAgregar={onAgregarElemento} />
        )}
      </div>
    </li>
  )
}

function ElementoItem({
  nombre,
  puedeEditar,
  guardando,
  onRenombrar,
  onQuitar,
}: {
  nombre: string
  puedeEditar: boolean
  guardando: boolean
  onRenombrar: (nombre: string) => Promise<boolean>
  onQuitar: () => void
}) {
  const [editando, setEditando] = useState(false)
  const lapiz = useRef<HTMLButtonElement>(null)

  const cerrarEditor = () => {
    setEditando(false)
    requestAnimationFrame(() => lapiz.current?.focus())
  }

  if (editando) {
    return (
      <li className="flex items-center gap-2 py-1.5">
        <EditorNombre
          inicial={nombre}
          etiqueta="Nombre del elemento"
          guardando={guardando}
          onGuardar={async (n) => {
            if (await onRenombrar(n)) cerrarEditor()
          }}
          onCancelar={cerrarEditor}
        />
      </li>
    )
  }

  return (
    <li className="flex min-h-11 items-center gap-2 py-0.5">
      <span className="min-w-0 flex-1 break-words text-sm text-gray-800">{nombre}</span>
      {puedeEditar && (
        <>
          <button
            ref={lapiz}
            type="button"
            className={BOTON_ICONO}
            aria-label={`Cambiar el nombre de ${nombre}`}
            title="Cambiar el nombre"
            disabled={guardando}
            onClick={() => setEditando(true)}
          >
            <IconPencil size={15} />
          </button>
          <button
            type="button"
            className={cn(BOTON_ICONO, 'hover:text-red-700')}
            aria-label={`Quitar ${nombre}`}
            title="Quitar elemento"
            disabled={guardando}
            onClick={onQuitar}
          >
            <IconTrash size={15} />
          </button>
        </>
      )}
    </li>
  )
}

/** Cambiar un nombre en su lugar: Enter guarda, Escape cancela. */
function EditorNombre({
  inicial,
  etiqueta,
  guardando,
  onGuardar,
  onCancelar,
}: {
  inicial: string
  etiqueta: string
  guardando: boolean
  onGuardar: (nombre: string) => Promise<void>
  onCancelar: () => void
}) {
  const [valor, setValor] = useState(inicial)
  const limpio = valor.trim()

  const guardar = () => {
    if (limpio === inicial) onCancelar()
    else if (limpio) void onGuardar(limpio)
  }

  return (
    <div className="flex min-w-0 flex-1 items-center gap-2">
      <input
        // El campo aparece porque la persona pidió editarlo: el foco va a él.
        autoFocus
        aria-label={etiqueta}
        className={CAMPO}
        value={valor}
        maxLength={LARGO_MAXIMO_NOMBRE}
        disabled={guardando}
        onChange={(e) => setValor(e.target.value)}
        onKeyDown={(e: KeyboardEvent<HTMLInputElement>) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            guardar()
          } else if (e.key === 'Escape') {
            e.preventDefault()
            onCancelar()
          }
        }}
      />
      <button type="button" className={cn(BOTON_ICONO, 'text-primary-700')} aria-label="Guardar nombre" disabled={guardando || !limpio} onClick={guardar}>
        <IconCheck size={16} />
      </button>
      <button type="button" className={BOTON_ICONO} aria-label="Cancelar" disabled={guardando} onClick={onCancelar}>
        <IconX size={16} />
      </button>
    </div>
  )
}

function AgregarElemento({
  espacio,
  guardando,
  campoRef,
  onAgregar,
}: {
  espacio: string
  guardando: boolean
  campoRef: RefObject<HTMLInputElement | null>
  onAgregar: (nombre: string) => Promise<boolean>
}) {
  const [nombre, setNombre] = useState('')
  const limpio = nombre.trim()

  return (
    <form
      className="mt-2 flex items-center gap-2"
      onSubmit={async (e) => {
        e.preventDefault()
        if (!limpio) return
        if (await onAgregar(limpio)) {
          setNombre('')
          campoRef.current?.focus()
        }
      }}
    >
      <input
        ref={campoRef}
        aria-label={`Nuevo elemento de ${espacio}`}
        placeholder="P. ej. Chimenea"
        className={CAMPO}
        value={nombre}
        maxLength={LARGO_MAXIMO_NOMBRE}
        disabled={guardando}
        onChange={(e) => setNombre(e.target.value)}
      />
      <Button type="submit" variante="secondary" tamano="sm" disabled={guardando || !limpio} className="min-h-10 shrink-0">
        <span className="inline-flex items-center gap-1">
          <IconPlus size={14} /> Agregar
        </span>
      </Button>
    </form>
  )
}

// ── Agregar espacio ──────────────────────────────────────────

function AgregarEspacio({
  guardando,
  onAgregar,
}: {
  guardando: boolean
  onAgregar: (tipo: TipoEspacio, nombre?: string) => Promise<boolean>
}) {
  const ids = { tipo: useId(), nombre: useId() }
  const [tipo, setTipo] = useState<TipoEspacio>('alcoba')
  const [nombre, setNombre] = useState('')
  const esOtro = tipo === 'otro'
  const puede = !guardando && (!esOtro || nombre.trim().length > 0)

  return (
    <form
      className="rounded-lg border border-gray-200 bg-gray-50 p-3"
      onSubmit={async (e) => {
        e.preventDefault()
        if (!puede) return
        if (await onAgregar(tipo, esOtro ? nombre : undefined)) setNombre('')
      }}
    >
      <p className="mb-2 text-sm font-medium text-gray-900">Agregar espacio</p>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <div className="sm:w-56">
          <label htmlFor={ids.tipo} className="mb-1 block text-xs font-medium text-gray-700">
            Tipo de espacio
          </label>
          <select
            id={ids.tipo}
            className={CAMPO}
            value={tipo}
            disabled={guardando}
            onChange={(e) => setTipo(e.target.value as TipoEspacio)}
          >
            {TIPOS_ESPACIO.map((t) => (
              <option key={t} value={t}>
                {NOMBRE_TIPO_ESPACIO[t]}
              </option>
            ))}
          </select>
        </div>
        {esOtro && (
          <div className="min-w-0 flex-1">
            <label htmlFor={ids.nombre} className="mb-1 block text-xs font-medium text-gray-700">
              Nombre del espacio
            </label>
            <input
              id={ids.nombre}
              className={CAMPO}
              placeholder="P. ej. Terraza"
              value={nombre}
              maxLength={LARGO_MAXIMO_NOMBRE}
              disabled={guardando}
              onChange={(e) => setNombre(e.target.value)}
            />
          </div>
        )}
        <Button type="submit" variante="secondary" disabled={!puede} className="min-h-10 shrink-0">
          <span className="inline-flex items-center gap-1.5">
            <IconPlus size={14} /> Agregar espacio
          </span>
        </Button>
      </div>
      {!esOtro && (
        <p className="mt-2 text-xs text-gray-600">
          Se agrega con sus elementos y el nombre del tipo, numerado si ya hay otro igual. Puede cambiarlo después.
        </p>
      )}
    </form>
  )
}
