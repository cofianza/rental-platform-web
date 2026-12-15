'use client'

/**
 * Página de captura de un inventario (módulo de inventario v1.1, numeral 5). Funciona sin conexión: lo que se toma se
 * guarda en el celular y se envía cuando vuelve la señal, con la página abierta. Cofianza y quien solo consulta la ven en lectura.
 * Al terminar, el asesor lo cierra; cerrado no se edita y una corrección es una versión nueva con su motivo (6.1).
 * CAPTACION y ENTRADA se envían a firmar al cerrarlos, con el contrato del que son anexo y quién firma (6.2 a 6.5).
 * SALIDA e INSPECCION (7) se comparan con la entrada y al cerrarlas quedan CERRADO con su PDF comparativo. La INSPECCION
 * no se firma; la SALIDA la firman quien recibe y, si está presente, el arrendatario (7.6), y su PDF espera esas firmas.
 */

import { useCallback, useId, useMemo, useState } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import {
  IconAlertTriangle,
  IconArrowLeft,
  IconCheckCircle,
  IconChevronDown,
  IconChevronUp,
  IconChevronRight,
  IconClock,
  IconHistory,
  IconInfo,
  IconLoader,
  IconLock,
  IconPencil,
  IconRefresh,
} from '@/components/icons'
import { Button, buttonClasses } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { MotivoDialog } from '@/components/ui/MotivoDialog'
import { Skeleton } from '@/components/ui/Skeleton'
import { CamaraInventario } from '@/components/inventario/CamaraInventario'
import { ContadoresSeccion, LlavesSeccion } from '@/components/inventario/ContadoresLlaves'
import { ElementoCaptura } from '@/components/inventario/ElementoCaptura'
import { FirmaDialog } from '@/components/inventario/FirmaDialog'
import { DocumentoEnFirme, FirmaInventario, quienFirmaInventario } from '@/components/inventario/FirmaInventario'
import { FotosFila, VisorFoto } from '@/components/inventario/FotosInventario'
import { RecepcionDialog } from '@/components/inventario/RecepcionDialog'
import { DiferenciasSalida, DocumentoComparativo, FirmaSalida, ResumenComparativo } from '@/components/inventario/SalidaInventario'
import { NOMBRE_SALIDA_ESPERANDO_FIRMAS, NOMBRE_SALIDA_PREPARANDO_PDF } from '@/components/inventarios/comunes'
import {
  useCapturaInventario,
  type EspacioVista,
  type EstadoEnvio,
  type FotoVista,
  type NuevaFoto,
  type VistaInventario,
} from '@/hooks/useCapturaInventario'
import { formatDate, formatDateTime } from '@/lib/constants'
import {
  NOMBRE_ESTADO_INVENTARIO,
  NOMBRE_TIPO_INVENTARIO,
  SIN_LLAVES_ENTRADA,
  esComparativo,
  esDeEntrada,
  firmaDeRecepcion,
  plural,
  requiereFirma,
  rutaCaptura,
  textoSinConexion,
} from '@/lib/inventario/reglas'
import { cn } from '@/lib/utils'
import type { DestinoFoto, IEntradaTardia, IPendiente } from '@/types/inventario'

interface CamaraAbierta {
  destino: DestinoFoto
  destino_id: string
  titulo: string
  /** 7.1: las fotos de la entrada de lo mismo (SALIDA e INSPECCION). */
  referencias: Array<{ id: string; url: string | null }>
}

/** 7.1: las fotos de la entrada del espacio, elemento, contador o llaves que se va a fotografiar. */
function referenciasDe(vista: VistaInventario, destino: DestinoFoto, destinoId: string): CamaraAbierta['referencias'] {
  if (!esComparativo(vista.tipo)) return []
  switch (destino) {
    case 'espacio':
      return vista.espacios.find((e) => e.id === destinoId)?.entrada_fotos ?? []
    case 'elemento':
      for (const e of vista.espacios) {
        const el = e.elementos.find((x) => x.id === destinoId)
        if (el) return el.entrada?.fotos ?? []
      }
      return []
    case 'contador':
      return vista.contadores.find((c) => c.id === destinoId)?.entrada?.fotos ?? []
    default:
      return vista.llaves.find((l) => l.id === destinoId)?.entrada?.fotos ?? []
  }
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

  // Sin conexión, una sola línea: la explicación va en la página (ExplicacionSinConexion).
  if (!enLinea) {
    icono = <IconClock className="h-4 w-4 shrink-0" aria-hidden />
    tono = 'bg-amber-50 text-amber-900'
    texto = textoSinConexion(porEnviar)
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
    texto = envio.tipo === 'error' ? envio.mensaje : textoSinConexion(porEnviar, 'Cofianza no responde')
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

/** Qué pasa con lo guardado mientras no hay conexión (la franja de arriba solo dice cuánto hay). */
function ExplicacionSinConexion({ enLinea, envio }: { enLinea: boolean; envio: EstadoEnvio }) {
  if (enLinea && envio.tipo !== 'sin_red') return null
  return (
    <p className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
      <IconInfo className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      {enLinea
        ? 'Cofianza no responde en este momento. Lo guardado en este celular se vuelve a enviar solo mientras esta página esté abierta.'
        : 'Lo que tome se guarda en este celular y se envía a Cofianza cuando vuelva la señal, con esta página abierta. Si la cierra, ábrala de nuevo con señal.'}
    </p>
  )
}

function Pendientes({
  pendientes,
  porEnviar,
  onIr,
  cierre,
  comparativo,
}: {
  pendientes: IPendiente[]
  /** Lo que sigue en el celular sin enviar, en palabras (vacío = nada). */
  porEnviar: string
  onIr: (p: IPendiente) => void
  /** Quien captura: el botón de cerrar y, si hoy no se puede, por qué. */
  cierre: Cierre | null
  /** SALIDA o INSPECCION: cada elemento se marca frente a la entrada. */
  comparativo: boolean
}) {
  const [todos, setTodos] = useState(false)
  if (pendientes.length === 0) {
    return (
      <div className="space-y-3 rounded-lg border border-primary-200 bg-primary-50 px-4 py-3 text-sm text-primary-900">
        <p className="flex items-start gap-2">
          <IconCheckCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span>
            {comparativo
              ? 'No falta nada: cada elemento está comparado con la entrada y cada diferencia tiene su foto y su descripción.'
              : 'No falta nada: cada elemento está revisado y con las fotos que necesita.'}
            {porEnviar && ` Todavía hay ${porEnviar} por enviar a Cofianza.`}
          </span>
        </p>
        {cierre && <BotonCerrar cierre={cierre} />}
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

interface Cierre {
  /** Por qué hoy no se puede cerrar (null = se puede). */
  motivo: { texto: string; onVer?: () => void } | null
  onCerrar: () => void
}

/** «Cerrar inventario» y, si hoy no se puede, por qué (va arriba, con lo que falta, y al final de la página). */
function BotonCerrar({ cierre }: { cierre: Cierre }) {
  const idMotivo = useId()
  return (
    <div>
      <Button
        className="min-h-11 w-full sm:w-auto"
        onClick={cierre.onCerrar}
        disabled={Boolean(cierre.motivo)}
        aria-describedby={cierre.motivo ? idMotivo : undefined}
      >
        <IconLock className="h-4 w-4" aria-hidden />
        Cerrar inventario
      </Button>
      {cierre.motivo && (
        <p id={idMotivo} className="mt-1 text-xs text-gray-700">
          {cierre.motivo.texto}
          {cierre.motivo.onVer && (
            <>
              {' '}
              <button type="button" onClick={cierre.motivo.onVer} className={ENLACE_LINEA}>
                Ver dónde
              </button>
            </>
          )}
        </p>
      )}
    </div>
  )
}

type Destino = Pick<IPendiente, 'espacio_id' | 'elemento_id' | 'contador_id' | 'llave_id'>

/** Dónde está la primera foto que Cofianza no recibió (para llevar a ella). */
function primeraRechazada(vista: VistaInventario): Destino | null {
  const hay = (fotos: FotoVista[]) => fotos.some((f) => f.estado === 'rechazada')
  for (const e of vista.espacios) {
    if (hay(e.fotos)) return { espacio_id: e.id }
    const el = e.elementos.find((x) => hay(x.fotos))
    if (el) return { espacio_id: e.id, elemento_id: el.id }
  }
  const contador = vista.contadores.find((c) => hay(c.fotos))
  if (contador) return { contador_id: contador.id }
  const llave = vista.llaves.find((l) => hay(l.fotos))
  return llave ? { llave_id: llave.id } : null
}

/** La versión se nombra cuando hay más de una: la corrección y la que fue corregida. */
const conNumeroDeVersion = (v: { version: number; estado: string; correccion?: unknown }) =>
  v.version > 1 || v.estado === 'reemplazado' || Boolean(v.correccion)

const ENLACE_VERSION =
  'inline-flex min-h-10 items-center gap-1 font-medium underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500'

/** Enlace a otra versión (carga completa: cada versión es su propia página, que abre sin señal). */
function EnlaceVersion({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <a href={rutaCaptura(id)} className={ENLACE_VERSION}>
      {children}
      <IconChevronRight className="h-4 w-4" aria-hidden />
    </a>
  )
}

/** Una corrección en captura: qué versión corrige y por qué. */
function CorreccionEnCaptura({ vista }: { vista: VistaInventario }) {
  if (!vista.reemplaza_a) return null
  return (
    <section aria-labelledby="titulo-version" className="rounded-lg border border-gray-200 bg-white px-4 py-3 text-sm text-gray-800">
      <h2 id="titulo-version" className="flex items-center gap-2 font-semibold text-gray-900">
        <IconHistory className="h-4 w-4 shrink-0 text-gray-500" aria-hidden />
        Versión {vista.version}: corrige la versión {vista.reemplaza_a.version}
      </h2>
      {vista.motivo_version && <p className="mt-1 break-words">Motivo: {vista.motivo_version}</p>}
      <p className="mt-1 text-gray-600">
        Al cerrar esta versión, la versión {vista.reemplaza_a.version} queda reemplazada. Las dos se conservan.
      </p>
      <EnlaceVersion id={vista.reemplaza_a.id}>Ver la versión {vista.reemplaza_a.version}</EnlaceVersion>
    </section>
  )
}

/**
 * 6.7, solo Cofianza (la API no la manda a la inmobiliaria): si la ENTRADA se inició después del plazo desde la entrega
 * del contrato. Se evaluó al cerrarla, con el contrato elegido; con uno escrito a mano no hay fecha que comparar.
 */
function EntradaTardia({ t, correccion }: { t: IEntradaTardia; correccion: boolean }) {
  if (!t.evaluada) {
    return (
      <p className="flex items-start gap-2 rounded-lg border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-700">
        <IconInfo className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        No se evaluó si la entrada se inició a tiempo. Lo usual es que al cerrarla se hayan escrito el número y la fecha
        del contrato en vez de elegirlo de los contratos de la plataforma.
      </p>
    )
  }
  // Se evaluó con el contrato elegido al cerrar; si después se reenvió a firma con otro, la marca no cambia.
  const contrato = t.contrato_numero ? `El contrato N.º ${t.contrato_numero}, elegido al cerrarla,` : 'El contrato elegido al cerrarla'
  const entrega =
    t.origen === 'entrega'
      ? `${contrato} registra la entrega el ${formatDate(t.fecha_entrega)}.`
      : `${contrato} no registra una fecha de entrega aparte: se tomó su fecha de inicio (${formatDate(t.fecha_entrega)}).`
  // En una corrección cuenta el inicio de la versión 1: es la misma entrada.
  const inicio = `La entrada se inició el ${formatDate(t.inicio)}${correccion ? ' (versión 1)' : ''}`
  if (!t.tardia) {
    return (
      <p className="text-sm text-gray-600">
        Entrada iniciada a tiempo. {inicio}, con plazo hasta el {formatDate(t.plazo_hasta)}. {entrega}
      </p>
    )
  }
  return (
    <p className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
      <IconAlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      <span>
        <span className="font-medium">Inicio tardío.</span> {inicio}, y el plazo para iniciarla era hasta el{' '}
        {formatDate(t.plazo_hasta)}. {entrega}
      </span>
    </p>
  )
}

/** Un inventario cerrado (6.1): cuándo y quién lo cerró, de qué versión viene y la corrección, si la hay. */
function InventarioCerrado({
  vista,
  puedeCorregir,
  enLinea,
  onCorregir,
}: {
  vista: VistaInventario
  puedeCorregir: boolean
  enLinea: boolean
  onCorregir: () => void
}) {
  const reemplazado = vista.estado === 'reemplazado'
  // La salida cerrada cuyo PDF espera: el mismo nombre que en la lista y en el inmueble.
  const espera = vista.tipo === 'salida' && vista.estado === 'cerrado' && vista.documento && !vista.documento.listo ? vista.documento.espera : null
  return (
    <section aria-labelledby="titulo-cerrado" className="space-y-1 rounded-lg border border-gray-200 bg-white px-4 py-3 text-sm text-gray-800">
      <h2 id="titulo-cerrado" className="flex items-center gap-2 font-semibold text-gray-900">
        <IconLock className="h-4 w-4 shrink-0 text-gray-500" aria-hidden />
        {espera === 'firmas'
          ? NOMBRE_SALIDA_ESPERANDO_FIRMAS
          : espera === 'archivo'
            ? NOMBRE_SALIDA_PREPARANDO_PDF
            : NOMBRE_ESTADO_INVENTARIO[vista.estado]}
        {conNumeroDeVersion(vista) && <span className="font-normal text-gray-600">· versión {vista.version}</span>}
      </h2>
      <p>
        {vista.cerrado_en
          ? `Cerrado (${formatDateTime(vista.cerrado_en)})${vista.cerrado_por ? ` por ${vista.cerrado_por.nombre}` : ''}. `
          : ''}
        Ya no se puede cambiar.
      </p>
      {vista.reemplaza_a && (
        <>
          <p className="break-words">
            Corrige la versión {vista.reemplaza_a.version}
            {vista.motivo_version ? `. Motivo: ${vista.motivo_version}` : '.'}
          </p>
          <EnlaceVersion id={vista.reemplaza_a.id}>Ver la versión {vista.reemplaza_a.version}</EnlaceVersion>
        </>
      )}
      {vista.correccion &&
        (reemplazado ? (
          <>
            <p className="font-medium text-gray-900">
              Reemplazado por la versión {vista.correccion.version}
              {vista.reemplazado_en ? ` (${formatDateTime(vista.reemplazado_en)})` : ''}. Esta versión se conserva como
              estaba.
            </p>
            <EnlaceVersion id={vista.correccion.id}>Ver la versión {vista.correccion.version}</EnlaceVersion>
          </>
        ) : (
          <>
            <p className="font-medium text-gray-900">
              {vista.correccion.estado === 'borrador'
                ? `La versión ${vista.correccion.version} lo está corrigiendo (en captura). Mientras no se cierre, esta sigue vigente.`
                : `La versión ${vista.correccion.version} lo corrige.`}
            </p>
            <EnlaceVersion id={vista.correccion.id}>
              {vista.correccion.estado === 'borrador' ? 'Abrir' : 'Ver'} la versión {vista.correccion.version}
            </EnlaceVersion>
          </>
        ))}
      {puedeCorregir && (
        <div className="pt-2">
          <Button variante="secondary" className="min-h-11 w-full sm:w-auto" onClick={onCorregir} disabled={!enLinea}>
            <IconPencil className="h-4 w-4" aria-hidden />
            Corregir con una versión nueva
          </Button>
          <p className="mt-1 text-xs text-gray-600">
            {enLinea
              ? 'Se crea una versión nueva con todo lo de esta, para corregir lo que haga falta. Esta se conserva.'
              : 'Para corregirlo necesita conexión.'}
          </p>
        </div>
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
  const [confirmarCierre, setConfirmarCierre] = useState(false)
  const [cerrando, setCerrando] = useState(false)
  const [corrigiendo, setCorrigiendo] = useState(false)
  const [creandoVersion, setCreandoVersion] = useState(false)
  const [confirmarBorrarQuedo, setConfirmarBorrarQuedo] = useState(false)
  // 6.2: al cerrar (CAPTACION y ENTRADA) o en «Cambiar datos y reenviar».
  const [firmaDialog, setFirmaDialog] = useState<'cerrar' | 'reenviar' | null>(null)
  // 7.6: al cerrar la SALIDA o en su «Cambiar datos y reenviar».
  const [recepcionDialog, setRecepcionDialog] = useState<'cerrar' | 'reenviar' | null>(null)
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

  const ir = (p: Destino) => {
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
  const abrirCamara = useCallback(
    (destino: DestinoFoto, destinoId: string, titulo: string) =>
      setCamara(vista ? { destino, destino_id: destinoId, titulo, referencias: referenciasDe(vista, destino, destinoId) } : null),
    [vista],
  )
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
  // Se cierra solo lo que ya llegó a Cofianza (6.1): con algo en el celular, primero se envía.
  const rechazada = c.porEnviar.rechazadas > 0 ? primeraRechazada(vista) : null
  const motivoNoCierra: Cierre['motivo'] = !c.enLinea
    ? { texto: 'Para cerrarlo necesita conexión.' }
    : c.envio.tipo === 'sin_sesion'
      ? { texto: 'Inicie sesión para cerrarlo.' }
      : c.porEnviar.rechazadas > 0
        ? {
            texto: 'Antes de cerrarlo, quite las fotos que Cofianza no recibió (con borde rojo) y, si hacen falta, tómelas de nuevo.',
            onVer: rechazada ? () => ir(rechazada) : undefined,
          }
        : c.porEnviar.cambios + c.porEnviar.fotos > 0
          ? { texto: 'Se puede cerrar cuando todo lo de este celular haya llegado a Cofianza.' }
          : c.envio.tipo === 'enviando'
            ? { texto: 'Revisando con Cofianza…' }
            : null
  const seFirma = requiereFirma(vista.tipo)
  const comparativo = esComparativo(vista.tipo)
  const esSalida = vista.tipo === 'salida'
  // 7.6: la salida la firman quien recibe y, si está presente, el arrendatario.
  const conRecepcion = firmaDeRecepcion(vista.tipo)
  const cierre: Cierre | null = editable
    ? {
        motivo: motivoNoCierra,
        onCerrar: () => (seFirma ? setFirmaDialog('cerrar') : conRecepcion ? setRecepcionDialog('cerrar') : setConfirmarCierre(true)),
      }
    : null
  // 7.7 y 7.9: la salida y la inspección quedan cerradas con su PDF comparativo; el de la salida espera las firmas (7.6).
  const despuesDelCierre = !comparativo
    ? ''
    : esSalida
      ? ' Su PDF, que compara cada foto con la de la entrada, se genera cuando lo firmen; si un día después del cierre falta alguna firma, se genera con las que haya. Las diferencias quedan registradas y después no se pueden agregar otras.'
      : ' Se genera el PDF que compara cada foto con la de la entrada.'
  // 7.4: una entrada sin llaves deja la salida sin con qué compararlas (se avisa; no impide cerrar).
  const sinLlaves = esDeEntrada(vista.tipo) && vista.llaves.length === 0
  // Lo de otro celular entra solo si llegó a Cofianza antes del cierre.
  const otroCelular =
    'Si tomó fotos o hizo cambios en otro celular, ábralo con señal antes de cerrar: lo que no haya llegado a Cofianza no queda en el inventario.'
  const avisoCierre = `${
    vista.reemplaza_a
      ? `Después de cerrarlo ya no se puede cambiar, y la versión ${vista.reemplaza_a.version} queda reemplazada por esta. Las dos se conservan.${despuesDelCierre} Si luego hay que corregir algo, se hace otra versión con su motivo.`
      : `Después de cerrarlo ya no se puede cambiar.${despuesDelCierre} Si luego hay que corregir algo, se hace una versión nueva con su motivo, y esta se conserva.`
  } ${otroCelular}${sinLlaves ? ` ${SIN_LLAVES_ENTRADA}` : ''}`
  // Cerrado o descartado desde otro lado (o ya fuera de su alcance) con algo de este celular sin enviar: ya no puede llegar.
  const cerradoAfuera = c.envio.tipo === 'cerrado'
  const quedo = { cambios: c.porEnviar.cambios, fotos: c.porEnviar.fotos + c.porEnviar.rechazadas }
  const quedoTexto = vista.estado !== 'borrador' || cerradoAfuera ? porEnviarTexto(quedo) : ''
  const fotoProps = {
    onVerFoto: setVisor,
    onQuitarFoto: setFotoAQuitar,
    onTomarFoto: (destino: DestinoFoto) => (destinoId: string, titulo: string) => abrirCamara(destino, destinoId, titulo),
  }

  return (
    <div className="pb-16">
      <header className="sticky top-0 z-30 border-b border-gray-200 bg-white">
        <div className="mx-auto flex max-w-2xl items-center gap-2 px-2 py-2">
          <Link
            href={`/inmuebles/${vista.inmueble_id}`}
            aria-label="Volver al inmueble"
            onClick={(e) => {
              // El inmueble no abre sin señal (solo esta página queda guardada): se avisa en vez de dejar una página de error.
              if (navigator.onLine) return
              e.preventDefault()
              toast.info('Sin conexión: el inmueble se abre con señal. Lo de este inventario queda guardado aquí.')
            }}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-gray-700 hover:bg-gray-100"
          >
            <IconArrowLeft className="h-5 w-5" aria-hidden />
          </Link>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-base font-semibold text-gray-900">
              Inventario · {NOMBRE_TIPO_INVENTARIO[vista.tipo]}
              {conNumeroDeVersion(vista) ? ` · versión ${vista.version}` : ''}
            </h1>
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
        {vista.estado !== 'borrador' ? (
          <InventarioCerrado
            vista={vista}
            puedeCorregir={c.puedeCorregir}
            enLinea={c.enLinea}
            onCorregir={() => setCorrigiendo(true)}
          />
        ) : (
          !editable &&
          c.envio.tipo !== 'cerrado' && (
            <p className="flex items-start gap-2 rounded-lg border border-gray-200 bg-white px-4 py-3 text-sm text-gray-700">
              <IconInfo className="mt-0.5 h-4 w-4 shrink-0 text-gray-500" aria-hidden />
              En captura. Lo toma el asesor de la inmobiliaria desde su celular; aquí lo ve tal como Cofianza lo ha recibido.
            </p>
          )
        )}
        {seFirma && vista.firma && vista.estado !== 'borrador' && vista.estado !== 'reemplazado' && (
          <FirmaInventario
            vista={vista}
            firma={vista.firma}
            puedeReenviar={c.puedeCapturar}
            enLinea={c.enLinea}
            onReenviar={() => setFirmaDialog('reenviar')}
            onAbrirDocumento={(cual) => c.abrirDocumento(cual)}
            onVerFoto={setVisor}
          />
        )}
        {/* La versión que estuvo en firme conserva su PDF definitivo (la lista también lo ofrece). */}
        {seFirma && vista.estado === 'reemplazado' && vista.firma?.documento_en_firme && (
          <div className="text-sm">
            <DocumentoEnFirme
              d={vista.firma.documento_en_firme}
              quien={quienFirmaInventario(vista, vista.firma)}
              enLinea={c.enLinea}
              onAbrir={() => c.abrirDocumento('en_firme')}
            />
          </div>
        )}
        {conRecepcion && vista.firma && vista.estado === 'cerrado' && (
          <FirmaSalida
            firma={vista.firma}
            documento={vista.documento}
            puedeReenviar={c.puedeCapturar}
            enLinea={c.enLinea}
            onReenviar={() => setRecepcionDialog('reenviar')}
            onAbrirDocumento={(cual) => c.abrirDocumento(cual)}
          />
        )}
        {vista.estado === 'borrador' && <CorreccionEnCaptura vista={vista} />}
        {comparativo && <ResumenComparativo vista={vista} enLinea={c.enLinea} />}
        {comparativo && vista.documento && vista.estado !== 'borrador' && (
          <DocumentoComparativo
            d={vista.documento}
            salida={esSalida}
            enFirma={vista.firma?.intento?.estado === 'en_firma'}
            enLinea={c.enLinea}
            onAbrir={() => c.abrirDocumento('en_firme')}
          />
        )}
        {quedoTexto && (
          <section className="space-y-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            <p className="flex items-start gap-2">
              <IconAlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              {vista.estado !== 'borrador' ? (
                <span>
                  Quedaron en este celular {quedoTexto} que no llegaron a Cofianza antes del cierre: no forman parte de
                  este inventario.{c.puedeCorregir ? ' Si hace falta, corríjalo con una versión nueva.' : ''}
                </span>
              ) : (
                <span>Quedaron en este celular {quedoTexto} que no llegaron a Cofianza y ya no se pueden enviar.</span>
              )}
            </p>
            <Button variante="secondary" tamano="sm" className="min-h-10" onClick={() => setConfirmarBorrarQuedo(true)}>
              Borrar lo que quedó en este celular
            </Button>
          </section>
        )}
        {editable && <ExplicacionSinConexion enLinea={c.enLinea} envio={c.envio} />}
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
        {vista.entrada_tardia && vista.estado !== 'borrador' && <EntradaTardia t={vista.entrada_tardia} correccion={vista.version > 1} />}

        {vista.estado === 'borrador' && !cerradoAfuera && (
          <Pendientes
            pendientes={vista.pendientes}
            porEnviar={porEnviarTexto(c.porEnviar)}
            onIr={ir}
            cierre={cierre}
            comparativo={comparativo}
          />
        )}
        {esSalida && vista.diferencias && <DiferenciasSalida diferencias={vista.diferencias} cerrada={vista.estado !== 'borrador'} />}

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
                comparativo={comparativo}
                onAlternar={() => alternar(espacio.id)}
                onCambiarElemento={c.cambiarElemento}
                onTomarFoto={abrirCamara}
                onVerFoto={setVisor}
                onQuitarFoto={setFotoAQuitar}
              />
            ))}
          </ul>
        </section>

        <ContadoresSeccion
          contadores={vista.contadores}
          comparativo={comparativo}
          editable={editable}
          onGuardar={(x) => void c.guardarContador(x)}
          onQuitar={c.quitarContador}
          onVerFoto={fotoProps.onVerFoto}
          onQuitarFoto={fotoProps.onQuitarFoto}
          onTomarFoto={fotoProps.onTomarFoto('contador')}
        />

        <LlavesSeccion
          llaves={vista.llaves}
          comparativo={comparativo}
          salida={esSalida}
          editable={editable}
          onGuardar={(x) => void c.guardarLlave(x)}
          onQuitar={c.quitarLlave}
          avisarSinLlaves={editable && esDeEntrada(vista.tipo)}
          onVerFoto={fotoProps.onVerFoto}
          onQuitarFoto={fotoProps.onQuitarFoto}
          onTomarFoto={fotoProps.onTomarFoto('llave')}
        />

        {editable && (
          <div className="space-y-4 border-t border-gray-200 pt-6">
            {cierre && vista.pendientes.length === 0 && <BotonCerrar cierre={cierre} />}
            <div>
              <Button variante="secondary" className="min-h-11 text-red-700" onClick={() => setConfirmarDescartar(true)} disabled={!c.enLinea}>
                {vista.reemplaza_a ? 'Descartar corrección' : 'Descartar inventario'}
              </Button>
              {!c.enLinea && <p className="mt-1 text-xs text-gray-600">Para descartarlo necesita conexión.</p>}
            </div>
          </div>
        )}
      </main>

      {camara && (
        <CamaraInventario
          titulo={camara.titulo}
          ladoMaximo={vista.parametros.foto_lado_maximo}
          onGuardar={guardarDesdeCamara}
          onCerrar={cerrarCamara}
          referencias={camara.referencias}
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
        title={vista.reemplaza_a ? '¿Descartar esta corrección?' : '¿Descartar este inventario?'}
        message={
          vista.reemplaza_a
            ? `Se borra la versión ${vista.version} con lo que se le cambió, también lo que este celular no ha enviado. La versión ${vista.reemplaza_a.version} sigue vigente, como estaba. No se puede deshacer.`
            : 'Se borra lo capturado con sus fotos, también lo que este celular no ha enviado. No se puede deshacer. Si al iniciarlo se descontó de sus inventarios disponibles, se le devuelve; si su inmobiliaria debe inventarios de una compra reembolsada, cubre uno de esos.'
        }
        confirmLabel="Descartar"
        variant="danger"
        isLoading={descartando}
        focoEnCancelar
      />
      <ConfirmDialog
        isOpen={confirmarCierre}
        onClose={() => setConfirmarCierre(false)}
        onConfirm={async () => {
          setCerrando(true)
          await c.cerrar()
          setCerrando(false)
          setConfirmarCierre(false)
        }}
        title="¿Cerrar este inventario?"
        message={avisoCierre}
        confirmLabel="Cerrar inventario"
        isLoading={cerrando}
        focoEnCancelar
      />
      <ConfirmDialog
        isOpen={confirmarBorrarQuedo}
        onClose={() => setConfirmarBorrarQuedo(false)}
        onConfirm={async () => {
          await c.borrarLoQueQuedo()
          setConfirmarBorrarQuedo(false)
        }}
        title="¿Borrar lo que quedó en este celular?"
        message={`Se borran de este celular ${quedoTexto || 'los cambios y las fotos que no llegaron'}.${
          vista.estado !== 'borrador' ? ' El inventario cerrado no cambia.' : ''
        } No se puede deshacer.`}
        confirmLabel="Borrar"
        variant="danger"
        focoEnCancelar
      />
      <FirmaDialog
        isOpen={firmaDialog !== null}
        onClose={() => setFirmaDialog(null)}
        modo={firmaDialog ?? 'cerrar'}
        avisoCierre={avisoCierre}
        plazoHasta={vista.firma?.plazo_hasta ?? null}
        cargarDatos={c.datosFirma}
        onEnviar={(firma) => (firmaDialog === 'reenviar' ? c.reenviarFirma(firma) : c.cerrar({ firma }))}
      />
      <RecepcionDialog
        isOpen={recepcionDialog !== null}
        onClose={() => setRecepcionDialog(null)}
        modo={recepcionDialog ?? 'cerrar'}
        avisoCierre={avisoCierre}
        reenviarHasta={vista.firma?.reenviar_hasta ?? null}
        cargarDatos={c.datosRecepcion}
        onEnviar={(recepcion) => (recepcionDialog === 'reenviar' ? c.reenviarRecepcion(recepcion) : c.cerrar({ recepcion }))}
      />
      <MotivoDialog
        isOpen={corrigiendo}
        onClose={() => setCorrigiendo(false)}
        onConfirm={async (motivo) => {
          setCreandoVersion(true)
          const lista = await c.corregir(motivo)
          // Lista: la página se va a la versión nueva; el botón sigue ocupado hasta que cargue.
          if (!lista) setCreandoVersion(false)
          return lista
        }}
        title="Corregir con una versión nueva"
        descripcion={`Se crea la versión ${vista.version + 1}, en captura, con todo lo de esta: corrija ahí lo que haga falta y ciérrela. Al cerrarla, esta queda reemplazada; las dos se conservan.${
          esSalida ? ' La corrección no puede agregar diferencias que esta salida no tenga.' : ''
        }`}
        label="Motivo de la corrección"
        placeholder="Ej.: la lectura del contador de agua quedó mal anotada."
        confirmLabel="Crear versión nueva"
        minLength={10}
        isLoading={creandoVersion}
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
  comparativo,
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
  comparativo: boolean
  onAlternar: () => void
  onCambiarElemento: ReturnType<typeof useCapturaInventario>['cambiarElemento']
  onTomarFoto: (destino: DestinoFoto, destinoId: string, titulo: string) => void
  onVerFoto: (f: FotoVista) => void
  onQuitarFoto: (f: FotoVista) => void
}) {
  const revisados = espacio.elementos.filter((e) => e.revisado).length
  // 7.1: las fotos generales del espacio en la entrada (solo para verlas).
  const fotosEntrada: FotoVista[] = (espacio.entrada_fotos ?? []).map((f) => ({
    id: f.id,
    url: f.url,
    estado: 'en_cofianza',
    capturada_en: f.capturada_en,
  }))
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
          {comparativo && fotosEntrada.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-medium text-gray-600">Fotos generales en la entrada</p>
              <FotosFila
                fotos={fotosEntrada}
                editable={false}
                nombre={`${espacio.nombre} en la entrada`}
                onVer={onVerFoto}
                onQuitar={() => undefined}
              />
            </div>
          )}
          {espacio.elementos.length === 0 ? (
            <p className="text-sm text-gray-600">Este espacio no tiene elementos.</p>
          ) : (
            <ul className="space-y-2">
              {espacio.elementos.map((el) => (
                <ElementoCaptura
                  key={el.id}
                  el={el}
                  comparativo={comparativo}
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
