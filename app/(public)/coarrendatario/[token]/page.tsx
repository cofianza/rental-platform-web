'use client'

/**
 * /coarrendatario/[token] — vista pública del invitado.
 *
 * Gerencia (5-may-2026): el invitado abre el link que recibe por correo,
 * acepta T&C + política de tratamiento de datos, y ahí mismo se dispara
 * su evaluación crediticia. NO necesita crear cuenta.
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { IconCheck, IconCheckCircle, IconClock, IconRefresh } from '@/components/icons'
import {
  coarrendatarioService,
  type ICoarrendatarioPublicView,
} from '@/services/coarrendatarioService'
import { esErrorTransitorio, mensajeParaProspecto } from '@/lib/errorMessages'
import { ContactoCofianza } from '@/components/public/ContactoCofianza'
import { EsqueletoFlujo } from '@/components/public/EsqueletoFlujo'
import { CampoCorreoResultado } from '@/components/public/CampoCorreoResultado'
import { CampoComprobarDocumento } from '@/components/public/CampoComprobarDocumento'
import { MunicipioCombobox } from '@/components/registro/MunicipioCombobox'
import { correoParaEnviar, correoResultadoValido, destinoDelCorreo, documentoParaEnviar } from '@/lib/correoResultado'
import {
  AVISO_RESPUESTA_NO_REGISTRADA,
  esEnlaceReemplazado,
  esInvitacionRetirada,
  esInvitacionYaProcesada,
  faseInicialInvitacion,
  TEXTO_ACEPTACION_EN_CURSO,
  TEXTO_YA_NO_HACE_PARTE,
  TITULO_ACEPTACION_EN_CURSO,
  tituloInvitacionCerrada,
} from '@/lib/coarrendatarioPublico'
import { PreguntaHabitara } from '@/components/public/PreguntaHabitara'
import { HABITARA_POR_DEFECTO, type Habitara } from '@/lib/habitara'
import { AYUDA_CASILLA_4A, CASILLAS_5_2_V3, COTEJO_AL_FIRMAR, versionVisible } from '@/lib/autorizacionV3'
import { canalDeEstaPagina, leerEnlace } from '@/lib/canalEnlace'

/** «CC ••••5678» (así lo manda la API) → «Cédula de ciudadanía» + «5678». */
const TIPO_DOCUMENTO_LARGO: Record<string, string> = {
  CC: 'Cédula de ciudadanía',
  CE: 'Cédula de extranjería',
  PPT: 'Permiso por protección temporal',
  PEP: 'Permiso especial de permanencia',
  TI: 'Tarjeta de identidad',
  PASAPORTE: 'Pasaporte',
  NIT: 'NIT',
}

function documentoLegible(documento: string): { tipo: string; ultimos: string | null } {
  const m = /^(.+?)\s*[•*]+\s*(\S+)$/.exec(documento.trim())
  if (!m) return { tipo: documento, ultimos: null }
  return { tipo: TIPO_DOCUMENTO_LARGO[m[1].toUpperCase()] ?? m[1], ultimos: m[2] }
}

/** El token viejo ya no existe: se reenvió la invitación (p. ej. con el documento corregido) o se cerró (no soy yo, cancelada). */
const ENLACE_INACTIVO = 'Este enlace ya no está activo'
const QUE_HACER_ENLACE_INACTIVO =
  'Si le enviaron una invitación nueva, ábrala desde el correo o el WhatsApp más reciente; si no, no tiene que hacer nada más.'

/**
 * Adenda 6 §2 / 6.1: lo que se le dice tras aceptar sobre la casilla 4A. El cotejo no se hace aquí: es al firmar el
 * contrato (6.1 §3), y la 4A también se puede autorizar en ese momento.
 */
function textoCotejoTrasAceptar(autorizado: boolean | null): string {
  if (autorizado === true) {
    return 'Autorizó el cotejo con foto (numeral 4A): se hace al firmar el contrato. Si el cotejo de todas las personas del contrato queda aprobado, se firma digitalmente; si no, con firma autenticada en notaría, a su costo.'
  }
  if (autorizado === false) {
    return 'No autorizó el cotejo con foto (numeral 4A). Puede autorizarlo al firmar el contrato; sin él, el contrato se firma con firma autenticada en notaría, a su costo.'
  }
  return COTEJO_AL_FIRMAR
}

type Phase = 'cargando' | 'lista' | 'aceptando' | 'aceptado' | 'en_curso' | 'rechazando' | 'rechazado' | 'reportando' | 'reportado' | 'no_soy_yo' | 'retirado' | 'enlace_inactivo' | 'cerrada' | 'error'

/**
 * Pantallas a las que se llega desde el formulario (o al volver a leer la invitación tras una acción): el botón
 * pulsado desaparece y el foco va al título para que el lector de pantalla las anuncie.
 */
const FASES_CON_FOCO_EN_EL_TITULO: readonly Phase[] = [
  'aceptado',
  'en_curso',
  'rechazado',
  'no_soy_yo',
  'reportado',
  'retirado',
  'enlace_inactivo',
  'cerrada',
]

export default function CoarrendatarioPublicPage() {
  const params = useParams<{ token: string }>()
  // Adenda 6.1 §2: el botón del WhatsApp trae la ficha con la marca del canal al final (`-w`); a la API va la limpia.
  const tokenParam = params?.token as string | undefined
  const token = tokenParam ? leerEnlace(tokenParam).token : undefined

  const [view, setView] = useState<ICoarrendatarioPublicView | null>(null)
  const [phase, setPhase] = useState<Phase>('cargando')
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  // Sin conexión / 5xx / 429: el enlace está bien, lo que falló fue el camino.
  const [reintentable, setReintentable] = useState(false)
  const [confirmandoRechazo, setConfirmandoRechazo] = useState(false)
  const [confirmandoNoSoyYo, setConfirmandoNoSoyYo] = useState(false)
  // Reportar el documento es deliberado: pasa por un diálogo que dice qué pasa.
  const [confirmandoDocumento, setConfirmandoDocumento] = useState(false)
  // «Sí, es mi documento»: el camino principal; sin él no se autoriza.
  const [documentoConfirmado, setDocumentoConfirmado] = useState(false)
  // Intentó autorizar sin confirmar: el error trae «Ir a confirmar mi documento».
  const [faltaConfirmarDocumento, setFaltaConfirmarDocumento] = useState(false)
  // Errores del reporte y de «No soy…»: se pintan debajo de esos enlaces, no al fondo.
  const [docErrorMsg, setDocErrorMsg] = useState<string | null>(null)
  // Volvió con «Me equivoqué»: el aviso ya salió.
  const [yaReportado, setYaReportado] = useState(false)
  const documentoRef = useRef<HTMLElement>(null)
  const confirmarDocumentoRef = useRef<HTMLButtonElement>(null)
  const documentoInputRef = useRef<HTMLInputElement>(null)
  const errorRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (errorMsg) errorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }, [errorMsg])
  // El botón pulsado se desmonta al pasar a la pantalla final: el foco va a su título para que el lector lo anuncie.
  const tituloFinalRef = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (FASES_CON_FOCO_EN_EL_TITULO.includes(phase)) tituloFinalRef.current?.focus()
  }, [phase])

  // Checkboxes T&C
  // §8.4: "la casilla de aceptación no puede venir marcada por defecto".
  // Estos `false` son normativos — no los cambies ni los derives de nada.
  const [acceptTerms, setAcceptTerms] = useState(false)
  const [acceptData, setAcceptData] = useState(false)
  // Sus datos de notificación: el contrato los imprime (cláusula de notificaciones).
  const [direccion, setDireccion] = useState('')
  const [municipio, setMunicipio] = useState('')
  const [faltaMunicipio, setFaltaMunicipio] = useState(false)
  // Adenda 6 §8: tres opciones; por defecto «Prefiero no indicarlo» (quien tramita ve «No lo indicó»).
  const [habitara, setHabitara] = useState<Habitara>(HABITARA_POR_DEFECTO)
  // Adenda 6 §2 / 6.1 (texto V3.1): la casilla 4A y las dos finalidades opcionales del 5.2. Desmarcadas por defecto.
  const [aceptaCotejo, setAceptaCotejo] = useState(false)
  const [consentAnalitica, setConsentAnalitica] = useState(false)
  const [consentComercial, setConsentComercial] = useState(false)
  // El texto de la autorización cambió mientras lo leía (409): se ofrece cargar el vigente.
  const [textoCambio, setTextoCambio] = useState(false)
  // El correo para el resultado de su evaluación: solo si la API lo pide (prellenado con el de la invitación).
  const [correoResultado, setCorreoResultado] = useState('')
  const [errorCorreo, setErrorCorreo] = useState(false)
  // Cuando la API pide comprobar el documento: lo que escribió la persona y coincidió (va en la aceptación).
  const [numeroDocumento, setNumeroDocumento] = useState('')
  const [resultMsg, setResultMsg] = useState<string | null>(null)
  // Invitación vencida o el estudio siguió sin ella: el título y el motivo que manda la API.
  const [cierre, setCierre] = useState<{ titulo: string; texto: string } | null>(null)
  // Declinó, «no soy…» o reportó el documento y chocó con una aceptación en curso: se le dice que no quedó.
  const [respuestaNoRegistrada, setRespuestaNoRegistrada] = useState(false)

  /**
   * Al abrir: la invitación ya no se puede responder (enlace viejo, vencida o el estudio siguió sin ella). Pantalla
   * final, sin formulario. true si el error era uno de esos.
   */
  const irAPantallaFinal = useCallback((err: unknown): boolean => {
    if (esEnlaceReemplazado(err)) {
      setPhase('enlace_inactivo')
      return true
    }
    const titulo = tituloInvitacionCerrada(err)
    if (!titulo) return false
    setCierre({ titulo, texto: mensajeParaProspecto(err, 'Esta invitación ya no se puede responder.') })
    setPhase('cerrada')
    return true
  }, [])

  const fetchView = useCallback(async () => {
    if (!token) return
    setPhase('cargando')
    try {
      const data = await coarrendatarioService.getPublicByToken(token)
      setView(data)
      // Si la API pide comprobar el documento, el correo llega después (al comprobarlo), no aquí.
      if (data.contacto_resultado?.requerido && data.email) setCorreoResultado((actual) => actual || data.email || '')
      // Si ya respondió antes (o ya salió del estudio), saltamos a la pantalla correspondiente.
      const fase = faseInicialInvitacion(data.estado, !!data.aceptacion_en_curso)
      // El «Intente de nuevo» de una respuesta que chocó con la aceptación en curso no aplica a esa pantalla.
      if (fase === 'en_curso') setErrorMsg(null)
      else setRespuestaNoRegistrada(false)
      if (data.estado === 'aceptado') {
        // Puede reabrirlo días después: «estamos procesando» no siempre es cierto.
        setResultMsg(`Ya aceptó esta invitación. Le escribimos ${destinoDelCorreo(data.email)} cuando su evaluación termine.`)
      } else if (data.estado === 'estudio_completado') {
        setResultMsg('Ya había aceptado esta invitación y su evaluación terminó.')
      }
      setTextoCambio(false)
      setPhase(fase)
    } catch (err) {
      // Ya salió del estudio: una pantalla final, no un error.
      if (esInvitacionRetirada(err)) {
        setPhase('retirado')
        return
      }
      // Enlace que ya no existe (reenviada, cancelada, cerrada), vencida o el estudio siguió sin ella: final, no error.
      if (irAPantallaFinal(err)) return
      // El invitado no tiene cuenta ni a quien preguntarle: un 'Too many
      // requests' del limitador por IP (CGNAT de las operadoras) o un 5xx en
      // crudo lo dejaban sin saber si fue culpa suya ni que hacer.
      setErrorMsg(mensajeParaProspecto(err, 'No se pudo cargar la invitación.'))
      setReintentable(esErrorTransitorio(err))
      setPhase('error')
    }
  }, [token, irAPantallaFinal])

  useEffect(() => { fetchView() }, [fetchView])

  /**
   * Una acción dice que la invitación ya no se puede responder. El 404 va directo a su pantalla; vencida, sin efecto
   * o ya respondida por otro lado se vuelve a leer: la lectura decide qué mostrar (si el estudio ya siguió sin ella,
   * no se pide un reenvío que no se puede hacer). true si el error era uno de esos.
   */
  const cerrarTrasAccion = (err: unknown, accion: 'aceptar' | 'otra'): boolean => {
    if (esEnlaceReemplazado(err)) {
      setPhase('enlace_inactivo')
      return true
    }
    if (tituloInvitacionCerrada(err) === null && !esInvitacionYaProcesada(err)) return false
    // Ya respondió por otro lado: la lectura muestra en qué quedó («Ya aceptó…», «Invitación declinada»). Si al leer
    // sigue pendiente (la otra respuesta se deshizo), vuelve al formulario con este aviso.
    if (esInvitacionYaProcesada(err)) {
      setErrorMsg('No pudimos registrar su respuesta. Intente de nuevo.')
      // Si lo que hay es una aceptación en curso, la pantalla dice «registrando su aceptación»: quien pulsó otra
      // cosa necesita saber que lo suyo no quedó.
      setRespuestaNoRegistrada(accion === 'otra')
    }
    void fetchView()
    return true
  }

  const pideDocumento = !!view?.contacto_resultado?.documento_requerido

  const handleAceptar = async () => {
    if (!token) return
    // No va en `disabled`: con el botón apagado no sabría qué le falta.
    if ((pideDocumento || view?.documento) && !documentoConfirmado) {
      setErrorMsg(
        pideDocumento
          ? 'Antes de autorizar, escriba arriba su número de documento y pulse «Comprobar».'
          : 'Antes de autorizar, confirme arriba que el documento es el suyo («Sí, es mi documento»).',
      )
      setFaltaConfirmarDocumento(true)
      return
    }
    setFaltaConfirmarDocumento(false)
    if (direccion.trim().length < 5 || municipio.trim().length < 2) {
      setFaltaMunicipio(municipio.trim().length < 2)
      setErrorMsg('Escriba su dirección de residencia y elija su municipio de la lista.')
      return
    }
    const pideCorreo = !!view?.contacto_resultado?.requerido
    if (pideCorreo && !correoResultadoValido(correoResultado)) {
      setErrorCorreo(true)
      setErrorMsg('Revise el correo donde quiere recibir el resultado de su evaluación.')
      return
    }
    if (!acceptTerms || !acceptData) {
      setErrorMsg('Debe aceptar los términos y la política de tratamiento de datos.')
      return
    }
    setErrorMsg(null)
    setPhase('aceptando')
    const canal = tokenParam ? canalDeEstaPagina(tokenParam) : null
    try {
      const v3 = !!view?.cotejo
      const r = await coarrendatarioService.aceptar(
        token,
        { direccion: direccion.trim(), municipio: municipio.trim(), habitara_inmueble: habitara },
        {
          ...correoParaEnviar(view?.contacto_resultado?.requerido, correoResultado),
          ...documentoParaEnviar(pideDocumento, numeroDocumento),
        },
        {
          // Adenda 6 §2: la API comprueba que el texto aceptado sea el vigente.
          version_terminos: view?.version_terminos,
          // Adenda 6.1 §2: por cuál canal llegó (la marca del enlace). El correo o celular lo pone la API.
          ...(canal ? { canal_enlace: canal } : {}),
          ...(v3
            ? {
                acepta_cotejo_biometrico: aceptaCotejo,
                consentimientos_opcionales: { analitica: consentAnalitica, comercial: consentComercial },
              }
            : {}),
        },
      )
      setResultMsg(r.mensaje)
      // Adenda 6.1 §3: la 4A queda registrada; el cotejo no es aquí, es al firmar el contrato.
      setView((v) => (v?.cotejo ? { ...v, cotejo: { autorizado: aceptaCotejo } } : v))
      setPhase('aceptado')
    } catch (err) {
      // Dejó de poder responderse con la página abierta: la misma pantalla final que al abrirla, sin formulario.
      if (cerrarTrasAccion(err, 'aceptar')) return
      setTextoCambio((err as { code?: string } | null)?.code === 'TEXTO_AUTORIZACION_CAMBIO')
      setErrorMsg(mensajeParaProspecto(err, 'No se pudo registrar su aceptación.'))
      setPhase('lista')
    }
  }

  const handleRechazar = async () => {
    if (!token) return
    setConfirmandoRechazo(false)
    setPhase('rechazando')
    try {
      await coarrendatarioService.rechazar(token)
      setPhase('rechazado')
    } catch (err) {
      if (cerrarTrasAccion(err, 'otra')) return
      setErrorMsg(mensajeParaProspecto(err, 'No pudimos registrar su respuesta. Intente de nuevo.'))
      setPhase('lista')
    }
  }

  // «Mi documento está mal»: no cierra la invitación, avisa para que la corrijan y reenvíen.
  const handleDocumentoIncorrecto = async () => {
    if (!token) return
    setConfirmandoDocumento(false)
    setDocErrorMsg(null)
    setPhase('reportando')
    try {
      await coarrendatarioService.reportarDocumentoIncorrecto(token)
      setPhase('reportado')
    } catch (err) {
      if (cerrarTrasAccion(err, 'otra')) return
      setDocErrorMsg(mensajeParaProspecto(err, 'No pudimos enviar su aviso. Intente de nuevo.'))
      setPhase('lista')
    }
  }

  // Adenda 3 V2 §9: «No soy esa persona». Cierra esta invitación sin consultar a nadie.
  const handleNoSoyYo = async () => {
    if (!token) return
    setConfirmandoNoSoyYo(false)
    setDocErrorMsg(null)
    setPhase('reportando')
    try {
      await coarrendatarioService.reportarNoSoyEsaPersona(token)
      setPhase('no_soy_yo')
    } catch (err) {
      if (cerrarTrasAccion(err, 'otra')) return
      setDocErrorMsg(mensajeParaProspecto(err, 'No pudimos registrar su respuesta. Intente de nuevo.'))
      setPhase('lista')
    }
  }

  // ── Renders ──────────────────────────────────────────────────────

  if (phase === 'cargando') {
    return (
      <EsqueletoFlujo bloques={1} campos={1} etiqueta="Cargando la solicitud…" />
    )
  }

  if (phase === 'error') {
    return (
      <div className="bg-white rounded-2xl shadow-sm border border-red-100 p-5 sm:p-8">
        <h1 className="text-xl font-bold text-red-700 mb-2">No pudimos abrir su invitación</h1>
        <p className="text-sm text-gray-600">{errorMsg}</p>
        {reintentable && (
          <button
            type="button"
            onClick={fetchView}
            className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-lg bg-primary-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-primary-800"
          >
            <IconRefresh size={16} /> Reintentar
          </button>
        )}
        <ContactoCofianza />
      </div>
    )
  }

  if (phase === 'retirado') {
    return (
      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-5 sm:p-8 text-center">
        <h1 ref={tituloFinalRef} tabIndex={-1} className="text-xl font-bold text-gray-900 mb-2 focus:outline-none">
          Invitación cerrada
        </h1>
        <p className="text-sm text-gray-600 mb-4">{TEXTO_YA_NO_HACE_PARTE}</p>
        <p className="text-xs text-gray-500">Puede cerrar esta página.</p>
        <ContactoCofianza />
      </div>
    )
  }

  if (phase === 'enlace_inactivo') {
    return (
      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-5 sm:p-8 text-center">
        <h1 ref={tituloFinalRef} tabIndex={-1} className="text-xl font-bold text-gray-900 mb-2 focus:outline-none">
          {ENLACE_INACTIVO}
        </h1>
        <p className="text-sm text-gray-600 mb-4">{QUE_HACER_ENLACE_INACTIVO}</p>
        <p className="text-xs text-gray-500">Puede cerrar esta página.</p>
        <ContactoCofianza />
      </div>
    )
  }

  if (phase === 'cerrada' && cierre) {
    return (
      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-5 sm:p-8 text-center">
        <h1 ref={tituloFinalRef} tabIndex={-1} className="text-xl font-bold text-gray-900 mb-2 focus:outline-none">
          {cierre.titulo}
        </h1>
        <p className="text-sm text-gray-600 mb-4">{cierre.texto}</p>
        <p className="text-xs text-gray-500">Puede cerrar esta página.</p>
        <ContactoCofianza />
      </div>
    )
  }

  if (phase === 'rechazado') {
    return (
      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-5 sm:p-8 text-center">
        <h1 ref={tituloFinalRef} tabIndex={-1} className="text-xl font-bold text-gray-900 mb-2 focus:outline-none">
          Invitación declinada
        </h1>
        <p className="text-sm text-gray-600 mb-4">
          Le avisamos a {view?.expediente.titular_nombre || 'quien lo invitó'} que no continuará como coarrendatario.
        </p>
        <p className="text-xs text-gray-500">Puede cerrar esta página.</p>
        <ContactoCofianza />
      </div>
    )
  }

  if (phase === 'no_soy_yo') {
    return (
      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-5 sm:p-8 text-center">
        <h1 ref={tituloFinalRef} tabIndex={-1} className="text-xl font-bold text-gray-900 mb-2 focus:outline-none">
          Gracias por avisarnos
        </h1>
        <p className="text-sm text-gray-600 mb-4">
          Cerramos esta invitación. No consultamos ninguna central de riesgo con estos datos y le avisamos a quien tramita
          el arriendo para que invite a la persona correcta.
        </p>
        <p className="text-xs text-gray-500">Puede cerrar esta página.</p>
        <ContactoCofianza />
      </div>
    )
  }

  if (phase === 'reportado') {
    return (
      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-5 sm:p-8 text-center">
        <h1 ref={tituloFinalRef} tabIndex={-1} className="text-xl font-bold text-gray-900 mb-2 focus:outline-none">
          Gracias por avisarnos
        </h1>
        <p className="text-sm text-gray-600 mb-4">
          Le pedimos a quien tramita el arriendo que corrija su número de documento. Cuando lo corrija, le llegará una
          invitación nueva y este enlace dejará de funcionar.
        </p>
        <p className="text-xs text-gray-500">Puede cerrar esta página.</p>
        {/* Se equivocó: la invitación sigue abierta y puede aceptar con este enlace. */}
        <button
          type="button"
          onClick={() => { setYaReportado(true); setPhase('lista') }}
          className="mt-4 inline-flex min-h-11 items-center text-sm font-medium text-primary-700 underline underline-offset-2 hover:text-primary-800"
        >
          Me equivoqué: el documento sí es el mío
        </button>
        <ContactoCofianza />
      </div>
    )
  }

  if (phase === 'en_curso') {
    return (
      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-5 sm:p-8 text-center">
        <div className="w-14 h-14 mx-auto mb-4 rounded-full bg-gray-100 flex items-center justify-center">
          <IconClock size={28} className="text-gray-600" />
        </div>
        {respuestaNoRegistrada && (
          <p role="status" className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
            {AVISO_RESPUESTA_NO_REGISTRADA}
          </p>
        )}
        <h1 ref={tituloFinalRef} tabIndex={-1} className="text-xl font-bold text-gray-900 mb-2 focus:outline-none">
          {TITULO_ACEPTACION_EN_CURSO}
        </h1>
        <p className="text-sm text-gray-600">{TEXTO_ACEPTACION_EN_CURSO}</p>
        <button
          type="button"
          onClick={fetchView}
          className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-lg border border-gray-300 px-5 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50"
        >
          <IconRefresh size={16} /> Consultar de nuevo
        </button>
        <ContactoCofianza />
      </div>
    )
  }

  if (phase === 'aceptado') {
    return (
      <div className="bg-white rounded-2xl shadow-sm border border-primary-200 p-5 sm:p-8 text-center">
        <div className="w-14 h-14 mx-auto mb-4 rounded-full bg-primary-100 flex items-center justify-center">
          <IconCheck size={28} className="text-primary-700" />
        </div>
        <h1 ref={tituloFinalRef} tabIndex={-1} className="text-xl font-bold text-gray-900 mb-2 focus:outline-none">
          ¡Listo, {view?.nombre}!
        </h1>
        <p className="text-sm text-gray-700">
          {resultMsg || 'Aceptación registrada. Estamos procesando su evaluación.'}
        </p>
        <p className="text-sm text-gray-700 mt-2">
          {/* Adenda 6.1 §3: con la V3.1 el cotejo es al firmar y quien tramita indica cómo (digital o en notaría). */}
          {view?.cotejo ? (
            <>
              Si el arriendo se aprueba, quien tramita el arriendo le indicará cómo firmar el contrato junto con{' '}
              {view?.expediente.titular_nombre || 'quien lo invitó'}. No tiene que hacer nada más por ahora.
            </>
          ) : (
            <>
              Si el arriendo se aprueba, le enviaremos el contrato para firmarlo junto con{' '}
              {view?.expediente.titular_nombre || 'quien lo invitó'}. No tiene que hacer nada más por ahora.
            </>
          )}
        </p>
        {/* Adenda 6 §2 / 6.1: la casilla 4A y cuándo se hace el cotejo (al firmar el contrato). */}
        {view?.cotejo && <p className="text-sm text-gray-700 mt-2">{textoCotejoTrasAceptar(view.cotejo.autorizado)}</p>}
        {/* Al reabrir con 'aceptado' el mensaje de arriba ya nombra el correo. */}
        {view?.estado !== 'aceptado' && (
          <p className="text-xs text-gray-500 mt-4 break-words">
            {view?.estado === 'estudio_completado'
              ? `Le enviamos el resultado ${destinoDelCorreo(view.email)}.`
              : `Le enviaremos el resultado de su evaluación ${destinoDelCorreo(pideDocumento ? correoResultado : view?.email)} cuando esté listo.`}
          </p>
        )}
        <ContactoCofianza />
      </div>
    )
  }

  // phase === 'lista' o 'aceptando' o 'rechazando'
  const titular = view?.expediente.titular_nombre || 'El solicitante'
  const inmueble = `${view?.expediente.inmueble_direccion}${view?.expediente.inmueble_ciudad ? `, ${view.expediente.inmueble_ciudad}` : ''}`
  const procesando = phase === 'aceptando' || phase === 'rechazando' || phase === 'reportando'
  // «3 de noviembre», en hora de Bogotá: hasta cuándo sirve el enlace.
  const respondeHasta = view?.expira_en
    ? new Date(view.expira_en).toLocaleDateString('es-CO', { day: 'numeric', month: 'long', timeZone: 'America/Bogota' })
    : null

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
        <div className="bg-gradient-to-br from-primary-700 to-primary-900 text-white p-5 sm:p-6">
          <h1 className="text-xl font-bold mb-1">{titular} lo invita a ser su coarrendatario</h1>
          <p className="text-primary-100 text-sm break-words">
            {inmueble}
          </p>
        </div>

        <div className="p-4 sm:p-6 space-y-5">
          <div>
            <h2 className="text-base font-semibold text-gray-900 mb-1">Hola, {view?.nombre} {view?.apellido}</h2>
            <p className="text-sm text-gray-700 leading-relaxed">
              {titular} lo invita a ser su coarrendatario: a tomar el arriendo juntos, con el respaldo de Cofianza.
            </p>
          </div>

          {/* P4: que no autorice una consulta con un documento ajeno.
              Arriba y como pregunta: el invitado confirma su documento antes de
              leer lo demás. Confirmar es el camino principal; reportar que está
              mal es un enlace secundario con diálogo (dos de dos lo pulsaban por
              error cuando era un botón de ancho completo junto a las casillas, con
              el número a medias y sin confirmación). */}
          {view?.documento && (() => {
            const doc = documentoLegible(view.documento)
            return (
              <section
                ref={documentoRef}
                tabIndex={-1}
                aria-labelledby="coa-documento"
                className="rounded-lg border border-gray-200 bg-gray-50 p-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
              >
                <h3 id="coa-documento" className="text-sm font-semibold text-gray-900">¿Este es su documento?</h3>
                <p className="mt-2 text-sm text-gray-700">{doc.tipo}</p>
                {doc.ultimos ? (
                  <p className="text-lg font-semibold text-gray-900 tabular-nums">
                    Número terminado en <span className="tracking-wider">{doc.ultimos}</span>
                  </p>
                ) : (
                  <p className="text-lg font-semibold text-gray-900">{view.documento}</p>
                )}
                <p className="mt-1 text-xs text-gray-700">
                  A nombre de <span className="font-medium">{view.nombre} {view.apellido}</span>. Por seguridad solo mostramos
                  los últimos dígitos.
                </p>

                {yaReportado && (
                  <p className="mt-3 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                    Ya avisamos que el número estaba mal. Si es el suyo, autorice ahora: el aviso quedará resuelto. Si le
                    reenvían la invitación, use el enlace nuevo.
                  </p>
                )}

                {documentoConfirmado ? (
                  <p role="status" className="mt-3 flex items-center gap-2 text-sm font-medium text-primary-800">
                    <IconCheckCircle size={18} className="shrink-0 text-primary-700" />
                    {pideDocumento ? 'Su número de documento coincide con el de la invitación.' : 'Confirmó que es su documento.'}
                  </p>
                ) : pideDocumento ? (
                  <CampoComprobarDocumento
                    token={token}
                    inputRef={documentoInputRef}
                    disabled={procesando}
                    onNoDisponible={fetchView}
                    onComprobado={(correo, numero) => {
                      setNumeroDocumento(numero)
                      setCorreoResultado((actual) => actual || correo)
                      setDocumentoConfirmado(true)
                      if (faltaConfirmarDocumento) { setErrorMsg(null); setFaltaConfirmarDocumento(false) }
                    }}
                  />
                ) : (
                  <button
                    ref={confirmarDocumentoRef}
                    type="button"
                    onClick={() => {
                      setDocumentoConfirmado(true)
                      if (faltaConfirmarDocumento) { setErrorMsg(null); setFaltaConfirmarDocumento(false) }
                    }}
                    disabled={procesando}
                    className="mt-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-primary-600 bg-white px-5 py-2.5 text-sm font-semibold text-primary-700 hover:bg-primary-50 disabled:opacity-50 sm:w-auto"
                  >
                    <IconCheck size={16} /> Sí, es mi documento
                  </button>
                )}

                <div className="mt-3 flex flex-col items-start gap-1 text-xs text-gray-600 sm:flex-row sm:flex-wrap sm:gap-x-4">
                  <button
                    type="button"
                    onClick={() => setConfirmandoDocumento(true)}
                    disabled={procesando}
                    className="min-h-11 text-left underline underline-offset-2 hover:text-gray-900 disabled:opacity-50 sm:min-h-0"
                  >
                    {phase === 'reportando' ? 'Enviando…' : 'Esos dígitos no son los de mi documento'}
                  </button>
                  {view.permite_no_soy_yo && (
                    <button
                      type="button"
                      onClick={() => setConfirmandoNoSoyYo(true)}
                      disabled={procesando}
                      className="min-h-11 text-left underline underline-offset-2 hover:text-gray-900 disabled:opacity-50 sm:min-h-0"
                    >
                      No soy {view.nombre}
                    </button>
                  )}
                </div>
                {docErrorMsg && (
                  <div role="alert" className="mt-3 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                    {docErrorMsg}
                  </div>
                )}
              </section>
            )
          })()}

          <div className="bg-primary-50 border border-primary-200 rounded-lg p-4 text-sm text-primary-900 leading-relaxed">
            <p className="font-semibold mb-1">Qué significa aceptar</p>
            <ul className="list-disc pl-5 space-y-1">
              <li>Consultamos su historial en las centrales de riesgo para evaluarlo junto con {titular}. Para usted no tiene costo.</li>
              <li>
                Si el arriendo se aprueba, usted firma el contrato con {titular} y los dos responden solidariamente por
                todas las obligaciones del contrato.
              </li>
              <li>No es fiador ni necesita tener finca raíz.</li>
              <li>Su información se trata conforme a la <Link href="/privacidad" target="_blank" rel="noopener noreferrer" className="underline">política de tratamiento de datos</Link>.</li>
              <li>No tiene que crear cuenta.</li>
              {respondeHasta && <li>Puede responder hasta el {respondeHasta}.</li>}
            </ul>
          </div>

          {/*
            Autorizacion de tratamiento de datos, INTEGRA y visible.
            Flujo del modulo de estudios §8.4: el texto debe estar visible en
            la pantalla, no oculto tras un enlace, y la casilla no puede venir
            marcada por defecto. El invitado es otro titular de datos: su
            consulta al buro exige SU propia autorizacion, y esta pantalla es
            donde se presenta. El backend congela este mismo texto y su version
            en autorizaciones_habeas_data al aceptar.
          */}
          {view?.texto_legal && (
            <div className="overflow-hidden rounded-lg border border-gray-200 bg-white">
              <div className="border-b border-gray-100 px-4 py-3">
                <h3 className="text-sm font-semibold text-gray-900">Autorización de tratamiento de datos</h3>
                <p className="mt-0.5 text-[11px] text-gray-500">
                  Este es el texto íntegro que está aceptando. Versión {versionVisible(view.version_terminos)}.
                  {view.cotejo && ' Las casillas de este texto se marcan más abajo.'}
                </p>
              </div>
              <div className="whitespace-pre-wrap break-words bg-gray-50 px-4 py-3 text-xs leading-relaxed text-gray-600">
                {view.texto_legal}
              </div>
            </div>
          )}

          {/* Datos de notificación: el contrato los imprime en la cláusula de
              notificaciones y producen efectos legales. */}
          <div className="space-y-3">
            <p className="text-sm font-semibold text-gray-900">Sus datos de contacto para el contrato</p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label htmlFor="coa-direccion" className="mb-1 block text-xs font-medium text-gray-700">
                  Dirección de residencia
                </label>
                <input
                  id="coa-direccion"
                  type="text"
                  autoComplete="street-address"
                  value={direccion}
                  maxLength={300}
                  onChange={(e) => setDireccion(e.target.value)}
                  disabled={procesando}
                  placeholder="Calle 10 # 20-30, apartamento 501"
                  className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-base focus:outline-none focus:ring-2 focus:ring-primary-500"
                />
              </div>
              <div>
                <label htmlFor="coa-municipio" className="mb-1 block text-xs font-medium text-gray-700">
                  Municipio
                </label>
                {/* Del listado oficial de municipios: «Municipio, Departamento» (reporte Oficina Virtual 25-nov, punto 4). */}
                <MunicipioCombobox
                  id="coa-municipio"
                  label={null}
                  ayuda={null}
                  placeholder="Escriba su municipio"
                  value={municipio ? { codigo: '', nombre: municipio } : null}
                  onChange={(v) => {
                    setMunicipio(v?.nombre ?? '')
                    if (v) setFaltaMunicipio(false)
                  }}
                  error={faltaMunicipio ? 'Elija su municipio de la lista.' : undefined}
                  disabled={procesando}
                />
              </div>
            </div>
            <p className="text-xs text-gray-500">
              {view?.contacto_resultado?.requerido
                ? 'A esta dirección, al correo de esta invitación y a su celular llegarán las notificaciones del contrato.'
                : 'A esta dirección, a su correo y a su celular llegarán las notificaciones del contrato.'}
            </p>
          </div>

          {/* Adenda 6 §8: informativo; la evaluación no lo usa. */}
          <PreguntaHabitara
            valor={habitara}
            onCambio={setHabitara}
            disabled={procesando}
            className="rounded-xl border border-gray-200 bg-white p-3.5"
          />

          {view?.contacto_resultado?.requerido && (!pideDocumento || documentoConfirmado) && (
            <CampoCorreoResultado
              valor={correoResultado}
              onCambio={(v) => {
                setCorreoResultado(v)
                if (errorCorreo && correoResultadoValido(v)) setErrorCorreo(false)
              }}
              mostrarError={errorCorreo}
              disabled={procesando}
            />
          )}

          <div className="space-y-3">
            <label className="flex items-start gap-3 rounded-lg py-1.5 text-sm text-gray-700 cursor-pointer">
              <input
                type="checkbox"
                checked={acceptTerms}
                onChange={(e) => setAcceptTerms(e.target.checked)}
                disabled={procesando}
                className="mt-0.5 h-5 w-5 shrink-0 rounded border-gray-300 text-primary-600 focus:ring-primary-500"
              />
              <span>
                Acepto los <Link href="/terminos" target="_blank" rel="noopener noreferrer" className="text-primary-600 underline">términos y condiciones</Link> de Cofianza.
              </span>
            </label>

            <label className="flex items-start gap-3 rounded-lg py-1.5 text-sm text-gray-700 cursor-pointer">
              <input
                type="checkbox"
                checked={acceptData}
                onChange={(e) => setAcceptData(e.target.checked)}
                disabled={procesando}
                className="mt-0.5 h-5 w-5 shrink-0 rounded border-gray-300 text-primary-600 focus:ring-primary-500"
              />
              <span>
                <strong>He leído, comprendido y acepto</strong> la autorización de tratamiento de datos que aparece arriba, y autorizo la consulta y el reporte en centrales de información (Ley 1266/2008 y Ley 1581/2012).
              </span>
            </label>
          </div>

          {/* Adenda 6 §2 / 6.1 (texto V3.1): la casilla 4A y las dos finalidades opcionales del 5.2. Todas desmarcadas.
              La 4A queda registrada al aceptar; el cotejo se hace al firmar el contrato (6.1 §3). */}
          {view?.cotejo && (
            <fieldset className="space-y-3 rounded-xl border border-gray-200 bg-gray-50 p-3.5">
              <legend className="px-1 text-xs font-semibold uppercase tracking-wide text-gray-600">Opcionales</legend>
              <label className="flex items-start gap-3 text-sm text-gray-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={aceptaCotejo}
                  onChange={(e) => setAceptaCotejo(e.target.checked)}
                  disabled={procesando}
                  className="mt-0.5 h-5 w-5 shrink-0 rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                />
                <span>
                  <strong>Opcional (numeral 4A):</strong> autorizo el tratamiento de mis datos biométricos para el cotejo de
                  identidad descrito en ese numeral.
                  <span className="mt-1 block text-xs text-gray-600">{AYUDA_CASILLA_4A}</span>
                </span>
              </label>
              <label className="flex items-start gap-3 text-sm text-gray-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={consentAnalitica}
                  onChange={(e) => setConsentAnalitica(e.target.checked)}
                  disabled={procesando}
                  className="mt-0.5 h-5 w-5 shrink-0 rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                />
                <span>{CASILLAS_5_2_V3.analitica} <span className="text-gray-600">(Opcional, numeral 5.2)</span></span>
              </label>
              <label className="flex items-start gap-3 text-sm text-gray-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={consentComercial}
                  onChange={(e) => setConsentComercial(e.target.checked)}
                  disabled={procesando}
                  className="mt-0.5 h-5 w-5 shrink-0 rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                />
                <span>{CASILLAS_5_2_V3.comercial} <span className="text-gray-600">(Opcional, numeral 5.2)</span></span>
              </label>
            </fieldset>
          )}

          {/* El error va pegado al boton: antes quedaba varias pantallas arriba,
              detras del texto legal, y el usuario volvia a tocar sin verlo. */}
          {errorMsg && (
            <div ref={errorRef} className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-md p-3" role="alert">
              {errorMsg}
              {textoCambio && (
                <button
                  type="button"
                  onClick={fetchView}
                  className="mt-2 block min-h-11 font-semibold text-red-800 underline underline-offset-2 hover:text-red-900"
                >
                  Cargar el texto vigente
                </button>
              )}
              {faltaConfirmarDocumento && (
                <button
                  type="button"
                  onClick={() => {
                    const destino = documentoInputRef.current ?? confirmarDocumentoRef.current ?? documentoRef.current
                    documentoRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
                    destino?.focus({ preventScroll: true })
                  }}
                  className="mt-2 block min-h-11 font-semibold text-red-800 underline underline-offset-2 hover:text-red-900"
                >
                  {pideDocumento ? 'Ir a escribir mi documento' : 'Ir a confirmar mi documento'}
                </button>
              )}
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <button
              type="button"
              onClick={handleAceptar}
              disabled={procesando || !acceptTerms || !acceptData}
              className="flex-1 min-h-11 px-5 py-3 text-sm font-semibold text-white bg-primary-700 rounded-lg hover:bg-primary-800 disabled:opacity-50 transition-colors shadow-sm"
            >
              {phase === 'aceptando' ? 'Procesando…' : 'Aceptar y autorizar la evaluación'}
            </button>
            <button
              onClick={() => setConfirmandoRechazo(true)}
              disabled={procesando}
              className="min-h-11 px-5 py-3 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50 transition-colors"
            >
              {phase === 'rechazando' ? 'Procesando…' : 'Declinar'}
            </button>
          </div>
        </div>

        <ConfirmDialog
          isOpen={confirmandoNoSoyYo}
          onClose={() => setConfirmandoNoSoyYo(false)}
          onConfirm={handleNoSoyYo}
          title={`¿No es ${view?.nombre ?? 'esa persona'}?`}
          message="Cerraremos esta invitación sin consultar ninguna central de riesgo, y le avisaremos a quien tramita el arriendo para que invite a la persona correcta."
          confirmLabel="Sí, no soy esa persona"
          isLoading={phase === 'reportando'}
        />
        <ConfirmDialog
          isOpen={confirmandoDocumento}
          onClose={() => setConfirmandoDocumento(false)}
          onConfirm={handleDocumentoIncorrecto}
          title="¿Los dígitos no son los de su documento?"
          message={
            <>
              <p>
                Si los últimos dígitos del número que mostramos no son los de su documento, le avisaremos a quien tramita el
                arriendo para que lo corrija y le envíe una invitación nueva; cuando corrija el número, este enlace dejará de funcionar.
              </p>
              <p className="mt-2">Si los dígitos sí coinciden, no avise: pulse «Volver» y continúe con la autorización.</p>
            </>
          }
          confirmLabel="Sí, avisar que está mal"
          cancelLabel="Volver"
          isLoading={phase === 'reportando'}
        />
        <ConfirmDialog
          isOpen={confirmandoRechazo}
          onClose={() => setConfirmandoRechazo(false)}
          onConfirm={handleRechazar}
          title="¿Declinar la invitación?"
          message="Si declina, el estudio sigue sin usted y quien lo invitó tendrá que enviarle una invitación nueva. No puede deshacerlo desde aquí."
          confirmLabel="Sí, declinar"
          cancelLabel="Volver"
          variant="danger"
          isLoading={phase === 'rechazando'}
        />
      </div>
  )
}
