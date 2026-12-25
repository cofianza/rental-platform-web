'use client'

import { motivoRevision } from '@/services/migracionService'
import { useUsuarioVista } from '@/components/expedientes/VerComo'
import { esRolInterno } from '@/components/expedientes/textoVisible'
import { useState, useEffect, useCallback, type ReactNode } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import dynamic from 'next/dynamic'
import { toast } from 'sonner'
import { ApiClientError } from '@/lib/api'
import {
  IconArrowLeft,
  IconDownload,
  IconRefresh,
  IconLoader,
  IconAlertTriangle,
  IconChevronRight,
  IconHistory,
  IconArrowRight,
  IconFileText,
  IconFileCheck,
  IconCalendar,
  IconClock,
  IconScrollText,
  IconFolderOpen,
  IconMail,
  IconEye,
  IconShieldCheck,
} from '@/components/icons'
import { textoAvanceCotejo } from '@/lib/cotejoFirma'
import { ESTADOS_CONTRATO, type EstadoContratoKey, etiquetaContrato, formatDate, formatDateTime, formatCurrency } from '@/lib/constants'
import { contratoService } from '@/services/contratoService'
import { useAuth } from '@/hooks/useAuth'
import { usePuedeEditar } from '@/hooks/usePuedeEditar'
import { VersionHistorialSection } from '@/components/expedientes/VersionHistorialSection'
import { CompararVersionesModal } from '@/components/expedientes/CompararVersionesModal'
import { ContratoTransicionModal } from '@/components/expedientes/ContratoTransicionModal'
import { ContratoHistorialModal } from '@/components/expedientes/ContratoHistorialModal'
import { ContratoFirmadoSection } from '@/components/contratos/ContratoFirmadoSection'
import { ContratoArchivosSection } from '@/components/contratos/ContratoArchivosSection'
import { ContratoVerificacionView } from '@/components/contratos/ContratoVerificacionView'
import { RegenerarContratoModal } from '@/components/contratos/RegenerarContratoModal'
import { CobroTarifaContrato } from '@/components/contratos/CobroTarifaContrato'
import { FirmantesContratoSection } from '@/components/expedientes/FirmantesContratoSection'
import { EnviarFirmaPreviewModal } from '@/components/expedientes/EnviarFirmaPreviewModal'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { CambiosCorreccion } from '@/components/migracion/Correcciones'
import { ListaDiferidos } from '@/components/migracion/Diferidos'
import { abrirEnPestana } from '@/lib/utils'
import { BloqueosContrato, bloqueoDeEvaluacion } from '@/components/contratos/v3/BloqueosContrato'
import type { Bloqueo } from '@/types/contratoV3'
import type { IContrato, IContratoMigracion, EstadoContrato } from '@/types/contrato'
import type { IFirmantesPreview } from '@/types/firma'
import { SkeletonText } from '@/components/ui/Skeleton'
import { CargaContratoNotaria } from '@/components/contratos/CargaContratoNotaria'

const PdfViewer = dynamic(
  () => import('@/components/ui/PdfViewer').then((m) => ({ default: m.PdfViewer })),
  { ssr: false }
)

const TERMINAL_STATES: EstadoContrato[] = ['finalizado', 'cancelado']
const FIRMADO_VISIBLE_STATES: EstadoContrato[] = ['firmado', 'vigente', 'finalizado', 'cancelado']
// Estados desde los que se puede llevar el contrato a firma (el endpoint
// dedicado /enviar-firma salta directo a pendiente_firma). Espejo de
// ESTADOS_PRE_FIRMA en ContratosSection.
const ESTADOS_PRE_FIRMA: EstadoContrato[] = ['borrador', 'en_revision', 'aprobado']

// Color del punto del badge de estado. Clases estáticas (Tailwind no detecta
// `bg-${color}-500` interpolado) mapeadas desde estadoConfig.color.
const ESTADO_DOT: Record<string, string> = {
  gray: 'bg-gray-500',
  amber: 'bg-amber-500',
  green: 'bg-green-500',
  purple: 'bg-purple-500',
  teal: 'bg-teal-500',
  blue: 'bg-blue-500',
  slate: 'bg-slate-500',
  red: 'bg-red-500',
}

export default function ContratoDetallePage() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const { user } = useAuth()
  // Cofianza lee el nombre del proveedor de firma; la inmobiliaria y el propietario, «la plataforma de firma».
  const interno = esRolInterno(useUsuarioVista()?.rol)

  const [contrato, setContrato] = useState<IContrato | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  // El PDF carga aparte, con la página ya pintada.
  const [previewCargando, setPreviewCargando] = useState(false)
  // true = el preview muestra el documento FIRMADO (con firmas + acuses); false
  // = el PDF generado de la plantilla.
  const [previewFirmado, setPreviewFirmado] = useState(false)
  const [previewFuente, setPreviewFuente] = useState<'manual' | 'auco' | 'combinado' | 'original' | null>(null)
  // 4.1d: alterna entre el PDF y la "vista de verificación" (contrato con los
  // datos insertados resaltados) para confirmar que se generó bien.
  const [vista, setVista] = useState<'pdf' | 'verificacion'>('pdf')
  const [transiciones, setTransiciones] = useState<Array<{ estado: EstadoContrato; label: string }>>([])
  const [morasActivas, setMorasActivas] = useState(0)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notFound, setNotFound] = useState(false)

  // Action states
  const [downloadLoading, setDownloadLoading] = useState(false)
  // 4.1e: el editor controlado (fecha/plazo/canon con tope/servicios)
  // reemplaza la regeneracion "ciega" de un click.
  const [regenerarOpen, setRegenerarOpen] = useState(false)
  const [transicionOpen, setTransicionOpen] = useState(false)
  const [transicionInicial, setTransicionInicial] = useState<EstadoContrato | null>(null)
  const [transicionLoading, setTransicionLoading] = useState(false)
  const [historialOpen, setHistorialOpen] = useState(false)
  const [compareVersions, setCompareVersions] = useState<{ v1: number; v2: number } | null>(null)
  // Enviar a firma (con confirmación). Igual patrón que ContratosSection: un
  // pre-chequeo server-driven decide si mostramos el preview multi-parte
  // (firma multi-parte ON) o un ConfirmDialog simple (flujo de un firmante,
  // el caso en prod con FIRMA_MULTIPARTE_ENABLED=OFF). Sin el ConfirmDialog el
  // envío de un firmante iría directo, sin la confirmación que se pidió.
  const [enviandoFirma, setEnviandoFirma] = useState(false)
  const [firmaPreview, setFirmaPreview] = useState<IFirmantesPreview | null>(null)
  const [confirmFirmaOpen, setConfirmFirmaOpen] = useState(false)
  const [confirmandoFirma, setConfirmandoFirma] = useState(false)
  // Sin CRC suficiente para firmar (días 57-60 de la evaluación o después): la
  // salida es un estudio nuevo, no el toast.
  const [evaluacionVencida, setEvaluacionVencida] = useState<Bloqueo | null>(null)

  const puedeEditar = usePuedeEditar()
  const canManage = user?.rol === 'administrador' || user?.rol === 'operador_analista'
  // Regenerar/editar (4.1e) tambien lo permite la API a inmobiliaria y
  // propietario (contratos:update) — no solo a los roles internos.
  // `usePuedeEditar` porque el miembro 'solo_lectura' entra con rol
  // 'inmobiliaria' y pasaba el chequeo por rol: veia "Editar y regenerar" y
  // "Enviar a firma", y como previewFirmantes es un GET recorria el modal de
  // firmantes entero antes de encontrarse el 403.
  const canRegenerate =
    puedeEditar && (canManage || user?.rol === 'inmobiliaria' || user?.rol === 'propietario')
  // Adenda 6 §2: la carga del contrato firmado en notaría.
  const [cargandoNotaria, setCargandoNotaria] = useState(false)
  const [cargandoDocumentoNotaria, setCargandoDocumentoNotaria] = useState(false)
  const notaria = typeof contrato?.firma_notaria === 'object' ? contrato.firma_notaria : null

  // opts.silent = refresco EN SITIO (p. ej. cuando FirmantesContratoSection
  // avisa vía onAllSigned que ya firmaron todos). En modo silencioso NO tocamos
  // isLoading: si mostráramos el skeleton de página completa desmontaríamos los
  // hijos, y al re-montarse FirmantesContratoSection su guard allSignedFiredRef
  // se resetea y vuelve a llamar onAllSigned → bucle infinito de recargas.
  // Tampoco re-pedimos el PDF: su contenido no cambió y descargarContratoFirmado
  // devuelve una URL firmada NUEVA cada vez, lo que recargaría el visor en vano.
  const fetchContrato = useCallback(async (opts?: { silent?: boolean }) => {
    const silent = opts?.silent ?? false
    let redirigiendo = false
    if (!silent) {
      setIsLoading(true)
      setError(null)
      setNotFound(false)
    }
    try {
      const data = await contratoService.getContratoById(id)
      // Contratos V3: se ven y se editan en el asistente del estudio. Las acciones
      // de esta pantalla son del flujo anterior (el API las rechaza para V3).
      // Sin apagar el skeleton, para no pintar esta vista mientras redirige.
      // Los migrados también tienen destinación, pero no nacen del asistente:
      // se ven aquí, con el panel «Contrato migrado».
      if (data.destinacion && data.origen !== 'migracion') {
        redirigiendo = true
        router.replace(`/expedientes/${data.expediente_id}/contrato`)
        return
      }
      setContrato(data)

      // Transiciones (no críticas) y vista previa del PDF A LA VEZ, con la página
      // ya pintada: antes todo iba en serie detrás del contrato (3-4 esperas
      // antes de ver nada).
      // Transiciones también en silent: es barato y es justo lo que cambia
      // cuando el contrato avanza de estado.
      const transiciones = (async () => {
        if (data.estado && !TERMINAL_STATES.includes(data.estado)) {
          try {
            const t = await contratoService.getTransicionesDisponibles(id)
            setTransiciones(t.transiciones_disponibles ?? [])
            setMorasActivas(t.moras_activas ?? 0)
          } catch {
            // Silent
          }
        } else {
          // Estado terminal (finalizado/cancelado): limpiar las transiciones
          // viejas — sin esto, los botones de transición seguían pintados tras
          // finalizar y un click daba error.
          setTransiciones([])
          setMorasActivas(0)
        }
      })()

      if (!silent) {
        setIsLoading(false)
        setPreviewCargando(true)
        // Preview del PDF. Si el contrato ya está FIRMADO, mostramos el DOCUMENTO
        // FIRMADO (con las firmas + los acuses de Auco) — el mismo que se le envía
        // al cliente. Si aún no está disponible o falla su generación, caemos al
        // PDF generado (plantilla). Para contratos no firmados, el generado.
        // inline=true para que el viewer lo muestre en vez de descargarlo.
        let urlPreview: string | null = null
        let esFirmado = false
        if (FIRMADO_VISIBLE_STATES.includes(data.estado)) {
          try {
            const firmado = await contratoService.descargarContratoFirmado(id, { vista: true })
            urlPreview = firmado.url
            // fuente: 'auco'/'manual' = PDF con firmas reales; 'combinado' =
            // original + acuses; 'original' = SIN firmas (no pintar el banner
            // "documento firmado" sobre un PDF que no las tiene). Backends
            // viejos no mandan fuente → asumimos firmado (comportamiento previo).
            const fuente = firmado.fuente ?? 'manual'
            esFirmado = fuente !== 'original'
            setPreviewFuente(fuente)
          } catch {
            // Documento firmado aún no disponible (p. ej. cancelado pre-firma o
            // generación pendiente) — caemos al generado.
            setPreviewFuente(null)
          }
        }
        if (!urlPreview && data.storage_key) {
          try {
            const dl = await contratoService.descargarContrato(id, { inline: true })
            urlPreview = dl.url
          } catch {
            // Non-critical — PDF preview won't load
          }
        }
        setPreviewUrl(urlPreview)
        setPreviewFirmado(esFirmado)
        setPreviewCargando(false)
      }
      await transiciones
    } catch (err: unknown) {
      // Un refresco silencioso que falla NO debe tumbar la página ya cargada.
      if (!silent) {
        const message = err instanceof Error ? err.message : 'Error al cargar el contrato'
        if (message.includes('no encontrado') || message.includes('404')) {
          setNotFound(true)
        } else {
          setError(message)
        }
      }
    } finally {
      if (!silent && !redirigiendo) setIsLoading(false)
    }
  }, [id, router])

  // Refresco tras completar todas las firmas: EN SITIO (no full-page skeleton),
  // para no desmontar/re-montar FirmantesContratoSection y evitar el bucle.
  // El webhook de Auco marca la última firma y DESPUÉS pasa el contrato a
  // firmado → vigente: una segunda lectura recoge ese cierre sin recargar.
  const handleAllSigned = useCallback(() => {
    fetchContrato({ silent: true })
    setTimeout(() => { fetchContrato({ silent: true }) }, 2500)
  }, [fetchContrato])

  useEffect(() => {
    fetchContrato()
  }, [fetchContrato])

  // Pestaña con el número del contrato (varios contratos abiertos a la vez); se
  // pinta con <title> en el render principal.
  const numeroContrato = contrato?.numero

  async function handleDownload() {
    setDownloadLoading(true)
    try {
      const result = await contratoService.descargarContrato(id)
      const a = document.createElement('a')
      a.href = result.url
      a.download = result.nombre_archivo || 'contrato.pdf'
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
    } catch {
      toast.error('Error al descargar el contrato')
    } finally {
      setDownloadLoading(false)
    }
  }


  // Abrir el modal de transición: refetch de transiciones + moras activas para
  // que la advertencia de moras del modal no muestre un conteo desactualizado
  // (p. ej. si se saldó/reportó una mora tras cargar la página).
  async function handleAbrirTransicion(estado: EstadoContrato) {
    setTransicionInicial(estado)
    try {
      const t = await contratoService.getTransicionesDisponibles(id)
      setTransiciones(t.transiciones_disponibles ?? [])
      setMorasActivas(t.moras_activas ?? 0)
    } catch {
      // Si falla el refetch, abrimos igual con lo que ya teníamos.
    }
    setTransicionOpen(true)
  }

  async function handleConfirmarTransicion(estadoDestino: EstadoContrato, comentario: string, motivo?: string): Promise<boolean> {
    setTransicionLoading(true)
    try {
      await contratoService.transicionar(id, {
        nuevo_estado: estadoDestino,
        comentario,
        motivo,
      })
      toast.success('Estado del contrato actualizado')
      setTransicionOpen(false)
      fetchContrato()
      return true
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Error al cambiar estado'
      // Llevarlo a 'pendiente_firma' es el mismo envío a firma.
      const bloqueo = bloqueoDeEvaluacion(err)
      if (bloqueo) {
        setTransicionOpen(false)
        setEvaluacionVencida(bloqueo)
      } else if ((err as { code?: string }).code === 'CONTRATO_YA_FIRMADO') {
        // Todas las partes ya habían firmado (el aviso de Auco se perdió): quedó firmado.
        toast.info(message)
        setTransicionOpen(false)
        fetchContrato()
      } else {
        toast.error(message)
      }
      return false
    } finally {
      setTransicionLoading(false)
    }
  }

  // Enviar a firma: primero un pre-chequeo (previewFirmantes). Si aplica la
  // firma multi-parte y hay firmantes, abrimos el preview (muestra a qué
  // WhatsApp llega el OTP de cada uno y bloquea si hay teléfono repetido).
  // Si no aplica (flujo de un solo firmante), abrimos un ConfirmDialog para
  // que SIEMPRE haya confirmación explícita antes de enviar.
  async function handleEnviarAFirma() {
    setEnviandoFirma(true)
    try {
      const preview = await contratoService.previewFirmantes(id)
      if (preview.aplica && preview.firmantes.length > 0) {
        setFirmaPreview(preview)
      } else {
        setConfirmFirmaOpen(true)
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'No se pudo preparar el envío a firma'
      // Adenda 6 §2: el contrato va a notaría: se recarga para mostrar el registro en lugar del envío.
      if ((err as { code?: string }).code === 'FIRMA_EN_NOTARIA') {
        toast.info(message)
        fetchContrato()
      } else toast.error(message)
    } finally {
      setEnviandoFirma(false)
    }
  }

  // onConfirm de ambos modales (preview multi-parte y ConfirmDialog). Envía y
  // refresca EN SITIO (fetchContrato) — el estado pasa a pendiente_firma y
  // aparece el progreso de firmantes.
  async function handleConfirmarFirma() {
    setConfirmandoFirma(true)
    try {
      const res = await contratoService.enviarAFirma(id)
      toast.success(res.message || 'Contrato enviado a firma')
      setFirmaPreview(null)
      setConfirmFirmaOpen(false)
      // Refresco (no await) — igual que handleConfirmarTransicion: el estado
      // pasa a pendiente_firma y aparece el progreso de firmantes.
      fetchContrato()
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'No se pudo enviar a firma'
      const bloqueo = bloqueoDeEvaluacion(err)
      if (bloqueo) {
        setFirmaPreview(null)
        setConfirmFirmaOpen(false)
        setEvaluacionVencida(bloqueo)
      } else if ((err as { code?: string }).code === 'CONTRATO_YA_FIRMADO' || (err as { code?: string }).code === 'FIRMA_EN_NOTARIA') {
        // Todas las partes ya habían firmado el envío anterior (quedó firmado), o el contrato va a notaría.
        toast.info(message)
        setFirmaPreview(null)
        setConfirmFirmaOpen(false)
        fetchContrato()
      } else {
        toast.error(message)
      }
    } finally {
      setConfirmandoFirma(false)
    }
  }

  // Loading skeleton
  if (isLoading) {
    return (
      <div className="space-y-6">
        <div role="status" aria-live="polite" className="sr-only">Cargando contrato…</div>
        <div className="h-4 w-52 max-w-full bg-gray-200 animate-pulse rounded" />
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="h-11 w-11 bg-gray-200 animate-pulse rounded-xl" />
            <div>
              <div className="h-7 w-48 sm:w-64 bg-gray-200 animate-pulse rounded" />
              <div className="flex gap-2 mt-2.5">
                <div className="h-6 w-24 bg-gray-200 animate-pulse rounded-full" />
                <div className="h-6 w-12 bg-gray-200 animate-pulse rounded-full" />
              </div>
            </div>
          </div>
          <div className="hidden sm:flex gap-2">
            <div className="h-9 w-32 bg-gray-200 animate-pulse rounded-lg" />
            <div className="h-9 w-32 bg-gray-200 animate-pulse rounded-lg" />
          </div>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 h-125 bg-gray-200 animate-pulse rounded-xl" />
          <div className="space-y-6">
            <div className="h-64 bg-gray-200 animate-pulse rounded-xl" />
            <div className="h-40 bg-gray-200 animate-pulse rounded-xl" />
          </div>
        </div>
      </div>
    )
  }

  // Not found
  if (notFound) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <IconAlertTriangle size={48} className="text-gray-500 mb-4" />
        <p className="text-lg font-medium text-gray-900 mb-2">Contrato no encontrado</p>
        <p className="text-sm text-gray-500 mb-4">El contrato solicitado no existe o fue eliminado</p>
        <Link
          href="/contratos"
          className="inline-flex items-center justify-center px-4 py-2 text-sm font-semibold text-white bg-primary-700 rounded-lg hover:bg-primary-800 min-h-10"
        >
          Volver a Contratos
        </Link>
      </div>
    )
  }

  // Error
  if (error || !contrato) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <IconAlertTriangle size={48} className="text-red-400 mb-4" />
        <p className="text-lg font-medium text-gray-900 mb-2">Error al cargar el contrato</p>
        <p className="text-sm text-gray-500 mb-4">{error}</p>
        <button
          onClick={() => fetchContrato()}
          className="px-4 py-2 text-sm font-semibold text-white bg-primary-700 rounded-lg hover:bg-primary-800 min-h-10"
        >
          Reintentar
        </button>
      </div>
    )
  }

  const estadoConfig = ESTADOS_CONTRATO[contrato.estado as EstadoContratoKey]
  const dotClass = ESTADO_DOT[estadoConfig?.color ?? 'gray'] || 'bg-gray-400'
  const valorArriendoFmt = contrato.valor_arriendo ? formatCurrency(Number(contrato.valor_arriendo)) : '—'
  // Migrado: se activó con el Acta de Migración; no se genera, verifica ni envía a firma aquí.
  const esMigrado = contrato.origen === 'migracion'
  // Los migrados no tienen PDF generado (nombre_archivo vacío): se nombran por su número.
  const titulo =
    !esMigrado && contrato.nombre_archivo
      ? contrato.nombre_archivo
      : contrato.numero
        ? `Contrato N.º ${contrato.numero}`
        : 'Contrato'

  return (
    <div className="space-y-6">
      {/* Título de la pestaña: <title> de React 19 (va al <head>; al salir lo quita y queda el de la metadata). */}
      {numeroContrato && <title>{`Contrato ${numeroContrato} — Cofianza`}</title>}
      {/* Back + Breadcrumbs */}
      <div className="flex items-center gap-2 text-sm">
        <Link
          href="/contratos"
          className="inline-block p-1.5 text-gray-500 hover:text-gray-600 rounded-md hover:bg-gray-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40"
          aria-label="Volver a Contratos"
        >
          <IconArrowLeft size={18} />
        </Link>
        <Link
          href="/contratos"
          className="inline-block text-gray-500 hover:text-gray-700 transition-colors"
        >
          Contratos
        </Link>
        <IconChevronRight size={14} className="text-gray-500" />
        <span className="text-gray-900 font-medium truncate">{titulo}</span>
      </div>

      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3.5 min-w-0">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary-600 ring-1 ring-primary-100">
            <IconFileText size={22} />
          </div>
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold text-gray-900 leading-tight wrap-break-word">
              {titulo}
            </h1>
            <div className="flex flex-wrap items-center gap-2 mt-2">
              <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ${estadoConfig?.bgColor || 'bg-gray-100'} ${estadoConfig?.textColor || 'text-gray-700'}`}>
                <span className={`h-1.5 w-1.5 rounded-full ${dotClass}`} />
                {etiquetaContrato(contrato.estado, !!contrato.destinacion)}
              </span>
              <span className="inline-flex items-center rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-600 tabular-nums">
                v{contrato.version}
              </span>
            </div>
          </div>
        </div>

        {/* Action buttons */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* El migrado no tiene PDF generado: su documento es el acta («Ver acta firmada»). */}
          {!esMigrado && (
            <button
              onClick={handleDownload}
              disabled={downloadLoading || !contrato.storage_key}
              title={!contrato.storage_key ? 'El PDF del contrato aún no se ha generado' : undefined}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-semibold text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40 min-h-10"
            >
              {downloadLoading ? <IconLoader size={16} className="animate-spin" /> : <IconDownload size={16} />}
              Descargar PDF
            </button>
          )}
          {canRegenerate && !esMigrado && contrato.estado === 'borrador' && (
            <button
              onClick={() => setRegenerarOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-amber-700 bg-amber-50 border border-amber-200 rounded-lg hover:bg-amber-100 transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/40"
            >
              <IconRefresh size={16} />
              Editar y regenerar
            </button>
          )}
          {canRegenerate && !esMigrado && ESTADOS_PRE_FIRMA.includes(contrato.estado) && !contrato.firma_notaria && (
            <button
              onClick={handleEnviarAFirma}
              disabled={enviandoFirma || !contrato.storage_key}
              title={!contrato.storage_key ? 'Genere el PDF antes de enviar a firma' : 'Llevar a firma y notificar al arrendatario por WhatsApp'}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-semibold text-white bg-primary-700 rounded-lg hover:bg-primary-800 transition-colors disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40 min-h-10"
            >
              {enviandoFirma ? <IconLoader size={16} className="animate-spin" /> : <IconMail size={16} />}
              {enviandoFirma ? 'Preparando…' : 'Enviar a firma'}
            </button>
          )}
          {canManage && transiciones.length > 0 && transiciones
            // Adenda 6 §2: el contrato de notaría no se envía a firma ni se marca firmado a mano (lo hace el registro).
            .filter((t) => !(notaria && (t.estado === 'pendiente_firma' || t.estado === 'firmado')))
            .map((t) => (
            <button
              key={t.estado}
              onClick={() => handleAbrirTransicion(t.estado)}
              className={
                // Con «Enviar a firma» a la vista, esa es la principal y los demás pasos van con borde.
                TERMINAL_STATES.includes(t.estado) || (canRegenerate && !esMigrado && ESTADOS_PRE_FIRMA.includes(contrato.estado) && !contrato.firma_notaria)
                  ? 'inline-flex items-center gap-1.5 px-3 py-2 text-sm font-semibold text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40 min-h-10'
                  : 'inline-flex items-center gap-1.5 px-3 py-2 text-sm font-semibold text-white bg-primary-700 rounded-lg hover:bg-primary-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40 min-h-10'
              }
            >
              {!TERMINAL_STATES.includes(t.estado) && <IconArrowRight size={16} />}
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {evaluacionVencida && (
        <BloqueosContrato
          bloqueos={[evaluacionVencida]}
          para="enviar el contrato a firma"
          expedienteId={contrato.expediente_id}
          puedeEditar={puedeEditar}
          conBorrador
        />
      )}

      {/* Adenda 6.1 §3: mientras el arrendatario hace el cotejo de identidad al firmar, el avance (sin su resultado). */}
      {!esMigrado && !notaria && contrato.estado === 'pendiente_firma' && contrato.cotejo_firma && contrato.cotejo_firma.pendientes > 0 && (
        <div className="flex items-start gap-2 rounded-xl border border-primary-200 bg-primary-50 px-4 py-3 text-sm text-primary-900">
          <IconShieldCheck size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-semibold">{textoAvanceCotejo(contrato.cotejo_firma)}</p>
            <p className="mt-0.5">
              El arrendatario hace su cotejo de identidad con el enlace que le llegó por correo. Con el cotejo aprobado, el
              contrato sale a firma digital; si no lo completa, se firma en notaría, a costo del arrendatario. Si el
              arrendatario no lo hace antes de que al resultado del estudio le queden menos de tres días, el cotejo ya no se
              pide y el contrato se firma en notaría, también a costo del arrendatario, sin estudio nuevo.
            </p>
          </div>
        </div>
      )}

      {/* Adenda 6.1 §4: sin el cotejo aprobado del arrendatario, el contrato se firma en notaría y se registra aquí (y,
          ya registrado, muestra la constancia y la carga del PDF si falta). Va arriba: es la acción principal del
          contrato (en el celular quedaría debajo del visor). */}
      {!esMigrado && notaria && (notaria.registro || [...ESTADOS_PRE_FIRMA, 'pendiente_firma'].includes(contrato.estado)) && (
        <CargaContratoNotaria
          motivo={notaria.motivo}
          aviso={notaria.aviso}
          freno={notaria.freno}
          vence={notaria.vence}
          rango={notaria.rango ?? null}
          registro={notaria.registro ?? null}
          estadoFianza={contrato.estado === 'vigente' ? 'activa' : contrato.estado === 'finalizado' ? 'terminada' : 'pendiente'}
          puedeRegistrar={puedeEditar && (user?.rol === 'propietario' || user?.rol === 'inmobiliaria' || user?.rol === 'administrador')}
          quienRegistra={
            user?.rol === 'inmobiliaria'
              ? 'Lo registra un miembro de su inmobiliaria con permiso de edición.'
              : 'Lo registra quien tramita el arriendo.'
          }
          quienCarga={
            user?.rol === 'inmobiliaria'
              ? 'Lo carga un miembro de su inmobiliaria con permiso de edición.'
              : 'Lo carga quien tramita el arriendo.'
          }
          registrando={cargandoNotaria}
          cargandoDocumento={cargandoDocumentoNotaria}
          descargando={downloadLoading}
          onDescargar={() => void handleDownload()}
          onRegistrar={async (datos) => {
            setCargandoNotaria(true)
            try {
              const r = await contratoService.registrarNotaria(id, datos)
              toast.success(r.message || 'Contrato registrado')
              await fetchContrato()
              return true
            } catch (err) {
              toast.error(err instanceof Error ? err.message : 'No se pudo registrar el contrato.')
              // 409 (ya registrado, cambió) o 5xx: se recarga para mostrar lo que quedó. Un 400 (la fecha fuera del
              // rango) deja el formulario como estaba para corregirla.
              if (!(err instanceof ApiClientError && err.statusCode === 400)) void fetchContrato()
              return false
            } finally {
              setCargandoNotaria(false)
            }
          }}
          onCargarDocumento={async (archivo) => {
            setCargandoDocumentoNotaria(true)
            try {
              const r = await contratoService.cargarDocumentoNotaria(id, archivo)
              toast.success(r.message || 'Contrato autenticado cargado')
              await fetchContrato()
              return true
            } catch (err) {
              toast.error(err instanceof Error ? err.message : 'No se pudo cargar el contrato autenticado.')
              if (!(err instanceof ApiClientError && err.statusCode === 400)) void fetchContrato()
              return false
            } finally {
              setCargandoDocumentoNotaria(false)
            }
          }}
        />
      )}

      {/* Main content: PDF + Info panel */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* PDF Preview */}
        <div className="lg:col-span-2 bg-white rounded-xl border border-gray-200 overflow-hidden">
          {/* 4.1d: alternar entre el PDF y la vista de verificación (datos
              resaltados) para confirmar que el contrato se generó bien. La vista
              de verificación es independiente del PDF (usa su propio endpoint),
              así que el toggle se muestra aunque el PDF no esté disponible. */}
          {!esMigrado && (
            <div className="flex items-center px-4 py-2.5 border-b border-gray-200 bg-gray-50/70">
              <div className="inline-flex items-center gap-0.5 rounded-lg bg-gray-100 p-0.5">
                <button
                  type="button"
                  onClick={() => setVista('pdf')}
                  aria-pressed={vista === 'pdf'}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40 ${
                    vista === 'pdf'
                      ? 'bg-white text-gray-900 shadow-sm'
                      : 'text-gray-500 hover:text-gray-800'
                  }`}
                >
                  <IconFileText size={14} />
                  PDF
                </button>
                <button
                  type="button"
                  onClick={() => setVista('verificacion')}
                  aria-pressed={vista === 'verificacion'}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40 ${
                    vista === 'verificacion'
                      ? 'bg-white text-gray-900 shadow-sm'
                      : 'text-gray-500 hover:text-gray-800'
                  }`}
                >
                  <IconFileCheck size={14} />
                  Vista de verificación
                </button>
              </div>
            </div>
          )}
          {previewFirmado && vista === 'pdf' && previewUrl && (
            previewFuente === 'combinado' ? (
              <div className="flex items-start gap-2 px-4 py-2.5 bg-amber-50 border-b border-amber-200 text-xs font-medium text-amber-700">
                <IconAlertTriangle size={15} className="shrink-0 mt-px" />
                <span>
                  Contrato con acuses de firma electrónica adjuntos. El documento con las firmas
                  estampadas {interno ? 'de Auco' : 'de la plataforma de firma'} aún no está disponible — se intentará traer de nuevo al recargar.
                </span>
              </div>
            ) : (
              <div className="flex items-center gap-2 px-4 py-2.5 bg-green-50 border-b border-green-200 text-xs font-medium text-green-700">
                <IconFileCheck size={15} className="shrink-0" />
                <span>
                  {esMigrado
                    ? `Acta de Migración${contrato.migracion?.lote ? ` del lote ${contrato.migracion.lote.numero}` : ''}, firmada en ${interno ? 'Auco' : 'la plataforma de firma'}: incluye a todos los contratos del lote.`
                    : previewFuente === 'manual'
                      ? 'Documento firmado subido a la plataforma (p. ej. el escaneado de un contrato en papel).'
                      : `Documento firmado (con firmas y acuses de ${interno ? 'Auco' : 'la plataforma de firma'}) — el mismo que recibe el cliente.`}
                </span>
              </div>
            )
          )}
          {/* 4.1c: el contrato supera las 11 páginas; damos casi toda la
              altura de la ventana para leerlo cómodo (el visor scrollea). */}
          <div className="h-[85vh] min-h-150">
            {vista === 'verificacion' && !esMigrado ? (
              <ContratoVerificacionView contratoId={id} />
            ) : previewUrl ? (
              <PdfViewer url={previewUrl} />
            ) : previewCargando ? (
              <div role="status" aria-live="polite" className="h-full p-4 sm:p-6">
                <span className="sr-only">Cargando documento…</span>
                <div className="mx-auto h-full max-w-2xl space-y-4 rounded-lg border border-gray-100 p-4 sm:p-8">
                  <SkeletonText lineas={3} />
                  <SkeletonText lineas={5} />
                  <SkeletonText lineas={4} />
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center h-full text-center gap-3 px-6">
                <div className="flex h-14 w-14 items-center justify-center rounded-full bg-gray-100 text-gray-500">
                  <IconFileText size={26} />
                </div>
                <div>
                  <p className="text-sm font-medium text-gray-600">{esMigrado ? 'Acta no disponible' : 'PDF no disponible'}</p>
                  <p className="text-xs text-gray-500 mt-0.5">
                    {!esMigrado
                      ? 'El documento aún no se ha generado o no pudo cargarse.'
                      : contrato.migracion?.puede_ver_acta === false
                        ? 'Su usuario no tiene acceso al Acta de Migración de este lote.'
                        : 'El Acta de Migración aún no está firmada o no pudo cargarse.'}
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Info panel */}
        <div className="space-y-6">
          {contrato.migracion && (
            <PanelMigrado contratoId={contrato.id} m={contrato.migracion} verLote={canManage} />
          )}

          {/* Contract info */}
          <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
            {/* Canon mensual — la cifra clave del contrato, destacada. */}
            <div className="px-5 pt-5 pb-4 border-b border-gray-100">
              <p className="text-xs font-medium uppercase tracking-wide text-gray-500">Canon mensual</p>
              <p className="mt-1 text-2xl font-bold text-gray-900 tabular-nums">{valorArriendoFmt}</p>
            </div>
            <div className="p-5">
              <h3 className="text-sm font-semibold text-gray-900 mb-4">Información del contrato</h3>
              <dl className="space-y-3.5 text-sm">
                <InfoRow icon={<IconCalendar size={15} />} label="Fecha de inicio" value={contrato.fecha_inicio ? formatDate(contrato.fecha_inicio) : '—'} />
                <InfoRow
                  icon={<IconClock size={15} />}
                  label="Duración"
                  value={contrato.duracion_meses ? `${contrato.duracion_meses} meses` : '—'}
                />
                {/* El migrado no se generó con plantilla: su activación está en «Contrato migrado». */}
                {!esMigrado && (
                  <>
                    <InfoRow
                      icon={<IconScrollText size={15} />}
                      label="Plantilla"
                      value={contrato.plantilla_version ? `v${contrato.plantilla_version}` : '—'}
                    />
                    <InfoRow
                      icon={<IconCalendar size={15} />}
                      label="Fecha de generación"
                      value={
                        contrato.fecha_generacion
                          ? formatDateTime(contrato.fecha_generacion)
                          : formatDateTime(contrato.created_at)
                      }
                    />
                  </>
                )}
                {contrato.fecha_firma && (
                  <InfoRow icon={<IconFileCheck size={15} />} label="Fecha de firma" value={formatDateTime(contrato.fecha_firma)} />
                )}
                {contrato.fecha_terminacion && (
                  <InfoRow icon={<IconClock size={15} />} label="Fecha de terminación" value={formatDateTime(contrato.fecha_terminacion)} />
                )}
              </dl>

              {/* Motivo cancelacion */}
              {contrato.motivo_cancelacion && (
                <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-lg">
                  <p className="flex items-center gap-1.5 text-xs font-medium text-red-700 mb-1">
                    <IconAlertTriangle size={13} />
                    Motivo de cancelación
                  </p>
                  <p className="text-sm text-red-600">{contrato.motivo_cancelacion}</p>
                </div>
              )}
            </div>
          </div>

          <CobroTarifaContrato
            contratoId={contrato.id}
            estado={contrato.estado}
            fechaInicio={contrato.fecha_inicio}
            causaTarifa={!!contrato.fecha_firma && (!!contrato.destinacion || esMigrado)}
            editable={puedeEditar}
          />

          {/* Firmantes del contrato: quiénes firmaron, sus datos y la fecha de
              firma. Se auto-oculta si el contrato no usa firma multi-parte.
              El recordatorio lo permite la API también al dueño (inmobiliaria
              o propietario), no solo a los roles internos. */}
          {!esMigrado && (
            <FirmantesContratoSection
              contratoId={id}
              canManage={canRegenerate}
              enFirma={contrato.estado === 'pendiente_firma'}
              onAllSigned={handleAllSigned}
            />
          )}

          {/* Accesos: expediente + historial de estados, agrupados en una sola
              tarjeta de lista en vez de dos tarjetas sueltas. */}
          <div className="bg-white rounded-xl border border-gray-200 divide-y divide-gray-100 overflow-hidden">
            <LinkRow
              icon={<IconFolderOpen size={16} />}
              iconClass="bg-primary-50 text-primary-600"
              label="Ver estudio"
              href={`/expedientes/${contrato.expediente_id}`}
            />
            <LinkRow
              icon={<IconHistory size={16} />}
              iconClass="bg-gray-100 text-gray-500"
              label="Ver historial de estados"
              onClick={() => setHistorialOpen(true)}
            />
          </div>

          {/* Documento firmado section. El migrado no: su documento es el acta del lote («Ver acta firmada»). */}
          {!esMigrado && FIRMADO_VISIBLE_STATES.includes(contrato.estado) && (
            <ContratoFirmadoSection
              contrato={contrato}
              onContratoUpdated={fetchContrato}
              fuente={previewCargando ? undefined : previewFuente}
            />
          )}

          {/* Archivos asociados section */}
          {FIRMADO_VISIBLE_STATES.includes(contrato.estado) && (
            <ContratoArchivosSection contrato={contrato} />
          )}
        </div>
      </div>

      {/* Variables section eliminada — eran info interna del template
          (placeholders {{...}}) que no aporta al usuario final que ve el
          contrato renderizado en el PDF. */}

      {/* Version history section */}
      {!esMigrado && (
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <VersionHistorialSection
            contratoId={contrato.id}
            currentVersion={contrato.version}
            onCompare={(v1, v2) => setCompareVersions({ v1, v2 })}
          />
        </div>
      )}

      {/* Modals */}
      {/* Editor controlado + regeneracion (4.1e) */}
      <RegenerarContratoModal
        isOpen={regenerarOpen}
        onClose={() => setRegenerarOpen(false)}
        contrato={{
          id: contrato.id,
          fecha_inicio: contrato.fecha_inicio,
          duracion_meses: contrato.duracion_meses,
          valor_arriendo: contrato.valor_arriendo,
        }}
        onRegenerated={() => { setRegenerarOpen(false); fetchContrato() }}
      />

      {transicionOpen && (
        <ContratoTransicionModal
          isOpen={true}
          onClose={() => setTransicionOpen(false)}
          estadoActual={contrato.estado}
          transicionesDisponibles={transiciones}
          onConfirmar={handleConfirmarTransicion}
          isLoading={transicionLoading}
          morasActivas={morasActivas}
          estadoInicial={transicionInicial ?? undefined}
        />
      )}

      <ContratoHistorialModal
        isOpen={historialOpen}
        onClose={() => setHistorialOpen(false)}
        contratoId={contrato.id}
      />

      {compareVersions && (
        <CompararVersionesModal
          contratoId={contrato.id}
          v1={compareVersions.v1}
          v2={compareVersions.v2}
          isOpen={true}
          onClose={() => setCompareVersions(null)}
        />
      )}

      {/* Enviar a firma — preview multi-parte (flag ON) o confirmación simple. */}
      <EnviarFirmaPreviewModal
        isOpen={!!firmaPreview}
        firmantes={firmaPreview?.firmantes ?? []}
        puedeEnviar={firmaPreview?.puede_enviar ?? false}
        biometria={firmaPreview?.biometria}
        cotejo={firmaPreview?.cotejo}
        submitting={confirmandoFirma}
        onConfirm={handleConfirmarFirma}
        onClose={() => {
          if (!confirmandoFirma) setFirmaPreview(null)
        }}
        onFirmanteUpdated={async () => {
          // Tras corregir un teléfono en línea, re-pedimos el preview para
          // re-validar repetidos/faltantes sin cerrar el modal.
          try {
            const p = await contratoService.previewFirmantes(id)
            setFirmaPreview(p)
          } catch {
            /* si falla, el usuario puede reintentar */
          }
        }}
      />

      <ConfirmDialog
        isOpen={confirmFirmaOpen}
        onClose={() => setConfirmFirmaOpen(false)}
        onConfirm={handleConfirmarFirma}
        title="Enviar contrato a firma"
        message="Se llevará el contrato a “Enviado a firma” y se notificará al arrendatario por WhatsApp para que firme. ¿Continuar?"
        confirmLabel="Enviar a firma"
        isLoading={confirmandoFirma}
      />
    </div>
  )
}

const pctFmt = (n: number | null) =>
  n == null ? '—' : `${n.toLocaleString('es-CO', { maximumFractionDigits: 2 })} %`

/** Fianza activada por migración de cartera: lo que reemplaza al asistente V3. */
function PanelMigrado({ contratoId, m, verLote }: { contratoId: string; m: IContratoMigracion; verLote: boolean }) {
  const [abriendo, setAbriendo] = useState<string | null>(null)
  const reporte =
    m.reportable == null
      ? '—'
      : m.reportable
        ? 'Se reporta'
        : `No se reporta${
            m.reportable_motivo === 'formato_anterior'
              ? ' (formato anterior)'
              : m.reportable_motivo === 'sin_autorizacion_reporte'
                ? ' (el contrato no lo autoriza)'
                : ''
          }`

  async function abrirActa(url: () => Promise<string>, clave = 'migracion') {
    setAbriendo(clave)
    try {
      const ok = await abrirEnPestana(url)
      if (!ok) toast.error('El acta firmada aún no está disponible')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo abrir el acta firmada')
    } finally {
      setAbriendo(null)
    }
  }
  const verActa = () => abrirActa(async () => (await contratoService.descargarContratoFirmado(contratoId)).url)

  return (
    <div className="bg-white rounded-xl border border-purple-200 p-5">
      <h3 className="flex items-center gap-2 text-sm font-semibold text-gray-900 mb-4">
        Contrato migrado
        <span className="rounded-md bg-purple-50 px-2 py-0.5 text-[11px] font-semibold text-purple-700">Migrado</span>
      </h3>
      <dl className="space-y-3.5 text-sm">
        <InfoRow
          icon={<IconFileCheck size={15} />}
          label="Activación"
          value={m.fecha_activacion ? formatDateTime(m.fecha_activacion) : '—'}
        />
        <InfoRow icon={<IconScrollText size={15} />} label="Reporte a centrales" value={reporte} />
        <InfoRow
          icon={<IconClock size={15} />}
          label="Tarifa mensual"
          value={
            m.tarifa_acta_pct != null && m.tarifa_acta_pct !== m.tarifa_vigente_pct
              ? `${pctFmt(m.tarifa_vigente_pct)} (acta: ${pctFmt(m.tarifa_acta_pct)})`
              : pctFmt(m.tarifa_vigente_pct)
          }
        />
        <div className="flex items-center justify-between gap-3">
          <dt className="flex items-center gap-2 text-gray-500">
            <IconFolderOpen size={15} className="text-gray-500 shrink-0" />
            Lote
          </dt>
          <dd className="font-medium text-gray-900 text-right">
            {!m.lote ? '—' : verLote ? (
              <Link href={`/admin/migracion/lotes/${m.lote.id}`} className="text-primary-700 hover:underline">
                {m.lote.numero}
              </Link>
            ) : (
              m.lote.numero
            )}
          </dd>
        </div>
      </dl>
      {/* Adenda 1 §7: la fianza nació al registrarse el documento, no con la firma del acta. */}
      {m.fecha_activacion && m.lote?.activado_en && Date.parse(m.fecha_activacion) > Date.parse(m.lote.activado_en) + 60_000 && (
        <p className="mt-2 text-xs text-gray-600">La fianza se activó al entregarse el documento del arrendatario.</p>
      )}
      {/* Adenda 1 §3: lo que la inmobiliaria debe entregar si se reporta una mora (o ya, si se reportó). */}
      {m.diferidos && (
        <ListaDiferidos
          d={m.diferidos}
          intro={
            m.diferidos.requeridos_en
              ? 'Por la mora reportada, entregue a Cofianza:'
              : 'Si se reporta una mora sobre este contrato, usted debe entregar a Cofianza:'
          }
        />
      )}

      {m.en_revision && (
        <p className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
          En revisión{m.en_revision_motivo ? `: ${motivoRevision(m.en_revision_motivo)}` : ''}
        </p>
      )}
      {m.excluido_en && (
        <p className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
          Excluido el {formatDateTime(m.excluido_en)}{m.excluido_motivo
            ? `: ${m.excluido_motivo === 'auditoria_no_entregada' ? 'soportes de auditoría no entregados' : 'declaración falsa'}`
            : ''}
        </p>
      )}

      {m.acta?.estado === 'completo' && m.puede_ver_acta !== false && (
        <button
          onClick={verActa}
          disabled={!!abriendo}
          className="mt-4 inline-flex w-full items-center justify-center gap-1.5 px-3 py-2 text-sm font-semibold text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40 min-h-10"
        >
          {abriendo === 'migracion' ? <IconLoader size={16} className="animate-spin" /> : <IconEye size={16} />}
          Ver acta firmada
        </button>
      )}

      {/* Spec migración §3.7-§3.8: las actas de corrección del contrato, junto al Acta de Migración. */}
      {(m.correcciones?.length ?? 0) > 0 && (
        <div className="mt-4 space-y-3 border-t border-gray-100 pt-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Actas de corrección</p>
          {m.correcciones!.map((c) => (
            <div key={c.id} className="rounded-lg border border-gray-200 p-3">
              <p className="mb-1 flex flex-wrap items-center gap-2 text-xs">
                <span className="font-semibold text-gray-900">Corrección {c.numero}</span>
                <span className="text-gray-500">
                  {c.estado_etiqueta}
                  {c.aplicada_en ? ` · ${formatDateTime(c.aplicada_en)}` : ''}
                </span>
              </p>
              <CambiosCorreccion campos={c.campos} />
              {c.acta?.firmada && m.puede_ver_acta !== false && (
                <button
                  onClick={() => abrirActa(async () => (await contratoService.actaCorreccion(contratoId, c.id)).url, c.id)}
                  disabled={!!abriendo}
                  className="mt-2 inline-flex w-full items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40 min-h-10 sm:min-h-8"
                >
                  {abriendo === c.id ? <IconLoader size={14} className="animate-spin" /> : <IconEye size={14} />}
                  Ver acta de corrección firmada
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function InfoRow({ icon, label, value }: { icon?: ReactNode; label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="flex shrink-0 items-center gap-2 text-gray-500">
        {icon && <span className="text-gray-500 shrink-0">{icon}</span>}
        {label}
      </dt>
      <dd className="min-w-0 break-words font-medium text-gray-900 text-right tabular-nums">{value}</dd>
    </div>
  )
}

// Con `href` es un enlace (navegación); con `onClick`, un botón (abre algo aquí).
function LinkRow({
  icon,
  iconClass,
  label,
  href,
  onClick,
}: {
  icon: ReactNode
  iconClass: string
  label: string
} & ({ href: string; onClick?: never } | { href?: never; onClick: () => void })) {
  const className =
    'group flex w-full items-center gap-3 px-5 py-3.5 text-left hover:bg-gray-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500/40'
  const contenido = (
    <>
      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${iconClass}`}>
        {icon}
      </span>
      <span className="flex-1 text-sm font-medium text-gray-700 group-hover:text-gray-900">{label}</span>
      <IconChevronRight size={16} className="text-gray-300 group-hover:text-gray-400 transition-colors" />
    </>
  )
  return href ? (
    <Link href={href} className={className}>
      {contenido}
    </Link>
  ) : (
    <button onClick={onClick} className={className}>
      {contenido}
    </button>
  )
}

