/**
 * Página de detalle de expediente - HP-243, HP-295
 * Vista detallada con tabs, barra de progreso y acciones contextuales
 * HP-295: Documentos con drag & drop upload
 */

'use client'

import { AYUDA, queSigue } from '@/lib/ayudaEstudio'
import { InfoTip } from '@/components/ui/InfoTip'
import { Button } from '@/components/ui/Button'
import { ErrorLectura } from '@/components/ui/ErrorLectura'
import { MotivoDialog } from '@/components/ui/MotivoDialog'
import { ExcepcionTopeBlock } from '@/components/expedientes/ExcepcionTopeBlock'
import { ApiClientError } from '@/lib/api'
import { usePuedeEditar } from '@/hooks/usePuedeEditar'
import { useFueraDelContrato } from '@/hooks/useFueraDelContrato'
import { useState, useEffect, useCallback, useRef, Suspense, type ReactNode } from 'react'
import { ExpedienteRefrescoContext } from '@/components/expedientes/ExpedienteRefresco'
import { useParams, usePathname, useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { toast } from 'sonner'
import { Tabs, Badge, Avatar } from '@/components/ui'
import type { Tab } from '@/components/ui/Tabs'
import type { IEstudio, IEstudioHistorial, IMotivosElegidos } from '@/types/estudio'
import {
  IconArrowLeft,
  IconEdit,
  IconRefresh,
  IconUser,
  IconUserCheck,
  IconFolderOpen,
  IconAlertTriangle,
  IconX,
  IconCheck,
  IconLoader,
  IconArrowRight,
  IconClock,
  IconBuilding2,
  IconEye,
} from '@/components/icons'
// Un import por archivo, no el barril '@/components/expedientes': el barril
// arrastraba al detalle el asistente de creación y la tabla del listado.
import { ExpedienteProgressBar } from '@/components/expedientes/ExpedienteProgressBar'
import { TransicionModal } from '@/components/expedientes/TransicionModal'
import { ComentariosSection } from '@/components/expedientes/ComentariosSection'
import { TimelineSection } from '@/components/expedientes/TimelineSection'
import { WhatsappMensajesSection } from '@/components/expedientes/WhatsappMensajesSection'
import { CorreoMensajesSection } from '@/components/expedientes/CorreoMensajesSection'
import { AsignacionResponsableModal } from '@/components/expedientes/AsignacionResponsableModal'
import { DocumentosSection } from '@/components/expedientes/DocumentosSection'
import { EstudiosSection } from '@/components/expedientes/EstudiosSection'
import { AutorizacionSection } from '@/components/expedientes/AutorizacionSection'
import { ContratosSection } from '@/components/expedientes/ContratosSection'
import { CitasSection } from '@/components/expedientes/CitasSection'
import { EstudioSolicitanteCard } from '@/components/expedientes/EstudioSolicitanteCard'
import { ContratoSolicitanteCard } from '@/components/expedientes/ContratoSolicitanteCard'
import { AccionContratoPendienteCard } from '@/components/expedientes/AccionContratoPendienteCard'
import { AccionHabilitarEstudioCard } from '@/components/expedientes/AccionHabilitarEstudioCard'
import { AprobarCondicionadoCard } from '@/components/expedientes/AprobarCondicionadoCard'
import { CoarrendatarioCard } from '@/components/expedientes/CoarrendatarioCard'
import { CoarrendatarioPropietarioCard } from '@/components/expedientes/CoarrendatarioPropietarioCard'
import { ExpedienteRechazadoBanner } from '@/components/expedientes/ExpedienteRechazadoBanner'
import { miembroDebeCompletarPerfil } from '@/components/expedientes/PerfilPersonalIncompletoBanner'
import { ContratoEstadoCard } from '@/components/expedientes/ContratoEstadoCard'
import { EstudioEstadoCard } from '@/components/expedientes/EstudioEstadoCard'
import { esCondicionadoSinInfo } from '@/components/expedientes/ReintentarEstudioForm'
import { ResumenPorEtapa, Plegable } from '@/components/expedientes/ResumenPorEtapa'
import { EvaluarEnEstudioNuevo } from '@/components/expedientes/EvaluarEnEstudioNuevo'
import { ID_VERIFICACION_SEGUNDO } from '@/components/estudios/VerificacionSegundoFirmante'
import { TarjetaSiguientePaso } from '@/components/expedientes/TarjetaSiguientePaso'
import { analistaAjeno, textoTurno, turnoPropio } from '@/components/expedientes/PastillaTurno'
import { ACCION_CARGA_NOTARIA } from '@/lib/turnoEstudio'
import { ACCION_GESTOR, accionCanon, accionSegundoFirmante, fraseCanonGestor, revisionDemorada } from '@/lib/etapaFila'
import { sinAccionSegundoFirmante } from '@/lib/etapaEstudio'
import { cierreDelEstudio, coarrendatarioEnCurso, coarrendatarioEnVerificacion, ofreceReemplazo, personaA5dUsable } from '@/lib/personaEstudio'
import { PagosSection, PagoEstudioSection, LineaPagoEstudio } from '@/components/pagos'
import { useAuthStore } from '@/stores/auth.store'
import {
  useEtapaEstudio,
  ETAPA_LABEL,
  turnoDeEtapa,
  esEsperaDePersona,
  esEtapaDeTraba,
  etiquetaTraba,
  vigenciaResultado,
} from '@/hooks/useEtapaEstudio'
import { VigenciaFila } from '@/components/expedientes/EstadoFila'
import type { SalidasCanon } from '@/components/contratos/v3/BloqueosContrato'
import { expedienteService } from '@/services/expedienteService'
import { estudioService } from '@/services/estudioService'
import { coarrendatarioService } from '@/services/coarrendatarioService'
import { solicitanteService } from '@/services/solicitanteService'
import { TIPO_LABELS } from '@/components/inmuebles/constants'
import { ResponsableMiembroCard } from '@/components/equipo/ResponsableMiembroCard'
import { formatCurrency, formatDate } from '@/lib/constants'
import type {
  IExpedienteDetalle,
  ITransicionDisponible,
  EstadoExpediente,
  IEvaluacionRevisionManual,
} from '@/types/expediente'
import { formatNumeroEstudio } from '@/lib/utils'
import { documento } from '@/components/contratos/v3/campos'
import { textoVisible, esRolInterno, fechaCondicion } from '@/components/expedientes/textoVisible'
import {
  VerComoBanner,
  VerComoContext,
  parsearVerComo,
  useUsuarioVista,
  useVerComo,
  usuarioSimulado,
  type IVerComo,
  type RolVista,
} from '@/components/expedientes/VerComo'
import { setVerComoApi } from '@/lib/api'
import { useResultadoEstudio } from '@/hooks/useResultadoEstudio'
import { useRecargaDiferida } from '@/hooks/useRecargaDiferida'
import { PantallaResultado } from '@/components/expedientes/resultado/PantallaResultado'
import { fechaLarga } from '@/components/expedientes/resultado/formato'
import { useTextoA7, useVocabularioA7, VocabularioA7Context } from '@/components/expedientes/VocabularioA7'
import { ESTADOS_CON_PANTALLA } from '@/types/resultado'
import { etiquetaMunicipio } from '@/lib/municipios'
import { textoHabitara } from '@/lib/habitara'
import { puedeMarcarPrueba } from '@/lib/marcaPrueba'
import { rutaDeLaLista } from '@/lib/listaResultado'
import { EtiquetaPrueba } from '@/components/expedientes/EtiquetaPrueba'
import { MarcaPruebaAviso, MarcaPruebaBoton } from '@/components/expedientes/MarcaPrueba'

/** `alRecargar`: cada recarga del estudio (no la primera carga); quien la contiene relee si ya hay pantalla de resultado. */
function ExpedienteDetalleContenido({ alRecargar }: { alRecargar?: () => void }) {
  const params = useParams()
  const id = params.id as string
  // En modo «ver como» (solo administrador) es el titular de la inmobiliaria o
  // el propietario simulado: todo lo que sigue decide con ese rol.
  const user = useUsuarioVista()
  // Adenda 7 §4.4: a quien gestiona, «Arrendatario» y «Segundo firmante» (solo al mostrar, nunca al comparar).
  const vocabularioA7 = useVocabularioA7()
  const t = useTextoA7()
  const usuarioReal = useAuthStore((s) => s.user)
  const verComo = useVerComo()
  // El arrendatario vuelve a SU lista (el dashboard); /expedientes es la
  // bandeja operativa del equipo.
  const rutaListado = user?.rol === 'solicitante' ? '/dashboard' : rutaDeLaLista(usuarioReal?.id)
  // Miembro del equipo (no titular) con perfil personal incompleto: no puede
  // administrar el expediente hasta completar sus datos (banner + acciones
  // deshabilitadas; el backend además bloquea las mutaciones).
  const bloqueadoPorPerfil = miembroDebeCompletarPerfil(user)

  // Pendientes count for badge
  const [pendientesCount, setPendientesCount] = useState(0)

  // Tabs por rol:
  // - solicitante: solo Resumen (concentra todo el "siguiente paso").
  // - propietario / inmobiliaria: gestion del expediente sin las herramientas
  //   internas del operador (Comentarios e Historial son notas/eventos que
  //   el backend restringe a los roles internos).
  // - admin/operador/gerencia: todas las pestañas (Gerencia solo lee los
  //   comentarios: el API le abre el GET, no el POST).
  const isInternalRole =
    user?.rol === 'administrador'
    || user?.rol === 'operador_analista'
    || user?.rol === 'gerencia_consulta'

  // Gerencia consulta ve el expediente pero no asigna: el bloque de
  // "Responsable" se le ocultaba mal (isInternalRole la incluye).
  const puedeAsignar = user?.rol === 'administrador' || user?.rol === 'operador_analista'
  // Gerencia y el miembro solo lectura ven el estudio completo, pero sin las
  // tarjetas de acción: el API les rechaza cualquier cambio.
  const puedeEditar = usePuedeEditar()
  // Miembro con el perfil incompleto: ve el estudio, pero las acciones esperan a que lo complete.
  const puedeActuar = puedeEditar && !bloqueadoPorPerfil

  const tabs: Tab[] = user?.rol === 'solicitante'
    ? [{ id: 'resumen', label: 'Resumen' }]
    : [
        { id: 'resumen', label: 'Resumen' },
        { id: 'documentos', label: 'Documentos', count: pendientesCount > 0 ? pendientesCount : undefined },
        { id: 'estudios', label: 'Evaluación' },
        { id: 'contratos', label: 'Contratos' },
        { id: 'pagos', label: 'Pagos' },
        ...(isInternalRole
          ? [
              { id: 'comentarios', label: 'Comentarios' },
              { id: 'timeline', label: 'Historial' },
            ]
          : []),
      ]

  // Estado principal
  const [expediente, setExpediente] = useState<IExpedienteDetalle | null>(null)
  const [transiciones, setTransiciones] = useState<ITransicionDisponible[] | null>([])
  const [isLoading, setIsLoading] = useState(true)
  // Sube en cada carga correcta; las tarjetas lo leen por contexto y se
  // refrescan en sitio (sin desmontarse ni pasar por el skeleton de página).
  const [cargas, setCargas] = useState(0)
  // El solicitante que quedó fuera del contrato (va a nombre de su segundo firmante): con el estudio cerrado no se le
  // dice «¡Estudio finalizado! Todos los pasos…»; su tarjeta del estudio ya le explica la situación.
  const preguntaFueraDelContrato = user?.rol === 'solicitante' && expediente?.estado === 'cerrado' && !expediente.estado_pre_cancelacion
  const fueraDelContrato = useFueraDelContrato(id, preguntaFueraDelContrato, cargas)
  // Mientras se lee, tampoco (no aparece y desaparece).
  const ocultarFinalizado = preguntaFueraDelContrato && fueraDelContrato !== false
  // Etapa real del estudio (revisión del Resumen, 23-oct): ordena el Resumen, la barra y el chip.
  const { etapa, esperaHasta, coaFallido, citaActiva, firmaNotaria, errorEtapa } = useEtapaEstudio(
    user?.rol === 'solicitante' ? null : expediente,
    user?.rol !== 'gerencia_consulta',
    cargas,
  )
  // Hora fijada al montar (como la lista): el vencimiento del resultado se cuenta contra ella.
  const [ahora] = useState(() => Date.now())
  const expedienteCargadoRef = useRef(false)
  const [error, setError] = useState<string | null>(null)
  const [notFound, setNotFound] = useState(false)

  // Estado de tabs
  const [activeTab, setActiveTab] = useState('resumen')
  // Cada clic en «Reevaluar con documentos» del banner abre la apelación del
  // titular una vez: EstudiosSection lo devuelve a 0 al atenderlo (F5).
  const [pedidoReevaluar, setPedidoReevaluar] = useState(0)
  const pedidoAtendido = useCallback(() => setPedidoReevaluar(0), [setPedidoReevaluar])
  // Documentos queda montado (oculto) por el contador de pendientes; al abrir
  // la pestaña se remonta para traer lo último, como antes.
  const [visitasDocumentos, setVisitasDocumentos] = useState(0)
  const cambiarTab = (tab: string) => {
    if (tab === 'documentos' && activeTab !== 'documentos') setVisitasDocumentos((n) => n + 1)
    setActiveTab(tab)
  }

  // 3.1: nº total de expedientes de esta persona — permite al gestor "evaluar
  // cada caso" cuando la ficha se reutilizó (el toast del wizard es efímero).
  // Solo roles con solicitantes:read en el RBAC de la API (propietario NO lo
  // tiene — incluirlo generaría un 403 en cada carga del detalle).
  const [solicitanteExpCount, setSolicitanteExpCount] = useState<number | null>(null)
  const solicitanteId = expediente?.solicitante?.id
  const esRolGestor =
    user?.rol === 'administrador' ||
    user?.rol === 'operador_analista' ||
    user?.rol === 'inmobiliaria'
  useEffect(() => {
    if (!solicitanteId || !esRolGestor) {
      setSolicitanteExpCount(null)
      return
    }
    let cancel = false
    solicitanteService
      .getSolicitanteById(solicitanteId)
      .then((s) => { if (!cancel) setSolicitanteExpCount(s.expedientes_count ?? null) })
      .catch(() => { if (!cancel) setSolicitanteExpCount(null) })
    return () => { cancel = true }
  }, [solicitanteId, esRolGestor])

  // Condicionado SIN score = el buró no tenía datos de la persona, no "riesgo
  // medio". El banner y la tarjeta de decisión cambian el texto con esto.
  // También da el "Reasignado desde …" del Flujo §11 (lo trae el listado de
  // estudios, que la tarjeta del estudio ya pide: la petición se comparte).
  const [titular, setTitular] = useState<(IEstudio & { reasignado_desde?: string | null }) | null>(null)
  // Observaciones del coarrendatario en revisión (como «En revisión» de rotuloEvaluacion):
  // sus motivos van agrupados en la tarjeta de la decisión.
  const [obsCoaRevision, setObsCoaRevision] = useState<string | null>(null)
  // La evaluación del titular cuya apelación muestra el banner: la última
  // decidida o una reevaluación (hija). Una evaluación nueva sin correr no es
  // de esa cadena. Si la lista no se pudo leer, el banner ofrece la apelación genérica.
  const [apelableId, setApelableId] = useState<string | null>(null)
  const [listaFallo, setListaFallo] = useState(false)
  // No aprobable con salida: el texto de alguna persona (lo redacta la API) ofrece reemplazarla.
  const [reemplazoPosible, setReemplazoPosible] = useState(false)
  const [reasignadoDesde, setReasignadoDesde] = useState<string | null>(null)
  const estadoExpediente = expediente?.estado
  const actualizadoEn = expediente?.updated_at
  // En revisión la evaluación puede cambiar sin que cambien el estado ni el updated_at
  // del estudio (p. ej. la del coarrendatario): el titular se relee con cada carga.
  const recargaEnRevision = estadoExpediente === 'condicionado' ? cargas : 0
  // Última lectura correcta (id, estado y updated_at). Si falla una relectura por recarga
  // con la misma clave, se conserva lo leído (un 429 no borra la condición del coarrendatario).
  const titularLeidoRef = useRef<string | null>(null)
  useEffect(() => {
    if (!estadoExpediente) return
    const clave = `${id}|${estadoExpediente}|${actualizadoEn ?? ''}`
    let cancel = false
    estudioService
      .getEstudiosForExpediente(id, 1, 10)
      .then(({ data }) => {
        const filas = data as Array<IEstudio & { reasignado_desde?: string | null }>
        const vigente = filas
          .filter((e) => e.estado !== 'cancelado' && e.tipo !== 'con_coarrendatario')
          .sort((a, b) => b.created_at.localeCompare(a.created_at))[0]
        const apelable = filas
          .filter((e) => e.tipo !== 'con_coarrendatario' && (e.estado === 'completado' || !!e.estudio_padre_id))
          .sort((a, b) => b.created_at.localeCompare(a.created_at))[0]
        if (cancel) return
        titularLeidoRef.current = clave
        setTitular(vigente ?? null)
        const coa = filas
          .filter((e) => e.estado !== 'cancelado' && e.tipo === 'con_coarrendatario')
          .sort((a, b) => b.created_at.localeCompare(a.created_at))[0]
        setObsCoaRevision(coa?.estado === 'completado' && coa.resultado === 'condicionado' ? (coa.observaciones ?? null) : null)
        setApelableId(apelable?.id ?? null)
        setListaFallo(false)
        setReemplazoPosible(filas.some((e) => e.estado !== 'cancelado' && ofreceReemplazo(personaA5dUsable(e.persona_a5d))))
        setReasignadoDesde(filas.find((e) => e.reasignado_desde)?.reasignado_desde ?? null)
      })
      .catch(() => {
        if (cancel) return
        // Relectura por recarga (mismo id, estado y updated_at): se conserva lo último leído.
        if (titularLeidoRef.current === clave) return
        setTitular(null)
        setObsCoaRevision(null)
        setApelableId(null)
        setReemplazoPosible(false)
        setListaFallo(true)
      })
    return () => { cancel = true }
  }, [id, estadoExpediente, actualizadoEn, recargaEnRevision])
  // F6/F3: el banner del rechazo ofrece la apelación solo si la API la admite,
  // con su último día real. El historial de cualquier evaluación de la cadena
  // la trae entera: se relee con cada carga del estudio (en un rechazado son
  // pocas), nunca en otro estado ni para el prospecto.
  const enRechazo = estadoExpediente === 'rechazado' && !!user && user.rol !== 'solicitante'
  // El aprobado con segundo firmante también se puede apelar: radicada, la decide Cofianza (como la lista).
  const enSegundoFirmante = etapa === 'segundo_firmante' && !!user && user.rol !== 'solicitante'
  const leerApelacion = (enRechazo || enSegundoFirmante) && !!apelableId
  const [apelacion, setApelacion] = useState<{ de: string; h: IEstudioHistorial | null } | null>(null)
  useEffect(() => {
    if (!leerApelacion || !apelableId) return
    let cancel = false
    estudioService.getHistorial(apelableId).then(
      (h) => { if (!cancel) setApelacion({ de: apelableId, h }) },
      () => { if (!cancel) setApelacion({ de: apelableId, h: null }) },
    )
    return () => { cancel = true }
  }, [leerApelacion, apelableId, cargas])
  const apelacionTitular = enRechazo && listaFallo ? null : apelacion && apelacion.de === apelableId ? apelacion.h : undefined
  // Sin leer la apelación (o sin evaluación que apelar) no se adivina: el turno espera a saberlo.
  const apelacionLeida = !leerApelacion || apelacion?.de === apelableId
  // Un solo criterio con la lista (depende_de del RPC): la apelación está radicada cuando tiene su fecha. Lo dice la
  // API (`apelacion_radicada`); con una API anterior, la propia fecha. `responder_hasta` es un plazo, no el turno.
  const historialApelacion = enSegundoFirmante && apelacion?.de === apelableId ? apelacion.h : null
  const apelacionRadicada = !!historialApelacion && (historialApelacion.apelacion_radicada ?? !!historialApelacion.fecha_radicacion_apelacion)
  const titularCondicionado = estadoExpediente === 'condicionado' ? titular : null
  const condicionadoSinInfo =
    estadoExpediente === 'condicionado' && !!titularCondicionado && esCondicionadoSinInfo(titularCondicionado)
  // Política §14 caso L: ninguna central respondió; Cofianza puede volver a consultar.
  // También cuando una central falló y la otra respondió sin puntaje.
  const estudioSinCentrales =
    (titularCondicionado?.sin_centrales || titularCondicionado?.reconsulta_sin_datos) &&
    titularCondicionado.estado === 'completado'
      ? titularCondicionado.id
      : null
  const reconsultaParcial = !!estudioSinCentrales && !titularCondicionado?.sin_centrales
  // Adenda 3 §6: aprobado con condición de coarrendatario (la API responde 409
  // a aprobarlo a mano, pedir soportes y reasignar).
  const condicionCoa = titularCondicionado?.condicion_coarrendatario ?? null

  // Decisión 2: la invitación del coarrendatario sigue en pie en revisión o
  // aprobado antes del contrato (`vigente`, la regla del API); mientras tanto
  // su evaluación fallida se reintenta. Sin leerla (cargando o error) manda
  // «condicionado», la regla de antes. Solo quien puede reintentar la pide.
  // Desde el 23-oct el coarrendatario se consulta también antes de la decisión
  // (sin esperar al titular): su evaluación lista se puede ejecutar ya.
  const ventanaCoaAplica =
    puedeEditar &&
    user?.rol !== 'solicitante' &&
    ['borrador', 'en_revision', 'informacion_incompleta', 'condicionado', 'aprobado'].includes(estadoExpediente ?? '')
  const [coaVigenteApi, setCoaVigenteApi] = useState<boolean | null>(null)
  useEffect(() => {
    if (!ventanaCoaAplica) return
    let cancel = false
    coarrendatarioService.getVentana(id).then(
      (v) => { if (!cancel) setCoaVigenteApi(v.vigente) },
      () => { if (!cancel) setCoaVigenteApi(null) },
    )
    return () => { cancel = true }
  }, [id, ventanaCoaAplica, estadoExpediente, actualizadoEn])
  const coarrendatarioVigente = (ventanaCoaAplica ? coaVigenteApi : null) ?? estadoExpediente === 'condicionado'

  // Esperando al segundo firmante se lee el coarrendatario (la misma petición que su tarjeta, coalescida):
  // - punto 3 del reporte de Gerencia (21-nov): si ya hay uno invitado sin responder, a quien gestiona se le
  //   sugiere reenviarle la invitación o invitar a otra persona;
  // - el turno del «aprobado con segundo firmante», con el criterio de la lista (depende_de): con el
  //   coarrendatario en curso se le espera; si no, le toca a quien gestiona invitarlo o reemplazarlo.
  // null = sin leer (o no se pudo): sin turno, nunca uno que luego cambie. Gerencia no lee el coarrendatario
  // (la API le responde 403): su franja dice qué sigue, sin turno.
  const leerCoaEspera =
    esEsperaDePersona(etapa, !!condicionCoa) &&
    ['propietario', 'inmobiliaria', 'administrador', 'operador_analista'].includes(user?.rol ?? '')
  const [coaEspera, setCoaEspera] = useState<{ de: string; invitado: boolean; enCurso: boolean; enVerificacion: boolean } | null>(null)
  // Punto 10 del reporte: el coarrendatario en curso (lo avisa su tarjeta) va en el Resumen, no en «Pasos anteriores».
  const [coaVivo, setCoaVivo] = useState(false)
  useEffect(() => {
    if (!leerCoaEspera) return
    let cancel = false
    coarrendatarioService.getDelExpediente(id).then(
      (c) => {
        if (!cancel) {
          setCoaEspera({
            de: id,
            invitado: c?.estado === 'pendiente_aceptacion',
            enCurso: coarrendatarioEnCurso(c),
            // Respaldo de `segundo_en_verificacion` (una API anterior no lo manda).
            enVerificacion: coarrendatarioEnVerificacion(c),
          })
        }
      },
      () => { if (!cancel) setCoaEspera(null) },
    )
    return () => { cancel = true }
  }, [id, leerCoaEspera, cargas])
  const coaEsperaLeida = leerCoaEspera && coaEspera?.de === id ? coaEspera : null

  // Estado de modales
  const [showTransicionModal, setShowTransicionModal] = useState(false)
  const [showAsignacionModal, setShowAsignacionModal] = useState(false)
  const [isExecutingTransicion, setIsExecutingTransicion] = useState(false)
  const [isAsignando, setIsAsignando] = useState(false)
  // Adenda 1 contratos (respuesta 21): el administrador puede cerrar sin acta, con motivo.
  // `motivoCierre` es lo que ya escribió al intentar cerrar: el diálogo abre con él.
  const [pedirCierreSinActa, setPedirCierreSinActa] = useState(false)
  const [motivoCierre, setMotivoCierre] = useState('')
  const [cerrandoSinActa, setCerrandoSinActa] = useState(false)

  // Cargar expediente
  const fetchExpediente = useCallback(async () => {
    setIsLoading(true)
    setError(null)
    setNotFound(false)

    try {
      // Expediente (crítico) + transiciones (no crítico) EN PARALELO — antes
      // iban en serie (2 round-trips encadenados, cada uno con su latencia).
      const [expedienteData, transicionesData] = await Promise.all([
        expedienteService.getExpedienteDetalle(id),
        expedienteService.getTransicionesDisponibles(id).catch(() => {
          console.warn('No se pudieron cargar las transiciones disponibles')
          // `null` = fallo. Con `[]` el boton "Cambiar estado" desaparecia y el
          // estudio se veia identico a "no tengo permiso para moverlo".
          return null
        }),
      ])
      setExpediente(expedienteData)
      setTransiciones(transicionesData)
      setCargas((n) => n + 1)
      if (expedienteCargadoRef.current) alRecargar?.()
      expedienteCargadoRef.current = true
    } catch (err) {
      // Con el estudio ya en pantalla, un refresco que falla (red, límite de
      // peticiones) no la reemplaza por la de error: se avisa y queda lo último.
      if (expedienteCargadoRef.current) {
        toast.error('No se pudo actualizar el estudio; se muestra la última información.')
        return
      }
      if (err instanceof Error && err.message.includes('no encontrado')) {
        setNotFound(true)
      } else {
        const message = err instanceof Error ? err.message : 'Error al cargar el estudio'
        setError(message)
      }
    } finally {
      setIsLoading(false)
    }
  }, [id, alRecargar])

  useEffect(() => {
    fetchExpediente()
  }, [fetchExpediente])

  // Pestaña con el número del estudio (varios estudios abiertos a la vez); se
  // pinta con <title> en el render principal.
  const numeroExpediente = expediente?.numero_expediente

  // Al firmar TODAS las partes, el expediente pasa a 'cerrado' en backend, pero
  // ese cierre es DIFERIDO (auto-heal disparado al listar contratos, que
  // onAllSigned ya hizo). Esperamos ~2.5s y re-consultamos el expediente UNA vez
  // para que el stepper avance a "Listo" sin que el usuario refresque. Se dispara
  // una sola vez (onAllSigned está guardado en FirmantesContratoSection), así que
  // no hay loop de refetch. Generar, regenerar, enviar a firma y cambiar de
  // estado también lo llaman: el Resumen oculto se refresca con esta carga.
  const recargarLuego = useRecargaDiferida(fetchExpediente)
  const handleContratoActualizado = useCallback(() => recargarLuego([2500]), [recargarLuego])
  // La autorización, el pago o una evaluación avanzaron: el API mueve el estudio un momento después (arranca la
  // consulta, decide con las dos personas). La segunda recarga cubre lo que a los 2,5 s todavía no estaba.
  const handleAvanceDelEstudio = useCallback(() => recargarLuego([2500, 10_000]), [recargarLuego])
  const handlePagoCompletado = useCallback(() => {
    void fetchExpediente()
    handleAvanceDelEstudio()
  }, [fetchExpediente, handleAvanceDelEstudio])

  // Ejecutar transición
  const handleEjecutarTransicion = async (
    estadoDestino: EstadoExpediente,
    comentario: string,
    etiqueta?: string,
    documentosConsultados?: string[],
    evaluacion?: IEvaluacionRevisionManual,
    motivo?: string,
    motivos?: IMotivosElegidos,
    condicionAdicional?: boolean,
    notaIdentidad?: string,
  ) => {
    setIsExecutingTransicion(true)
    try {
      const expedienteActualizado = await expedienteService.ejecutarTransicion(id, {
        estado_destino: estadoDestino,
        comentario,
        etiqueta,
        documentos_consultados: documentosConsultados,
        evaluacion,
        motivo,
        ...motivos,
        ...(condicionAdicional ? { condicion_adicional: true } : {}),
        ...(notaIdentidad ? { nota_identidad: notaIdentidad } : {}),
      })
      setExpediente(expedienteActualizado)

      // Recargar transiciones disponibles (no crítico)
      try {
        const nuevasTransiciones = await expedienteService.getTransicionesDisponibles(id)
        setTransiciones(nuevasTransiciones)
      } catch {
        setTransiciones(null)
      }

      // Aprobar la revisión de quien no puede ir solo no pasa el estudio a «Aprobado»: queda con segundo firmante.
      toast.success(
        estadoDestino === 'aprobado' && expedienteActualizado.estado === 'condicionado'
          ? 'Quedó aprobado con segundo firmante: falta un segundo firmante válido.'
          : 'Estado actualizado correctamente',
      )
    } catch (err) {
      // Sin acta de entrega no se cierra; Cofianza no la carga por la inmobiliaria,
      // pero un administrador puede cerrar sin ella (se cierra este modal y se pide el motivo).
      if (err instanceof ApiClientError && err.code === 'ACTA_ENTREGA_REQUERIDA' && user?.rol === 'administrador') {
        setMotivoCierre(comentario)
        setPedirCierreSinActa(true)
        return
      }
      // X13: la nota de identidad la pide el modal en línea; sin toast repetido.
      if (!(err instanceof ApiClientError && err.code === 'NOTA_IDENTIDAD_REQUERIDA')) {
        const message = err instanceof Error ? err.message : 'Error al cambiar el estado'
        toast.error(message)
      }
      throw err
    } finally {
      setIsExecutingTransicion(false)
    }
  }

  const handleCerrarSinActa = async (motivo: string) => {
    setCerrandoSinActa(true)
    try {
      setExpediente(await expedienteService.cerrarSinActa(id, motivo))
      try {
        setTransiciones(await expedienteService.getTransicionesDisponibles(id))
      } catch {
        setTransiciones(null)
      }
      setPedirCierreSinActa(false)
      toast.success('Estudio cerrado sin acta de entrega')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo cerrar el estudio')
      // `false`: el diálogo sigue abierto con el motivo escrito.
      return false
    } finally {
      setCerrandoSinActa(false)
    }
  }

  // Asignar responsable
  const handleAsignarResponsable = async (analistaId: string) => {
    setIsAsignando(true)
    try {
      const expedienteActualizado = await expedienteService.asignarResponsable(id, analistaId)
      setExpediente(expedienteActualizado)
      toast.success('Responsable asignado correctamente')
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Error al asignar responsable'
      toast.error(message)
      throw err
    } finally {
      setIsAsignando(false)
    }
  }

  // Igual que handleAsignarResponsable pero sin modal. Tragamos el error
  // porque aquel relanza para que el modal lo muestre, y aquí no hay modal.
  const tomarloYo = () => {
    if (!user) return
    handleAsignarResponsable(user.id).catch(() => {})
  }

  // Estado de carga: el skeleton de página solo la primera vez. Al recargar tras
  // una acción se sigue viendo el estudio (antes: ~2 s de página en blanco).
  if (isLoading && !expediente) {
    return <ExpedienteDetalleSkeleton />
  }

  // Estado 404
  if (notFound) {
    return (
      <div className="flex flex-col items-center justify-center py-16">
        <IconFolderOpen size={64} className="text-gray-300 mb-4" />
        <h2 className="text-xl font-semibold text-gray-900 mb-2">
          Estudio no encontrado
        </h2>
        <p className="text-gray-500 mb-6">
          El estudio que busca no existe o fue eliminado.
        </p>
        <Link
          href={rutaListado}
          className="inline-flex items-center justify-center px-4 py-2 bg-primary-700 text-white rounded-lg text-sm font-semibold hover:bg-primary-800 transition-colors min-h-10"
        >
          {user?.rol === 'solicitante' ? 'Ver mis estudios' : 'Volver al listado'}
        </Link>
      </div>
    )
  }

  // Estado de error
  if (error || !expediente) {
    return (
      <div className="flex flex-col items-center justify-center py-16">
        <IconAlertTriangle size={64} className="text-red-300 mb-4" />
        <h2 className="text-xl font-semibold text-gray-900 mb-2">
          Error al cargar el estudio
        </h2>
        <p className="text-gray-500 mb-6">{error}</p>
        <button
          onClick={fetchExpediente}
          className="inline-flex items-center gap-2 px-4 py-2 bg-primary-700 text-white rounded-lg text-sm font-semibold hover:bg-primary-800 transition-colors min-h-10"
        >
          <IconRefresh size={18} />
          Reintentar
        </button>
      </div>
    )
  }

  const esCondicionado = expediente.estado === 'condicionado'

  const nombreAnalista = expediente.analista
    ? `${expediente.analista.nombre} ${expediente.analista.apellido}`.trim()
    : null
  // El contrato de OTRO estudio reservó el inmueble: aquí no se ofrece "Crear contrato".
  const reservadoPorOtro =
    expediente.inmueble?.estado === 'ocupado' &&
    !!expediente.inmueble.reservado_por_expediente_id &&
    expediente.inmueble.reservado_por_expediente_id !== id

  // Como la lista (etapaDeFila): la consulta fallida del coarrendatario va antes
  // del resultado y reintentarla es del gestor. El Resumen y la barra siguen la etapa real.
  // Con el resultado vencido ya no hay consulta que reintentar: manda el vencimiento (como la lista).
  const coaFallidaVive =
    coaFallido && !!etapa && etapa !== 'firma' && etapa !== 'firma_incompleta' && etapa !== 'vigente' && etapa !== 'vencido'
  const etapaTurno = coaFallidaVive ? 'fallida' : etapa
  // Prospecto con el «aprobado con segundo firmante» sin nada que hacer (la API: `siguiente_accion` 'ninguna';
  // Cofianza verifica a la otra persona): «En revisión» con el texto de la API, nunca «Necesita un
  // coarrendatario» ni el plazo para agregarlo mientras se le dice que no tiene que hacer nada.
  const prospectoSinAccion = user?.rol === 'solicitante' && sinAccionSegundoFirmante(titularCondicionado)
  // Un solo nombre para dónde está el estudio: el chip, la barra y el modal de cambio de estado.
  const etiquetaEtapa = t(
    user?.rol === 'solicitante'
      ? // El vocabulario de su barra y de rutas-resultado (no «Borrador» ni «Condicionado»).
        expediente.estado === 'borrador'
        ? 'En preparación'
        : // Flujo §10: al prospecto, «No aprobable por ahora» (no el «No aprobado» de la Oficina Virtual).
          expediente.estado === 'rechazado' || (expediente.estado === 'cerrado' && expediente.estado_pre_cancelacion === 'rechazado')
          ? 'No aprobable por ahora'
          : expediente.estado === 'condicionado'
          ? condicionCoa && !prospectoSinAccion
            ? condicionCoa.obligatoria ? 'Necesita un coarrendatario' : 'Está cerca'
            : 'En revisión'
          : undefined
      : coaFallidaVive
        ? 'Falló la consulta del segundo firmante'
        : etapa === 'segundo_firmante' || etapa === 'bloqueado'
          ? // El nombre del resultado lo redacta la API.
            (titularCondicionado?.desenlace_texto ?? ETAPA_LABEL[etapa])
          : etapa && esEtapaDeTraba(etapa)
          ? // Reporte de Gerencia (21-nov): el mismo nombre que la fila de la lista, nunca «Aprobado» a secas.
            etiquetaTraba(etapa, expediente.traba_contrato)
          : etapa === 'decision' && condicionCoa
          ? condicionCoa.obligatoria ? 'Requiere coarrendatario' : 'Aprobado con condición'
          : etapa
            ? ETAPA_LABEL[etapa]
            : undefined,
  )
  // §4.4 y §4.5: la persona con que se abrió el estudio, por su papel de hoy. Sin papel (fuera de un estudio no
  // aprobado, donde sigue siendo el arrendatario no aprobado), la otra puede firmar «como Arrendatario»: no se le da rol.
  const papelSolicitante = titular?.persona_a5d?.papel
  const rotuloPersona = !vocabularioA7
    ? 'Solicitante'
    : papelSolicitante === 'segundo_firmante'
      ? 'Segundo firmante'
      : papelSolicitante === 'sin_papel' && expediente.estado !== 'rechazado'
        ? 'Persona'
        : 'Arrendatario'
  // «Aprobado con segundo firmante» con el segundo ya evaluado y en verificación de Cofianza: el turno es de
  // Cofianza (la API niega invitar y reemplazar mientras tanto). 'api' = lo dice el estudio
  // (`segundo_en_verificacion`); 'web' = se deduce de la evaluación del segundo firmante (una API anterior).
  const segundoEnVerificacion: 'api' | 'web' | false =
    etapaTurno !== 'segundo_firmante'
      ? false
      : expediente.segundo_en_verificacion === true
        ? 'api'
        : coaEsperaLeida?.enVerificacion
          ? 'web'
          : false
  // En la espera, la franja ya dice que falta el coarrendatario: «Esperando al prospecto» la contradecía.
  // Reabierto por un reemplazo, igual: la franja ya dice que se espera a la persona nueva.
  const turnoBase =
    etapaTurno && etapaTurno !== 'espera_coarrendatario' && etapaTurno !== 'reapertura'
      ? turnoDeEtapa(
          etapaTurno,
          !!condicionCoa,
          {
            coarrendatarioEnCurso: apelacionLeida ? (coaEsperaLeida?.enCurso ?? null) : null,
            apelacion: apelacionRadicada,
            enVerificacion: !!segundoEnVerificacion,
          },
          // Adenda 6.1 §4: el contrato en firma espera el registro en notaría: el turno es de quien gestiona.
          { firmaNotaria },
        )
      : null
  // La lista no le pone turno a la visita (como el RPC), pero a la inmobiliaria y al
  // propietario sí les toca: agendarla o marcarla como hecha. Sin esto la franja no decía de quién era.
  const turno = turnoBase ?? (!isInternalRole && etapaTurno === 'visita' ? 'gestor' : null)
  const vistaTurno = isInternalRole ? 'cofianza' : puedeEditar ? 'gestor' : 'equipo'
  // En revisión con el resultado ya vencido no hay decisión que esperar: la franja y la tarjeta dicen qué sigue. Si ninguna
  // central respondió (caso L) se quedan como siempre: volver a consultarlas sí trae un resultado nuevo.
  const resultadoVencido = estudioSinCentrales ? null : fechaLarga(expediente.resultado_vencido_en)
  // Las mismas transiciones que ofrece el modal (con condición no se aprueba a mano).
  // Con la operación bloqueada o el resultado vencido tampoco: la API responde 409.
  const sinAprobar = !!condicionCoa || etapa === 'bloqueado' || !!expediente.resultado_vencido_en
  const transicionesModal = (transiciones ?? []).filter((t) => !(sinAprobar && t.estado_destino === 'aprobado'))
  // Al dueño la API solo le ofrece cerrar o cancelar: el botón lo dice, y no como acción principal.
  const soloCierre = transicionesModal.every((t) => t.estado_destino === 'cerrado')
  // Punto 7: hasta cuándo sirve el resultado (aprobado sin contrato), junto al estado del encabezado.
  const vigencia = etapa
    ? vigenciaResultado(etapa, {
        hasta: expediente.vigencia_hasta,
        firmarHasta: expediente.firmar_hasta,
        vencioEn: expediente.traba_contrato?.vencio_en,
        sinMargen: expediente.traba_contrato?.sin_margen,
        notariaSinMargen: !!expediente.notaria_sin_margen,
        registroDirecto: expediente.notaria_sin_margen?.registro_directo === true,
        sinInmueble: !expediente.inmueble,
        ahoraMs: ahora,
      })
    : null
  // El color del estado: con traba, ámbar (algo por resolver) o gris (vencido), no el verde de «Aprobado».
  // Badge toma el color del estado que recibe; aquí solo se le presta el de otro (la etiqueta es la de la etapa).
  const estadoBadge =
    expediente.estado === 'cerrado' && expediente.estado_pre_cancelacion === 'rechazado'
      ? 'rechazado'
      : etapa === 'vencido'
        ? 'borrador'
        : esEtapaDeTraba(etapa)
          ? 'en_revision'
          : expediente.estado
  // Punto 1: las dos salidas del canon por encima del aprobado (pactar uno menor o reasignar la evaluación).
  const salidasCanon: Omit<SalidasCanon, 'asistenteV3'> | undefined =
    expediente.estado === 'aprobado'
      ? {
          canonHabilitadoCop: expediente.traba_contrato?.canon_habilitado_cop ?? titular?.canon_habilitado_cop ?? null,
          inmuebleId: expediente.inmueble?.id,
          puedeReevaluar: expediente.traba_contrato?.codigo === 'canon_excede' && expediente.traba_contrato.puede_reevaluar === true,
          // Como la tarjeta de la evaluación: se reasigna la evaluación ya ejecutada del titular.
          estudio:
            titular && titular.estado === 'completado' && !titular.condicion_coarrendatario
              ? {
                  id: titular.id,
                  canonEvaluado: titular.canon_evaluado ?? null,
                  canonHabilitado:
                    expediente.traba_contrato?.canon_habilitado_cop ??
                    (titular.desenlace ? (titular.canon_habilitado_cop ?? null) : undefined),
                  hastaCanon: titular.hasta_canon === true,
                  // Adenda 6 §7: sin el dato de la API no se promete «sin costo».
                  reevaluacionSinCosto: expediente.reevaluacion_sin_costo === true,
                }
              : null,
          onReasignado: fetchExpediente,
        }
      : undefined

  return (
    <ExpedienteRefrescoContext.Provider value={cargas}>
    <div className="space-y-6" aria-busy={isLoading}>
      {/* Título de la pestaña: <title> de React 19 (va al <head>; al salir lo quita y queda el de la metadata). */}
      {numeroExpediente && <title>{`Estudio ${formatNumeroEstudio(numeroExpediente)} — Cofianza`}</title>}
      {/* Encabezado: qué estudio es y en qué está (título + estado), la ficha
          (inmueble, solicitante, pago, responsable) y la acción formal. */}
      <header className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 items-start gap-2 sm:gap-3">
            <Link
              href={rutaListado}
              aria-label={user?.rol === 'solicitante' ? 'Volver a mis estudios' : 'Volver al listado'}
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
            >
              <IconArrowLeft size={20} />
            </Link>
            <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5 pt-1">
              <h1 className="text-2xl font-bold leading-tight text-gray-900">
                Estudio {formatNumeroEstudio(expediente.numero_expediente)}
              </h1>
              {expediente.cancelado_at ? (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-700 border border-red-200">
                  Cancelado
                </span>
              ) : (
                // Cerrado tras "no aprobable" no es "Finalizado" (eso lee a
                // éxito); y "Borrador" es jerga interna para el arrendatario.
                // rounded-xl: con un nombre largo («Aprobado · segundo firmante en verificación») baja a dos líneas
                // a 390 px sin quedar como una cápsula estirada (como las demás pastillas).
                <Badge estado={estadoBadge} label={etiquetaEtapa} className="rounded-xl" />
              )}
              {vigencia && !expediente.cancelado_at && <VigenciaFila vigencia={vigencia} pastilla />}
              {/* Punto 5 del reporte de la Oficina Virtual: estudio marcado como prueba (la marca solo le llega a Cofianza). */}
              {expediente.marca_prueba?.es_prueba && <EtiquetaPrueba />}
              {isLoading && (
                <span role="status" className="inline-flex items-center gap-1 text-xs text-gray-500">
                  <IconLoader size={14} className="animate-spin" />
                  Actualizando…
                </span>
              )}
            </div>
          </div>

          {/* Acciones — el solicitante no cambia estado manualmente; un miembro
              con perfil incompleto tampoco hasta completar sus datos. */}
          {user?.rol !== 'solicitante' && !bloqueadoPorPerfil && (
            <div className="flex flex-wrap gap-3 pl-12 sm:pl-0">
              {/* Solo el administrador: revisar el estudio tal como lo ve su dueño (solo lectura). */}
              {/* De la inmobiliaria si tiene inmobiliaria_id; si no, del propietario del inmueble.
                  Sin ninguno de los dos (estudio sin inmueble ni inmobiliaria) no hay a quién simular. */}
              {usuarioReal?.rol === 'administrador' && !verComo && (expediente.inmobiliaria_id || expediente.inmueble) && (
                <Link
                  href={`/expedientes/${id}?verComo=${expediente.inmobiliaria_id ? 'inmobiliaria' : 'propietario'}`}
                  className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-gray-300 bg-white px-3 text-sm font-semibold text-gray-700 transition-colors hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
                >
                  <IconEye size={16} />
                  {expediente.inmobiliaria_id ? 'Ver como la inmobiliaria' : 'Ver como el propietario'}
                </Link>
              )}
              {/* Punto 5 del reporte de la Oficina Virtual: marcar o quitar la marca de prueba (administrador y operador; la
                  API lo exige). No en «ver como» (solo lectura) ni sin la marca (API anterior o no se pudo leer). */}
              {puedeMarcarPrueba(usuarioReal?.rol) && !verComo && expediente.marca_prueba && (
                <MarcaPruebaBoton expedienteId={id} esPrueba={expediente.marca_prueba.es_prueba} alCambiar={() => void fetchExpediente()} />
              )}
              {transiciones === null ? (
                <Button variante="secondary" className="min-h-10" onClick={() => fetchExpediente()}>
                  <IconRefresh size={16} />
                  Reintentar acciones
                </Button>
              ) : transicionesModal.length > 0 ? (
                <Button variante="secondary" className="min-h-10" onClick={() => setShowTransicionModal(true)}>
                  {!soloCierre
                    ? 'Cambiar estado'
                    : transicionesModal.length === 1
                      ? transicionesModal[0].etiqueta
                      : 'Cerrar o cancelar el estudio'}
                </Button>
              ) : null}
            </div>
          )}
        </div>

        {/* Ficha: cada dato con su rótulo encima, en columnas que se leen de un vistazo. */}
        <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:ml-[52px] sm:flex sm:flex-wrap sm:gap-x-10 sm:gap-y-4">
          {!expediente.inmueble && expediente.canon_objetivo_cop && (
            <Dato etiqueta="Inmueble" ancho>
              Por definir · canon de {formatCurrency(expediente.canon_objetivo_cop)}
            </Dato>
          )}
          {expediente.inmueble && (
            <Dato etiqueta="Inmueble" ancho>
              {expediente.inmueble.titulo || expediente.inmueble.direccion}
              {/* Flujo §11 "Reasignado": el estudio vino de otra propiedad (§4.3). */}
              {reasignadoDesde && (
                <span className="mt-1 flex">
                  <span className="inline-flex items-center rounded-full bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-700">
                    Reasignado desde {reasignadoDesde}
                  </span>
                </span>
              )}
            </Dato>
          )}
          {expediente.solicitante && (
            <Dato etiqueta={rotuloPersona}>
              {`${expediente.solicitante.nombre} ${expediente.solicitante.apellido}`.trim()}
            </Dato>
          )}
          {/* Gerencia no lee el pago; el prospecto tiene su propia tarjeta. */}
          {user && user.rol !== 'solicitante' && user.rol !== 'gerencia_consulta' && (expediente.estudio_habilitado ?? false) && (
            <LineaPagoEstudio
              expedienteId={id}
              estudioTitular={titular}
              gestor={
                !isInternalRole ? 'usted' : expediente.inmueble?.inmobiliaria_id ? 'la inmobiliaria' : 'el propietario'
              }
              deLaInmobiliaria={user.rol !== 'inmobiliaria'}
              version={cargas}
            />
          )}

          {/* Responsable ANALISTA interno (personal Cofianza). Solo lo asignan
              admin/operador, así que se muestra únicamente a roles internos.
              Para inmobiliaria/propietario el responsable relevante es el
              "Responsable del expediente" (miembro) del tab Resumen. */}
          {puedeAsignar && (
            <Dato
              ancho
              etiqueta={
                <span className="inline-flex items-center gap-1">
                  Responsable
                  {/* Abre a la derecha: el dato queda a la izquierda de la ficha (a 390 y 768 px, hacia la izquierda se salía de la pantalla). */}
                  <InfoTip texto={AYUDA.responsableAnalista} lado="derecha" />
                </span>
              }
            >
              <span className="-my-1.5 flex flex-wrap items-center gap-x-3">
                {nombreAnalista ? (
                  <button
                    type="button"
                    onClick={() => setShowAsignacionModal(true)}
                    aria-label={`Responsable: ${nombreAnalista}. Cambiar responsable`}
                    className="inline-flex min-h-10 items-center gap-2 rounded-md text-gray-900 transition-colors hover:text-primary-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
                  >
                    <Avatar name={nombreAnalista} size="sm" />
                    <span>{nombreAnalista}</span>
                    <IconEdit size={14} className="text-gray-500" />
                  </button>
                ) : (
                  <>
                    <span className="font-normal text-gray-500">Sin asignar</span>
                    <button
                      type="button"
                      onClick={() => setShowAsignacionModal(true)}
                      className="inline-flex min-h-10 items-center gap-1 rounded-md text-primary-700 transition-colors hover:text-primary-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
                    >
                      <IconUser size={14} />
                      Asignar responsable
                    </button>
                  </>
                )}
                {/* Tomar el caso sin abrir el modal y buscarse en la lista de
                    analistas: es el 90% de las asignaciones reales. */}
                {user && expediente.analista?.id !== user.id && (
                  <button
                    type="button"
                    onClick={() => tomarloYo()}
                    disabled={isAsignando}
                    className="inline-flex min-h-10 items-center gap-1 rounded-md text-primary-700 transition-colors hover:text-primary-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 disabled:opacity-50"
                  >
                    <IconUserCheck size={14} />
                    {nombreAnalista ? 'Tomarlo yo' : 'Asignármelo'}
                  </button>
                )}
              </span>
            </Dato>
          )}

          {/* Responsable del estudio (miembro de la inmobiliaria, Fase 3.1): un dato más de la
              ficha, visible en cualquier pestaña. Antes era una tarjeta entre la barra y las
              pestañas que empujaba lo que toca hacer. El analista interno va arriba (puedeAsignar). */}
          {user?.rol === 'inmobiliaria' && (
            <ResponsableMiembroCard
              variante="dato"
              titulo="Responsable del estudio"
              ayuda="La persona de su equipo que sigue este estudio. Si en Equipo se desactivó «los miembros ven todo», el responsable lo ve aunque el inmueble no sea suyo."
              miembroResponsableId={expediente.miembro_responsable_id}
              onAssign={async (miembroId) => {
                await expedienteService.asignarMiembroResponsable(id, miembroId)
                setExpediente((prev) => (prev ? { ...prev, miembro_responsable_id: miembroId } : prev))
              }}
            />
          )}
        </dl>
        {expediente.marca_prueba && !verComo && <MarcaPruebaAviso marca={expediente.marca_prueba} />}
      </header>

      {/* Avance y turno: dónde está el estudio y a quién le toca. */}
      <section aria-label="Avance del estudio" className="rounded-xl border border-gray-200 bg-white p-4 sm:p-6">
        <ExpedienteProgressBar
          expedienteId={id}
          estadoActual={expediente.estado}
          estadoPreCancelacion={expediente.estado_pre_cancelacion}
          // Sin inmueble no hay visita: la barra del prospecto la dejaba como paso actual.
          citaOmitida={expediente.cita_omitida || !expediente.inmueble}
          sinInfoBuro={condicionadoSinInfo}
          esProspecto={user?.rol === 'solicitante'}
          conCondicion={!!condicionCoa && !prospectoSinAccion}
          condicionObligatoria={!!condicionCoa?.obligatoria}
          condicionDecideAnalista={!!condicionCoa?.decide_analista}
          textoRevision={prospectoSinAccion ? (titularCondicionado?.siguiente_accion_texto ?? null) : null}
          etapa={user?.rol === 'solicitante' ? undefined : etapa}
          etiquetaActual={etiquetaEtapa}
        />
        {/* «Qué sigue»: de quién es el turno y el siguiente paso, con las palabras de la lista.
            Como la lista: lo propio en coral con flecha; el turno de otros, en gris. */}
        {etapaTurno && user?.rol !== 'solicitante' && (() => {
          // Cofianza verifica al segundo firmante: con el estudio «aprobado con segundo firmante» o ya aprobado.
          // Adenda 6 §4: también las listas del solicitante sin verificar en un estudio aprobado.
          const verificacion = !!segundoEnVerificacion || etapaTurno === 'coarrendatario_en_verificacion' || etapaTurno === 'solicitante_en_verificacion'
          const revisionAnalista = etapaTurno === 'decision' && !condicionCoa
          const opcionesTurno = {
            revision: revisionAnalista || (etapaTurno === 'segundo_firmante' && apelacionRadicada && !verificacion),
            verificacion,
            verificacionDe: etapaTurno === 'solicitante_en_verificacion' ? ('solicitante' as const) : ('segundo' as const),
            analista: puedeAsignar,
            sinEjecutar: etapaTurno === 'sin_ejecutar',
            // El aprobado con segundo firmante siempre espera a otra persona; la decisión, solo con la condición.
            condicion: esEsperaDePersona(etapaTurno, !!condicionCoa),
            // En la condición de la Adenda 3 a esa persona se le llama coarrendatario.
            adenda3: etapaTurno === 'decision' && !!condicionCoa,
            // Ya hay un segundo firmante invitado sin responder: «reenvíele la invitación o invite a otra persona».
            invitado: puedeEditar && !!coaEsperaLeida?.invitado,
            // Con traba o sin segundo firmante en curso, la misma acción que la pastilla de la lista
            // («Aprobado hasta $X…», «Su turno: invitar al segundo firmante»). En el canal del
            // propietario directo la API no admite segundo firmante: sin acción propia, su texto dice por qué.
            accion:
              turno !== 'gestor'
                ? undefined
                : etapaTurno === 'segundo_firmante'
                  ? accionSegundoFirmante(titularCondicionado)
                  : etapaTurno === 'canon_excede'
                    ? accionCanon(expediente.traba_contrato)
                    : esEtapaDeTraba(etapaTurno)
                      ? ACCION_GESTOR[etapaTurno]
                      : etapaTurno === 'firma' && firmaNotaria
                        ? // Adenda 6.1 §4: «Su turno: registrar el contrato firmado en notaría» (como la lista).
                          ACCION_CARGA_NOTARIA
                        : undefined,
            // Oficina Virtual (punto 13), como la lista: «Aprobado hasta $X. Elija un inmueble de ese valor o pida bajar el canon».
            fraseGestor:
              turno === 'gestor' && etapaTurno === 'canon_excede'
                ? fraseCanonGestor(expediente.traba_contrato, { propietario: user?.rol === 'propietario' })
                : undefined,
            // Como en la lista: si otro analista ya la tomó, «En revisión de X» (o «Lo verifica X») y sin coral.
            tomadoPor: (revisionAnalista || verificacion) && puedeAsignar ? analistaAjeno(expediente.analista, user?.id) : null,
          }
          const propio = !!turno && turnoPropio(turno, vistaTurno, opcionesTurno)
          // Al analista, la verificación del segundo firmante le queda en la evaluación de esa persona (Resumen).
          const irAVerificacion = verificacion && puedeAsignar && puedeActuar && (propio || !!opcionesTurno.tomadoPor)
          // L4: solo Cofianza ve cuánto lleva la revisión (desde las 24 h).
          const demora =
            isInternalRole && etapaTurno === 'decision' && !condicionCoa
              ? revisionDemorada(expediente.en_revision_desde, Date.now())
              : null
          // La decisión está en el Resumen: un atajo para llegar a ella desde cualquier pestaña.
          // Con la revisión tomada por otro, el atajo se conserva: un analista puede seguir decidiendo.
          const irADecision = (propio || !!opcionesTurno.tomadoPor) && etapaTurno === 'decision' && esCondicionado && puedeActuar
          return (
            <div
              className={`mt-5 flex flex-col gap-3 rounded-lg px-4 py-3 sm:flex-row sm:items-center sm:gap-4 ${
                propio ? 'bg-coral-50 ring-1 ring-inset ring-coral-200' : 'bg-gray-50'
              }`}
            >
              <div className="min-w-0 flex-1">
                {/* Solo la línea del turno es región viva: tras una acción se anuncia de quién es ahora. */}
                <div role="status" aria-live="polite">
                  {turno && (
                    <p
                      className={`flex items-start gap-1.5 text-sm font-semibold ${propio ? 'text-coral-800' : 'text-gray-800'}`}
                    >
                      {propio && <IconArrowRight size={16} className="mt-0.5 shrink-0" aria-hidden="true" />}
                      {t(textoTurno(turno, vistaTurno, opcionesTurno))}
                    </p>
                  )}
                </div>
                <p className={`text-sm leading-relaxed text-gray-700 ${turno ? 'mt-0.5' : ''} ${propio ? 'pl-[22px]' : ''}`}>
                  {t(queSigue(etapaTurno, {
                    vista: vistaTurno,
                    analista: puedeAsignar,
                    fechaCondicion: condicionCoa ? fechaCondicion(condicionCoa.vence_en) : null,
                    esperaHasta,
                    sinInmueble: !expediente.inmueble,
                    citaActiva,
                    perfilIncompleto: bloqueadoPorPerfil,
                    textoApi: titularCondicionado?.siguiente_accion_texto ?? null,
                    textoTraba: expediente.traba_contrato?.texto ?? null,
                    segundoEnVerificacion,
                    reemplazoPosible,
                    firmaNotaria,
                    textoNotariaSinMargen: expediente.notaria_sin_margen?.texto ?? null,
                    resultadoVencido,
                  }))}
                </p>
              </div>
              {(demora || irADecision || irAVerificacion) && (
                <div className={`flex flex-wrap items-center gap-x-4 gap-y-2 ${propio ? 'pl-[22px] sm:pl-0' : ''}`}>
                  {demora && (
                    <span
                      className={`inline-flex items-center gap-1 text-xs font-medium ${demora.tono === 'rojo' ? 'text-red-700' : 'text-amber-800'}`}
                    >
                      <IconClock size={14} className="shrink-0" />
                      {demora.texto}
                    </span>
                  )}
                  {irADecision && (
                    <Button
                      variante="secondary"
                      className="min-h-10"
                      onClick={() => {
                        setActiveTab('resumen')
                        requestAnimationFrame(() => {
                          const destino = document.getElementById('decision-estudio')
                          destino?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                          destino?.focus({ preventScroll: true })
                        })
                      }}
                    >
                      Ir a la decisión
                    </Button>
                  )}
                  {irAVerificacion && (
                    <Button
                      variante="secondary"
                      className="min-h-10"
                      onClick={() => {
                        setActiveTab('resumen')
                        requestAnimationFrame(() => {
                          const destino = document.getElementById(ID_VERIFICACION_SEGUNDO)
                          destino?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                          destino?.focus({ preventScroll: true })
                        })
                      }}
                    >
                      Ir a la verificación
                    </Button>
                  )}
                </div>
              )}
            </div>
          )
        })()}
      </section>

      {/* Adenda de precios §7: canon sobre el tope — aviso al analista y excepción de la Gerencia General. */}
      {isInternalRole && expediente.tope_canon && (
        <ExcepcionTopeBlock expedienteId={id} tope={expediente.tope_canon} onAutorizada={fetchExpediente} />
      )}

      {/* Tabs */}
      <Tabs tabs={tabs} activeTab={activeTab} onChange={cambiarTab} />

      {/* Contenido de tabs. Mientras se actualiza no se puede volver a pulsar
          una acción sobre datos que están por cambiar (doble clic). */}
      <div
        role="tabpanel"
        id={`panel-${activeTab}`}
        aria-labelledby={`tab-${activeTab}`}
        className={`${activeTab === 'resumen' ? '' : 'bg-white rounded-xl border border-gray-200'}${isLoading ? ' pointer-events-none' : ''}`}
      >
        {/* Tab: Resumen. Siempre montado (oculto en las otras pestañas): al
            volver no se desmontan y re-piden sus tarjetas. Se mantienen al día
            con el contador de cargas (fetchExpediente), no remontándose. Oculto
            también: sus botones tienen que estar al día al volver (solo «Pasos
            anteriores» plegados espera a abrirse, ResumenPorEtapa). */}
        <div className={user?.rol === 'solicitante' ? 'p-4 sm:p-6 space-y-6 bg-white rounded-xl border border-gray-200' : 'space-y-4'} hidden={activeTab !== 'resumen'}>
            {/* Banner del cierre del expediente — distinto si fue cancelado
                vs cierre natural vs rechazado. Aplica a todos los roles. */}
            {expediente.estado === 'rechazado' ||
            (user?.rol === 'solicitante' &&
              expediente.estado === 'cerrado' &&
              expediente.estado_pre_cancelacion === 'rechazado') ? (
              // Al prospecto, el cierre posterior a "no aprobable" se le sigue
              // diciendo "No aprobable por ahora" (§10/§13): la rama "Estudio
              // cerrado" de abajo le decía "rechazado" y le mostraba el motivo
              // interno del motor.
              <ExpedienteRechazadoBanner
                motivo={textoVisible(expediente.motivo_rechazo, { externo: !esRolInterno(user?.rol) })}
                esProspecto={user?.rol === 'solicitante'}
                apelacion={apelacionTitular}
                interno={esRolInterno(user?.rol)}
                reemplazo={reemplazoPosible && expediente.estado === 'rechazado' ? (puedeActuar ? 'propio' : 'ajeno') : undefined}
                onReevaluar={
                  user?.rol === 'administrador' || user?.rol === 'operador_analista'
                    ? () => {
                        setActiveTab('estudios')
                        setPedidoReevaluar((n) => n + 1)
                      }
                    : undefined
                }
              />
            ) : expediente.estado === 'cerrado' && expediente.cancelado_at ? (
              <TarjetaSiguientePaso
                tono="alerta"
                icono={<IconX size={18} />}
                titulo="Estudio cancelado"
                descripcion={
                  <>
                    <p>El estudio fue cancelado y no continuará con el proceso.</p>
                    {expediente.motivo_cancelacion && (
                      <p className="mt-1">
                        <span className="font-semibold">Motivo:</span> {expediente.motivo_cancelacion}
                      </p>
                    )}
                  </>
                }
              />
            ) : expediente.estado === 'cerrado' && expediente.estado_pre_cancelacion === 'rechazado' ? (
              // rechazado→cerrado no escribe `cancelado_at` (no es abandono),
              // asi que sin esta rama caia en el "else" verde y saludaba con
              // "¡Estudio finalizado! Todos los pasos se completaron
              // exitosamente" a un candidato rechazado y sin contrato.
              <TarjetaSiguientePaso
                tono="neutro"
                icono={<IconX size={18} />}
                titulo="Estudio cerrado"
                descripcion={
                  <>
                    <p>El estudio no quedó aprobado y se cerró.</p>
                    {textoVisible(expediente.motivo_rechazo, { externo: !esRolInterno(user?.rol) }) && (
                      <p className="mt-1">
                        <span className="font-semibold">Motivo:</span>{' '}
                        {t(textoVisible(expediente.motivo_rechazo, { externo: !esRolInterno(user?.rol) }))}
                      </p>
                    )}
                  </>
                }
              />
            ) : expediente.estado === 'cerrado' && expediente.cierre_sin_acta ? (
              // Adenda 1 contratos (respuesta 21): no terminó «con todos los pasos»: un
              // administrador lo cerró sin el acta de entrega e inventario, con motivo.
              <TarjetaSiguientePaso
                tono="revision"
                icono={<IconAlertTriangle size={18} />}
                titulo="Estudio cerrado sin acta de entrega"
                descripcion={
                  <>
                    <p>
                      Lo cerró {expediente.cierre_sin_acta.porNombre ?? 'un administrador de Cofianza'} el{' '}
                      {formatDate(expediente.cierre_sin_acta.en)} sin el acta de entrega e inventario del contrato.
                    </p>
                    <p className="mt-1">
                      <span className="font-semibold">Motivo:</span> {expediente.cierre_sin_acta.motivo}
                    </p>
                  </>
                }
              />
            ) : expediente.estado === 'cerrado' && !ocultarFinalizado && (
              <TarjetaSiguientePaso
                tono="accion"
                icono={<IconCheck size={18} />}
                titulo="¡Estudio finalizado!"
                descripcion="Todos los pasos del proceso se completaron exitosamente. El estudio queda cerrado para consulta."
              />
            )}

            {/* "Siguiente paso" — solo para el solicitante, al tope.
                Tres bloques encadenados (cada uno se auto-oculta si no aplica):
                1) Pago del estudio (CTA "Pagar ahora" o "¡Pago confirmado!").
                2) Evaluación crediticia ("Confirma cédula" / "Consultando..." / resultado).
                3) Contrato ("Preparando contrato" / "Revisar y firmar" / "Activo"). */}
            {user?.rol === 'solicitante' && (
              <div className="space-y-4">
                <PagoEstudioSection
                  sinInmueble={!expediente.inmueble}
                  expedienteId={id}
                  userRole={user?.rol}
                  onPagoCompletado={handlePagoCompletado}
                  hideIfNoAction
                />
                <EstudioSolicitanteCard
                  expedienteId={id}
                  onEjecutado={fetchExpediente}
                  prefillTipoDocumento={expediente.solicitante?.tipo_documento ?? null}
                  prefillNumeroDocumento={expediente.solicitante?.numero_documento ?? null}
                  solicitanteTelefono={expediente.solicitante?.telefono ?? null}
                  sinInmueble={!expediente.inmueble}
                  conAvisoContrato={!!expediente.aviso_contrato}
                />
                <CoarrendatarioCard
                  expedienteId={id}
                  expedienteEstado={expediente.estado}
                  userRol={user?.rol}
                  onUpdate={fetchExpediente}
                  condicion={condicionCoa}
                />
                <ContratoSolicitanteCard expedienteId={id} expedienteEstado={expediente.estado} aviso={expediente.aviso_contrato} />
              </div>
            )}

            {/* Propietario, inmobiliaria y Cofianza (revisión del Resumen, 23-oct):
                1) «Siguiente paso»: lo que toca ahora según la etapa del estudio;
                2) el detalle del paso actual;
                3) lo que ya pasó, plegado (autorización, pago, visita, coarrendatario).
                Las tarjetas se siguen ocultando solas si no aplican. Un miembro
                con el perfil incompleto ve las tarjetas sin las acciones. */}
            {user?.rol !== 'solicitante' && errorEtapa && !etapa && (
              <ErrorLectura
                texto="No pudimos leer en qué paso va este estudio."
                onReintentar={fetchExpediente}
              />
            )}
            {user?.rol !== 'solicitante' && !(errorEtapa && !etapa) && (
              <ResumenPorEtapa
                etapa={etapa}
                coarrendatarioVivo={coaVivo}
                bloques={{
                  vincular:
                    puedeActuar && !expediente.inmueble && expediente.estado === 'aprobado' ? (
                      etapa === 'vencido' ? (
                        // Sin propiedad y con el resultado vencido (o sin margen para firmar), vincular ya no
                        // lleva a un contrato: lo que sigue es un estudio nuevo.
                        <TarjetaSiguientePaso
                          tono="revision"
                          icono={<IconClock size={18} />}
                          titulo="Siguiente paso: crear un estudio nuevo"
                          descripcion={
                            <>
                              <p>
                                El resultado de este estudio ya no sirve para el contrato, así que vincular una propiedad no
                                permitiría crearlo. Para continuar, cree un estudio nuevo.
                              </p>
                              <div className="mt-3">
                                <EvaluarEnEstudioNuevo expedienteId={id} sinInmueble />
                              </div>
                            </>
                          }
                        />
                      ) : (
                      <TarjetaSiguientePaso
                        tono="revision"
                        icono={<IconBuilding2 size={18} />}
                        titulo="Siguiente paso: vincular el inmueble"
                        descripcion="El estudio está aprobado sin propiedad. Cuando la persona elija el inmueble, use «Vincular inmueble» en la evaluación de abajo; después podrá generar el contrato."
                      />
                      )
                    ) : null,
                  contrato:
                    puedeActuar && expediente.inmueble ? (
                      <AccionContratoPendienteCard
                        expedienteId={id}
                        expedienteEstado={expediente.estado}
                        userRol={user?.rol}
                        contratosV3={expediente.contratos_v3}
                        inmuebleReservadoPorOtro={reservadoPorOtro}
                        conComision={!!expediente.inmueble?.inmobiliaria_id}
                        traba={expediente.traba_contrato}
                        salidasCanon={salidasCanon}
                        onGenerated={fetchExpediente}
                      />
                    ) : null,
                  decision:
                    // Con la operación bloqueada no hay decisión de un analista: qué hacer está en la evaluación.
                    esCondicionado && puedeActuar && etapa !== 'bloqueado' ? (
                      // Destino del atajo «Ir a la decisión» de la franja del turno.
                      <div
                        id="decision-estudio"
                        tabIndex={-1}
                        // Recibe el foco al llegar con «Ir a la decisión»: con teclado se ve dónde quedó.
                        className="scroll-mt-4 rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2"
                      >
                      <AprobarCondicionadoCard
                        expedienteId={id}
                        expedienteEstado={expediente.estado}
                        userRol={user?.rol}
                        sinInfoBuro={condicionadoSinInfo}
                        sinDetalle={!!titularCondicionado && titularCondicionado.score === undefined}
                        estudioSinCentrales={estudioSinCentrales}
                        reconsultaParcial={reconsultaParcial}
                        condicion={condicionCoa}
                        canalPropietario={!expediente.inmueble?.inmobiliaria_id}
                        motivoRevision={titularCondicionado?.observaciones ?? null}
                        motivoRevisionCoarrendatario={titularCondicionado ? obsCoaRevision : null}
                        sinInmueble={!expediente.inmueble}
                        resultadoVencido={resultadoVencido}
                        desenlacePrevisto={titularCondicionado?.verificacion_segundo?.desenlace_previsto ?? null}
                        desenlace={titularCondicionado?.desenlace ?? null}
                        segundoEnVerificacion={segundoEnVerificacion}
                        siguienteAccionTexto={titularCondicionado?.siguiente_accion_texto ?? null}
                        onAprobado={fetchExpediente}
                      />
                      </div>
                    ) : null,
                  habilitar: puedeActuar ? (
                    <AccionHabilitarEstudioCard
                      expedienteId={id}
                      estudioHabilitado={expediente.estudio_habilitado ?? false}
                      estudioRechazado={expediente.estudio_rechazado}
                      citaOmitida={expediente.cita_omitida}
                      expedienteEstado={expediente.estado}
                      userRol={user?.rol}
                      onAction={fetchExpediente}
                    />
                  ) : null,
                  evaluacion: (
                    <EstudioEstadoCard
                      expedienteId={id}
                      onVerEstudios={() => setActiveTab('estudios')}
                      userRol={user?.rol}
                      solicitante={expediente.solicitante}
                      // Portabilidad §4.3: al llevar el estudio a otra propiedad cambia el
                      // inmueble del expediente; se recarga la página entera.
                      inmuebleActualId={expediente.inmueble?.id}
                      canonAprobado={expediente.estado === 'aprobado' ? (expediente.sin_inmueble?.canonAprobadoCop ?? null) : null}
                      destinacion={expediente.destinacion_objetivo ?? null}
                      onReasignado={fetchExpediente}
                      // Mismos guards de la API (reasignacion.service): con el resultado vencido, 409 (estudio nuevo).
                      reasignable={
                        expediente.estado !== 'cerrado' &&
                        expediente.estado !== 'rechazado' &&
                        !expediente.resultado_vencido_en &&
                        expediente.inmueble?.reservado_por_expediente_id !== id &&
                        (!!expediente.inmueble || expediente.estado === 'aprobado')
                      }
                      coarrendatarioVigente={coarrendatarioVigente}
                      sinDecision={etapa === 'decision' && !condicionCoa && !!resultadoVencido}
                      expedienteEstado={expediente.estado}
                      cierre={cierreDelEstudio(expediente.estado, expediente.estado_pre_cancelacion)}
                      reaperturaAbierta={!!expediente.reapertura_abierta}
                      venceReapertura={expediente.vence_reapertura ?? null}
                      reevaluacionSinCosto={expediente.reevaluacion_sin_costo === true}
                      // Un cambio de persona mueve el estado del estudio: encabezado, banner y tarjeta, coherentes.
                      onExpedienteCambio={fetchExpediente}
                      onEvaluacionTerminada={handleAvanceDelEstudio}
                    />
                  ),
                  // §6.3: primero la autorización, después el cobro.
                  autorizacion:
                    expediente.estudio_habilitado ?? false ? (
                      <AutorizacionSection
                        expedienteId={id}
                        solicitanteEmail={expediente.solicitante?.email}
                        solicitanteTelefono={expediente.solicitante?.telefono}
                        solicitanteDocumento={expediente.solicitante ? expediente.solicitante.numero_documento ?? '' : undefined}
                        solicitanteTipoDocumento={expediente.solicitante?.tipo_documento}
                        solicitanteNombre={expediente.solicitante?.nombre}
                        solicitanteApellido={expediente.solicitante?.apellido}
                        onContactoActualizado={fetchExpediente}
                        onEstadoCambio={handleAvanceDelEstudio}
                        soloLectura={!puedeActuar}
                        expedienteEstado={expediente.estado}
                      />
                    ) : null,
                  // Solo mientras el estudio no haya corrido (después pedir pago no tiene sentido).
                  pago:
                    puedeActuar &&
                    (expediente.estudio_habilitado ?? false) &&
                    !['en_revision', 'aprobado', 'condicionado', 'rechazado', 'cerrado'].includes(expediente.estado) ? (
                      <PagoEstudioSection
                        sinInmueble={!expediente.inmueble}
                        expedienteId={id}
                        userRole={user?.rol}
                        onPagoCompletado={handlePagoCompletado}
                        solicitanteNombre={`${expediente.solicitante?.nombre ?? ''} ${expediente.solicitante?.apellido ?? ''}`.trim()}
                        solicitanteEmail={expediente.solicitante?.email}
                        solicitanteTelefono={expediente.solicitante?.telefono}
                      />
                    ) : null,
                  contratoEstado: (
                    <ContratoEstadoCard
                      expedienteId={id}
                      onVerContratos={() => setActiveTab('contratos')}
                      cierreSinActa={expediente.cierre_sin_acta ?? null}
                    />
                  ),
                  coarrendatario: (
                    <CoarrendatarioPropietarioCard
                      expedienteId={id}
                      expedienteEstado={expediente.estado}
                      cierre={cierreDelEstudio(expediente.estado, expediente.estado_pre_cancelacion)}
                      reaperturaAbierta={!!expediente.reapertura_abierta}
                      onExpedienteCambio={fetchExpediente}
                      userRol={user?.rol}
                      // La ponderación puede mover el expediente sola al completar el
                      // estudio del coarrendatario: se recarga.
                      onEstudioCompletado={handleAvanceDelEstudio}
                      conCondicion={!!condicionCoa}
                      pideSegundoFirmante={esEsperaDePersona(etapa, !!condicionCoa)}
                      onSigueVivo={setCoaVivo}
                    />
                  ),
                  visita: expediente.inmueble ? (
                    <div className="rounded-xl border border-gray-200 bg-white p-4 sm:p-5">
                      <CitasSection
                        expedienteId={id}
                        expedienteEstado={expediente.estado}
                        citaOmitida={expediente.cita_omitida}
                        inmuebleId={expediente.inmueble?.id}
                        solicitanteId={expediente.solicitante?.id}
                        solicitanteTelefono={expediente.solicitante?.telefono}
                        onSolicitanteUpdated={fetchExpediente}
                        onCitaCambio={fetchExpediente}
                      />
                    </div>
                  ) : null,
                }}
              />
            )}

            {/* El prospecto ve su cita arriba de los datos (al gestor se la ordena la etapa). */}
            {user?.rol === 'solicitante' && expediente.inmueble && (
            <div className="border border-gray-200 rounded-lg p-4 sm:p-5">
              <CitasSection
                expedienteId={id}
                expedienteEstado={expediente.estado}
                citaOmitida={expediente.cita_omitida}
                inmuebleId={expediente.inmueble?.id}
                solicitanteId={expediente.solicitante?.id}
                solicitanteTelefono={expediente.solicitante?.telefono}
                onSolicitanteUpdated={fetchExpediente}
                onCitaCambio={fetchExpediente}
              />
            </div>
            )}

            {/* Datos de consulta: al prospecto, a la vista; a quien gestiona, plegados al final. */}
            <DatosPlegables plegar={user?.rol !== 'solicitante'} persona={rotuloPersona}>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Sección Inmueble */}
              <div className="border border-gray-200 rounded-lg p-4 sm:p-5">
                <h3 className="text-sm font-semibold text-gray-500 uppercase tracking-wider mb-4">
                  Inmueble
                </h3>
                {expediente.inmueble ? (
                  <div className="space-y-3 text-sm">
                    <InfoRow label="Dirección" value={expediente.inmueble.direccion} />
                    <InfoRow
                      label="Municipio"
                      value={etiquetaMunicipio(expediente.inmueble.ciudad, expediente.inmueble.departamento)}
                    />
                    <InfoRow
                      label="Tipo"
                      value={TIPO_LABELS[expediente.inmueble.tipo as keyof typeof TIPO_LABELS] || expediente.inmueble.tipo}
                    />
                    {expediente.inmueble.uso && (
                      <InfoRow
                        label="Destinación"
                        value={{ vivienda: 'Vivienda', mixto: 'Mixta', comercial: 'Comercial', local_comercial: 'Comercial' }[expediente.inmueble.uso] || expediente.inmueble.uso}
                      />
                    )}
                    {expediente.inmueble.estrato && (
                      <InfoRow label="Estrato" value={expediente.inmueble.estrato} />
                    )}
                    <InfoRow
                      label="Canon"
                      value={formatCurrency(expediente.inmueble.valor_arriendo)}
                      highlight
                    />
                    {expediente.inmueble.valor_administracion && (
                      <InfoRow
                        label="Administración"
                        value={formatCurrency(expediente.inmueble.valor_administracion)}
                      />
                    )}
                    {expediente.inmueble.area_construida && (
                      <InfoRow
                        label="Área"
                        value={`${expediente.inmueble.area_construida} m²`}
                      />
                    )}
                  </div>
                ) : expediente.canon_objetivo_cop ? (
                  <div className="space-y-3 text-sm">
                    <InfoRow label="Inmueble" value="Por definir" />
                    <InfoRow
                      label="Destinación"
                      value={expediente.destinacion_objetivo === 'comercial' ? 'Comercial' : 'Vivienda'}
                    />
                    <InfoRow label="Canon objetivo" value={formatCurrency(expediente.canon_objetivo_cop)} />
                    {expediente.estado === 'aprobado' && expediente.sin_inmueble?.canonAprobadoCop && (
                      <InfoRow
                        label="Aprobado hasta"
                        value={formatCurrency(expediente.sin_inmueble.canonAprobadoCop)}
                        highlight
                      />
                    )}
                    <p className="text-xs text-gray-500">
                      {user?.rol === 'solicitante'
                        ? 'Cuando elija el inmueble, Cofianza lo vincula a su estudio.'
                        : puedeEditar && expediente.estado === 'aprobado'
                          ? 'Cuando la persona elija el inmueble, use «Vincular inmueble» en la evaluación.'
                          : 'El inmueble se vincula cuando el estudio quede aprobado.'}{' '}
                      La aprobación está sujeta a que el inmueble quede dentro del canon aprobado y a que el propietario
                      o la inmobiliaria firmen convenio con Cofianza.
                    </p>
                  </div>
                ) : (
                  <p className="text-sm text-gray-500">Sin inmueble asociado</p>
                )}
              </div>

              {/* Sección Solicitante */}
              <div className="border border-gray-200 rounded-lg p-4 sm:p-5">
                <h3 className="text-sm font-semibold text-gray-500 uppercase tracking-wider mb-4">
                  {rotuloPersona}
                </h3>
                {expediente.solicitante ? (
                  <div className="space-y-3 text-sm">
                    <InfoRow
                      label="Nombre"
                      value={`${expediente.solicitante.nombre} ${expediente.solicitante.apellido}`.trim()}
                    />
                    {expediente.solicitante.tipo_persona && (
                      <InfoRow
                        label="Tipo persona"
                        value={expediente.solicitante.tipo_persona === 'natural' ? 'Natural' : 'Jurídica'}
                      />
                    )}
                    <InfoRow
                      label="Documento"
                      value={documento(expediente.solicitante.tipo_documento, expediente.solicitante.numero_documento)}
                    />
                    {/* 3.1: si la persona tiene más de un expediente, avisarlo
                        de forma persistente (el toast de reutilización es
                        efímero). Busca por su documento en la lista. */}
                    {solicitanteExpCount !== null && solicitanteExpCount > 1 && (
                      <InfoRow
                        label="Estudios"
                        value={`${solicitanteExpCount} de esta persona · ver todos`}
                        href={`/expedientes?estudio_filtro=todos&search=${encodeURIComponent(expediente.solicitante.numero_documento)}`}
                      />
                    )}
                    <InfoRow label="Correo" value={expediente.solicitante.email} />
                    {expediente.solicitante.telefono && (
                      <InfoRow label="Teléfono" value={expediente.solicitante.telefono} />
                    )}
                    {expediente.solicitante.ciudad && (
                      <InfoRow
                        label="Municipio"
                        value={etiquetaMunicipio(expediente.solicitante.ciudad, expediente.solicitante.departamento)}
                      />
                    )}
                    {expediente.solicitante.ocupacion && (
                      <InfoRow label="Ocupación" value={expediente.solicitante.ocupacion} />
                    )}
                    {expediente.solicitante.ingresos_mensuales && (
                      <InfoRow
                        label="Ingresos"
                        value={formatCurrency(expediente.solicitante.ingresos_mensuales)}
                        highlight
                      />
                    )}
                    {expediente.solicitante.nivel_educativo && (
                      <InfoRow label="Nivel educativo" value={expediente.solicitante.nivel_educativo} />
                    )}
                    {/* Adenda 6 §8: lo que la persona respondió al autorizar este estudio; sin respuesta, «No lo indicó». */}
                    <InfoRow label="Habitará el inmueble" value={textoHabitara(expediente.solicitante.habitara_inmueble)} />
                  </div>
                ) : (
                  <p className="text-sm text-gray-500">{t('Sin solicitante asociado')}</p>
                )}
              </div>

              {/* Sección Expediente */}
              <div className="border border-gray-200 rounded-lg p-4 sm:p-5 lg:col-span-2">
                <h3 className="text-sm font-semibold text-gray-500 uppercase tracking-wider mb-4">
                  Datos del Estudio
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
                  <InfoRow label="Fecha creación" value={formatDate(expediente.created_at)} />
                  {expediente.creador && (isInternalRole || user?.rol === 'inmobiliaria') && (
                    <InfoRow
                      label="Creado por"
                      value={`${expediente.creador.nombre} ${expediente.creador.apellido}`.trim()}
                    />
                  )}
                </div>
                {expediente.notas && user?.rol !== 'solicitante' && (
                  <div className="mt-4 pt-4 border-t border-gray-100">
                    <p className="text-xs text-gray-500 mb-2">Notas del estudio</p>
                    <p className="text-sm text-gray-700 bg-gray-50 p-3 rounded-lg whitespace-pre-wrap">
                      {expediente.notas}
                    </p>
                  </div>
                )}
              </div>
            </div>
            </DatosPlegables>
        </div>

        {/* Tab: Documentos (HP-295). Montado desde el inicio (oculto) para que
            el contador de pendientes de la pestaña se vea sin tener que abrirla. */}
        {user?.rol !== 'solicitante' && (
          <div className="p-4 sm:p-6" hidden={activeTab !== 'documentos'}>
            <DocumentosSection
              key={visitasDocumentos}
              expedienteId={id}
              userRole={user?.rol}
              onPendientesChange={setPendientesCount}
            />
          </div>
        )}

        {/* Tab: Estudios */}
        {activeTab === 'estudios' && (
          <div className="p-4 sm:p-6 space-y-6">
            {/* El pago y la autorizacion viven en Resumen (§6.3): aqui se repetian
                las mismas tres tarjetas y la accion util quedaba enterrada. */}
            <p className="text-sm text-gray-500">
              La autorización del prospecto y el pago de la evaluación están en{' '}
              <button type="button" onClick={() => setActiveTab('resumen')} className="font-medium text-primary-700 underline">
                Resumen
              </button>
              .
            </p>
            <EstudiosSection
              expedienteId={id}
              solicitante={expediente.solicitante}
              onEstudioActualizado={fetchExpediente}
              coarrendatarioVigente={coarrendatarioVigente}
              pedidoReevaluar={pedidoReevaluar}
              onPedidoAtendido={pedidoAtendido}
              cierre={cierreDelEstudio(expediente.estado, expediente.estado_pre_cancelacion)}
              estudioAprobado={expediente.estado === 'aprobado'}
            />

            {/* La decisión del condicionado vive en el Resumen (un solo lugar);
                aquí queda el coarrendatario, que es parte de la evaluación. */}
            {!bloqueadoPorPerfil && (
              <>
                <CoarrendatarioPropietarioCard
                  expedienteId={id}
                  expedienteEstado={expediente.estado}
                  cierre={cierreDelEstudio(expediente.estado, expediente.estado_pre_cancelacion)}
                  reaperturaAbierta={!!expediente.reapertura_abierta}
                  onExpedienteCambio={fetchExpediente}
                  userRol={user?.rol}
                  onEstudioCompletado={handleAvanceDelEstudio}
                  conCondicion={!!condicionCoa}
                  pideSegundoFirmante={esEsperaDePersona(etapa, !!condicionCoa)}
                />
              </>
            )}
          </div>
        )}

        {/* Tab: Contratos */}
        {activeTab === 'contratos' && (
          <div className="p-4 sm:p-6">
            <ContratosSection
              expedienteId={id}
              expedienteEstado={expediente.estado}
              contratosV3={expediente.contratos_v3}
              sinInmueble={!expediente.inmueble}
              inmuebleReservadoPorOtro={reservadoPorOtro}
              conComision={!!expediente.inmueble?.inmobiliaria_id}
              esperaSegundoFirmante={etapa === 'espera_coarrendatario' || esEsperaDePersona(etapa, !!condicionCoa)}
              canalPropietario={!!expediente.inmueble && !expediente.inmueble.inmobiliaria_id}
              traba={expediente.traba_contrato}
              salidasCanon={salidasCanon}
              onContratoActualizado={handleContratoActualizado}
            />
          </div>
        )}

        {/* Tab: Pagos (HP-351) */}
        {activeTab === 'pagos' && (
          <div className="p-4 sm:p-6">
            <PagosSection expedienteId={id} onPagoActualizado={fetchExpediente} />
          </div>
        )}

        {/* Tab: Comentarios (HP-263) */}
        {activeTab === 'comentarios' && (
          <div className="p-4 sm:p-6">
            <ComentariosSection expedienteId={id} />
          </div>
        )}

        {/* Tab: Timeline (HP-270) */}
        {activeTab === 'timeline' && (
          <div className="p-4 sm:p-6">
            <WhatsappMensajesSection expedienteId={id} />
            <CorreoMensajesSection expedienteId={id} />
            <TimelineSection expedienteId={id} />
          </div>
        )}
      </div>

      {/* Modal de transición */}
      <TransicionModal
        isOpen={showTransicionModal}
        onClose={() => setShowTransicionModal(false)}
        estadoActual={expediente.estado}
        transicionesDisponibles={transicionesModal}
        onConfirmar={handleEjecutarTransicion}
        isLoading={isExecutingTransicion}
        expedienteId={id}
        etiquetaActual={etiquetaEtapa}
      />

      <MotivoDialog
        // Se vuelve a montar con cada motivo: abre con el que el administrador ya escribió.
        key={motivoCierre}
        valorInicial={motivoCierre}
        isOpen={pedirCierreSinActa}
        onClose={() => setPedirCierreSinActa(false)}
        onConfirm={handleCerrarSinActa}
        title="¿Cerrar el estudio sin acta de entrega?"
        descripcion="El contrato no tiene el acta de entrega e inventario, y Cofianza no la carga en nombre de la inmobiliaria. Puede cerrar el estudio sin ella: el motivo queda registrado con su usuario y la fecha, y el riesgo de no tener acta es de la inmobiliaria. No se puede deshacer."
        label="Motivo del cierre sin acta"
        minLength={10}
        confirmLabel="Cerrar sin acta"
        variant="danger"
        isLoading={cerrandoSinActa}
      />

      {/* Modal de asignación de responsable */}
      <AsignacionResponsableModal
        isOpen={showAsignacionModal}
        onClose={() => setShowAsignacionModal(false)}
        expedienteId={id}
        analistaActual={expediente.analista}
        onAsignar={handleAsignarResponsable}
        isLoading={isAsignando}
      />
    </div>
    </ExpedienteRefrescoContext.Provider>
  )
}

// Componente helper para filas de información
function InfoRow({
  label,
  value,
  highlight = false,
  href,
}: {
  label: string
  value: string | number | null | undefined
  highlight?: boolean
  /** Si viene, el valor se vuelve enlace (evita copiar/pegar el dato a mano). */
  href?: string
}) {
  if (value === null || value === undefined) return null

  return (
    <div className="flex justify-between items-start gap-4">
      <span className="text-gray-500 shrink-0">{label}:</span>
      {href ? (
        <Link href={href} className="min-w-0 break-words text-right font-semibold text-primary-700 hover:underline">
          {value}
        </Link>
      ) : (
        <span className={`min-w-0 break-words text-right ${highlight ? 'font-semibold text-gray-900' : 'text-gray-700'}`}>
          {value}
        </span>
      )}
    </div>
  )
}

// Skeleton de carga
function ExpedienteDetalleSkeleton() {
  return (
    <div className="space-y-6 animate-pulse" role="status" aria-live="polite">
      <span className="sr-only">Cargando el estudio…</span>
      {/* Header skeleton */}
      <div className="flex items-start gap-4">
        <div className="w-10 h-10 bg-gray-200 rounded-lg" />
        <div className="space-y-2 flex-1">
          <div className="flex items-center gap-3">
            <div className="h-8 w-40 bg-gray-200 rounded" />
            <div className="h-6 w-24 bg-gray-200 rounded-full" />
          </div>
          <div className="h-4 w-64 max-w-full bg-gray-200 rounded" />
          <div className="h-4 w-48 max-w-full bg-gray-200 rounded" />
        </div>
      </div>

      {/* Progress bar skeleton */}
      <div className="bg-white rounded-xl border border-gray-200 p-4 sm:p-6">
        <div className="flex justify-between">
          {[1, 2, 3].map((i) => (
            <div key={i} className="flex flex-col items-center gap-2">
              <div className="w-10 h-10 bg-gray-200 rounded-full" />
              <div className="w-16 h-3 bg-gray-200 rounded" />
            </div>
          ))}
        </div>
      </div>

      {/* Tabs skeleton */}
      <div className="flex gap-4 overflow-hidden">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-10 w-24 shrink-0 bg-gray-200 rounded" />
        ))}
      </div>

      {/* Content skeleton */}
      <div className="bg-white rounded-xl border border-gray-200 p-4 sm:p-6">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {[1, 2].map((i) => (
            <div key={i} className="border border-gray-200 rounded-lg p-4 sm:p-5">
              <div className="h-4 w-24 bg-gray-200 rounded mb-4" />
              <div className="space-y-3">
                {[1, 2, 3, 4, 5].map((j) => (
                  <div key={j} className="flex justify-between">
                    <div className="h-4 w-20 bg-gray-200 rounded" />
                    <div className="h-4 w-32 bg-gray-200 rounded" />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

/** Inmueble, solicitante y datos del estudio: plegados para quien gestiona (revisión del Resumen, 23-oct). */
function DatosPlegables({ plegar, persona, children }: { plegar: boolean; persona: string; children: ReactNode }) {
  if (!plegar) return <>{children}</>
  return (
    <Plegable titulo="Datos del estudio" resumen={`Inmueble · ${persona} · Notas`}>
      <div className="p-4">{children}</div>
    </Plegable>
  )
}

/** Un dato de la ficha del encabezado: rótulo encima, valor debajo. */
function Dato({ etiqueta, ancho, children }: { etiqueta: ReactNode; ancho?: boolean; children: ReactNode }) {
  // `ancho`: en el celular ocupa las dos columnas (textos largos o con acciones).
  return (
    <div className={ancho ? 'col-span-2 min-w-0' : 'min-w-0'}>
      <dt className="text-xs font-medium text-gray-500">{etiqueta}</dt>
      <dd className="mt-0.5 break-words text-sm font-medium text-gray-900">{children}</dd>
    </div>
  )
}

/**
 * Modo «ver como la inmobiliaria / el propietario» (solo administrador): con
 * `?verComo=inmobiliaria|propietario` en la URL, la API registra la activación
 * en la bitácora y dice a quién se simula; desde ahí cada lectura lleva
 * `X-Ver-Como` y la página decide con el rol simulado. Para cualquier otro rol
 * el parámetro se ignora. El estado vive solo en la URL y en esta página: al
 * salir (o al navegar a otra) se apaga.
 */
function ExpedienteDetalleConVista() {
  const params = useParams()
  const id = params.id as string
  const router = useRouter()
  const pathname = usePathname()
  const pedido = parsearVerComo(useSearchParams().get('verComo'))
  const usuarioReal = useAuthStore((s) => s.user)
  const esAdmin = usuarioReal?.rol === 'administrador'
  const [vista, setVista] = useState<{ clave: string; rol: RolVista; nombre: string } | null>(null)
  const clave = pedido && esAdmin ? `${id}|${pedido}` : null
  // Una activación (y una fila de bitácora) por clave: el doble efecto de
  // desarrollo y los re-renders reutilizan la misma petición.
  const activacionRef = useRef<{ clave: string; promesa: Promise<{ rol: RolVista; nombre: string }> } | null>(null)

  useEffect(() => {
    if (!clave || !pedido) {
      // Fuera del modo: la próxima activación es nueva (y deja su fila en la bitácora).
      activacionRef.current = null
      return
    }
    let cancel = false
    if (activacionRef.current?.clave !== clave) {
      activacionRef.current = { clave, promesa: expedienteService.activarVerComo(id, pedido) }
    }
    activacionRef.current.promesa
      .then((r) => {
        if (cancel) return
        // La cabecera se pone ANTES de montar el contenido: su primera lectura ya va redactada.
        setVerComoApi(r.rol)
        setVista({ clave, rol: r.rol, nombre: r.nombre })
      })
      .catch((err) => {
        if (cancel) return
        activacionRef.current = null
        toast.error(err instanceof Error ? err.message : 'No se pudo activar la vista')
        router.replace(pathname)
      })
    return () => {
      cancel = true
      setVerComoApi(null)
    }
  }, [clave, pedido, id, pathname, router])

  // Sin modo (o no administrador): la página de siempre.
  if (!pedido || (usuarioReal && !esAdmin)) return <DetalleOResultado key="normal" />
  // Aún no se sabe quién es, o la activación no ha respondido: nada se lee sin la cabecera.
  if (!usuarioReal || !vista || vista.clave !== clave) return <ExpedienteDetalleSkeleton />

  const salir = () => {
    setVerComoApi(null)
    router.replace(pathname)
  }
  const contexto: IVerComo = {
    rol: vista.rol,
    nombre: vista.nombre,
    usuario: usuarioSimulado(usuarioReal, vista.rol),
    salir,
  }
  return (
    <VerComoContext.Provider value={contexto}>
      <VerComoBanner vista={contexto} />
      <DetalleOResultado key={`vista-${vista.rol}`} />
    </VerComoContext.Provider>
  )
}

/**
 * Adenda 7 §5: quien gestiona el estudio (inmobiliaria o propietario, también un administrador en «ver como») ve
 * la pantalla de resultado en cuanto el estudio tiene uno. Antes del resultado, con la Adenda 7 apagada
 * (`vigente: false`), si la API no responde o con `?vista=completa`, la página de siempre. Con la adenda vigente,
 * esa página también nombra a las personas solo «Arrendatario» y «Segundo firmante» (§4.4, `VocabularioA7`).
 */
function DetalleOResultado() {
  const id = useParams().id as string
  const user = useUsuarioVista()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const completa = searchParams.get('vista') === 'completa'
  const gestor = user?.rol === 'inmobiliaria' || user?.rol === 'propietario'
  // Con `?vista=completa` también se pide: dice si rige la Adenda 7 (el vocabulario de §4.4). La página no lo espera.
  const { resultado, cargando, recargando, recargar } = useResultadoEstudio(id, gestor)
  const vocabularioA7 = gestor && resultado?.vigente === true

  if (cargando && !completa) return <ExpedienteDetalleSkeleton />
  if (gestor && !completa && resultado?.vigente && ESTADOS_CON_PANTALLA.includes(resultado.estado)) {
    // «Ver el estudio completo» conserva el resto de la dirección (p. ej. «ver como»).
    const params = new URLSearchParams(searchParams.toString())
    params.set('vista', 'completa')
    return (
      <VocabularioA7Context.Provider value>
        <PantallaResultado expedienteId={id} resultado={resultado} recargar={recargar} recargando={recargando} hrefCompleta={`${pathname}?${params.toString()}`} />
      </VocabularioA7Context.Provider>
    )
  }
  return (
    <VocabularioA7Context.Provider value={vocabularioA7}>
      <ExpedienteDetalleContenido alRecargar={gestor ? recargar : undefined} />
    </VocabularioA7Context.Provider>
  )
}

export default function ExpedienteDetallePage() {
  return (
    <Suspense fallback={<ExpedienteDetalleSkeleton />}>
      <ExpedienteDetalleConVista />
    </Suspense>
  )
}
