'use client'

import { useUsuarioVista } from '@/components/expedientes/VerComo'
import { esRolInterno } from '@/components/expedientes/textoVisible'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { useState, useEffect, useCallback, useRef, type ReactNode } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import {
  IconAlertTriangle,
  IconArrowRight,
  IconCheck,
  IconClock,
  IconDownload,
  IconEye,
  IconFileText,
  IconHistory,
  IconLoader,
  IconMail,
  IconPencil,
  IconPlus,
  IconRefresh,
  IconShieldCheck,
  IconX,
} from '@/components/icons'
import { GenerarContratoModal } from './GenerarContratoModal'
import { ContratoTransicionModal } from './ContratoTransicionModal'
import { FirmaSolicitudesSection } from './FirmaSolicitudesSection'
import { FirmantesContratoSection } from './FirmantesContratoSection'
import { EnviarFirmaPreviewModal } from './EnviarFirmaPreviewModal'
import { RegenerarContratoModal } from '@/components/contratos/RegenerarContratoModal'
import {
  BloqueosContrato,
  avisoPrimaDeTraba,
  bloqueoDeEvaluacion,
  frenosDelContrato,
  trabaAdmiteSeguirSinEl,
  type SalidasCanon,
} from '@/components/contratos/v3/BloqueosContrato'
import { ContratoSegundoFirmanteAviso } from './ContratoSegundoFirmanteAviso'
import { CanalCofianza } from './ContactoCofianzaInline'
import { contratoV3Service } from '@/services/contratoV3Service'
import { useSegundoFirmanteContrato } from '@/hooks/useSegundoFirmanteContrato'
import { contratoService } from '@/services/contratoService'
import { buttonClasses } from '@/components/ui/Button'
import { useAuth } from '@/hooks/useAuth'
import { usePuedeEditar } from '@/hooks/usePuedeEditar'
import { etiquetaContrato, formatDate, formatDateTime, tonoContrato } from '@/lib/constants'
import { cn } from '@/lib/utils'
import type { IContrato, EstadoContrato } from '@/types/contrato'
import type { IFirmantesPreview } from '@/types/firma'
import type { Bloqueo } from '@/types/contratoV3'
import type { ITrabaContrato } from '@/types/expediente'
import { SkeletonTable } from '@/components/ui/Skeleton'
import { useTextoA7 } from '@/components/expedientes/VocabularioA7'

const TERMINAL_STATES: EstadoContrato[] = ['finalizado', 'cancelado']

// Estados anteriores al envío a firma. A nivel de módulo (antes se redeclaraba
// dentro del componente) porque también decide qué acciones ve el dueño.
const ESTADOS_PRE_FIRMA: EstadoContrato[] = ['borrador', 'en_revision', 'aprobado']

// Marca de cada estado: círculo + pastilla. El color sale de ESTADOS_CONTRATO
// (una sola fuente: «Fianza activa» en verde, «En firma» en morado); aquí solo el ícono.
const ICONO_CONTRATO: Record<EstadoContrato, React.ReactNode> = {
  borrador: <IconFileText size={16} />,
  en_revision: <IconClock size={16} />,
  aprobado: <IconCheck size={16} />,
  pendiente_firma: <IconPencil size={16} />,
  firma_incompleta: <IconAlertTriangle size={16} />,
  firmado: <IconCheck size={16} />,
  vigente: <IconShieldCheck size={16} />,
  finalizado: <IconHistory size={16} />,
  cancelado: <IconX size={16} />,
}

// El mismo botón de fila que Documentos: 40 px de alto, con texto.
const BOTON_FILA =
  'inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg px-3 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-50'
const BOTON_SECUNDARIO = 'border border-gray-300 bg-white text-gray-700 hover:bg-gray-50'
const BOTON_PRINCIPAL = 'bg-primary-700 text-white hover:bg-primary-800'

interface ContratosSectionProps {
  expedienteId: string
  /** Estado del expediente — el contrato solo se genera tras la aprobación. */
  expedienteEstado?: string
  /** Se dispara cuando un contrato cambia (se genera, se regenera, se envía a
   *  firma, cambia de estado o firman todas las partes), para que el padre
   *  re-consulte el EXPEDIENTE: el Resumen (montado aunque esté oculto) y el
   *  stepper leen los contratos, y el estado puede pasar a 'cerrado'. */
  onContratoActualizado?: () => void
  /** Contratos V3: el contrato se crea y edita en el asistente
   *  (/expedientes/:id/contrato), no con GenerarContratoModal. */
  contratosV3?: boolean
  /** Estudio sin propiedad: no hay contrato hasta vincular el inmueble. */
  sinInmueble?: boolean
  /** El contrato de otro estudio reservó el inmueble: no se ofrece "Crear contrato". */
  inmuebleReservadoPorOtro?: boolean
  /** Inmueble de una inmobiliaria: el modal pide su comisión (P12). */
  conComision?: boolean
  /** El estudio espera al segundo firmante («aprobado con segundo firmante», o su autorización): aún no hay contrato. */
  esperaSegundoFirmante?: boolean
  /** Inmueble sin inmobiliaria (propietario directo): ahí todavía no se puede sumar un segundo firmante. */
  canalPropietario?: boolean
  /** traba_contrato del estudio: lo que impide crear el contrato (canon, coarrendatario sin responder, vencido). */
  traba?: ITrabaContrato | null
  /** Las salidas del canon por encima del aprobado (las arma el detalle con la evaluación aprobada). */
  salidasCanon?: Omit<SalidasCanon, 'asistenteV3'>
}

export function ContratosSection({
  expedienteId,
  expedienteEstado,
  onContratoActualizado,
  contratosV3,
  sinInmueble = false,
  inmuebleReservadoPorOtro,
  conComision,
  esperaSegundoFirmante = false,
  canalPropietario = false,
  traba,
  salidasCanon,
}: ContratosSectionProps) {
  const vocab = useTextoA7()
  const { user } = useAuth()
  // Con «ver como», el rol simulado: el proveedor de firma y su costo son de Cofianza.
  const interno = esRolInterno(useUsuarioVista()?.rol)

  const [contratos, setContratos] = useState<IContrato[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Modals
  const [generarOpen, setGenerarOpen] = useState(false)
  const [transicionContrato, setTransicionContrato] = useState<IContrato | null>(null)
  const [transicionesDisponibles, setTransicionesDisponibles] = useState<Array<{ estado: EstadoContrato; label: string }>>([])
  const [morasActivasTransicion, setMorasActivasTransicion] = useState(0)
  const [transicionLoading, setTransicionLoading] = useState(false)

  // Action loading
  const [downloadingId, setDownloadingId] = useState<string | null>(null)
  // 4.1e: contrato abierto en el editor controlado (fecha/plazo/canon/servicios).
  const [regenerarTarget, setRegenerarTarget] = useState<IContrato | null>(null)
  const [firmaContratoId, setFirmaContratoId] = useState<string | null>(null)
  // null = aún sin saber; true/false lo reporta FirmantesContratoSection. Si hay
  // firmantes multi-parte, ocultamos la sección legacy "Solicitudes de Firma".
  const [tieneMultiparte, setTieneMultiparte] = useState<boolean | null>(null)
  const [enviandoFirmaId, setEnviandoFirmaId] = useState<string | null>(null)
  const [confirmFirma, setConfirmFirma] = useState<IContrato | null>(null)
  // 4.3: pre-chequeo de firmantes antes de enviar (modal con los números + bloqueo si hay repetido).
  const [firmaPreview, setFirmaPreview] = useState<{ contrato: IContrato; data: IFirmantesPreview } | null>(null)
  const [confirmandoFirma, setConfirmandoFirma] = useState(false)
  // Flujo anterior: un borrador enviado a firma sin CRC suficiente (días 57-60 de
  // la evaluación o después) no tiene arreglo aquí; la salida es un estudio nuevo.
  const [evaluacionVencida, setEvaluacionVencida] = useState<Bloqueo | null>(null)

  // Permissions
  // El contrato se genera automaticamente al aprobar el estudio (orchestrator).
  // Admin/operador/inmobiliaria pueden generar manualmente como fallback
  // (la inmobiliaria es el arrendador y necesita poder disparar la generacion
  // si el orchestrator fallo). Propietario individual solo puede regenerar.
  const puedeEditar = usePuedeEditar()
  // Mismo defecto que en contratos/[id]: el miembro 'solo_lectura' entra con
  // rol 'inmobiliaria'. Esta es ademas la ruta por la que la inmobiliaria llega
  // de verdad al contrato.
  const canCreate =
    puedeEditar && (
      user?.rol === 'administrador' ||
      user?.rol === 'operador_analista' ||
      user?.rol === 'inmobiliaria'
    )
  const canRegenerate = canCreate || (puedeEditar && user?.rol === 'propietario')
  // El contrato anterior también lo genera el propietario del inmueble (POST /generar lo admite por rol
  // y la API verifica que el estudio sea suyo); el asistente V3, no (su roleGuard no lo incluye).
  const canGenerarAnterior = canRegenerate
  // Miembro de solo lectura de la inmobiliaria: no crea, pero sí se le dice quién lo hace.
  const soloLectura = user?.rol === 'inmobiliaria' && !puedeEditar
  // Dueño del inmueble (propietario o inmobiliaria): su único paso siguiente en
  // un borrador es "Enviar a firma"; el resto de iconos solo le añaden ruido.
  const esDuenio = user?.rol === 'propietario' || user?.rol === 'inmobiliaria'
  // El contrato (paso 5) solo se genera cuando el expediente está APROBADO.
  // En 'condicionado' hay que aprobar explícito primero (card "Aprobar y generar
  // contrato", que transiciona a 'aprobado') o invitar a un coarrendatario.
  // Mismo gate que el backend (generarContrato).
  const expedienteAprobado = expedienteEstado === 'aprobado'
  // Contratos V3: las filas con destinacion son del asistente. Ahí viven (y se
  // retoman); las acciones del flujo anterior no aplican y el API las rechaza.
  const rutaAsistente = `/expedientes/${expedienteId}/contrato`
  // Un V3 terminado también cuenta: ese estudio ya tuvo su contrato (se cierra con el acta).
  const hayV3Vivo = contratos.some((c) => c.destinacion && c.estado !== 'cancelado')
  // Mismo roleGuard que el GET del asistente: ahí se sigue la firma de un V3 (también en solo lectura).
  const veAsistente =
    user?.rol === 'administrador' ||
    user?.rol === 'operador_analista' ||
    user?.rol === 'gerencia_consulta' ||
    user?.rol === 'inmobiliaria'

  const fetchContratos = useCallback(async () => {
    setIsLoading(true)
    setError(null)
    try {
      const result = await contratoService.getContratosForExpediente(expedienteId, { limit: 50 })
      setContratos(result.data)
    } catch {
      setError('Error al cargar los contratos')
    } finally {
      setIsLoading(false)
    }
  }, [expedienteId])

  useEffect(() => {
    fetchContratos()
  }, [fetchContratos])

  // Contrato anterior: la API dice (I1) si lo rechazaría en este estudio (coarrendatario vinculado o titular
  // distinto del solicitante). undefined mientras se lee: ni el botón ni «Pulse Generar contrato».
  const puedeGenerarAnterior = canGenerarAnterior && expedienteAprobado && !sinInmueble && !contratosV3
  const anteriorBloqueado = useSegundoFirmanteContrato(expedienteId, puedeGenerarAnterior, contratos.length)

  // Asistente V3: lo que impide crear el contrato (segundo firmante, titular, canon, evaluación que ya no
  // sirve, y lo que dice traba_contrato). Con algo de eso no se ofrece «Crear contrato» como si se pudiera.
  // undefined = sin leer (o no aplica).
  const ofreceCrearV3 = canCreate && expedienteAprobado && !sinInmueble && !!contratosV3 && !hayV3Vivo && !inmuebleReservadoPorOtro
  const [frenosV3, setFrenosV3] = useState<{ expedienteId: string; bloqueos: Bloqueo[] } | null>(null)
  // Sube al resolver un freno desde aquí («Seguir sin el segundo firmante», reasignar): los frenos se releen
  // aunque la lista de contratos no cambie (antes el freno ya resuelto seguía a la vista).
  const [relecturaFrenos, setRelecturaFrenos] = useState(0)
  // La traba del segundo firmante que se acaba de resolver aquí: el estudio tarda un par de segundos en
  // recargarse y, mientras tanto, `traba` (del estudio) seguiría armando el freno que ya no existe.
  const [trabaResuelta, setTrabaResuelta] = useState<ITrabaContrato | null>(null)
  useEffect(() => {
    if (!ofreceCrearV3) return
    let vivo = true
    contratoV3Service.obtener(expedienteId).then(
      (e) => { if (vivo) setFrenosV3({ expedienteId, bloqueos: e.bloqueos }) },
      // Sin poder leer el asistente se ofrece como antes: él muestra los bloqueos al entrar.
      () => { if (vivo) setFrenosV3({ expedienteId, bloqueos: [] }) },
    )
    return () => { vivo = false }
  }, [ofreceCrearV3, expedienteId, contratos.length, relecturaFrenos])
  // Misma referencia = la traba que se resolvió; cuando el estudio recarga llega otra (o ninguna) y vuelve a contar.
  const trabaVigente = traba && traba === trabaResuelta ? null : traba
  const frenan = frenosV3?.expedienteId === expedienteId ? frenosDelContrato(frenosV3.bloqueos, trabaVigente) : undefined
  // Contrato anterior: sin asistente, solo frena lo que dice traba_contrato (reporte de Gerencia, 21-nov).
  const frenosAnterior = puedeGenerarAnterior && contratos.every((c) => c.estado === 'cancelado') ? frenosDelContrato([], trabaVigente) : []
  const avisoPrima = avisoPrimaDeTraba(trabaVigente)
  // Con el resultado vencido (o sin margen para firmar) lo que sigue es un estudio nuevo, no «resolver lo de arriba».
  const textoVencido = 'Este resultado ya no sirve para el contrato: arriba puede crear un estudio nuevo.'
  // Tras «Seguir sin el segundo firmante» (o reasignar): se relee la pestaña y el estudio.
  const trasResolverFreno = () => {
    // Solo la del segundo firmante se da por resuelta al instante («Seguir sin él»); las demás esperan la recarga.
    if (traba && (traba.codigo === 'coarrendatario_pendiente' || trabaAdmiteSeguirSinEl(traba))) setTrabaResuelta(traba)
    setRelecturaFrenos((n) => n + 1)
    void fetchContratos()
    onContratoActualizado?.()
  }

  // Auto-abrir el panel de firma cuando hay un contrato en firma, para que el
  // progreso de firmantes quede visible sin tener que buscar el botón. Solo una
  // vez: si el usuario lo cierra, no lo reabrimos en cada refetch. Un V3 no: su
  // firma se sigue en el asistente (el panel es del flujo anterior).
  const autoOpenedFirmaRef = useRef(false)
  useEffect(() => {
    if (autoOpenedFirmaRef.current) return
    const enFirma = contratos.find((c) => c.estado === 'pendiente_firma' && !c.destinacion)
    if (enFirma) {
      setFirmaContratoId(enFirma.id)
      autoOpenedFirmaRef.current = true
    }
  }, [contratos])

  async function handleDownload(contrato: IContrato) {
    setDownloadingId(contrato.id)
    try {
      const result = await contratoService.descargarContrato(contrato.id)
      const a = document.createElement('a')
      a.href = result.url
      a.download = result.nombre_archivo || 'contrato.pdf'
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
    } catch {
      toast.error('Error al descargar el contrato')
    } finally {
      setDownloadingId(null)
    }
  }


  function handleGenerated() {
    setGenerarOpen(false)
    fetchContratos()
    onContratoActualizado?.()
  }

  // Adenda 6.1 §4: sin el cotejo aprobado no hay firma digital; el registro se hace desde el detalle del contrato.
  function avisarNotaria(contratoId: string) {
    setFirmaPreview(null)
    toast.info('Este contrato se firma con firma autenticada en notaría: ábralo para descargarlo y, ya autenticado, registrarlo.', {
      action: { label: 'Abrir el contrato', onClick: () => window.location.assign(`/contratos/${contratoId}`) },
    })
    fetchContratos()
  }

  // Envío efectivo a firma (Auco). Propaga errores; los callers muestran el toast.
  async function doEnviarAFirma(contrato: IContrato) {
    const res = await contratoService.enviarAFirma(contrato.id)
    toast.success(res.message || 'Contrato enviado a firma')
    await fetchContratos()
    onContratoActualizado?.()
    setFirmaContratoId(contrato.id) // mostrar el progreso de firmas
  }

  // "Enviar a firma": ANTES de enviar, pre-chequeo de firmantes (4.3). Si es
  // multi-parte, mostramos un modal con a qué número va el OTP de cada firmante
  // y bloqueamos si hay número repetido/faltante. Si no aplica (flujo de un
  // firmante), enviamos directo.
  async function handleEnviarAFirma(contrato: IContrato) {
    setEnviandoFirmaId(contrato.id)
    try {
      const preview = await contratoService.previewFirmantes(contrato.id)
      if (!preview.aplica || preview.firmantes.length === 0) {
        setConfirmFirma(contrato)
      } else {
        setFirmaPreview({ contrato, data: preview })
      }
    } catch (err: unknown) {
      if ((err as { code?: string }).code === 'FIRMA_EN_NOTARIA') avisarNotaria(contrato.id)
      else toast.error(err instanceof Error ? err.message : 'No se pudo enviar a firma')
    } finally {
      setEnviandoFirmaId(null)
    }
  }

  // onConfirm del preview multi-parte y del ConfirmDialog de un firmante.
  async function handleConfirmarFirma(contrato: IContrato) {
    setConfirmandoFirma(true)
    try {
      await doEnviarAFirma(contrato)
      setFirmaPreview(null)
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'No se pudo enviar a firma'
      const bloqueo = bloqueoDeEvaluacion(err)
      if (bloqueo) {
        setFirmaPreview(null)
        setEvaluacionVencida(bloqueo)
      } else if ((err as { code?: string }).code === 'FIRMA_EN_NOTARIA') {
        avisarNotaria(contrato.id)
      } else if ((err as { code?: string }).code === 'CONTRATO_YA_FIRMADO') {
        // Todas las partes ya habían firmado el envío anterior: quedó firmado.
        toast.info(message)
        setFirmaPreview(null)
        fetchContratos()
        onContratoActualizado?.()
      } else {
        toast.error(message)
      }
    } finally {
      setConfirmandoFirma(false)
    }
  }


  // Mientras se piden las transiciones, el botón no se puede volver a pulsar.
  const [abriendoTransicionId, setAbriendoTransicionId] = useState<string | null>(null)
  async function handleOpenTransicion(contrato: IContrato) {
    setAbriendoTransicionId(contrato.id)
    try {
      const data = await contratoService.getTransicionesDisponibles(contrato.id)
      setTransicionesDisponibles(data.transiciones_disponibles)
      setMorasActivasTransicion(data.moras_activas ?? 0)
      setTransicionContrato(contrato)
    } catch {
      toast.error('Error al obtener las transiciones disponibles')
    } finally {
      setAbriendoTransicionId(null)
    }
  }

  async function handleConfirmarTransicion(estadoDestino: EstadoContrato, comentario: string, motivo?: string): Promise<boolean> {
    if (!transicionContrato) return false
    setTransicionLoading(true)
    try {
      await contratoService.transicionar(transicionContrato.id, {
        nuevo_estado: estadoDestino,
        comentario,
        motivo,
      })
      toast.success('Estado del contrato actualizado')
      setTransicionContrato(null)
      fetchContratos()
      // Avisar al padre en TODA transición exitosa (no solo al completarse la
      // firma): una transición cambia el expediente/inmueble en el server
      // (p. ej. 'vigente' cierra el expediente; finalizar/cancelar libera el
      // inmueble) y sin esto el resto de la página quedaba stale.
      onContratoActualizado?.()
      return true
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Error al cambiar estado'
      // Llevarlo a 'pendiente_firma' es el mismo envío a firma.
      const bloqueo = bloqueoDeEvaluacion(err)
      if (bloqueo) {
        setTransicionContrato(null)
        setEvaluacionVencida(bloqueo)
      } else if ((err as { code?: string }).code === 'CONTRATO_YA_FIRMADO') {
        // Todas las partes ya habían firmado (el aviso de Auco se perdió): quedó firmado.
        toast.info(message)
        setTransicionContrato(null)
        fetchContratos()
        onContratoActualizado?.()
      } else {
        toast.error(message)
      }
      return false
    } finally {
      setTransicionLoading(false)
    }
  }

  // Acciones de una fila: las secundarias primero y la principal (verde) al final,
  // como en Documentos. Botones de 40 px con texto: antes eran iconos de 28 px.
  const accionesContrato = (c: IContrato, esV3: boolean) => {
    const nombre = esV3 ? `contrato ${c.numero ?? ''}`.trim() : `contrato versión ${c.version}`
    const firmasAbiertas = firmaContratoId === c.id
    return (
      <div className="flex flex-wrap items-center gap-2 lg:justify-end">
        <button
          type="button"
          onClick={() => handleDownload(c)}
          disabled={downloadingId === c.id || !c.storage_key}
          aria-label={`Descargar el PDF del ${nombre}`}
          title={c.storage_key ? undefined : 'El PDF todavía no está disponible'}
          className={cn(BOTON_FILA, BOTON_SECUNDARIO)}
        >
          {downloadingId === c.id ? <IconLoader size={16} className="animate-spin" /> : <IconDownload size={16} />}
          PDF
        </button>
        {/* Con la fila enlazada al detalle, «Ver detalle» queda solo para los
            roles internos: al dueño solo le añadía ruido. */}
        {!esV3 && !esDuenio && (
          <Link href={`/contratos/${c.id}`} className={cn(BOTON_FILA, BOTON_SECUNDARIO)} aria-label={`Ver detalle del ${nombre}`}>
            <IconEye size={16} />
            Ver detalle
          </Link>
        )}
        {!esV3 && canRegenerate && c.estado === 'borrador' && (
          <button
            type="button"
            onClick={() => setRegenerarTarget(c)}
            className={cn(BOTON_FILA, BOTON_SECUNDARIO)}
            title="Fecha de inicio, plazo, canon y servicios"
          >
            <IconRefresh size={16} />
            Editar y regenerar
          </button>
        )}
        {/* Antes de la firma, "Cambiar estado" solo le ofrece "Cancelar" al
            dueño: lo escondemos ahí y se lo dejamos en pendiente_firma /
            vigente, donde sí sirve para terminar o cancelar el contrato. */}
        {!esV3 &&
          canRegenerate &&
          !TERMINAL_STATES.includes(c.estado) &&
          !(esDuenio && ESTADOS_PRE_FIRMA.includes(c.estado)) && (
            <button
              type="button"
              onClick={() => handleOpenTransicion(c)}
              disabled={abriendoTransicionId === c.id}
              className={cn(BOTON_FILA, BOTON_SECUNDARIO)}
            >
              {abriendoTransicionId === c.id ? <IconLoader size={16} className="animate-spin" /> : <IconArrowRight size={16} />}
              Cambiar estado
            </button>
          )}
        {!esV3 && canRegenerate && c.estado === 'pendiente_firma' && (
          <button
            type="button"
            onClick={() => { setTieneMultiparte(null); setFirmaContratoId(firmasAbiertas ? null : c.id) }}
            aria-expanded={firmasAbiertas}
            aria-controls="contrato-firmas"
            className={cn(BOTON_FILA, firmasAbiertas ? 'border border-primary-300 bg-primary-50 text-primary-800' : BOTON_SECUNDARIO)}
            title="Ver y gestionar las firmas de este contrato"
          >
            <IconMail size={16} />
            {firmasAbiertas ? 'Ocultar firmas' : 'Ver firmas'}
          </button>
        )}
        {/* En firma, firma incompleta, fianza activa o terminado: se sigue en el asistente (ahí va el acta
            de entrega), también con el flag apagado: el API sigue mostrando los contratos ya enviados. */}
        {esV3 && veAsistente && c.estado !== 'borrador' && c.estado !== 'cancelado' && (
          <Link href={rutaAsistente} className={cn(BOTON_FILA, BOTON_SECUNDARIO)} title="Ver el estado de la firma en el asistente">
            <IconArrowRight size={16} />
            Abrir
          </Link>
        )}
        {esV3 && contratosV3 && canCreate && c.estado === 'borrador' && (
          <Link href={rutaAsistente} className={cn(BOTON_FILA, BOTON_PRINCIPAL)} title="Continuar el contrato en el asistente">
            <IconArrowRight size={16} />
            Continuar
          </Link>
        )}
        {/* Adenda 6.1 §4: el contrato que va a notaría no se envía a firma: se registra desde su detalle. */}
        {!esV3 && canRegenerate && ESTADOS_PRE_FIRMA.includes(c.estado) && c.firma_notaria === true && (
          <Link href={`/contratos/${c.id}`} className={cn(BOTON_FILA, BOTON_PRINCIPAL)} title="Descargar el contrato y registrarlo con la fecha del sello de la notaría">
            <IconArrowRight size={16} />
            Firma en notaría
          </Link>
        )}
        {!esV3 && canRegenerate && ESTADOS_PRE_FIRMA.includes(c.estado) && c.firma_notaria !== true && (
          <button
            type="button"
            onClick={() => handleEnviarAFirma(c)}
            disabled={enviandoFirmaId === c.id || confirmandoFirma}
            className={cn(BOTON_FILA, BOTON_PRINCIPAL)}
            title="Llevar a firma y enviar al/los firmante(s)"
          >
            {enviandoFirmaId === c.id ? <IconLoader size={16} className="animate-spin" /> : <IconMail size={16} />}
            {enviandoFirmaId === c.id ? 'Enviando…' : 'Enviar a firma'}
          </button>
        )}
      </div>
    )
  }

  // Loading state
  // Solo la primera carga: al refrescar se sigue viendo lo que ya estaba.
  if (isLoading && contratos.length === 0) {
    return <SkeletonTable filas={2} columnas={4} etiqueta="Cargando contratos…" />
  }

  // Error state
  if (error) {
    return (
      <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4">
        <p className="text-sm text-red-800">No pudimos cargar los contratos de este estudio.</p>
        <button
          type="button"
          onClick={fetchContratos}
          className={cn(BOTON_FILA, 'border border-red-300 bg-white text-red-800 hover:bg-red-100')}
        >
          <IconRefresh size={16} />
          Reintentar
        </button>
      </div>
    )
  }

  const enFirma = contratos.filter((c) => c.estado === 'pendiente_firma').length

  // Qué dice la pestaña sin contratos: lo que falta, quién lo hace y, si no se puede desde aquí, por qué.
  const textoVacio: ReactNode = !expedienteAprobado
    ? esperaSegundoFirmante
      ? canalPropietario
        ? interno
          ? 'En este inmueble todavía no se puede sumar un segundo firmante.'
          : (
              <>
                En este inmueble todavía no se puede sumar un segundo firmante. Escríbanos <CanalCofianza /> y le indicamos
                cómo continuar.
              </>
            )
        : vocab('El contrato se podrá crear cuando el coarrendatario termine su evaluación y el estudio quede aprobado.')
      : 'El contrato se podrá generar cuando el estudio del arrendatario esté aprobado.'
    : sinInmueble
      ? 'El estudio está aprobado sin propiedad. Vincule el inmueble antes de generar el contrato.'
      : soloLectura
        ? 'Lo crea alguien de su equipo con permiso de edición.'
        : contratosV3
          ? canCreate
            ? inmuebleReservadoPorOtro
              ? 'El inmueble está reservado para el contrato de otro estudio. Si ese contrato se cancela, podrá crear el de este.'
              : frenan === undefined
                ? 'Revisando si el contrato se puede crear…'
                : frenan.length > 0
                  ? traba?.codigo === 'vencido'
                    ? textoVencido
                    : 'Primero resuelva lo pendiente de arriba; después podrá crear el contrato.'
                  : 'Pulse «Crear contrato» para abrir el asistente.'
            : 'Lo crea la inmobiliaria con el asistente de contratos, ahora que el estudio fue aprobado.'
          : puedeGenerarAnterior
            ? anteriorBloqueado === undefined
              ? 'Revisando si el contrato se puede generar…'
              : anteriorBloqueado
                ? interno
                  ? 'Se gestiona fuera de la plataforma.'
                  : 'Vea arriba cómo continuar.'
                : frenosAnterior.length > 0
                  ? traba?.codigo === 'vencido'
                    ? textoVencido
                    : 'Primero resuelva lo pendiente de arriba; después podrá generar el contrato.'
                  : 'Pulse «Generar contrato» para crear uno con la plantilla activa.'
            : 'El contrato se generará cuando el propietario lo emita, ahora que el estudio fue aprobado.'
  const contratoFirmas = contratos.find((c) => c.id === firmaContratoId)

  return (
    <div className="space-y-4">
      {/* Encabezado: cuántos hay y la acción para crear el primero */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h3 className="text-lg font-semibold text-gray-900">Contratos del estudio</h3>
          {contratos.length > 0 && (
            <p className="mt-1 text-sm text-gray-600">
              <span className="tabular-nums">{contratos.length}</span> {contratos.length === 1 ? 'contrato' : 'contratos'}
              {enFirma > 0 && (
                <>
                  {' · '}
                  <span className="font-medium text-purple-700">
                    <span className="tabular-nums">{enFirma}</span> en firma
                  </span>
                </>
              )}
            </p>
          )}
        </div>
        {ofreceCrearV3 && frenan?.length === 0 && (
          <Link href={rutaAsistente} className={buttonClasses('primary', 'md', 'min-h-10 shrink-0')}>
            <IconPlus size={16} />
            Crear contrato
          </Link>
        )}
        {puedeGenerarAnterior && anteriorBloqueado === null && frenosAnterior.length === 0 && (
          <button type="button" onClick={() => setGenerarOpen(true)} className={buttonClasses('primary', 'md', 'min-h-10 shrink-0')}>
            <IconPlus size={16} />
            Generar contrato
          </button>
        )}
      </div>

      {evaluacionVencida && (
        <BloqueosContrato
          bloqueos={[evaluacionVencida]}
          para="enviar el contrato a firma"
          expedienteId={expedienteId}
          puedeEditar={puedeEditar}
          conBorrador
          enElEstudio
        />
      )}

      {puedeGenerarAnterior && anteriorBloqueado && contratos.every((c) => c.estado === 'cancelado') && (
        <ContratoSegundoFirmanteAviso codigo={anteriorBloqueado.codigo} mensaje={anteriorBloqueado.motivo} />
      )}

      {ofreceCrearV3 && frenan && frenan.length > 0 && (
        <BloqueosContrato
          bloqueos={frenan}
          para="crear el contrato"
          expedienteId={expedienteId}
          puedeEditar={puedeEditar}
          enElEstudio
          onCambio={trasResolverFreno}
          salidasCanon={salidasCanon && { ...salidasCanon, asistenteV3: true }}
          avisoPrima={avisoPrima}
        />
      )}

      {puedeGenerarAnterior && anteriorBloqueado === null && frenosAnterior.length > 0 && (
        <BloqueosContrato
          bloqueos={frenosAnterior}
          para="generar el contrato"
          expedienteId={expedienteId}
          puedeEditar={puedeEditar}
          enElEstudio
          onCambio={trasResolverFreno}
          salidasCanon={salidasCanon && { ...salidasCanon, asistenteV3: false }}
          avisoPrima={avisoPrima}
        />
      )}

      {contratos.length === 0 ? (
        <div className="flex flex-col items-center rounded-xl border border-dashed border-gray-300 bg-white px-6 py-10 text-center">
          <span aria-hidden="true" className="flex h-10 w-10 items-center justify-center rounded-full bg-gray-100 text-gray-500">
            <IconFileText size={20} />
          </span>
          <p className="mt-3 text-sm font-semibold text-gray-900">Este estudio todavía no tiene contrato</p>
          <p className="mt-1 max-w-md text-sm text-gray-600">{textoVacio}</p>
        </div>
      ) : (
        <ul className="divide-y divide-gray-100 overflow-hidden rounded-xl border border-gray-200 bg-white">
          {contratos.map((c) => {
            // /contratos/:id de una fila V3 redirige al asistente: vamos directo.
            const esV3 = !!c.destinacion
            const marca = { tono: tonoContrato(c.estado), icono: ICONO_CONTRATO[c.estado] ?? ICONO_CONTRATO.borrador }
            const titulo = esV3 ? `Contrato ${c.numero ?? ''}`.trim() : `Contrato · versión ${c.version}`
            const generado = c.fecha_generacion ?? c.created_at
            return (
              <li key={c.id} className={cn('flex gap-3 px-4 py-4 sm:px-5', firmaContratoId === c.id && 'bg-primary-50/40')}>
                <span
                  aria-hidden="true"
                  className={cn('mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full', marca.tono)}
                >
                  {marca.icono}
                </span>
                <div className="flex min-w-0 flex-1 flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                  {/* Qué contrato es y en qué estado está */}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <h4 className="text-sm font-semibold text-gray-900">
                        <Link
                          href={esV3 ? rutaAsistente : `/contratos/${c.id}`}
                          className="rounded-sm hover:text-primary-800 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
                        >
                          {titulo}
                        </Link>
                      </h4>
                      <span className={cn('rounded-full px-2 py-0.5 text-xs font-medium', marca.tono)}>
                        {etiquetaContrato(c.estado, esV3)}
                      </span>
                    </div>
                    <p className="mt-1 flex flex-wrap gap-x-2 text-xs text-gray-600">
                      {c.fecha_inicio && (
                        <span>
                          Inicio {formatDate(c.fecha_inicio)} · {c.duracion_meses || 12} meses
                        </span>
                      )}
                      {c.fecha_firma ? (
                        <span>Firmado el {formatDate(c.fecha_firma)}</span>
                      ) : (
                        <span>Generado el {formatDateTime(generado)}</span>
                      )}
                    </p>
                    {!esV3 && c.nombre_archivo && (
                      <p className="mt-0.5 flex min-w-0 items-center gap-1.5 text-xs text-gray-500">
                        <IconFileText size={14} className="shrink-0" aria-hidden="true" />
                        <span className="truncate" title={c.nombre_archivo}>{c.nombre_archivo}</span>
                      </p>
                    )}
                    {c.motivo_cancelacion && (
                      <p className="mt-1 text-xs text-gray-700">
                        <span className="font-medium">Motivo:</span> {c.motivo_cancelacion}
                      </p>
                    )}
                  </div>
                  {accionesContrato(c, esV3)}
                </div>
              </li>
            )
          })}
        </ul>
      )}

      {/* Firmas del contrato en firma (flujo anterior): se abre solo y se cierra con «Ocultar firmas». */}
      {firmaContratoId && (
        <section id="contrato-firmas" aria-label="Firmas del contrato" className="space-y-4">
          {/* Progreso multi-parte (solo si el contrato tiene firmantes). El
              recordatorio a las partes pendientes vive aquí. */}
          {/* canRegenerate y no canCreate: reenviar/cancelar la firma también
              lo permite la API al propietario (roleGuard de /firma). */}
          <FirmantesContratoSection
            contratoId={firmaContratoId}
            canManage={canRegenerate}
            enFirma={contratoFirmas?.estado === 'pendiente_firma'}
            onAllSigned={() => { fetchContratos(); onContratoActualizado?.() }}
            onFirmantesLoaded={(total) => setTieneMultiparte(total > 0)}
          />
          {/* "Solicitudes de Firma" = flujo de un solo firmante (legacy). Se
              oculta cuando el contrato ya usa firma multi-parte: el panel de
              arriba es la fuente de verdad y el recordatorio ya está ahí. */}
          {tieneMultiparte === false && (
            <div className="rounded-xl border border-gray-200 bg-white p-4 sm:p-5">
              <FirmaSolicitudesSection
                contratoId={firmaContratoId}
                estadoContrato={contratoFirmas?.estado || ''}
                canManage={canRegenerate}
                onEvaluacionVencida={setEvaluacionVencida}
              />
            </div>
          )}
        </section>
      )}

      {/* Generar Modal */}
      <GenerarContratoModal
        isOpen={generarOpen}
        expedienteId={expedienteId}
        conComision={conComision}
        onClose={() => setGenerarOpen(false)}
        onGenerated={handleGenerated}
      />

      {/* Transicion Modal */}
      {transicionContrato && (
        <ContratoTransicionModal
          isOpen={true}
          onClose={() => setTransicionContrato(null)}
          estadoActual={transicionContrato.estado}
          transicionesDisponibles={transicionesDisponibles}
          onConfirmar={handleConfirmarTransicion}
          isLoading={transicionLoading}
          morasActivas={morasActivasTransicion}
        />
      )}

      {/* Editor controlado + regeneracion (4.1e) */}
      <RegenerarContratoModal
        isOpen={!!regenerarTarget}
        onClose={() => setRegenerarTarget(null)}
        contrato={regenerarTarget ? {
          id: regenerarTarget.id,
          fecha_inicio: regenerarTarget.fecha_inicio,
          duracion_meses: regenerarTarget.duracion_meses,
          valor_arriendo: regenerarTarget.valor_arriendo,
        } : null}
        onRegenerated={() => { setRegenerarTarget(null); fetchContratos(); onContratoActualizado?.() }}
      />

      {/* Pre-chequeo de firmantes antes de enviar a firma (4.3) */}
      <ConfirmDialog
        isOpen={confirmFirma !== null}
        onClose={() => setConfirmFirma(null)}
        onConfirm={async () => {
          const c = confirmFirma
          setConfirmFirma(null)
          if (c) await handleConfirmarFirma(c)
        }}
        title="Enviar el contrato a firma"
        // A la inmobiliaria y al propietario, sin el nombre del proveedor ni su costo.
        message={
          interno
            ? 'Se crea el sobre en Auco y al arrendatario le llega el enlace de firma por WhatsApp. Cada envío consume créditos de firma.'
            : 'Se crea el proceso de firma electrónica y al arrendatario le llega el enlace de firma por WhatsApp.'
        }
        confirmLabel="Enviar a firma"
      />
      <EnviarFirmaPreviewModal
        isOpen={!!firmaPreview}
        firmantes={firmaPreview?.data.firmantes ?? []}
        puedeEnviar={firmaPreview?.data.puede_enviar ?? false}
        biometria={firmaPreview?.data.biometria}
        cotejo={firmaPreview?.data.cotejo}
        submitting={confirmandoFirma}
        onConfirm={() => { if (firmaPreview) void handleConfirmarFirma(firmaPreview.contrato) }}
        onClose={() => !confirmandoFirma && setFirmaPreview(null)}
        onFirmanteUpdated={async () => {
          // Tras corregir un teléfono en línea, re-pedimos el preview para
          // re-validar repetidos/faltantes sin cerrar el modal.
          if (!firmaPreview) return
          try {
            const p = await contratoService.previewFirmantes(firmaPreview.contrato.id)
            setFirmaPreview({ contrato: firmaPreview.contrato, data: p })
          } catch {
            /* si falla, el usuario puede reintentar */
          }
        }}
      />
    </div>
  )
}
