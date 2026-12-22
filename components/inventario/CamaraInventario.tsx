'use client'

/**
 * Cámara en vivo de la captura del inventario (5.2 a 5.4): nada de galería ni archivos. Cada foto se guarda en el
 * celular con su huella, la hora, la ubicación y el dispositivo, y se envía cuando haya señal. Sin permiso de
 * ubicación no se toma ninguna. En la SALIDA y la INSPECCION se puede ver la foto de la entrada como referencia (7.1),
 * para tomar la nueva desde el mismo ángulo.
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import { IconCamera, IconChevronLeft, IconChevronRight, IconImage, IconLoader, IconMapPin, IconRefresh } from '@/components/icons'
import { Button, buttonClasses } from '@/components/ui/Button'
import {
  SIN_PERMISO_UBICACION_CAMARA,
  SIN_POSICION,
  SIN_UBICACION,
  encenderCamara,
  mensajeCamara,
  mensajeGuardado,
  miniatura,
  tomarCuadro,
  vigilarUbicacion,
} from '@/lib/inventario/camara'
import { plural } from '@/lib/inventario/reglas'
import type { NuevaFoto } from '@/hooks/useCapturaInventario'
import { useCerrarConAtras, useTrampaFoco } from '@/hooks/useTrampaFoco'
import type { IUbicacion } from '@/types/inventario'

/** 'pausada': iOS la deja en negro o congelada (p. ej. al volver de otra aplicación); no se deja tomar la foto. */
type EstadoCamara = 'encendiendo' | 'encendida' | 'pausada' | 'apagada'

interface Props {
  /** Qué se fotografía («Sala · fotos generales», «Sala · Piso»…). */
  titulo: string
  ladoMaximo: number
  onGuardar: (foto: Omit<NuevaFoto, 'destino' | 'destino_id'>) => Promise<void>
  onCerrar: () => void
  /** Lo que se anuncia al tomar una foto. En la captura queda guardada en el celular; en otros usos, solo tomada. */
  textoTomada?: string
  /** 7.1: las fotos de la entrada de lo mismo (SALIDA e INSPECCION). Necesitan conexión para verse. */
  referencias?: Array<{ id: string; url: string | null }>
}

/** La foto de la entrada en grande, sobre la cámara (sin conexión no carga). */
function Referencia({
  fotos,
  indice,
  onCambiar,
  onCerrar,
}: {
  fotos: Array<{ id: string; url: string | null }>
  indice: number
  onCambiar: (i: number) => void
  onCerrar: () => void
}) {
  const [rota, setRota] = useState<string | null>(null)
  const volverRef = useRef<HTMLButtonElement>(null)
  const foto = fotos[indice]
  // Al abrirla, el foco pasa aquí (el botón que la abrió desaparece).
  useEffect(() => volverRef.current?.focus(), [])
  return (
    <div className="absolute inset-0 flex flex-col bg-black">
      <p className="px-4 py-2 text-center text-sm">
        Foto de la entrada{fotos.length > 1 ? ` (${indice + 1} de ${fotos.length})` : ''}
      </p>
      <div className="flex min-h-0 flex-1 items-center justify-center p-2">
        {foto?.url && rota !== foto.id ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={foto.url} alt="Foto de la entrada" className="max-h-full max-w-full object-contain" onError={() => setRota(foto.id)} />
        ) : (
          <p className="px-6 text-center text-sm">
            {foto?.url
              ? 'No se pudo cargar la foto de la entrada. Revise la conexión y vuelva a intentarlo en un momento.'
              : 'La foto de la entrada no se puede mostrar sin conexión.'}
          </p>
        )}
      </div>
      <div className="flex items-center justify-center gap-2 px-4 py-2">
        {fotos.length > 1 && (
          <Button
            variante="secondary"
            tamano="sm"
            className="min-h-11"
            onClick={() => onCambiar((indice + fotos.length - 1) % fotos.length)}
            aria-label="Foto anterior de la entrada"
          >
            <IconChevronLeft className="h-4 w-4" aria-hidden />
          </Button>
        )}
        <button ref={volverRef} type="button" className={buttonClasses('secondary', 'sm', 'min-h-11')} onClick={onCerrar}>
          Volver a la cámara
        </button>
        {fotos.length > 1 && (
          <Button
            variante="secondary"
            tamano="sm"
            className="min-h-11"
            onClick={() => onCambiar((indice + 1) % fotos.length)}
            aria-label="Foto siguiente de la entrada"
          >
            <IconChevronRight className="h-4 w-4" aria-hidden />
          </Button>
        )}
      </div>
    </div>
  )
}

export function CamaraInventario({
  titulo,
  ladoMaximo,
  onGuardar,
  onCerrar,
  textoTomada = 'Foto guardada en el celular',
  referencias = [],
}: Props) {
  const raizRef = useRef<HTMLDivElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const disparadorRef = useRef<HTMLButtonElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const ubicacionRef = useRef<IUbicacion | null>(null)
  // Candado contra el doble toque mientras se guarda la anterior.
  const tomandoRef = useRef(false)
  const [camara, setCamara] = useState<EstadoCamara>('encendiendo')
  const [ubicacion, setUbicacion] = useState<IUbicacion | null>(null)
  const [sinPermisoUbicacion, setSinPermisoUbicacion] = useState(false)
  // El celular no da la posición (la ubicación del celular apagada): se avisa hasta que llegue una.
  // Por qué todavía no hay posición (ubicación apagada o señal débil), o null.
  const [sinPosicion, setSinPosicion] = useState<string | null>(null)
  const [tomando, setTomando] = useState(false)
  const [tomadas, setTomadas] = useState(0)
  const [falla, setFalla] = useState<string | null>(null)
  const [aviso, setAviso] = useState('')
  const [intento, setIntento] = useState(0)
  // 7.1: la foto de la entrada que se está viendo en grande (null = la cámara).
  const [viendoEntrada, setViendoEntrada] = useState<number | null>(null)
  // Al volver de la foto de la entrada el foco va al disparador, pero solo cuando ya se habilitó (antes, focus() no hace nada).
  const focoAlDisparador = useRef(false)
  useEffect(() => {
    if (viendoEntrada === null && focoAlDisparador.current) {
      focoAlDisparador.current = false
      disparadorRef.current?.focus()
    }
  }, [viendoEntrada])

  const apagar = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
  }, [])

  // La ubicación se sigue mientras la cámara está abierta: cada foto lleva la última. Al abrirla de nuevo se pide otra
  // vez (si se dio el permiso o se encendió la ubicación en los ajustes, ya funciona).
  useEffect(
    () =>
      vigilarUbicacion(
        (u) => {
          ubicacionRef.current = u
          setUbicacion(u)
          setSinPermisoUbicacion(false)
          setSinPosicion(null)
        },
        () => setSinPermisoUbicacion(true),
        (mensaje) => setSinPosicion(mensaje),
      ),
    [],
  )

  useEffect(() => {
    let vivo = true
    encenderCamara(ladoMaximo).then(
      async (stream) => {
        if (!vivo) {
          stream.getTracks().forEach((t) => t.stop())
          return
        }
        streamRef.current = stream
        // iOS apaga la cámara al pasar a otra aplicación: se ofrece encenderla de nuevo.
        const pista = stream.getVideoTracks()[0]
        pista?.addEventListener('ended', () => setCamara('apagada'))
        pista?.addEventListener('mute', () => setCamara((c) => (c === 'encendida' ? 'pausada' : c)))
        pista?.addEventListener('unmute', () => setCamara((c) => (c === 'pausada' ? 'encendida' : c)))
        if (videoRef.current) {
          videoRef.current.srcObject = stream
          await videoRef.current.play().catch(() => undefined)
        }
        setCamara('encendida')
        setFalla(null)
        disparadorRef.current?.focus()
      },
      (e) => {
        if (!vivo) return
        setCamara('apagada')
        setFalla(mensajeCamara(e))
      },
    )
    return () => {
      vivo = false
      apagar()
    }
  }, [apagar, intento, ladoMaximo])

  useTrampaFoco(raizRef, onCerrar)
  // El botón atrás del celular cierra la cámara (no saca de la captura).
  useCerrarConAtras(onCerrar)

  useEffect(() => {
    // Al volver desde la caché del navegador (atrás/adelante) el video queda detenido: se pide encenderla de nuevo.
    const alSalir = () => {
      apagar()
      setCamara('apagada')
    }
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('pagehide', alSalir)
    return () => {
      document.body.style.overflow = overflow
      window.removeEventListener('pagehide', alSalir)
    }
  }, [apagar])

  const encenderDeNuevo = () => {
    apagar()
    setCamara('encendiendo')
    setFalla(null)
    setIntento((n) => n + 1)
  }

  // Sin permiso o con la ubicación del celular apagada no se puede tomar ninguna foto: se dice qué hacer.
  const avisoUbicacion = sinPermisoUbicacion ? SIN_PERMISO_UBICACION_CAMARA : !ubicacion && sinPosicion ? sinPosicion : null

  const tomar = async () => {
    const video = videoRef.current
    if (!video || tomandoRef.current) return
    const donde = ubicacionRef.current
    if (!donde) {
      // Sin permiso o con la ubicación apagada, el aviso ya está a la vista.
      setFalla(avisoUbicacion ? null : SIN_UBICACION)
      return
    }
    tomandoRef.current = true
    setTomando(true)
    setFalla(null)
    try {
      const capturada_en = new Date().toISOString()
      const [cuadro, mini] = await Promise.all([tomarCuadro(video, ladoMaximo), miniatura(video)])
      await onGuardar({ cuadro, miniatura: mini, ubicacion: donde, capturada_en })
      setTomadas((n) => n + 1)
      setAviso(`${textoTomada} (${tomadas + 1}).`)
    } catch (e) {
      setFalla(mensajeGuardado(e))
    } finally {
      tomandoRef.current = false
      setTomando(false)
    }
  }

  const ubicacionTexto = sinPermisoUbicacion
    ? 'Sin permiso de ubicación'
    : ubicacion
      ? `Ubicación lista (±${Math.round(ubicacion.precision)} m)`
      : sinPosicion === SIN_POSICION
        ? 'Sin ubicación'
        : 'Buscando la ubicación…'

  return (
    <div
      ref={raizRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={`Cámara: ${titulo}`}
      className="fixed inset-0 z-50 flex flex-col bg-black text-white focus:outline-none"
    >
      <div className="flex items-center gap-3 px-4 pb-2 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{titulo}</p>
          <p className="text-xs text-white/70">{tomadas > 0 ? `${plural(tomadas, 'foto tomada', 'fotos tomadas')}` : 'Apunte y toque el botón'}</p>
        </div>
        <Button variante="secondary" tamano="sm" className="min-h-11 px-4" onClick={onCerrar}>
          Listo
        </Button>
      </div>

      <div className="relative min-h-0 flex-1">
        <video ref={videoRef} playsInline muted className="h-full w-full object-contain" />
        {viendoEntrada !== null && referencias.length > 0 && (
          <Referencia
            fotos={referencias}
            indice={Math.min(viendoEntrada, referencias.length - 1)}
            onCambiar={setViendoEntrada}
            onCerrar={() => {
              focoAlDisparador.current = true
              setViendoEntrada(null)
            }}
          />
        )}
        {camara !== 'encendida' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-6 text-center">
            {camara === 'encendiendo' ? (
              <>
                <IconLoader className="h-6 w-6 animate-spin" aria-hidden />
                <p className="text-sm">Encendiendo la cámara…</p>
              </>
            ) : (
              <>
                <p className="text-sm">
                  {camara === 'pausada' ? 'La cámara quedó en pausa.' : (falla ?? 'La cámara se apagó.')}
                </p>
                <Button variante="secondary" tamano="lg" onClick={encenderDeNuevo}>
                  <IconRefresh className="h-5 w-5" aria-hidden />
                  Encender la cámara
                </Button>
              </>
            )}
          </div>
        )}
      </div>

      <div className="space-y-3 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
        <p className={`flex items-center justify-center gap-1.5 text-xs ${avisoUbicacion ? 'text-red-300' : 'text-white/80'}`}>
          <IconMapPin className="h-4 w-4" aria-hidden />
          {ubicacionTexto}
        </p>
        {avisoUbicacion && (
          <p role="alert" className="text-center text-sm text-red-200">
            {avisoUbicacion}
          </p>
        )}
        {falla && camara === 'encendida' && (
          <p role="alert" className="text-center text-sm text-red-200">
            {falla}
          </p>
        )}
        <p aria-live="polite" className="sr-only">
          {aviso}
        </p>
        <div className="relative flex justify-center">
          {referencias.length > 0 && viendoEntrada === null && (
            <button
              type="button"
              onClick={() => setViendoEntrada(0)}
              className="absolute left-0 top-1/2 flex min-h-11 -translate-y-1/2 items-center gap-1.5 rounded-lg bg-white/15 px-3 py-2 text-xs font-medium hover:bg-white/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <IconImage className="h-4 w-4" aria-hidden />
              Ver entrada
            </button>
          )}
          <button
            ref={disparadorRef}
            type="button"
            onClick={() => void tomar()}
            disabled={camara !== 'encendida' || tomando || viendoEntrada !== null}
            aria-label="Tomar foto"
            className="flex h-20 w-20 items-center justify-center rounded-full border-4 border-white bg-white/20 transition active:scale-95 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary-400"
          >
            {tomando ? <IconLoader className="h-7 w-7 animate-spin" aria-hidden /> : <IconCamera className="h-8 w-8" aria-hidden />}
          </button>
        </div>
      </div>
    </div>
  )
}
