'use client'

/**
 * Un elemento del inventario (5.1): estado, limpieza, cantidad, observación y fotos. Lo precargado del último
 * inventario en firme se confirma con «Sin cambios» (3.4). En la SALIDA y la INSPECCION (7.2) se marca frente a la
 * entrada, que se muestra con sus fotos: daño, faltante y suciedad piden una foto nueva y su descripción.
 */

import { useId, useState } from 'react'
import { IconCheck, IconMinus, IconPlus } from '@/components/icons'
import { Button } from '@/components/ui/Button'
import { FotosFila } from '@/components/inventario/FotosInventario'
import { ObservacionesEntrada } from '@/components/inventario/SalidaInventario'
import { useGuardadoAlEscribir, type ElementoVista, type FotoVista } from '@/hooks/useCapturaInventario'
import {
  COMPARACIONES,
  ESTADOS_ELEMENTO,
  LIMPIEZAS,
  NOMBRE_COMPARACION,
  NOMBRE_DIFERENCIA,
  diferenciaCambiada,
  esDiferencia,
  faltaParaRevisar,
  necesitaFotoPropia,
} from '@/lib/inventario/reglas'
import { cn } from '@/lib/utils'
import type { Comparacion, EstadoElemento, Limpieza } from '@/types/inventario'

const MAX_CANTIDAD = 999
/** Por qué el elemento necesita foto propia (5.5). */
const POR_ESTADO: Record<Exclude<EstadoElemento, 'bueno'>, string> = {
  regular: 'está en estado regular',
  malo: 'está en mal estado',
  no_funciona: 'no funciona',
}
const LARGO_OBSERVACION = 1000

type Cambio = Partial<{
  estado: EstadoElemento
  limpieza: Limpieza
  comparacion: Comparacion
  cantidad: number
  observacion: string | null
  revisado: boolean
}>

interface Props {
  el: ElementoVista
  /** SALIDA o INSPECCION: se marca frente a la entrada (7.2). */
  comparativo?: boolean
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
  onTocarMarcada,
  columnas,
}: {
  leyenda: string
  nombre: string
  opciones: Array<{ id: T; nombre: string }>
  valor: T | null
  onElegir: (v: T) => void
  /** Se tocó la opción que ya estaba marcada (un radio marcado no avisa el cambio): en lo precargado, la confirma. */
  onTocarMarcada?: () => void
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
            <input
              type="radio"
              name={nombre}
              value={o.id}
              checked={valor === o.id}
              onChange={() => onElegir(o.id)}
              onClick={() => valor === o.id && onTocarMarcada?.()}
              className="sr-only"
            />
            {o.nombre}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

/**
 * La observación (o la descripción de una diferencia). Se guarda mientras se escribe (un momento después de la última
 * tecla), al salir y al ocultarse la página. Lo que llega de Cofianza se muestra, salvo mientras se escribe aquí.
 */
function Observacion({
  valor,
  onGuardar,
  etiqueta = 'Observación',
  siempre = false,
}: {
  valor: string | null
  onGuardar: (v: string | null) => void
  etiqueta?: string
  /** Abierta aunque esté vacía (la descripción de una diferencia, 7.2). */
  siempre?: boolean
}) {
  const id = useId()
  const [abierta, setAbierta] = useState(Boolean(valor))
  // Solo al abrirla con el botón: una observación que ya estaba no se roba el foco.
  const [enfocar, setEnfocar] = useState(false)
  const [texto, setTexto] = useState(valor ?? '')
  const [escribiendo, setEscribiendo] = useState(false)
  const [visto, setVisto] = useState(valor)
  if (valor !== visto) {
    setVisto(valor)
    if (!escribiendo) {
      setTexto(valor ?? '')
      if (valor) setAbierta(true)
    }
  }
  const guardar = () => {
    const limpio = texto.trim() || null
    if (limpio !== (valor ?? null)) onGuardar(limpio)
  }
  const { programar, ya } = useGuardadoAlEscribir(guardar)
  if (!abierta && !siempre) {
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
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-xs font-medium text-gray-600">
        {etiqueta}
      </label>
      <textarea
        id={id}
        value={texto}
        maxLength={LARGO_OBSERVACION}
        rows={2}
        autoFocus={enfocar}
        onFocus={() => setEscribiendo(true)}
        onChange={(e) => {
          setTexto(e.target.value)
          programar()
        }}
        onBlur={() => {
          setEscribiendo(false)
          ya()
        }}
        className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-base focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/30 sm:text-sm"
      />
    </div>
  )
}

/** 7.1: cómo quedó en la entrada («Bueno, limpio · 2»), con su observación y sus fotos. */
function EnLaEntrada({ el, onVerFoto }: { el: ElementoVista; onVerFoto: (f: FotoVista) => void }) {
  const e = el.entrada
  if (!e) return <p className="rounded-lg bg-gray-50 px-3 py-2 text-xs text-gray-600">No estaba en la entrada.</p>
  const estado = ESTADOS_ELEMENTO.find((x) => x.id === e.estado)?.nombre
  const limpieza = LIMPIEZAS.find((x) => x.id === e.limpieza)?.nombre?.toLowerCase()
  const fotos: FotoVista[] = e.fotos.map((f) => ({
    id: f.id,
    url: f.url,
    miniatura: f.url_miniatura ?? null,
    estado: 'en_cofianza',
    capturada_en: f.capturada_en,
  }))
  return (
    <div className="space-y-2 rounded-lg bg-gray-50 px-3 py-2">
      <p className="text-xs text-gray-700">
        <span className="font-medium text-gray-900">En la entrada:</span>{' '}
        {[estado, limpieza].filter(Boolean).join(', ') || 'sin dato'} · cantidad {e.cantidad}
        {e.observacion ? `. ${e.observacion}` : ''}
      </p>
      {fotos.length > 0 && (
        <FotosFila fotos={fotos} editable={false} nombre={`${el.nombre} en la entrada`} onVer={onVerFoto} onQuitar={() => undefined} />
      )}
      <ObservacionesEntrada observaciones={el.observaciones_entrada} nombre={el.nombre} onVerFoto={onVerFoto} />
    </div>
  )
}

export function ElementoCaptura({ el, comparativo = false, editable, onCambiar, onTomarFoto, onVerFoto, onQuitarFoto }: Props) {
  const nombreGrupo = useId()
  const fotosQueCuentan = el.fotos.filter((f) => f.estado !== 'rechazada').length
  const diferencia = comparativo && esDiferencia(el.comparacion) ? el.comparacion : null
  // 7.7: en la corrección de una SALIDA, una diferencia que ya estaba solo se deja igual o se quita.
  const marcaCambiada = diferencia ? diferenciaCambiada(diferencia, el.comparacion_previa) : null
  const faltaFoto = el.revisado && (comparativo ? diferencia !== null : necesitaFotoPropia(el)) && fotosQueCuentan === 0
  const porConfirmar = !comparativo && el.precargado && !el.revisado && el.estado !== null && el.limpieza !== null
  const nombreEstado = ESTADOS_ELEMENTO.find((e) => e.id === el.estado)?.nombre
  const nombreLimpieza = LIMPIEZAS.find((l) => l.id === el.limpieza)?.nombre
  const falta = faltaParaRevisar(el, comparativo)
  // Tocar la opción ya marcada confirma lo que hay, si con eso queda completo (lo precargado, 3.4).
  const confirmarMarcada = () => {
    if (el.revisado) return
    if (comparativo ? el.comparacion : el.estado !== null && el.limpieza !== null) onCambiar({ revisado: true })
  }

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
          <span className="shrink-0 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800">
            {falta.charAt(0).toUpperCase() + falta.slice(1)}
          </span>
        )}
      </div>

      {comparativo && <EnLaEntrada el={el} onVerFoto={onVerFoto} />}

      {editable && comparativo ? (
        <>
          <Opciones
            leyenda="Frente a la entrada"
            nombre={`${nombreGrupo}-comparacion`}
            opciones={COMPARACIONES}
            valor={el.comparacion ?? null}
            onElegir={(comparacion) => onCambiar({ comparacion })}
            onTocarMarcada={confirmarMarcada}
            columnas="grid-cols-2 sm:grid-cols-3"
          />
          {diferencia && el.diferencia_previa === false && (
            <p className="text-xs font-medium text-red-700" role="alert">
              La salida que esta versión corrige no tenía una diferencia aquí: una corrección no puede agregarla.
            </p>
          )}
          {diferencia && el.diferencia_previa !== false && marcaCambiada && (
            <p className="text-xs font-medium text-red-700" role="alert">
              {marcaCambiada.charAt(0).toUpperCase() + marcaCambiada.slice(1)}.
            </p>
          )}
          <Observacion
            key={diferencia ?? 'sin-diferencia'}
            valor={el.observacion}
            etiqueta={diferencia ? `Describa ${NOMBRE_DIFERENCIA[diferencia]}` : 'Observación'}
            siempre={diferencia !== null}
            onGuardar={(observacion) => onCambiar({ observacion })}
          />
        </>
      ) : editable ? (
        <>
          {porConfirmar && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-gray-50 px-3 py-2">
              <p className="text-xs text-gray-700">
                Viene del último inventario en firme: {nombreEstado?.toLowerCase()}, {nombreLimpieza?.toLowerCase()}. Si sigue
                igual, toque «Sin cambios».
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
            onTocarMarcada={confirmarMarcada}
            columnas="grid-cols-2 sm:grid-cols-4"
          />
          <Opciones
            leyenda="Limpieza"
            nombre={`${nombreGrupo}-limpieza`}
            opciones={LIMPIEZAS}
            valor={el.limpieza}
            onElegir={(limpieza) => onCambiar({ limpieza })}
            onTocarMarcada={confirmarMarcada}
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
          {el.cantidad === 0 && (
            <p className="text-xs text-gray-600">
              Si no existe en este inmueble, déjelo en 0 y escríbalo en la observación. El estado y la limpieza se piden igual
              para cerrar.
            </p>
          )}
          <Observacion valor={el.observacion} onGuardar={(observacion) => onCambiar({ observacion })} />
        </>
      ) : comparativo ? (
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
          <dt className="text-gray-600">Frente a la entrada</dt>
          <dd className={cn(diferencia ? 'font-medium text-red-800' : 'text-gray-900')}>
            {el.comparacion ? NOMBRE_COMPARACION[el.comparacion] : 'Sin dato'}
          </dd>
          {el.observacion && (
            <>
              <dt className="text-gray-600">{diferencia ? 'Descripción' : 'Observación'}</dt>
              <dd className="whitespace-pre-line text-gray-900">{el.observacion}</dd>
            </>
          )}
        </dl>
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
      {faltaFoto &&
        (diferencia ? (
          <p className="text-xs font-medium text-amber-800">
            Necesita al menos una foto nueva que muestre {NOMBRE_DIFERENCIA[diferencia]}.
          </p>
        ) : (
          <p className="text-xs font-medium text-amber-800">
            Necesita al menos una foto porque{' '}
            {[...(el.estado && el.estado !== 'bueno' ? [POR_ESTADO[el.estado]] : []), ...(el.limpieza === 'requiere_limpieza' ? ['requiere limpieza'] : [])].join(' y ')}.
          </p>
        ))}
      {editable && diferencia && !el.observacion?.trim() && (
        <p className="text-xs font-medium text-amber-800">Falta describir {NOMBRE_DIFERENCIA[diferencia]}.</p>
      )}
    </li>
  )
}
