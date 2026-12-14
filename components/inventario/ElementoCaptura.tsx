'use client'

/**
 * Un elemento del inventario (5.1): estado, limpieza, cantidad, observación y fotos. Lo precargado del último
 * inventario en firme se confirma con «Sin cambios» (3.4).
 */

import { useId, useState } from 'react'
import { IconCheck, IconMinus, IconPlus } from '@/components/icons'
import { Button } from '@/components/ui/Button'
import { FotosFila } from '@/components/inventario/FotosInventario'
import type { ElementoVista, FotoVista } from '@/hooks/useCapturaInventario'
import { ESTADOS_ELEMENTO, LIMPIEZAS, necesitaFotoPropia } from '@/lib/inventario/reglas'
import { cn } from '@/lib/utils'
import type { EstadoElemento, Limpieza } from '@/types/inventario'

const MAX_CANTIDAD = 999
/** Por qué el elemento necesita foto propia (5.5). */
const POR_ESTADO: Record<Exclude<EstadoElemento, 'bueno'>, string> = {
  regular: 'está en estado regular',
  malo: 'está en mal estado',
  no_funciona: 'no funciona',
}
const LARGO_OBSERVACION = 1000

type Cambio = Partial<{ estado: EstadoElemento; limpieza: Limpieza; cantidad: number; observacion: string | null; revisado: boolean }>

interface Props {
  el: ElementoVista
  editable: boolean
  onCambiar: (cambio: Cambio) => void
  onTomarFoto: () => void
  onVerFoto: (f: FotoVista) => void
  onQuitarFoto: (f: FotoVista) => void
}

function Opciones<T extends string>({
  leyenda,
  nombre,
  opciones,
  valor,
  onElegir,
  columnas,
}: {
  leyenda: string
  nombre: string
  opciones: Array<{ id: T; nombre: string }>
  valor: T | null
  onElegir: (v: T) => void
  columnas: string
}) {
  return (
    <fieldset>
      <legend className="mb-1 text-xs font-medium text-gray-600">{leyenda}</legend>
      <div className={cn('grid gap-1.5', columnas)}>
        {opciones.map((o) => (
          <label
            key={o.id}
            className={cn(
              'flex min-h-11 cursor-pointer items-center justify-center rounded-lg border px-2 py-2 text-center text-sm transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary-500',
              valor === o.id ? 'border-primary-600 bg-primary-50 font-medium text-primary-800' : 'border-gray-300 bg-white text-gray-700 hover:bg-gray-50',
            )}
          >
            <input type="radio" name={nombre} value={o.id} checked={valor === o.id} onChange={() => onElegir(o.id)} className="sr-only" />
            {o.nombre}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

function Observacion({ valor, onGuardar }: { valor: string | null; onGuardar: (v: string | null) => void }) {
  const id = useId()
  const [abierta, setAbierta] = useState(Boolean(valor))
  // Solo al abrirla con el botón: una observación que ya estaba no se roba el foco.
  const [enfocar, setEnfocar] = useState(false)
  const [texto, setTexto] = useState(valor ?? '')
  if (!abierta) {
    return (
      <button
        type="button"
        onClick={() => {
          setAbierta(true)
          setEnfocar(true)
        }}
        className="min-h-11 text-sm font-medium text-primary-700 underline-offset-2 hover:underline">
        Agregar observación
      </button>
    )
  }
  const guardar = () => {
    const limpio = texto.trim() || null
    if (limpio !== (valor ?? null)) onGuardar(limpio)
  }
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-xs font-medium text-gray-600">
        Observación
      </label>
      <textarea
        id={id}
        value={texto}
        maxLength={LARGO_OBSERVACION}
        rows={2}
        autoFocus={enfocar}
        onChange={(e) => setTexto(e.target.value)}
        onBlur={guardar}
        className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-base focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/30 sm:text-sm"
      />
    </div>
  )
}

export function ElementoCaptura({ el, editable, onCambiar, onTomarFoto, onVerFoto, onQuitarFoto }: Props) {
  const nombreGrupo = useId()
  const fotosQueCuentan = el.fotos.filter((f) => f.estado !== 'rechazada').length
  const faltaFoto = el.revisado && necesitaFotoPropia(el) && fotosQueCuentan === 0
  const porConfirmar = el.precargado && !el.revisado && el.estado !== null && el.limpieza !== null
  const nombreEstado = ESTADOS_ELEMENTO.find((e) => e.id === el.estado)?.nombre
  const nombreLimpieza = LIMPIEZAS.find((l) => l.id === el.limpieza)?.nombre

  return (
    <li id={`elemento-${el.id}`} className="scroll-mt-40 space-y-3 rounded-lg border border-gray-200 bg-white p-3">
      <div className="flex items-start justify-between gap-2">
        <p className="min-w-0 text-sm font-medium text-gray-900">{el.nombre}</p>
        {el.revisado ? (
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-primary-50 px-2 py-0.5 text-xs font-medium text-primary-800">
            <IconCheck className="h-3.5 w-3.5" aria-hidden />
            Revisado
          </span>
        ) : (
          <span className="shrink-0 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800">Sin revisar</span>
        )}
      </div>

      {editable ? (
        <>
          {porConfirmar && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-gray-50 px-3 py-2">
              <p className="text-xs text-gray-700">
                Viene del último inventario en firme: {nombreEstado?.toLowerCase()}, {nombreLimpieza?.toLowerCase()}. Revíselo y
                confírmelo, o cámbielo.
              </p>
              <Button variante="secondary" tamano="sm" className="min-h-10" onClick={() => onCambiar({ revisado: true })}>
                Sin cambios
              </Button>
            </div>
          )}
          <Opciones
            leyenda="Estado"
            nombre={`${nombreGrupo}-estado`}
            opciones={ESTADOS_ELEMENTO}
            valor={el.estado}
            onElegir={(estado) => onCambiar({ estado })}
            columnas="grid-cols-2 sm:grid-cols-4"
          />
          <Opciones
            leyenda="Limpieza"
            nombre={`${nombreGrupo}-limpieza`}
            opciones={LIMPIEZAS}
            valor={el.limpieza}
            onElegir={(limpieza) => onCambiar({ limpieza })}
            columnas="grid-cols-2"
          />
          <div className="flex items-center gap-3">
            <span className="text-xs font-medium text-gray-600" id={`${nombreGrupo}-cantidad`}>
              Cantidad
            </span>
            <div className="flex items-center gap-1" role="group" aria-labelledby={`${nombreGrupo}-cantidad`}>
              <button
                type="button"
                onClick={() => onCambiar({ cantidad: el.cantidad - 1 })}
                disabled={el.cantidad <= 0}
                aria-label="Uno menos"
                className="flex h-11 w-11 items-center justify-center rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50 disabled:opacity-40"
              >
                <IconMinus className="h-4 w-4" aria-hidden />
              </button>
              <output className="w-10 text-center text-sm font-medium text-gray-900" aria-live="polite">
                {el.cantidad}
              </output>
              <button
                type="button"
                onClick={() => onCambiar({ cantidad: el.cantidad + 1 })}
                disabled={el.cantidad >= MAX_CANTIDAD}
                aria-label="Uno más"
                className="flex h-11 w-11 items-center justify-center rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50 disabled:opacity-40"
              >
                <IconPlus className="h-4 w-4" aria-hidden />
              </button>
            </div>
          </div>
          <Observacion key={el.observacion ?? ''} valor={el.observacion} onGuardar={(observacion) => onCambiar({ observacion })} />
        </>
      ) : (
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
          <dt className="text-gray-600">Estado</dt>
          <dd className="text-gray-900">{nombreEstado ?? 'Sin dato'}</dd>
          <dt className="text-gray-600">Limpieza</dt>
          <dd className="text-gray-900">{nombreLimpieza ?? 'Sin dato'}</dd>
          <dt className="text-gray-600">Cantidad</dt>
          <dd className="text-gray-900">{el.cantidad}</dd>
          {el.observacion && (
            <>
              <dt className="text-gray-600">Observación</dt>
              <dd className="whitespace-pre-line text-gray-900">{el.observacion}</dd>
            </>
          )}
        </dl>
      )}

      <FotosFila
        fotos={el.fotos}
        editable={editable}
        nombre={el.nombre}
        onTomar={onTomarFoto}
        onVer={onVerFoto}
        onQuitar={onQuitarFoto}
      />
      {faltaFoto && (
        <p className="text-xs font-medium text-amber-800">
          Necesita al menos una foto porque{' '}
          {[...(el.estado && el.estado !== 'bueno' ? [POR_ESTADO[el.estado]] : []), ...(el.limpieza === 'requiere_limpieza' ? ['requiere limpieza'] : [])].join(' y ')}.
        </p>
      )}
    </li>
  )
}
