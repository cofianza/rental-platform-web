/**
 * Prueba de aceptación sin conexión del módulo de inventario (documento técnico v1.1, numeral 2.3 y caso 16):
 * 60 fotos con la cámara en vivo y sin internet, cerrar y volver a abrir el navegador, reconectar y comprobar que
 * todas llegan con sus datos y sin cambios. Página interna de Cofianza: no aparece en ningún menú.
 */

'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { Button } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import {
  IconAlertTriangle,
  IconCamera,
  IconCheckCircle,
  IconInfo,
  IconLoader,
  IconMapPin,
  IconRefresh,
  IconTrash,
  IconUpload,
} from '@/components/icons'
import { useInventarioPrueba, type Ubicacion } from '@/hooks/useInventarioPrueba'
import { FOTOS_DE_LA_PRUEBA, huellaSha256, tomarCuadro } from '@/lib/inventarioPrueba/captura'
import { RUTA_PAGINA } from '@/lib/inventarioPrueba/sinConexion'
import { cn } from '@/lib/utils'
import type { FotoPrueba } from '@/types/inventarioPrueba'

type EstadoCamara = 'apagada' | 'encendiendo' | 'encendida'

const numero = (n: number, decimales = 0) => n.toLocaleString('es-CO', { maximumFractionDigits: decimales })

/** «1 foto llegó» / «3 fotos llegaron». */
const cuantasFotos = (n: number, singular: string, plural: string) => (n === 1 ? `1 foto ${singular}` : `${n} fotos ${plural}`)

function mensajeCamara(e: unknown): string {
  const nombre = e instanceof DOMException ? e.name : ''
  if (nombre === 'NotAllowedError') return 'Sin permiso para usar la cámara. Actívelo en los ajustes del navegador y vuelva a intentarlo.'
  if (nombre === 'NotFoundError' || nombre === 'OverconstrainedError') return 'Este teléfono no tiene una cámara disponible.'
  if (nombre === 'NotReadableError') return 'Otra aplicación está usando la cámara. Ciérrela y vuelva a intentarlo.'
  return 'No se pudo encender la cámara. Vuelva a intentarlo.'
}

function mensajeGuardado(e: unknown): string {
  if (e instanceof DOMException && e.name === 'QuotaExceededError') {
    return 'El teléfono no tiene espacio para guardar más fotos. La prueba no se puede completar así.'
  }
  return e instanceof Error ? e.message : 'No se pudo guardar la foto en el teléfono.'
}

/** Pide la ubicación y la sigue mientras dure la prueba. Sin permiso, la prueba no empieza (5.4). */
function vigilarUbicacion(
  alMoverse: (u: Ubicacion) => void,
  alNegar: () => void,
): { id: number; permiso: Promise<'concedido' | 'negado'> } {
  let responder: (r: 'concedido' | 'negado') => void = () => {}
  const permiso = new Promise<'concedido' | 'negado'>((resolve) => {
    responder = resolve
  })
  const id = navigator.geolocation.watchPosition(
    (p) => {
      alMoverse({ lat: p.coords.latitude, lng: p.coords.longitude, precision: p.coords.accuracy })
      responder('concedido')
    },
    (err) => {
      if (err.code === err.PERMISSION_DENIED) {
        alNegar()
        responder('negado')
      } else {
        // Con permiso pero todavía sin posición (sin señal de GPS): la prueba sigue y la foto queda sin ubicación.
        responder('concedido')
      }
    },
    { enableHighAccuracy: true, maximumAge: 30_000, timeout: 30_000 },
  )
  return { id, permiso }
}

export function PruebaSinConexion() {
  const prueba = useInventarioPrueba()
  const { fotos, guardarNueva } = prueba
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const vigilanciaRef = useRef<number | null>(null)
  const ubicacionRef = useRef<Ubicacion | null>(null)
  // Candado contra el doble toque: con estado de React, dos toques seguidos podrían numerar dos fotos igual.
  const tomandoRef = useRef(false)
  const [camara, setCamara] = useState<EstadoCamara>('apagada')
  const [ubicacion, setUbicacion] = useState<Ubicacion | null>(null)
  const [ubicacionNegada, setUbicacionNegada] = useState(false)
  const [tomando, setTomando] = useState(false)
  const [falla, setFalla] = useState<string | null>(null)
  const [ultimaVista, setUltimaVista] = useState<string | null>(null)
  const [confirmarBorrar, setConfirmarBorrar] = useState(false)
  const [borrando, setBorrando] = useState(false)

  const apagar = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
    if (vigilanciaRef.current !== null) navigator.geolocation.clearWatch(vigilanciaRef.current)
    vigilanciaRef.current = null
    setCamara('apagada')
  }, [])

  useEffect(() => {
    window.addEventListener('pagehide', apagar)
    return () => {
      window.removeEventListener('pagehide', apagar)
      apagar()
    }
  }, [apagar])

  // La vista previa de la última foto: una sola imagen en memoria (60 en pantalla agotan la memoria del iPhone).
  useEffect(() => {
    return () => {
      if (ultimaVista) URL.revokeObjectURL(ultimaVista)
    }
  }, [ultimaVista])

  const iniciar = async () => {
    setFalla(null)
    if (!('geolocation' in navigator)) {
      setFalla('Este navegador no da la ubicación del teléfono: la prueba no puede empezar.')
      return
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setFalla('Este navegador no permite usar la cámara en vivo.')
      return
    }
    setCamara('encendiendo')
    setUbicacionNegada(false)
    const { id, permiso } = vigilarUbicacion(
      (u) => {
        ubicacionRef.current = u
        setUbicacion(u)
      },
      () => setUbicacionNegada(true),
    )
    vigilanciaRef.current = id
    if ((await permiso) === 'negado') {
      apagar()
      setFalla('Sin permiso de ubicación la prueba no puede empezar. Actívelo en los ajustes del navegador y vuelva a intentarlo.')
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1440 } },
        audio: false,
      })
      streamRef.current = stream
      // iOS apaga la cámara al pasar a otra aplicación: se apaga todo y se vuelve a encender con el botón.
      stream.getVideoTracks()[0]?.addEventListener('ended', apagar)
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        await videoRef.current.play().catch(() => {})
      }
      setCamara('encendida')
    } catch (e) {
      apagar()
      setFalla(mensajeCamara(e))
    }
  }

  const reintentar = () => {
    apagar()
    void iniciar()
  }

  const tomarFoto = async () => {
    if (!videoRef.current || tomandoRef.current) return
    tomandoRef.current = true
    setTomando(true)
    setFalla(null)
    try {
      const bytes = await tomarCuadro(videoRef.current)
      const sha256 = await huellaSha256(bytes)
      await guardarNueva(bytes, sha256, ubicacionRef.current)
      setUltimaVista(URL.createObjectURL(new Blob([bytes], { type: 'image/jpeg' })))
    } catch (e) {
      setFalla(mensajeGuardado(e))
    } finally {
      tomandoRef.current = false
      setTomando(false)
    }
  }

  const borrar = async () => {
    setBorrando(true)
    try {
      await prueba.empezarDeNuevo()
      setUltimaVista(null)
      setConfirmarBorrar(false)
    } catch {
      setFalla('No se pudieron borrar las fotos del teléfono.')
    } finally {
      setBorrando(false)
    }
  }

  const cuenta = useMemo(() => {
    const recibidas = fotos.filter((f) => f.estado === 'recibida')
    const rechazadas = fotos.filter((f) => f.estado === 'rechazada')
    return {
      total: fotos.length,
      pendientes: fotos.filter((f) => f.estado === 'pendiente').length,
      recibidas: recibidas.length,
      rechazadas,
      conInternet: fotos.filter((f) => !f.tomada_sin_conexion).length,
      // Lo que dice la API de cada foto que llegó; las que faltan por subir, por lo guardado en el teléfono.
      sinDatos:
        recibidas.filter((f) => !f.veredicto?.datos_completos).length +
        fotos.filter((f) => f.estado === 'pendiente' && (f.lat === undefined || f.lng === undefined)).length,
      relojDesfasado: recibidas.filter((f) => f.veredicto?.reloj_desfasado).length,
    }
  }, [fotos])

  const listas = cuenta.total >= FOTOS_DE_LA_PRUEBA
  const requisitos = {
    sinInternet: listas && cuenta.conInternet === 0,
    reabierta: prueba.reabierta,
    sinCambios: listas && cuenta.recibidas === cuenta.total,
    conDatos: listas && cuenta.sinDatos === 0,
  }
  const superada = requisitos.sinInternet && requisitos.reabierta && requisitos.sinCambios && requisitos.conDatos
  // Ya no se puede cumplir: alguna foto falló, o se subieron todas sin haber reabierto la página.
  const noSuperada =
    cuenta.rechazadas.length > 0 ||
    cuenta.conInternet > 0 ||
    cuenta.sinDatos > 0 ||
    (listas && cuenta.pendientes === 0 && !requisitos.reabierta)
  const cargando = prueba.cargando

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold text-gray-900">Prueba sin conexión del inventario</h1>
        <p className="mt-2 text-sm text-gray-600">
          Prueba interna de Cofianza. Sirve para comprobar que el teléfono guarda {FOTOS_DE_LA_PRUEBA} fotos sin internet
          y que, al volver la conexión, llegan con sus datos y sin cambios. Cofianza no guarda las fotos: el servidor solo
          revisa que lleguen iguales.
        </p>
      </div>

      <section aria-labelledby="estado-prueba" className="rounded-xl border border-gray-200 bg-white p-4">
        <h2 id="estado-prueba" className="text-sm font-semibold text-gray-900">
          Estado del teléfono
        </h2>
        <ul className="mt-3 space-y-2 text-sm">
          <LineaEstado ok={prueba.enLinea} texto={prueba.enLinea ? 'Con internet' : 'Sin internet'} neutro />
          {prueba.listaSinConexion === null ? (
            <LineaEstado cargando texto="Preparando la página para usarla sin internet…" />
          ) : prueba.listaSinConexion ? (
            <LineaEstado ok texto="Lista para abrir sin internet" />
          ) : (
            <LineaEstado
              ok={false}
              texto={
                prueba.enLinea
                  ? 'Este navegador no dejó guardar la página para usarla sin internet. Ábrala en Safari (iPhone) o Chrome (Android), no desde otra aplicación.'
                  : 'Todavía no abre sin internet: ábrala una vez con conexión y espere el aviso «Lista para abrir sin internet».'
              }
            />
          )}
          {prueba.persistente !== null && (
            <LineaEstado
              ok={prueba.persistente}
              texto={
                prueba.persistente
                  ? 'El navegador conservará las fotos aunque le falte espacio'
                  : 'El navegador no garantizó conservar las fotos si le falta espacio'
              }
            />
          )}
          {prueba.espacio && (
            <li className="flex items-start gap-2 text-gray-600">
              <IconInfo size={18} className="mt-0.5 shrink-0 text-gray-400" />
              <span>
                Espacio usado: {numero(prueba.espacio.usadoMb, 1)} MB de {numero(prueba.espacio.cuotaMb)} MB
              </span>
            </li>
          )}
        </ul>
      </section>

      <section aria-labelledby="pasos-prueba" className="rounded-xl border border-gray-200 bg-white p-4">
        <h2 id="pasos-prueba" className="text-sm font-semibold text-gray-900">
          Cómo hacer la prueba
        </h2>
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-gray-700">
          <li>
            Con internet, abra esta página en el navegador del teléfono (Safari en iPhone, Chrome en Android), guárdela en
            favoritos y espere el aviso «Lista para abrir sin internet».
          </li>
          <li>Ponga el teléfono en modo avión.</li>
          <li>Toque «Iniciar prueba», acepte la ubicación y la cámara, y tome {FOTOS_DE_LA_PRUEBA} fotos.</li>
          <li>
            Cierre el navegador del todo (también de las aplicaciones abiertas) y vuelva a abrir esta página desde
            favoritos, todavía sin internet. Las fotos deben seguir ahí.
          </li>
          <li>
            Quite el modo avión con esta página abierta. Las fotos se suben solas; si no, toque «Subir ahora». Para
            subirlas hace falta haber entrado con una cuenta de administrador.
          </li>
        </ol>
        <p className="mt-3 text-xs text-gray-500">
          Hágala en un iPhone y en un Android de gama media. Si falla en el iPhone, avísele a Gerencia antes de seguir con el
          módulo.
        </p>
      </section>

      <section aria-labelledby="camara-prueba" className="space-y-3">
        <h2 id="camara-prueba" className="sr-only">
          Cámara
        </h2>
        <div
          className={cn(
            'relative overflow-hidden rounded-xl bg-ink-900',
            camara === 'apagada' ? 'hidden' : 'aspect-[3/4] sm:aspect-video',
          )}
        >
          <video ref={videoRef} playsInline muted autoPlay className="h-full w-full object-cover" />
          {camara === 'encendiendo' && (
            <div className="absolute inset-0 flex items-center justify-center text-white">
              <IconLoader size={28} className="animate-spin" />
            </div>
          )}
        </div>

        {camara === 'encendiendo' && (
          <p role="status" className="text-sm text-gray-600">
            Pidiendo la ubicación y la cámara… Sin internet, la ubicación puede tardar hasta 30 segundos.
          </p>
        )}

        {camara === 'encendida' && ubicacionNegada ? (
          <>
            <p role="alert" className="flex items-start gap-2 rounded-lg bg-red-50 p-3 text-sm text-red-800">
              <IconAlertTriangle size={18} className="mt-0.5 shrink-0" />
              Se quitó el permiso de ubicación. Actívelo en los ajustes del navegador y toque «Volver a intentar». Las fotos
              tomadas siguen guardadas.
            </p>
            <Button tamano="lg" className="w-full" onClick={reintentar}>
              <IconRefresh size={20} />
              Volver a intentar
            </Button>
          </>
        ) : camara === 'encendida' ? (
          <>
            <Button tamano="lg" className="w-full" onClick={tomarFoto} disabled={tomando}>
              {tomando ? <IconLoader size={20} className="animate-spin" /> : <IconCamera size={20} />}
              {tomando ? 'Guardando…' : `Tomar foto · lleva ${cuenta.total} de ${FOTOS_DE_LA_PRUEBA}`}
            </Button>
            {listas && (
              <p className="text-sm font-medium text-primary-800">
                Ya tomó las {FOTOS_DE_LA_PRUEBA}: siga con el paso 4 (cerrar el navegador y volver a abrir la página).
              </p>
            )}
            <p className="flex items-start gap-2 text-xs text-gray-600">
              <IconMapPin size={16} className="mt-0.5 shrink-0 text-gray-400" />
              {ubicacion
                ? `Ubicación con precisión de ${numero(ubicacion.precision)} m`
                : 'Buscando la ubicación… Las fotos que tome mientras tanto quedan sin ubicación.'}
            </p>
          </>
        ) : (
          <Button tamano="lg" className="w-full" onClick={iniciar} disabled={camara === 'encendiendo' || cargando}>
            <IconCamera size={20} />
            {cuenta.total > 0 ? 'Seguir tomando fotos' : 'Iniciar prueba'}
          </Button>
        )}

        {falla && (
          <p role="alert" className="flex items-start gap-2 rounded-lg bg-red-50 p-3 text-sm text-red-800">
            <IconAlertTriangle size={18} className="mt-0.5 shrink-0" />
            {falla}
          </p>
        )}

        {ultimaVista && (
          // eslint-disable-next-line @next/next/no-img-element -- foto local (blob:) recién tomada, no pasa por el optimizador
          <img src={ultimaVista} alt={`Foto ${cuenta.total}, la última que tomó`} className="h-24 w-auto rounded-lg border border-gray-200" />
        )}
      </section>

      <section aria-labelledby="resultado-prueba" className="rounded-xl border border-gray-200 bg-white p-4">
        <h2 id="resultado-prueba" className="text-sm font-semibold text-gray-900">
          Resultado
        </h2>
        <dl className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
          <Cifra etiqueta="Tomadas" valor={cuenta.total} cargando={cargando} />
          <Cifra etiqueta="Por subir" valor={cuenta.pendientes} cargando={cargando} />
          <Cifra etiqueta="Llegaron sin cambios" valor={cuenta.recibidas} cargando={cargando} />
          <Cifra etiqueta="Rechazadas" valor={cuenta.rechazadas.length} cargando={cargando} alerta={cuenta.rechazadas.length > 0} />
        </dl>

        {cuenta.total > 0 && (
          <ul className="mt-4 space-y-2 text-sm" aria-label="Requisitos de la prueba">
            <LineaEstado
              ok={requisitos.sinInternet}
              texto={
                cuenta.conInternet > 0
                  ? `${cuantasFotos(cuenta.conInternet, 'se tomó', 'se tomaron')} con internet: repita la prueba en modo avión.`
                  : `Tomadas sin internet: ${cuenta.total} de ${FOTOS_DE_LA_PRUEBA}`
              }
            />
            <LineaEstado
              ok={requisitos.reabierta}
              texto={
                requisitos.reabierta
                  ? 'La página se volvió a abrir con las fotos guardadas'
                  : 'Falta cerrar el navegador y volver a abrir la página antes de subir las fotos (paso 4)'
              }
            />
            <LineaEstado
              ok={requisitos.sinCambios}
              texto={`Llegaron sin cambios: ${cuenta.recibidas} de ${Math.max(cuenta.total, FOTOS_DE_LA_PRUEBA)}`}
            />
            <LineaEstado
              ok={requisitos.conDatos}
              texto={
                cuenta.sinDatos > 0
                  ? `${cuantasFotos(cuenta.sinDatos, 'quedó', 'quedaron')} sin ubicación: el teléfono no tenía posición al ${cuenta.sinDatos === 1 ? 'tomarla' : 'tomarlas'}. Repita la prueba donde haya señal de GPS (cerca de una ventana o al aire libre).`
                  : 'Todas con ubicación y precisión'
              }
            />
          </ul>
        )}

        {cuenta.relojDesfasado > 0 && (
          <p className="mt-3 text-xs text-gray-600">
            En {cuenta.relojDesfasado === 1 ? '1 foto' : `${cuenta.relojDesfasado} fotos`} la hora del teléfono iba más de
            10 minutos adelantada respecto al servidor: revise la hora del teléfono.
          </p>
        )}

        <div role="status">
          {superada && (
            <p className="mt-4 flex items-start gap-2 rounded-lg bg-primary-50 p-3 text-sm font-medium text-primary-800">
              <IconCheckCircle size={18} className="mt-0.5 shrink-0" />
              Prueba superada: las {cuenta.recibidas} fotos llegaron con sus datos y sin cambios.
            </p>
          )}
          {!superada && noSuperada && (
            <p className="mt-4 flex items-start gap-2 rounded-lg bg-red-50 p-3 text-sm text-red-800">
              <IconAlertTriangle size={18} className="mt-0.5 shrink-0" />
              Prueba no superada: revise los requisitos de arriba y las fotos rechazadas.
            </p>
          )}
        </div>

        {prueba.avisoSubida === 'sin_conexion' && (
          <p className="mt-4 text-sm text-gray-700">
            {prueba.subiendo
              ? 'Todavía no hay conexión con Cofianza. Se vuelve a intentar sola en unos segundos.'
              : 'No hubo conexión con Cofianza. Las fotos siguen guardadas: toque «Subir ahora» en unos segundos.'}
          </p>
        )}
        {prueba.avisoSubida === 'sin_sesion' && (
          <p className="mt-4 text-sm text-gray-700">
            Para subir las fotos,{' '}
            <Link
              href={`/login?redirect=${encodeURIComponent(RUTA_PAGINA)}`}
              className="font-semibold text-primary-700 underline"
            >
              entre con su cuenta de administrador
            </Link>{' '}
            y vuelva a esta página. Las fotos siguen guardadas en el teléfono.
          </p>
        )}
        {prueba.avisoSubida === 'no_admin' && (
          <p className="mt-4 text-sm text-gray-700">
            Esta cuenta no es de administrador de Cofianza. Cierre la sesión de esta cuenta y entre con una de administrador
            para subir las fotos. Las fotos siguen guardadas en el teléfono.
          </p>
        )}
        {prueba.error && (
          <p role="alert" className="mt-4 text-sm text-red-700">
            {prueba.error}
          </p>
        )}

        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          {cuenta.pendientes > 0 && (
            <Button
              tamano="lg"
              variante="secondary"
              className="w-full sm:w-auto"
              onClick={() => void prueba.subirPendientes()}
              disabled={!prueba.enLinea || prueba.subiendo}
            >
              {prueba.subiendo ? <IconLoader size={20} className="animate-spin" /> : <IconUpload size={20} />}
              {prueba.subiendo ? 'Subiendo…' : prueba.enLinea ? 'Subir ahora' : 'Sin internet para subir'}
            </Button>
          )}
          {cuenta.total > 0 && (
            <Button
              tamano="lg"
              variante="secondary"
              className="w-full sm:w-auto"
              onClick={() => setConfirmarBorrar(true)}
              disabled={prueba.subiendo}
            >
              {superada ? <IconRefresh size={20} /> : <IconTrash size={20} />}
              {superada ? 'Nueva prueba' : 'Borrar fotos y empezar de nuevo'}
            </Button>
          )}
        </div>

        {fotos.length > 0 && <MapaFotos fotos={fotos} />}

        {cuenta.rechazadas.length > 0 && (
          <ul className="mt-4 space-y-1 text-sm text-red-800" aria-label="Fotos rechazadas">
            {cuenta.rechazadas.map((f) => (
              <li key={f.id}>
                Foto {f.indice}: {f.veredicto ? f.motivo : `el servidor no la aceptó. ${f.motivo ?? ''}`}
              </li>
            ))}
          </ul>
        )}
      </section>

      <ConfirmDialog
        isOpen={confirmarBorrar}
        onClose={() => setConfirmarBorrar(false)}
        onConfirm={borrar}
        title="¿Borrar las fotos de esta prueba?"
        message={
          cuenta.pendientes > 0
            ? `Se borran del teléfono las ${cuenta.total} fotos, incluidas ${cuenta.pendientes} que todavía no se han subido. No se pueden recuperar.`
            : `Se borran del teléfono las ${cuenta.total} fotos de esta prueba.`
        }
        confirmLabel="Borrar fotos"
        cancelLabel="Cancelar"
        variant="danger"
        isLoading={borrando}
      />
    </div>
  )
}

function LineaEstado({ ok, texto, cargando, neutro }: { ok?: boolean; texto: string; cargando?: boolean; neutro?: boolean }) {
  return (
    <li className="flex items-start gap-2 text-gray-700">
      {cargando ? (
        <IconLoader size={18} className="mt-0.5 shrink-0 animate-spin text-gray-400" />
      ) : ok ? (
        <IconCheckCircle size={18} className={cn('mt-0.5 shrink-0', neutro ? 'text-gray-400' : 'text-primary-600')} />
      ) : (
        <IconAlertTriangle size={18} className={cn('mt-0.5 shrink-0', neutro ? 'text-gray-400' : 'text-amber-500')} />
      )}
      <span>{texto}</span>
    </li>
  )
}

function Cifra({ etiqueta, valor, alerta, cargando }: { etiqueta: string; valor: number; alerta?: boolean; cargando?: boolean }) {
  return (
    <div className="rounded-lg bg-gray-50 p-3">
      <dt className="text-xs text-gray-500">{etiqueta}</dt>
      <dd className={cn('mt-1 text-xl font-semibold tabular-nums', alerta ? 'text-red-700' : 'text-gray-900')}>
        {cargando ? <span className="text-gray-400">…</span> : valor}
      </dd>
    </div>
  )
}

const COLOR_ESTADO: Record<FotoPrueba['estado'], string> = {
  pendiente: 'bg-gray-100 text-gray-600',
  recibida: 'bg-primary-100 text-primary-800',
  rechazada: 'bg-red-100 text-red-800',
}

const NOMBRE_ESTADO: Record<FotoPrueba['estado'], string> = {
  pendiente: 'por subir',
  recibida: 'llegó sin cambios',
  rechazada: 'rechazada',
}

/** Una casilla por foto con su estado (sin las imágenes: 60 en pantalla agotan la memoria del iPhone). */
function MapaFotos({ fotos }: { fotos: FotoPrueba[] }) {
  return (
    <ul className="mt-4 grid grid-cols-8 gap-1 sm:grid-cols-12" aria-label="Estado de cada foto">
      {fotos.map((f) => (
        <li
          key={f.id}
          className={cn(
            'flex h-8 items-center justify-center gap-0.5 rounded text-xs font-medium tabular-nums',
            COLOR_ESTADO[f.estado],
          )}
        >
          {f.estado === 'rechazada' && <IconAlertTriangle size={10} />}
          <span aria-hidden="true">{f.indice}</span>
          <span className="sr-only">
            Foto {f.indice}: {NOMBRE_ESTADO[f.estado]}
          </span>
        </li>
      ))}
    </ul>
  )
}
