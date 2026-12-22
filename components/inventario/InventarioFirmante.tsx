'use client'

/**
 * Página de quien firma el inventario con el asesor (módulo de inventario v1.1, numeral 6.3), sin cuenta: ve el
 * inventario como lo cerró el asesor y, dentro del plazo, agrega observaciones con fotos en cada elemento, contador o
 * juego de llaves. Las observaciones son un anexo: no cambian lo que registró el asesor. Firmar se hace en Auco (la
 * plataforma de firma), con el enlace que le llega por WhatsApp; este enlace de Cofianza le llega por correo. En firme,
 * desde aquí descarga el PDF definitivo (8.1) y ve la página para verificarlo (8.2).
 *
 * La SALIDA (7.6) es de solo lectura: el arrendatario la ve comparada con la entrada, con sus diferencias, quién la firma
 * y su PDF. Si estuvo presente la firma en Auco; si no, la recibe para su conocimiento. No recibe observaciones (7.7).
 */

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import {
  IconAlertTriangle,
  IconCamera,
  IconCheckCircle,
  IconClock,
  IconDownload,
  IconExternalLink,
  IconFileCheck,
  IconImage,
  IconInfo,
  IconLoader,
  IconPlus,
  IconRefresh,
} from '@/components/icons'
import { Button } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { CamaraInventario } from '@/components/inventario/CamaraInventario'
import { FotosFila, VisorFoto } from '@/components/inventario/FotosInventario'
import { ContactoCofianza } from '@/components/public/ContactoCofianza'
import { EsqueletoFlujo } from '@/components/public/EsqueletoFlujo'
import type { FotoVista, NuevaFoto } from '@/hooks/useCapturaInventario'
import {
  ErrorObservacion,
  useInventarioFirmante,
  type AvanceObservacion,
  type FotoConMiniatura,
  type FotoObservacion,
  type VistaFirmante,
} from '@/hooks/useInventarioFirmante'
import { formatDate, formatDateTime } from '@/lib/constants'
import {
  borrarBorrador,
  faltaronFotos,
  guardarBorrador,
  leerBorrador,
  retomarBorrador,
  type BorradorObservacion,
} from '@/lib/inventario/borradorObservacion'
import { ErrorCaptura, huellaSha256 } from '@/lib/inventario/camara'
import {
  ESTADOS_ELEMENTO,
  LIMPIEZAS,
  NOMBRE_COMPARACION,
  NOMBRE_CONTADOR,
  NOMBRE_LLAVE,
  NOMBRE_TIPO_INVENTARIO,
  esDiferencia,
  numeroCo,
  plural,
} from '@/lib/inventario/reglas'
import { cn } from '@/lib/utils'
import type {
  DestinoObservacion,
  IDiferenciaSalida,
  IFotoInventario,
  IObservacionFirmante,
  IRecepcionFirmante,
  IVistaFirmante,
} from '@/types/inventario'

const LARGO_OBSERVACION = 1000
const NOMBRE_CONTRATO = { arrendamiento: 'contrato de arrendamiento', mandato: 'contrato de mandato' } as const

/** El cuadrito usa la miniatura (si la API la manda): con datos móviles no se descargan las fotos completas. */
const aVista = (fotos: Array<Pick<IFotoInventario, 'id' | 'url' | 'capturada_en'> & Pick<FotoConMiniatura, 'url_miniatura'>>): FotoVista[] =>
  fotos.map((f) => ({ id: f.id, url: f.url_miniatura ?? f.url, estado: 'en_cofianza', capturada_en: f.capturada_en }))
const nada = () => undefined

/** La foto completa de cada foto del asesor que se muestra, para ampliarla (el cuadrito es la miniatura). */
function fotosCompletas(v: IVistaFirmante | null): Map<string, string | null> {
  const m = new Map<string, string | null>()
  if (!v) return m
  const poner = (fotos: FotoConMiniatura[] | undefined) => fotos?.forEach((f) => m.set(f.id, f.url))
  for (const e of v.inventario.espacios) {
    poner(e.fotos)
    for (const el of e.elementos) {
      poner(el.fotos)
      poner(el.entrada?.fotos)
    }
  }
  for (const c of v.inventario.contadores) poner(c.fotos)
  for (const l of v.inventario.llaves) poner(l.fotos)
  return m
}

interface Destino {
  destino: DestinoObservacion
  destino_id: string
  /** «Sala · Puerta», para la cámara y los textos de lectura de pantalla. */
  titulo: string
}

/** Las observaciones que esta persona ya agregó sobre un elemento, contador o llave. */
function Observaciones({ lista, onVerFoto }: { lista: IObservacionFirmante[]; onVerFoto: (f: FotoVista) => void }) {
  if (!lista.length) return null
  return (
    <ul className="space-y-2">
      {lista.map((o) => (
        <li key={o.id} className="space-y-2 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-sm">
          <p className="text-xs font-medium text-sky-900">Su observación · {formatDateTime(o.creada_en)}</p>
          <p className="whitespace-pre-line break-words text-gray-900">{o.texto}</p>
          {o.fotos.length > 0 && (
            <FotosFila fotos={aVista(o.fotos)} editable={false} nombre="su observación" onVer={onVerFoto} onQuitar={nada} />
          )}
        </li>
      ))}
    </ul>
  )
}

/** El formulario de una observación nueva: texto y hasta N fotos con la cámara. */
function NuevaObservacion({
  destino,
  maxFotos,
  ladoMaximo,
  recuperado,
  onBorrador,
  onGuardar,
  onCancelar,
  onVerFoto,
}: {
  destino: Destino
  maxFotos: number
  ladoMaximo: number
  /** Lo que estaba escribiendo cuando la página se recargó. */
  recuperado: BorradorObservacion | null
  onBorrador: (b: BorradorObservacion) => void
  onGuardar: (texto: string, fotos: FotoObservacion[], id: string, creada_en: string, avance: AvanceObservacion) => Promise<void>
  onCancelar: () => void
  onVerFoto: (f: FotoVista) => void
}) {
  const campoId = useId()
  const [texto, setTexto] = useState(recuperado?.texto ?? '')
  const [fotos, setFotos] = useState<FotoObservacion[]>([])
  const [camara, setCamara] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [confirmarDescarte, setConfirmarDescarte] = useState(false)
  // El id y la hora se fijan una vez: reintentar envía la misma observación (la API no la duplica).
  const fijo = useRef<{ id: string; creada_en: string } | null>(recuperado?.enviada ?? null)
  const avance = useRef<AvanceObservacion>({ observacion: false, fotos: new Set() })
  // Lo que ya llegó a Cofianza (copia de `avance` para pintar): esas fotos no se quitan y el texto no cambia.
  const [llegado, setLlegado] = useState<{ observacion: boolean; fotos: ReadonlySet<string> }>({ observacion: false, fotos: new Set() })
  const fotosRef = useRef(fotos)
  useEffect(() => {
    fotosRef.current = fotos
  }, [fotos])

  // Lo escrito queda en la pestaña: si la página se recarga, no se pierde.
  const cuantasFotos = fotos.length
  const fotosPerdidas = recuperado?.fotos ?? 0
  useEffect(() => {
    // Las que se perdieron al recargar se siguen contando hasta que tome otras o la envíe, para volver a decirlo.
    const cuenta = cuantasFotos || (fijo.current ? 0 : fotosPerdidas)
    onBorrador({ destino_id: destino.destino_id, texto, fotos: cuenta, enviada: fijo.current })
  }, [onBorrador, destino.destino_id, texto, cuantasFotos, fotosPerdidas])

  // Recuperada después de recargar, puede quedar muy abajo: se lleva a la vista (Safari no siempre sigue el foco).
  const cajaRef = useRef<HTMLDivElement>(null)
  const alRecuperar = useRef(Boolean(recuperado))
  useEffect(() => {
    if (alRecuperar.current) cajaRef.current?.scrollIntoView({ block: 'center' })
  }, [])

  // Las miniaturas locales se liberan al salir.
  useEffect(() => () => fotosRef.current.forEach((f) => URL.revokeObjectURL(f.vista)), [])

  const tomar = useCallback(
    async (n: Omit<NuevaFoto, 'destino' | 'destino_id'>) => {
      if (fotosRef.current.length >= maxFotos) {
        throw new ErrorCaptura(`Ya tomó ${plural(maxFotos, 'foto', 'fotos')}, el máximo de una observación. Toque «Listo».`)
      }
      const foto: FotoObservacion = {
        id: crypto.randomUUID(),
        bytes: n.cuadro.bytes,
        sha256: await huellaSha256(n.cuadro.bytes),
        capturada_en: n.capturada_en,
        ubicacion: n.ubicacion,
        lado_maximo: n.cuadro.lado_maximo,
        vista: URL.createObjectURL(new Blob([n.miniatura], { type: 'image/jpeg' })),
      }
      setFotos((fs) => [...fs, foto])
    },
    [maxFotos],
  )

  const quitar = (f: FotoVista) => {
    const foto = fotos.find((x) => x.id === f.id)
    if (!foto || llegado.fotos.has(foto.id)) return
    URL.revokeObjectURL(foto.vista)
    setFotos((fs) => fs.filter((x) => x.id !== f.id))
  }

  const guardar = async () => {
    const limpio = texto.trim()
    if (!limpio || guardando) return
    fijo.current ??= { id: crypto.randomUUID(), creada_en: new Date().toISOString() }
    onBorrador({ destino_id: destino.destino_id, texto, fotos: fotos.length, enviada: fijo.current })
    setGuardando(true)
    setError(null)
    try {
      await onGuardar(limpio, fotos, fijo.current.id, fijo.current.creada_en, avance.current)
    } catch (e) {
      setLlegado({ observacion: avance.current.observacion, fotos: new Set(avance.current.fotos) })
      setError(e instanceof Error ? e.message : 'No se pudo guardar la observación. Intente de nuevo.')
      setGuardando(false)
    }
  }

  // Con la observación ya en Cofianza, el texto no cambia (sería otra observación con el mismo id).
  const textoFijo = llegado.observacion
  // Con algo escrito o fotos tomadas, «Cancelar» pregunta antes de perderlo.
  const cancelar = () => (!textoFijo && (texto.trim() || fotos.length > 0) ? setConfirmarDescarte(true) : onCancelar())
  // Con fotos y sin texto, «Guardar» está deshabilitado: se dice por qué.
  const faltaTexto = !textoFijo && fotos.length > 0 && !texto.trim()
  const vistas: FotoVista[] = fotos.map((f) => ({
    id: f.id,
    url: f.vista,
    estado: llegado.fotos.has(f.id) ? 'en_cofianza' : 'pendiente',
    capturada_en: f.capturada_en,
  }))

  return (
    <div ref={cajaRef} className="space-y-3 rounded-lg border border-gray-300 bg-white p-3">
      {recuperado && (
        <p id={`${campoId}-recuperado`} className="flex items-start gap-2 rounded-lg bg-primary-50 px-3 py-2 text-sm text-primary-900" role="status">
          <IconInfo className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span>
            {recuperado.texto.trim() ? 'Recuperamos lo que estaba escribiendo. ' : ''}
            {/* Con fotos nuevas ya tomadas, no se piden otra vez. */}
            {fotosPerdidas === 1 && !cuantasFotos
              ? 'La foto que había tomado se perdió al recargar la página: tómela de nuevo.'
              : fotosPerdidas > 1 && !cuantasFotos
                ? 'Las fotos que había tomado se perdieron al recargar la página: tómelas de nuevo.'
                : 'Todavía falta guardarlo.'}
          </span>
        </p>
      )}
      <div>
        <label htmlFor={campoId} className="mb-1 block text-sm font-medium text-gray-800">
          Su observación sobre {destino.titulo}
        </label>
        <textarea
          id={campoId}
          value={texto}
          autoFocus
          rows={3}
          maxLength={LARGO_OBSERVACION}
          disabled={guardando || textoFijo}
          placeholder="Ej.: la puerta del baño no cierra bien."
          onChange={(e) => setTexto(e.target.value)}
          aria-describedby={
            [recuperado && `${campoId}-recuperado`, faltaTexto && `${campoId}-falta`].filter(Boolean).join(' ') || undefined
          }
          className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-base focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/30 disabled:bg-gray-50 sm:text-sm"
        />
        {faltaTexto && (
          <p id={`${campoId}-falta`} className="mt-1 text-xs text-gray-700">
            Escriba qué muestran las fotos para poder guardarla.
          </p>
        )}
      </div>
      <div className="space-y-2">
        <p className="text-xs text-gray-600">
          Fotos (opcional, hasta {maxFotos}): se toman con la cámara, con la hora y la ubicación. Vea cómo tratamos sus datos en
          la{' '}
          <a href="/privacidad" target="_blank" rel="noopener noreferrer" className="text-primary-700 underline">
            Política de Tratamiento de Datos Personales
          </a>
          .
        </p>
        {fotos.length > 0 && (
          // Con algo ya en Cofianza no se quita ninguna: reintentar envía las que faltan.
          <FotosFila
            fotos={vistas}
            editable={!guardando && llegado.fotos.size === 0}
            nombre="su observación"
            onVer={onVerFoto}
            onQuitar={quitar}
          />
        )}
        {fotos.length < maxFotos && (
          <Button variante="secondary" tamano="sm" className="min-h-11" onClick={() => setCamara(true)} disabled={guardando}>
            <IconCamera className="h-4 w-4" aria-hidden />
            Tomar foto
          </Button>
        )}
      </div>
      {error && (
        <p className="flex items-start gap-2 text-sm text-red-700" role="alert">
          <IconAlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          {error}
        </p>
      )}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variante="secondary" className="min-h-11 w-full sm:w-auto" onClick={cancelar} disabled={guardando}>
          {textoFijo ? 'Dejarlo así' : 'Cancelar'}
        </Button>
        <Button className="min-h-11 w-full sm:w-auto" onClick={() => void guardar()} disabled={!texto.trim() || guardando}>
          {guardando && <IconLoader className="h-4 w-4 animate-spin" aria-hidden />}
          {guardando ? 'Guardando…' : error ? 'Reintentar' : 'Guardar observación'}
        </Button>
      </div>
      {camara && (
        <CamaraInventario
          titulo={`Observación · ${destino.titulo}`}
          ladoMaximo={ladoMaximo}
          onGuardar={tomar}
          onCerrar={() => setCamara(false)}
          textoTomada="Foto tomada"
        />
      )}
      <ConfirmDialog
        isOpen={confirmarDescarte}
        onClose={() => setConfirmarDescarte(false)}
        onConfirm={onCancelar}
        title="¿Descartar esta observación?"
        message={
          texto.trim() && fotos.length > 0
            ? 'Se pierden el texto y las fotos.'
            : fotos.length > 0
              ? fotos.length === 1
                ? 'Se pierde la foto.'
                : 'Se pierden las fotos.'
              : 'Se pierde el texto.'
        }
        confirmLabel="Descartar"
        cancelLabel="Seguir editando"
        variant="danger"
        focoEnCancelar
      />
    </div>
  )
}

/** Lo de un elemento, contador o llave: sus observaciones y, en plazo, el botón para agregar una. */
function ZonaObservacion({
  destino,
  observaciones,
  puede,
  abierta,
  onAbrir,
  onCerrar,
  onVerFoto,
  formulario,
}: {
  destino: Destino
  observaciones: IObservacionFirmante[]
  puede: boolean
  abierta: boolean
  onAbrir: () => void
  onCerrar: () => void
  onVerFoto: (f: FotoVista) => void
  formulario: (d: Destino, onCerrar: () => void) => React.ReactNode
}) {
  return (
    <div className="space-y-2">
      <Observaciones lista={observaciones} onVerFoto={onVerFoto} />
      {abierta
        ? formulario(destino, onCerrar)
        : puede && (
            <button
              type="button"
              onClick={onAbrir}
              aria-label={`Agregar observación sobre ${destino.titulo}`}
              className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-primary-700 underline-offset-2 hover:underline"
            >
              <IconPlus className="h-4 w-4" aria-hidden />
              Agregar observación
            </button>
          )}
    </div>
  )
}

/** Sin nombre legible la API manda «La inmobiliaria»: en medio de la frase va en minúscula. */
const enFrase = (inmobiliaria: string) => (inmobiliaria === 'La inmobiliaria' ? 'la inmobiliaria' : inmobiliaria)

const ESTADO_FIRMA_SALIDA: Record<IRecepcionFirmante['firmantes'][number]['estado'], string> = {
  pendiente: 'Pendiente',
  firmado: 'Firmó',
  rechazado: 'Rechazó la firma',
}

/** 7.6: la cabecera de la SALIDA. Solo lectura: qué es, quién la firma y cómo va. */
function CabeceraSalida({ v, r }: { v: VistaFirmante; r: IRecepcionFirmante }) {
  const { inventario: inv, firma } = v
  const donde = [inv.inmueble?.direccion, inv.inmueble?.ciudad].filter(Boolean).join(', ')
  const aQuien = enFrase(inv.inmobiliaria)
  const firmaUsted = r.papel === 'firma'
  // Como en la entrada: su proceso en la plataforma de firma se cerró sin su firma y el enlace que le llegó ya no sirve.
  const procesoCerrado = firmaUsted && !firma.ya_firmo && firma.proceso_cerrado === true
  const pendiente = firmaUsted && !firma.ya_firmo && !procesoCerrado
  // Firma primero quien recibió el inmueble: hasta entonces la plataforma de firma no le ha escrito al arrendatario.
  const recibeFirmo = r.firmantes.some((f) => f.quien === 'recibe' && f.estado === 'firmado')
  return (
    <section className="space-y-3 rounded-xl border border-gray-200 bg-white p-4 shadow-sm sm:p-6">
      <div>
        <h1 className="font-display text-xl font-semibold text-gray-900">Inventario de salida</h1>
        {donde && <p className="mt-0.5 break-words text-sm text-gray-700">{donde}</p>}
      </div>
      <p className="break-words text-sm text-gray-700">
        {firma.firmante ? `${firma.firmante}: este` : 'Este'} es el inventario de salida que tomó {inv.asesor ? `${inv.asesor}, de ` : ''}
        {aQuien}
        {inv.cerrado_en ? `, el ${formatDateTime(inv.cerrado_en)} (hora de Colombia)` : ''}. Registra el estado en que se recibió
        el inmueble y lo compara, elemento por elemento, con el inventario de entrada.
        {inv.fecha_restitucion ? ` Restitución del inmueble: ${formatDate(inv.fecha_restitucion)}.` : ''}
        {inv.version > 1 ? ` Versión ${inv.version}${inv.motivo_version ? ` (corrige la anterior: ${inv.motivo_version})` : ''}.` : ''}
      </p>
      <ul className="space-y-2 text-sm">
        <li className="flex items-start gap-2">
          {!firmaUsted ? (
            <IconInfo className="mt-0.5 h-4 w-4 shrink-0 text-gray-500" aria-hidden />
          ) : pendiente && r.estado === 'en_firma' ? (
            <IconClock className="mt-0.5 h-4 w-4 shrink-0 text-gray-500" aria-hidden />
          ) : pendiente || procesoCerrado ? (
            <IconAlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden />
          ) : (
            <IconCheckCircle className="mt-0.5 h-4 w-4 shrink-0 text-primary-700" aria-hidden />
          )}
          <span>
            {!firmaUsted
              ? 'Se lo enviamos para su conocimiento: usted no tiene que firmarlo. Lo firma quien recibió el inmueble.'
              : firma.ya_firmo
                ? 'Ya lo firmó. Gracias.'
                : procesoCerrado
                  ? `El proceso de firma se cerró sin su firma. ${r.reenviable ? `Si quiere firmarlo, pídale a ${aQuien} que se lo reenvíe.` : `Si tiene dudas, comuníquese con ${aQuien}.`}`
                  : r.estado === 'en_firma'
                    ? recibeFirmo
                      ? `Usted estuvo presente en la entrega y lo firma junto con quien recibió el inmueble, que ya lo firmó. Fírmelo con el enlace que le llegó por WhatsApp desde Auco, la plataforma de firma: para firmar le piden un código que llega a su celular. ${r.reenviable ? `Si no le llegó, pídale a ${aQuien} que se lo reenvíe.` : `Si no le llegó, comuníquese con ${aQuien}.`}`
                      : 'Usted estuvo presente en la entrega y lo firma junto con quien recibió el inmueble, que firma primero. Cuando lo haga, a usted le llega por WhatsApp, desde Auco (la plataforma de firma), el enlace para firmarlo: para firmar le piden un código que llega a su celular.'
                    : `El proceso de firma se cerró sin su firma. Si tiene dudas, comuníquese con ${aQuien}.`}
          </span>
        </li>
        <li className="flex items-start gap-2">
          <IconInfo className="mt-0.5 h-4 w-4 shrink-0 text-gray-500" aria-hidden />
          <span>
            Este inventario no recibe observaciones por este enlace. Si no está de acuerdo con algo de lo registrado,
            comuníquese con {aQuien}
            {pendiente && r.estado === 'en_firma' ? ' antes de firmar' : ''}.
          </span>
        </li>
      </ul>
      {r.firmantes.length > 0 && (
        <div className="border-t border-gray-100 pt-3 text-sm">
          <h2 className="font-medium text-gray-900">Firmas</h2>
          <ul className="mt-1 space-y-1">
            {r.firmantes.map((f) => (
              <li key={f.quien} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                <span className="min-w-0 break-words text-gray-800">
                  {f.nombre}
                  <span className="text-gray-500"> · {f.quien === 'recibe' ? 'recibió el inmueble' : 'arrendatario'}</span>
                </span>
                <span
                  className={cn(
                    'text-xs font-medium',
                    f.estado === 'firmado' ? 'text-primary-700' : f.estado === 'rechazado' ? 'text-red-700' : 'text-gray-600',
                  )}
                >
                  {ESTADO_FIRMA_SALIDA[f.estado]}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}

/** 7.8: las diferencias de la salida frente a la entrada, como quedaron al cerrarla. */
function DiferenciasDeLaSalida({ diferencias }: { diferencias: IDiferenciaSalida[] }) {
  return (
    <section aria-labelledby="titulo-diferencias" className="space-y-2 rounded-xl border border-gray-200 bg-white p-4 text-sm">
      <h2 id="titulo-diferencias" className="text-base font-semibold text-gray-900">
        Diferencias con la entrada ({diferencias.length})
      </h2>
      {diferencias.length === 0 ? (
        <p className="text-gray-700">La salida se cerró sin diferencias con la entrada.</p>
      ) : (
        <>
          <ul className="space-y-1.5">
            {diferencias.map((d) => (
              <li key={`${d.tipo}-${d.id}`} className="break-words text-gray-800">
                <span className="font-medium text-gray-900">{d.donde}:</span>{' '}
                <span className="font-medium text-red-800">
                  {NOMBRE_COMPARACION[d.comparacion]}
                  {d.cantidad ? ` (${d.cantidad})` : ''}
                </span>
                {d.descripcion ? `. ${d.descripcion}` : ''}
              </li>
            ))}
          </ul>
          <p className="text-xs text-gray-600">Quedaron registradas al cerrar la salida y no se pueden agregar otras después.</p>
        </>
      )}
    </section>
  )
}

/** 7.6 y 8.1: el PDF de la salida. Mientras espera las firmas se puede ver el documento que salió a firma. */
function DocumentoSalida({
  d,
  r,
  inmobiliaria,
  onDescargar,
}: {
  d: NonNullable<IVistaFirmante['documento_en_firme']>
  r: IRecepcionFirmante
  inmobiliaria: string
  onDescargar: () => Promise<string | null>
}) {
  const [abriendo, setAbriendo] = useState(false)
  const aQuien = enFrase(inmobiliaria)
  const descargar = async () => {
    setAbriendo(true)
    try {
      const aviso = await onDescargar()
      if (aviso) toast.info(aviso)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo abrir el documento. Intente de nuevo.')
    } finally {
      setAbriendo(false)
    }
  }
  const hasta = d.espera_hasta ? `${formatDateTime(d.espera_hasta)} (hora de Colombia)` : null
  const vence = d.enlace_vence
    ? `Puede descargarlo desde este enlace hasta el ${formatDateTime(d.enlace_vence)} (hora de Colombia); después, pídaselo a ${aQuien}.`
    : `Puede descargarlo desde este enlace mientras siga vigente; también puede pedírselo a ${aQuien}.`
  // Mientras el PDF espera las firmas, el enlace entrega el documento que salió a firma (si ya se subió).
  const enviado = !d.listo && d.espera !== 'generando' && r.documento
  const boton = (texto: string) => (
    <Button className="min-h-11 w-full sm:w-auto" onClick={() => void descargar()} disabled={abriendo}>
      {abriendo ? <IconLoader className="h-4 w-4 animate-spin" aria-hidden /> : <IconDownload className="h-4 w-4" aria-hidden />}
      {texto}
    </Button>
  )
  return (
    <section aria-labelledby="titulo-pdf" className="space-y-3 rounded-xl border border-primary-200 bg-primary-50 p-4 text-sm sm:p-6">
      <h2 id="titulo-pdf" className="flex items-center gap-2 text-base font-semibold text-gray-900">
        <IconFileCheck className="h-5 w-5 shrink-0 text-primary-700" aria-hidden />
        PDF del inventario de salida
      </h2>
      {d.listo ? (
        <>
          <p className="text-gray-700">
            Muestra la foto de la entrada junto a la de la salida, las diferencias, las firmas y la huella de cada foto.
            {r.sin_firmas
              ? ` Se generó sin alguna de las firmas${
                  // Solo mientras el proceso de firma siga abierto puede llegar otra.
                  r.estado === 'en_firma' ? ': las que lleguen después quedan en el documento de la plataforma de firma' : ''
                }.`
              : ''}{' '}
            {vence}
          </p>
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
            {boton('Descargar PDF')}
            {d.verificacion_url && (
              <a
                href={d.verificacion_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center justify-center gap-1.5 font-medium text-primary-700 underline-offset-2 hover:underline"
              >
                Página para verificarlo
                <IconExternalLink className="h-4 w-4" aria-hidden />
                <span className="sr-only">(abre en otra pestaña)</span>
              </a>
            )}
          </div>
          {d.sha256 && (
            <p className="text-xs text-gray-600">
              Huella SHA-256: <span className="break-all font-mono text-gray-800">{d.sha256}</span>. En la página de
              verificación puede cargar el PDF y comprobar que no fue alterado.
            </p>
          )}
        </>
      ) : (
        <>
          <p className="flex items-start gap-2 text-gray-700" role="status">
            <IconClock className="mt-0.5 h-4 w-4 shrink-0 text-gray-500" aria-hidden />
            <span>
              {d.espera === 'generando'
                ? 'El PDF del inventario de salida se está generando: toque «Descargar PDF» en un momento.'
                : d.espera === 'archivo'
                  ? `Ya lo firmaron. El PDF del inventario de salida se está preparando${hasta ? `: estará listo a más tardar el ${hasta}` : ''}.`
                  : `El PDF del inventario de salida se genera cuando lo firmen${hasta ? `; si el ${hasta} falta alguna firma, se genera con las que haya` : ''}.`}{' '}
              {vence}
            </span>
          </p>
          {d.espera === 'generando' ? boton('Descargar PDF') : enviado ? boton('Ver el documento enviado a firmar') : null}
        </>
      )}
    </section>
  )
}

function Cabecera({ v }: { v: VistaFirmante }) {
  const { inventario: inv, firma } = v
  const donde = [inv.inmueble?.direccion, inv.inmueble?.ciudad].filter(Boolean).join(', ')
  const plazo = formatDateTime(firma.plazo_hasta)
  const enFirme = inv.estado === 'en_firme'
  const aQuien = enFrase(inv.inmobiliaria)
  // Su proceso en la plataforma de firma se cerró sin su firma: el enlace que le llegó ya no sirve.
  const procesoCerrado = !firma.ya_firmo && firma.proceso_cerrado === true
  return (
    <section className="space-y-3 rounded-xl border border-gray-200 bg-white p-4 shadow-sm sm:p-6">
      <div>
        <h1 className="font-display text-xl font-semibold text-gray-900">
          Inventario de {NOMBRE_TIPO_INVENTARIO[inv.tipo].toLowerCase().replace('cofianza', 'Cofianza')}
        </h1>
        {donde && <p className="mt-0.5 break-words text-sm text-gray-700">{donde}</p>}
      </div>
      <p className="break-words text-sm text-gray-700">
        {firma.firmante}: este es el inventario que tomó {inv.asesor ? `${inv.asesor}, de ` : ''}
        {inv.inmobiliaria}
        {inv.cerrado_en ? `, el ${formatDateTime(inv.cerrado_en)} (hora de Colombia)` : ''}. Es anexo del {NOMBRE_CONTRATO[firma.anexo.contrato]} N.º{' '}
        {firma.anexo.numero}
        {firma.anexo.fecha ? ` del ${formatDate(firma.anexo.fecha)}` : ''}.
        {inv.version > 1 ? ` Versión ${inv.version}${inv.motivo_version ? ` (corrige la anterior: ${inv.motivo_version})` : ''}.` : ''}
      </p>
      <ul className="space-y-2 text-sm">
        <li className="flex items-start gap-2">
          {firma.ya_firmo ? (
            <IconCheckCircle className="mt-0.5 h-4 w-4 shrink-0 text-primary-700" aria-hidden />
          ) : procesoCerrado ? (
            <IconAlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden />
          ) : (
            <IconClock className="mt-0.5 h-4 w-4 shrink-0 text-gray-500" aria-hidden />
          )}
          <span>
            {firma.ya_firmo
              ? 'Ya lo firmó. Gracias.'
              : procesoCerrado
                ? `El proceso de firma se cerró sin su firma. Si quiere firmarlo, pídale a ${aQuien} que se lo reenvíe.`
                : inv.estado === 'sin_firma'
                  ? `Todavía no lo ha firmado. Puede firmarlo con el enlace que le llegó por WhatsApp desde Auco, la plataforma de firma: queda en firme en el momento de su firma. Si no le llegó, pídale a ${aQuien} que se lo reenvíe.`
                  : `Fírmelo con el enlace que le llegó por WhatsApp desde Auco, la plataforma de firma. Para firmar le piden un código que llega a su celular. Si no le llegó, pídale a ${aQuien} que se lo reenvíe.`}
          </span>
        </li>
        <li className="flex items-start gap-2">
          <IconClock className="mt-0.5 h-4 w-4 shrink-0 text-gray-500" aria-hidden />
          <span>
            {firma.recibe_observaciones
              ? `Hasta el ${plazo} (hora de Colombia) puede agregar observaciones con fotos en cada elemento si no está de acuerdo con algo. Quedan como anexo del inventario y no cambian lo que registró el asesor.`
              : enFirme
                ? 'El inventario está en firme: ya no recibe observaciones.'
                : `El plazo para agregar observaciones venció el ${plazo} (hora de Colombia).`}
          </span>
        </li>
      </ul>
    </section>
  )
}

/** 8.1 y 8.2: el PDF definitivo, cuando el inventario quedó en firme. */
function DocumentoDefinitivo({
  d,
  inmobiliaria,
  onDescargar,
}: {
  d: NonNullable<IVistaFirmante['documento_en_firme']>
  inmobiliaria: string
  onDescargar: () => Promise<string | null>
}) {
  const [abriendo, setAbriendo] = useState(false)
  // Sin nombre legible la API manda «La inmobiliaria»: en medio de la frase va en minúscula.
  const aQuien = inmobiliaria === 'La inmobiliaria' ? 'la inmobiliaria' : inmobiliaria
  const descargar = async () => {
    setAbriendo(true)
    try {
      const aviso = await onDescargar()
      if (aviso) toast.info(aviso)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo abrir el documento. Intente de nuevo.')
    } finally {
      setAbriendo(false)
    }
  }
  return (
    <section aria-labelledby="titulo-pdf" className="space-y-3 rounded-xl border border-primary-200 bg-primary-50 p-4 text-sm sm:p-6">
      <h2 id="titulo-pdf" className="flex items-center gap-2 text-base font-semibold text-gray-900">
        <IconFileCheck className="h-5 w-5 shrink-0 text-primary-700" aria-hidden />
        PDF definitivo del inventario
      </h2>
      {d.listo ? (
        <>
          <p className="text-gray-700">
            Es el inventario en firme, con las firmas que había al generarlo, las observaciones que usted haya agregado y
            la huella de cada foto. Descárguelo y guárdelo.
          </p>
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
            <Button className="min-h-11 w-full sm:w-auto" onClick={() => void descargar()} disabled={abriendo}>
              {abriendo ? <IconLoader className="h-4 w-4 animate-spin" aria-hidden /> : <IconDownload className="h-4 w-4" aria-hidden />}
              Descargar PDF
            </Button>
            {d.verificacion_url && (
              <a
                href={d.verificacion_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center justify-center gap-1.5 font-medium text-primary-700 underline-offset-2 hover:underline"
              >
                Página para verificarlo
                <IconExternalLink className="h-4 w-4" aria-hidden />
                <span className="sr-only">(abre en otra pestaña)</span>
              </a>
            )}
          </div>
          {d.sha256 && (
            <p className="text-xs text-gray-600">
              Huella SHA-256: <span className="break-all font-mono text-gray-800">{d.sha256}</span>. En la página de
              verificación puede cargar el PDF y comprobar que no fue alterado.
            </p>
          )}
        </>
      ) : (
        <>
          <p className="flex items-start gap-2 text-gray-700" role="status">
            <IconClock className="mt-0.5 h-4 w-4 shrink-0 text-gray-500" aria-hidden />
            <span>
              {d.espera === 'generando'
                ? 'El PDF definitivo del inventario se está generando: toque «Descargar PDF» en un momento.'
                : `Se está preparando el PDF definitivo del inventario.${
                    d.espera_hasta ? ` Estará listo a más tardar el ${formatDateTime(d.espera_hasta)} (hora de Colombia).` : ''
                  }`}{' '}
              {d.enlace_vence
                ? `Puede descargarlo desde este enlace hasta el ${formatDateTime(d.enlace_vence)} (hora de Colombia); después, pídaselo a ${aQuien}.`
                : `Lo podrá descargar desde este enlace mientras siga vigente; también puede pedírselo a ${aQuien}.`}
            </span>
          </p>
          {d.espera === 'generando' && (
            <Button className="min-h-11 w-full sm:w-auto" onClick={() => void descargar()} disabled={abriendo}>
              {abriendo ? <IconLoader className="h-4 w-4 animate-spin" aria-hidden /> : <IconDownload className="h-4 w-4" aria-hidden />}
              Descargar PDF
            </Button>
          )}
        </>
      )}
    </section>
  )
}

export function InventarioFirmante({ token }: { token: string }) {
  const f = useInventarioFirmante(token)
  const [abierta, setAbierta] = useState<string | null>(null)
  const [recuperado, setRecuperado] = useState<BorradorObservacion | null>(null)
  const [visor, setVisor] = useState<FotoVista | null>(null)
  const v = f.vista

  const porDestino = useMemo(() => {
    const m = new Map<string, IObservacionFirmante[]>()
    for (const o of v?.observaciones ?? []) m.set(o.destino_id, [...(m.get(o.destino_id) ?? []), o])
    return m
  }, [v])
  // Al abrir la página, vuelve a lo que estaba escribiendo si se recargó antes de guardarlo.
  const buscado = useRef(false)
  useEffect(() => {
    if (!v || buscado.current) return
    buscado.current = true
    const b = leerBorrador(token)
    if (!b) return
    const inv = v.inventario
    const destinos = new Set([...inv.espacios.flatMap((e) => e.elementos), ...inv.contadores, ...inv.llaves].map((d) => d.id))
    const cabe = !v.recepcion && v.firma.recibe_observaciones && v.observaciones.length < v.parametros.max_observaciones
    const retomado = cabe ? retomarBorrador(b, destinos, v.observaciones) : null
    if (retomado) {
      setRecuperado(retomado)
      setAbierta(retomado.destino_id)
      return
    }
    borrarBorrador(token)
    if (faltaronFotos(b, v.observaciones)) {
      toast.info(
        `Su observación quedó guardada, pero algunas fotos no alcanzaron a llegar.${cabe ? ' Si las necesita, agregue otra observación con ellas.' : ''}`,
        { duration: 15_000 },
      )
    }
  }, [v, token])
  const anotarBorrador = useCallback((b: BorradorObservacion) => guardarBorrador(token, b), [token])
  const cerrarFormulario = () => {
    borrarBorrador(token)
    setRecuperado(null)
    setAbierta(null)
  }

  // Al ampliar una foto se abre la completa; el cuadrito es la miniatura.
  const completas = useMemo(() => fotosCompletas(v), [v])
  const verFoto = (foto: FotoVista) => setVisor({ ...foto, url: completas.get(foto.id) ?? foto.url })

  if (!v) {
    if (f.cargando) return <EsqueletoFlujo etiqueta="Cargando el inventario…" bloques={3} />
    return (
      <div className="mx-auto max-w-md space-y-4 rounded-xl border border-gray-200 bg-white p-6 text-center shadow-sm">
        <IconAlertTriangle className="mx-auto h-8 w-8 text-amber-600" aria-hidden />
        <p className="text-sm text-gray-800">{f.error?.mensaje ?? 'No se pudo abrir el inventario.'}</p>
        {f.error?.reintentable && (
          <Button variante="secondary" onClick={() => void f.cargar()}>
            <IconRefresh className="h-4 w-4" aria-hidden />
            Reintentar
          </Button>
        )}
        <ContactoCofianza />
      </div>
    )
  }

  const { inventario: inv, firma, parametros } = v
  // 7.6: la SALIDA es de solo lectura (sin plazo ni observaciones) y se muestra comparada con la entrada.
  const recepcion = v.recepcion ?? null
  const lleno = v.observaciones.length >= parametros.max_observaciones
  const puede = !recepcion && firma.recibe_observaciones && !lleno

  const formulario = (d: Destino, cerrar: () => void) => (
    <NuevaObservacion
      key={d.destino_id}
      destino={d}
      maxFotos={parametros.max_fotos_por_observacion}
      ladoMaximo={parametros.foto_lado_maximo}
      recuperado={recuperado}
      onBorrador={anotarBorrador}
      onCancelar={cerrar}
      onVerFoto={verFoto}
      onGuardar={async (texto, fotos, id, creada_en, avance) => {
        try {
          await f.guardarObservacion({ id, destino: d.destino, destino_id: d.destino_id, texto, creada_en, fotos }, avance)
        } catch (e) {
          // Venció el plazo: la página ya se recargó y lo dice; el formulario se cierra (reintentar volvería a fallar).
          if (e instanceof ErrorObservacion && e.cerradas) {
            cerrar()
            toast.error(e.message)
            return
          }
          throw e
        }
        fotos.forEach((x) => URL.revokeObjectURL(x.vista))
        cerrar()
        toast.success('Observación guardada.')
      }}
    />
  )

  const zona = (d: Destino) => (
    <ZonaObservacion
      destino={d}
      observaciones={porDestino.get(d.destino_id) ?? []}
      // Con un formulario abierto no se ofrece otro: cambiar de elemento perdería lo escrito y las fotos.
      puede={puede && abierta === null}
      abierta={abierta === d.destino_id}
      onAbrir={() => setAbierta(d.destino_id)}
      onCerrar={cerrarFormulario}
      onVerFoto={verFoto}
      formulario={formulario}
    />
  )

  return (
    <div className="space-y-6">
      {recepcion ? <CabeceraSalida v={v} r={recepcion} /> : <Cabecera v={v} />}
      {v.documento_en_firme &&
        (recepcion ? (
          <DocumentoSalida d={v.documento_en_firme} r={recepcion} inmobiliaria={inv.inmobiliaria} onDescargar={f.abrirDocumento} />
        ) : (
          <DocumentoDefinitivo d={v.documento_en_firme} inmobiliaria={inv.inmobiliaria} onDescargar={f.abrirDocumento} />
        ))}
      {recepcion && <DiferenciasDeLaSalida diferencias={inv.diferencias ?? []} />}
      {lleno && firma.recibe_observaciones && !recepcion && (
        <p className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <IconAlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          Llegó al máximo de {parametros.max_observaciones} observaciones de este inventario.
        </p>
      )}

      {inv.espacios.map((e) => (
        <section key={e.id} aria-labelledby={`espacio-${e.id}`} className="space-y-3 rounded-xl border border-gray-200 bg-white p-4">
          <h2 id={`espacio-${e.id}`} className="text-base font-semibold text-gray-900">
            {e.nombre}
          </h2>
          {e.fotos.length > 0 && (
            <FotosFila fotos={aVista(e.fotos)} editable={false} nombre={`${e.nombre}, fotos generales`} onVer={verFoto} onQuitar={nada} />
          )}
          <ul className="divide-y divide-gray-100">
            {e.elementos.map((el) => {
              const estado = ESTADOS_ELEMENTO.find((x) => x.id === el.estado)?.nombre
              const limpieza = LIMPIEZAS.find((x) => x.id === el.limpieza)?.nombre
              const enEntrada = recepcion ? el.entrada : null
              return (
                <li key={el.id} className="space-y-2 py-3 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                    <h3 className="text-sm font-medium text-gray-900">
                      {el.nombre}
                      {el.cantidad > 1 ? <span className="font-normal text-gray-600"> · {el.cantidad}</span> : null}
                    </h3>
                    {recepcion ? (
                      // 7.2: en la salida cada elemento lleva su marca frente a la entrada (sin estado ni limpieza).
                      <p className={cn('text-xs', esDiferencia(el.comparacion) ? 'font-medium text-red-800' : 'text-gray-700')}>
                        Frente a la entrada: {el.comparacion ? NOMBRE_COMPARACION[el.comparacion] : 'sin dato'}
                      </p>
                    ) : (
                      <p className="text-xs text-gray-700">{[estado, limpieza].filter(Boolean).join(' · ') || 'Sin dato'}</p>
                    )}
                  </div>
                  {recepcion &&
                    (enEntrada ? (
                      <div className="space-y-2 rounded-lg bg-gray-50 px-3 py-2">
                        <p className="break-words text-xs text-gray-700">
                          <span className="font-medium text-gray-900">En la entrada:</span>{' '}
                          {[
                            ESTADOS_ELEMENTO.find((x) => x.id === enEntrada.estado)?.nombre,
                            LIMPIEZAS.find((x) => x.id === enEntrada.limpieza)?.nombre?.toLowerCase(),
                          ]
                            .filter(Boolean)
                            .join(', ') || 'sin dato'}
                          {enEntrada.observacion ? `. ${enEntrada.observacion}` : ''}
                        </p>
                        {enEntrada.fotos.length > 0 && (
                          <FotosFila
                            fotos={aVista(enEntrada.fotos)}
                            editable={false}
                            nombre={`${el.nombre} en la entrada`}
                            onVer={verFoto}
                            onQuitar={nada}
                          />
                        )}
                      </div>
                    ) : (
                      <p className="text-xs text-gray-600">No estaba en la entrada.</p>
                    ))}
                  {el.observacion && (
                    <p className="whitespace-pre-line break-words text-sm text-gray-700">
                      <span className="text-gray-500">Del asesor: </span>
                      {el.observacion}
                    </p>
                  )}
                  {el.fotos.length > 0 && (
                    <FotosFila
                      fotos={aVista(el.fotos)}
                      editable={false}
                      nombre={recepcion ? `${el.nombre} en la salida` : el.nombre}
                      onVer={verFoto}
                      onQuitar={nada}
                    />
                  )}
                  {zona({ destino: 'elemento', destino_id: el.id, titulo: `${e.nombre} · ${el.nombre}` })}
                </li>
              )
            })}
          </ul>
        </section>
      ))}

      {inv.contadores.length > 0 && (
        <section aria-labelledby="titulo-contadores" className="space-y-3 rounded-xl border border-gray-200 bg-white p-4">
          <h2 id="titulo-contadores" className="text-base font-semibold text-gray-900">
            Contadores
          </h2>
          <ul className="divide-y divide-gray-100">
            {inv.contadores.map((c) => {
              const titulo = `Contador de ${NOMBRE_CONTADOR[c.tipo].toLowerCase()}`
              return (
                <li key={c.id} className="space-y-2 py-3 first:pt-0 last:pb-0">
                  <h3 className="text-sm font-medium text-gray-900">{titulo}</h3>
                  <p className="text-sm text-gray-700">
                    {c.numero_medidor ? `Medidor ${c.numero_medidor}` : 'Sin número de medidor'} · Lectura{' '}
                    {c.lectura !== null ? c.lectura.toLocaleString('es-CO') : 'sin dato'}
                  </p>
                  {recepcion &&
                    (c.entrada ? (
                      <p className="rounded-lg bg-gray-50 px-3 py-2 text-xs text-gray-700">
                        <span className="font-medium text-gray-900">En la entrada:</span>{' '}
                        {c.entrada.lectura === null ? 'sin lectura' : `lectura ${numeroCo(c.entrada.lectura)}`}
                        {c.diferencia !== null && c.diferencia !== undefined && (
                          <>
                            {' · '}
                            <span className="font-medium text-gray-900">Diferencia: {numeroCo(c.diferencia, true)}</span>
                          </>
                        )}
                      </p>
                    ) : (
                      <p className="text-xs text-gray-600">No estaba en la entrada.</p>
                    ))}
                  {c.fotos.length > 0 && (
                    <FotosFila fotos={aVista(c.fotos)} editable={false} nombre={titulo} onVer={verFoto} onQuitar={nada} />
                  )}
                  {zona({ destino: 'contador', destino_id: c.id, titulo })}
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {inv.llaves.length > 0 && (
        <section aria-labelledby="titulo-llaves" className="space-y-3 rounded-xl border border-gray-200 bg-white p-4">
          <h2 id="titulo-llaves" className="text-base font-semibold text-gray-900">
            Llaves y controles
          </h2>
          <ul className="divide-y divide-gray-100">
            {inv.llaves.map((l) => {
              const cantidad = l.cantidad ?? 0
              const titulo = `${cantidad} ${cantidad === 1 ? NOMBRE_LLAVE[l.tipo].uno : NOMBRE_LLAVE[l.tipo].varios}`.toLowerCase()
              return (
                <li key={l.id} className="space-y-2 py-3 first:pt-0 last:pb-0">
                  <h3 className="text-sm font-medium text-gray-900">
                    {cantidad} {cantidad === 1 ? NOMBRE_LLAVE[l.tipo].uno : NOMBRE_LLAVE[l.tipo].varios}
                    {l.descripcion ? <span className="font-normal text-gray-600"> · {l.descripcion}</span> : null}
                  </h3>
                  {recepcion && l.entrada && (
                    <p className={cn('rounded-lg px-3 py-2 text-xs', l.faltan ? 'bg-red-50 text-red-800' : 'bg-gray-50 text-gray-700')}>
                      Cantidad en la entrada: {l.entrada.cantidad}.{' '}
                      {l.faltan ? `${l.faltan === 1 ? 'Falta 1' : `Faltan ${l.faltan}`}: queda como faltante.` : 'Se devolvió todo lo entregado.'}
                    </p>
                  )}
                  {l.fotos.length > 0 ? (
                    <FotosFila fotos={aVista(l.fotos)} editable={false} nombre={titulo} onVer={verFoto} onQuitar={nada} />
                  ) : (
                    <p className="flex items-center gap-1.5 text-xs text-gray-500">
                      <IconImage className="h-4 w-4" aria-hidden />
                      Sin fotos
                    </p>
                  )}
                  {zona({ destino: 'llave', destino_id: l.id, titulo })}
                </li>
              )
            })}
          </ul>
        </section>
      )}

      <ContactoCofianza />
      {visor && <VisorFoto foto={visor} onCerrar={() => setVisor(null)} />}
    </div>
  )
}
