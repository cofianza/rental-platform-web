'use client'

/**
 * Página de captura de un inventario (módulo de inventario v1.1, numeral 5). Funciona sin conexión: lo que se toma se
 * guarda en el celular y se envía cuando vuelve la señal, con la página abierta. Cofianza y quien solo consulta la ven en lectura.
 */

import { useCallback, useMemo, useState } from 'react'
import Link from 'next/link'
import {
  IconAlertTriangle,
  IconArrowLeft,
  IconCheckCircle,
  IconChevronDown,
  IconChevronUp,
  IconClock,
  IconInfo,
  IconLoader,
  IconLock,
  IconRefresh,
} from '@/components/icons'
import { Button, buttonClasses } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { Skeleton } from '@/components/ui/Skeleton'
import { CamaraInventario } from '@/components/inventario/CamaraInventario'
import { ContadoresSeccion, LlavesSeccion } from '@/components/inventario/ContadoresLlaves'
import { ElementoCaptura } from '@/components/inventario/ElementoCaptura'
import { FotosFila, VisorFoto } from '@/components/inventario/FotosInventario'
import {
  useCapturaInventario,
  type EspacioVista,
  type EstadoEnvio,
  type FotoVista,
  type NuevaFoto,
} from '@/hooks/useCapturaInventario'
import { NOMBRE_ESTADO_INVENTARIO, NOMBRE_TIPO_INVENTARIO, plural } from '@/lib/inventario/reglas'
import { cn } from '@/lib/utils'
import type { DestinoFoto, IPendiente } from '@/types/inventario'

interface CamaraAbierta {
  destino: DestinoFoto
  destino_id: string
  titulo: string
}

/** Lo que queda en el celular sin enviar, en palabras: «1 cambio y 3 fotos». */
export function porEnviarTexto(p: { cambios: number; fotos: number }): string {
  const partes = [
    ...(p.cambios > 0 ? [plural(p.cambios, 'cambio', 'cambios')] : []),
    ...(p.fotos > 0 ? [plural(p.fotos, 'foto', 'fotos')] : []),
  ]
  return partes.join(' y ')
}

const ENLACE_LINEA =
  'inline-flex min-h-10 items-center gap-1 px-1 font-medium underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500'

function LineaEnvio({
  envio,
  enLinea,
  porEnviar,
  onReintentar,
  onIniciarSesion,
}: {
  envio: EstadoEnvio
  enLinea: boolean
  porEnviar: { cambios: number; fotos: number; rechazadas: number }
  onReintentar: () => void
  onIniciarSesion: () => void
}) {
  const pendiente = porEnviarTexto(porEnviar)
  let icono = <IconCheckCircle className="h-4 w-4 shrink-0" aria-hidden />
  let tono = 'bg-primary-50 text-primary-900'
  let texto: React.ReactNode = porEnviar.rechazadas > 0 ? 'Lo demás ya está en Cofianza.' : 'Todo enviado a Cofianza.'
  let accion: React.ReactNode = null

  if (!enLinea) {
    icono = <IconClock className="h-4 w-4 shrink-0" aria-hidden />
    tono = 'bg-amber-50 text-amber-900'
    texto = pendiente
      ? `Sin conexión. En este celular hay ${pendiente} por enviar: salen cuando vuelva la señal, con esta página abierta. Si la cierra, ábrala de nuevo con señal.`
      : 'Sin conexión. Lo que tome se guarda en este celular y sale cuando vuelva la señal, con esta página abierta.'
  } else if (envio.tipo === 'enviando') {
    icono = <IconLoader className="h-4 w-4 shrink-0 animate-spin" aria-hidden />
    tono = 'bg-gray-100 text-gray-800'
    texto = pendiente ? `Enviando a Cofianza: ${pendiente} por enviar…` : 'Revisando con Cofianza…'
  } else if (envio.tipo === 'sin_sesion') {
    icono = <IconLock className="h-4 w-4 shrink-0" aria-hidden />
    tono = 'bg-amber-50 text-amber-900'
    texto = pendiente
      ? `Su sesión se cerró. En este celular hay ${pendiente} por enviar: salen cuando vuelva a iniciar sesión con esta misma cuenta.`
      : 'Su sesión se cerró.'
    accion = (
      <button type="button" onClick={onIniciarSesion} className={ENLACE_LINEA}>
        Iniciar sesión
      </button>
    )
  } else if (envio.tipo === 'cerrado') {
    icono = <IconLock className="h-4 w-4 shrink-0" aria-hidden />
    tono = 'bg-gray-100 text-gray-800'
    texto = `${envio.mensaje}${pendiente ? ` Lo que quedó en este celular (${pendiente}) ya no se puede enviar.` : ''}`
  } else if (envio.tipo === 'sin_red' || envio.tipo === 'error') {
    icono = <IconAlertTriangle className="h-4 w-4 shrink-0" aria-hidden />
    tono = 'bg-amber-50 text-amber-900'
    texto =
      envio.tipo === 'error'
        ? envio.mensaje
        : `No hay conexión con Cofianza en este momento.${pendiente ? ` Hay ${pendiente} por enviar: se reintenta mientras la página esté abierta.` : ''}`
    accion = (
      <button type="button" onClick={onReintentar} className={ENLACE_LINEA}>
        <IconRefresh className="h-3.5 w-3.5" aria-hidden />
        Reintentar
      </button>
    )
  } else if (pendiente) {
    icono = <IconClock className="h-4 w-4 shrink-0" aria-hidden />
    tono = 'bg-gray-100 text-gray-800'
    texto = `Hay ${pendiente} por enviar.`
  }

  return (
    <div className={cn('px-4 py-1 text-xs', tono)}>
      <div className="mx-auto flex min-h-10 max-w-2xl flex-wrap items-center gap-x-2 gap-y-1">
        {icono}
        <span role="status" className="min-w-0 flex-1">
          {texto}
        </span>
        {accion}
      </div>
      {porEnviar.rechazadas > 0 && (
        <p className="mx-auto mb-1 max-w-2xl font-medium text-red-800">
          {porEnviar.rechazadas === 1
            ? 'Cofianza no recibió 1 foto: el motivo está debajo de ella.'
            : `Cofianza no recibió ${porEnviar.rechazadas} fotos: el motivo está debajo de cada una.`}
        </p>
      )}
    </div>
  )
}

function Pendientes({
  pendientes,
  porEnviar,
  onIr,
}: {
  pendientes: IPendiente[]
  /** Lo que sigue en el celular sin enviar, en palabras (vacío = nada). */
  porEnviar: string
  onIr: (p: IPendiente) => void
}) {
  const [todos, setTodos] = useState(false)
  if (pendientes.length === 0) {
    return (
      <div className="flex items-start gap-2 rounded-lg border border-primary-200 bg-primary-50 px-4 py-3 text-sm text-primary-900">
        <IconCheckCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        <span>
          No falta nada: cada elemento está revisado y con las fotos que necesita.
          {porEnviar && ` Todavía hay ${porEnviar} por enviar a Cofianza.`}
        </span>
      </div>
    )
  }
  const visibles = todos ? pendientes : pendientes.slice(0, 6)
  return (
    <section aria-labelledby="titulo-pendientes" className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3">
      <h2 id="titulo-pendientes" className="text-sm font-semibold text-amber-900">
        Lo que falta para cerrar ({pendientes.length})
      </h2>
      <ul className="mt-2 space-y-1">
        {visibles.map((p, i) => (
          <li key={`${p.tipo}-${p.elemento_id ?? p.contador_id ?? p.llave_id ?? p.espacio_id ?? i}`}>
            <button
              type="button"
              onClick={() => onIr(p)}
              className="min-h-10 text-left text-sm text-amber-900 underline-offset-2 hover:underline"
            >
              {p.texto}
            </button>
          </li>
        ))}
      </ul>
      {pendientes.length > visibles.length && (
        <button type="button" onClick={() => setTodos(true)} className="mt-1 min-h-10 text-sm font-medium text-amber-900 underline underline-offset-2">
          Ver los {pendientes.length}
        </button>
      )}
    </section>
  )
}

export function CapturaInventario({ id }: { id: string }) {
  const c = useCapturaInventario(id)
  const [camara, setCamara] = useState<CamaraAbierta | null>(null)
  const [visor, setVisor] = useState<FotoVista | null>(null)
  const [fotoAQuitar, setFotoAQuitar] = useState<FotoVista | null>(null)
  const [abiertos, setAbiertos] = useState<Set<string>>(new Set())
  const [confirmarDescartar, setConfirmarDescartar] = useState(false)
  const [descartando, setDescartando] = useState(false)
  const { vista, editable, guardarFoto } = c

  const pendientesPorEspacio = useMemo(() => {
    const m = new Map<string, number>()
    for (const p of vista?.pendientes ?? []) if (p.espacio_id) m.set(p.espacio_id, (m.get(p.espacio_id) ?? 0) + 1)
    return m
  }, [vista])

  const alternar = (espacioId: string) =>
    setAbiertos((prev) => {
      const s = new Set(prev)
      if (s.has(espacioId)) s.delete(espacioId)
      else s.add(espacioId)
      return s
    })

  const ir = (p: IPendiente) => {
    const destino = p.elemento_id
      ? `elemento-${p.elemento_id}`
      : p.contador_id
        ? `contador-${p.contador_id}`
        : p.llave_id
          ? `llave-${p.llave_id}`
          : `espacio-${p.espacio_id}`
    if (p.espacio_id) setAbiertos((prev) => new Set(prev).add(p.espacio_id as string))
    // Después de abrir el espacio.
    setTimeout(() => document.getElementById(destino)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50)
  }

  const guardarDesdeCamara = useCallback(
    (foto: Omit<NuevaFoto, 'destino' | 'destino_id'>) => {
      if (!camara) return Promise.resolve()
      return guardarFoto({ ...foto, destino: camara.destino, destino_id: camara.destino_id })
    },
    [camara, guardarFoto],
  )
  const cerrarCamara = useCallback(() => setCamara(null), [])
  const cerrarVisor = useCallback(() => setVisor(null), [])

  if (c.cargando && !vista) {
    return (
      <div className="mx-auto max-w-2xl space-y-3 px-4 py-6">
        <Skeleton className="h-8 w-2/3" />
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
    )
  }

  if (!vista) {
    return (
      <div className="mx-auto max-w-2xl space-y-4 px-4 py-10 text-center">
        <p className="text-sm text-gray-800">{c.errorCarga ?? 'No se pudo abrir el inventario.'}</p>
        <div className="flex flex-wrap justify-center gap-2">
          {c.envio.tipo === 'sin_sesion' ? (
            <Button onClick={() => void c.iniciarSesion()}>Iniciar sesión</Button>
          ) : (
            c.envio.tipo !== 'otra_cuenta' && (
              <Button variante="secondary" onClick={() => void c.sincronizar()}>
                <IconRefresh className="h-4 w-4" aria-hidden />
                Reintentar
              </Button>
            )
          )}
          <Link href="/inmuebles" className={buttonClasses('secondary')}>
            Ir a inmuebles
          </Link>
        </div>
      </div>
    )
  }

  const verLejanas = Boolean(vista.ubicacion)
  const fotoProps = {
    onVerFoto: setVisor,
    onQuitarFoto: setFotoAQuitar,
    onTomarFoto: (destino: DestinoFoto) => (destinoId: string, titulo: string) => setCamara({ destino, destino_id: destinoId, titulo }),
  }

  return (
    <div className="pb-16">
      <header className="sticky top-0 z-30 border-b border-gray-200 bg-white">
        <div className="mx-auto flex max-w-2xl items-center gap-2 px-2 py-2">
          <Link
            href={`/inmuebles/${vista.inmueble_id}`}
            aria-label="Volver al inmueble"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-gray-700 hover:bg-gray-100"
          >
            <IconArrowLeft className="h-5 w-5" aria-hidden />
          </Link>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-base font-semibold text-gray-900">Inventario · {NOMBRE_TIPO_INVENTARIO[vista.tipo]}</h1>
            <p className="truncate text-xs text-gray-600">
              {[vista.inmueble?.codigo, vista.inmueble?.direccion, vista.inmueble?.ciudad].filter(Boolean).join(' · ') ||
                NOMBRE_ESTADO_INVENTARIO[vista.estado]}
            </p>
          </div>
        </div>
        {(editable || c.porEnviar.cambios + c.porEnviar.fotos + c.porEnviar.rechazadas > 0 || c.envio.tipo === 'cerrado') && (
          <LineaEnvio
            envio={c.envio}
            enLinea={c.enLinea}
            porEnviar={c.porEnviar}
            onReintentar={() => void c.sincronizar()}
            onIniciarSesion={() => void c.iniciarSesion()}
          />
        )}
      </header>

      <main className="mx-auto max-w-2xl space-y-6 px-4 py-4">
        {!editable && c.envio.tipo !== 'cerrado' && (
          <p className="flex items-start gap-2 rounded-lg border border-gray-200 bg-white px-4 py-3 text-sm text-gray-700">
            <IconInfo className="mt-0.5 h-4 w-4 shrink-0 text-gray-500" aria-hidden />
            {vista.estado === 'borrador'
              ? 'En captura. Lo toma el asesor de la inmobiliaria desde su celular; aquí lo ve tal como Cofianza lo ha recibido.'
              : `Este inventario está ${NOMBRE_ESTADO_INVENTARIO[vista.estado].toLowerCase()}: ya no se puede cambiar.`}
          </p>
        )}
        {editable && (c.sinConexion === 'no_soportado' || c.sinConexion === 'no_disponible') && (
          <p className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            <IconAlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            {c.sinConexion === 'no_soportado'
              ? 'Este navegador no deja guardar la página para abrirla sin señal. Ábrala en Safari (iPhone) o Chrome (Android), no desde otra aplicación. Lo que tome sí queda guardado en el celular.'
              : 'Todavía no se pudo dejar esta página lista para abrir sin señal; se reintenta sola. Lo que tome sí queda guardado en el celular.'}
          </p>
        )}
        {verLejanas && vista.ubicacion && vista.ubicacion.fotos_lejanas > 0 && (
          <p className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            <IconAlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            {vista.ubicacion.fotos_lejanas === 1
              ? `1 foto se tomó a más de ${vista.ubicacion.distancia_maxima_metros} m de donde se tomaron las demás.`
              : `${vista.ubicacion.fotos_lejanas} fotos se tomaron a más de ${vista.ubicacion.distancia_maxima_metros} m de donde se tomaron las demás.`}{' '}
            Van con borde naranja.
          </p>
        )}

        <Pendientes pendientes={vista.pendientes} porEnviar={porEnviarTexto(c.porEnviar)} onIr={ir} />

        <section aria-labelledby="titulo-espacios" className="space-y-2">
          <h2 id="titulo-espacios" className="text-base font-semibold text-gray-900">
            Espacios
          </h2>
          <ul className="space-y-2">
            {vista.espacios.map((espacio) => (
              <EspacioCaptura
                key={espacio.id}
                espacio={espacio}
                abierto={abiertos.has(espacio.id)}
                pendientes={pendientesPorEspacio.get(espacio.id) ?? 0}
                fotosMinimas={vista.parametros.fotos_minimas_espacio}
                editable={editable}
                onAlternar={() => alternar(espacio.id)}
                onCambiarElemento={c.cambiarElemento}
                onTomarFoto={(destino, destinoId, titulo) => setCamara({ destino, destino_id: destinoId, titulo })}
                onVerFoto={setVisor}
                onQuitarFoto={setFotoAQuitar}
              />
            ))}
          </ul>
        </section>

        <ContadoresSeccion
          contadores={vista.contadores}
          editable={editable}
          onGuardar={(x) => void c.guardarContador(x)}
          onQuitar={c.quitarContador}
          onVerFoto={fotoProps.onVerFoto}
          onQuitarFoto={fotoProps.onQuitarFoto}
          onTomarFoto={fotoProps.onTomarFoto('contador')}
        />

        <LlavesSeccion
          llaves={vista.llaves}
          editable={editable}
          onGuardar={(x) => void c.guardarLlave(x)}
          onQuitar={c.quitarLlave}
          onVerFoto={fotoProps.onVerFoto}
          onQuitarFoto={fotoProps.onQuitarFoto}
          onTomarFoto={fotoProps.onTomarFoto('llave')}
        />

        {editable && (
          <div className="border-t border-gray-200 pt-6">
            <Button variante="secondary" className="min-h-11 text-red-700" onClick={() => setConfirmarDescartar(true)} disabled={!c.enLinea}>
              Descartar inventario
            </Button>
            {!c.enLinea && <p className="mt-1 text-xs text-gray-600">Para descartarlo necesita conexión.</p>}
          </div>
        )}
      </main>

      {camara && (
        <CamaraInventario
          titulo={camara.titulo}
          ladoMaximo={vista.parametros.foto_lado_maximo}
          onGuardar={guardarDesdeCamara}
          onCerrar={cerrarCamara}
        />
      )}
      {visor && <VisorFoto foto={visor} onCerrar={cerrarVisor} />}

      <ConfirmDialog
        isOpen={fotoAQuitar !== null}
        onClose={() => setFotoAQuitar(null)}
        onConfirm={async () => {
          if (fotoAQuitar) await c.quitarFoto(fotoAQuitar)
          setFotoAQuitar(null)
        }}
        title="¿Quitar esta foto?"
        message={
          fotoAQuitar?.estado === 'en_cofianza' || fotoAQuitar?.estado === 'enviada'
            ? 'Se quita también de lo que Cofianza ya recibió.'
            : 'Se borra de este celular.'
        }
        confirmLabel="Quitar foto"
        variant="danger"
        focoEnCancelar
      />
      <ConfirmDialog
        isOpen={confirmarDescartar}
        onClose={() => setConfirmarDescartar(false)}
        onConfirm={async () => {
          setDescartando(true)
          const listo = await c.descartar()
          setDescartando(false)
          if (listo) window.location.assign(`/inmuebles/${vista.inmueble_id}`)
          else setConfirmarDescartar(false)
        }}
        title="¿Descartar este inventario?"
        message="Se borra lo capturado con sus fotos, también lo que este celular no ha enviado. No se puede deshacer."
        confirmLabel="Descartar"
        variant="danger"
        isLoading={descartando}
        focoEnCancelar
      />
    </div>
  )
}

function EspacioCaptura({
  espacio,
  abierto,
  pendientes,
  fotosMinimas,
  editable,
  onAlternar,
  onCambiarElemento,
  onTomarFoto,
  onVerFoto,
  onQuitarFoto,
}: {
  espacio: EspacioVista
  abierto: boolean
  pendientes: number
  fotosMinimas: number
  editable: boolean
  onAlternar: () => void
  onCambiarElemento: ReturnType<typeof useCapturaInventario>['cambiarElemento']
  onTomarFoto: (destino: DestinoFoto, destinoId: string, titulo: string) => void
  onVerFoto: (f: FotoVista) => void
  onQuitarFoto: (f: FotoVista) => void
}) {
  const revisados = espacio.elementos.filter((e) => e.revisado).length
  const fotos = espacio.fotos.filter((f) => f.estado !== 'rechazada').length
  const panel = `espacio-panel-${espacio.id}`
  return (
    <li id={`espacio-${espacio.id}`} className="scroll-mt-40 rounded-lg border border-gray-200 bg-white">
      <button
        type="button"
        onClick={onAlternar}
        aria-expanded={abierto}
        aria-controls={panel}
        className="flex min-h-14 w-full items-center gap-3 rounded-lg px-4 py-3 text-left hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
      >
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium text-gray-900">{espacio.nombre}</span>
          <span className="block text-xs text-gray-600">
            {revisados} de {plural(espacio.elementos.length, 'elemento revisado', 'elementos revisados')} ·{' '}
            {Math.min(fotos, fotosMinimas)} de {plural(fotosMinimas, 'foto general', 'fotos generales')}
          </span>
        </span>
        {pendientes > 0 ? (
          <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900">
            {pendientes} {pendientes === 1 ? 'pendiente' : 'pendientes'}
          </span>
        ) : (
          <>
            <IconCheckCircle className="h-5 w-5 shrink-0 text-primary-700" aria-hidden />
            <span className="sr-only">Completo</span>
          </>
        )}
        {abierto ? (
          <IconChevronUp className="h-5 w-5 shrink-0 text-gray-500" aria-hidden />
        ) : (
          <IconChevronDown className="h-5 w-5 shrink-0 text-gray-500" aria-hidden />
        )}
      </button>
      {abierto && (
        <div id={panel} className="space-y-4 border-t border-gray-200 px-3 py-3">
          <div className="space-y-2">
            <p className="text-xs font-medium text-gray-600">Fotos generales del espacio</p>
            <FotosFila
              fotos={espacio.fotos}
              editable={editable}
              nombre={espacio.nombre}
              onTomar={() => onTomarFoto('espacio', espacio.id, `${espacio.nombre} · fotos generales`)}
              onVer={onVerFoto}
              onQuitar={onQuitarFoto}
            />
          </div>
          {espacio.elementos.length === 0 ? (
            <p className="text-sm text-gray-600">Este espacio no tiene elementos.</p>
          ) : (
            <ul className="space-y-2">
              {espacio.elementos.map((el) => (
                <ElementoCaptura
                  key={el.id}
                  el={el}
                  editable={editable}
                  onCambiar={(cambio) => void onCambiarElemento(el, cambio)}
                  onTomarFoto={() => onTomarFoto('elemento', el.id, `${espacio.nombre} · ${el.nombre}`)}
                  onVerFoto={onVerFoto}
                  onQuitarFoto={onQuitarFoto}
                />
              ))}
            </ul>
          )}
        </div>
      )}
    </li>
  )
}
