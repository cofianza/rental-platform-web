/**
 * AutorizacionSection — Estado de autorizacion habeas data en el expediente
 * 4 estados visuales: sin autorizacion, pendiente, autorizado, revocado/expirado
 */

'use client'

import { AYUDA } from '@/lib/ayudaEstudio'
import { InfoTip } from '@/components/ui/InfoTip'
import { useState, useEffect, useCallback } from 'react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/Badge'
import { IconShield, IconMail, IconCheck, IconClock, IconLoader, IconAlertTriangle, IconUserX, IconUsers, IconBuilding2, IconPencil, IconRefresh } from '@/components/icons'
import { PhoneInput } from '@/components/ui/PhoneInput'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { ContactoCofianzaInline } from '@/components/expedientes/ContactoCofianzaInline'
import { autorizacionService } from '@/services/autorizacionService'
import { ApiClientError } from '@/lib/api'
import { pagoEstudioService } from '@/services/pagoEstudioService'
import type { IAutorizacion, IRevocarInput } from '@/types/autorizacion'
import { usePermissions } from '@/hooks/usePermissions'
import { useRevocarAutorizacion } from '@/hooks/useRevocarAutorizacion'
import { CorregirDocumentoModal } from '@/components/expedientes/CorregirDocumentoModal'
import { OtraPersonaModal } from '@/components/expedientes/OtraPersonaModal'
import { TrazaAutorizacion } from '@/components/expedientes/TrazaAutorizacion'
import { EVENTO_BLOQUEOS } from '@/components/expedientes/BloqueosPendientesBanner'
import { useRefrescoExpediente } from '@/components/expedientes/ExpedienteRefresco'
import { fechaCompleta } from '@/lib/constants'
import { Skeleton, SkeletonText } from '@/components/ui/Skeleton'
import { SugerenciaCorreo } from '@/components/ui/SugerenciaCorreo'
import { VerBiometria } from '@/components/expedientes/VerBiometria'
import { esTextoV3 } from '@/lib/autorizacionV3'
import { celularVacio, problemaCelularCorregido } from '@/lib/telefono'
import { documentoAlCambiarTipo, documentoAlEscribir, tecladoDocumento } from '@/lib/documentoIdentidad'
import { useTextoA7 } from '@/components/expedientes/VocabularioA7'

interface AutorizacionSectionProps {
  expedienteId: string
  /** Contacto registrado del solicitante — se muestra como destino del enlace
   *  y es corregible antes de (re)enviar. Opcionales para tolerar contextos
   *  donde el padre aún no los tiene. */
  solicitanteEmail?: string | null
  solicitanteTelefono?: string | null
  /** Documento de la ficha. Vacío = auto-registro liviano (H43): se pide aquí
   *  porque la API no emite la autorización sin él. */
  solicitanteDocumento?: string | null
  /** Tipo del documento de la ficha (se muestra en «Corregir datos»). */
  solicitanteTipoDocumento?: string | null
  /** Nombre de la ficha, editable en «Corregir datos» (reunión con Gerencia 23-oct). */
  solicitanteNombre?: string | null
  solicitanteApellido?: string | null
  /** Refresca el expediente padre cuando el contacto del solicitante cambió. */
  onContactoActualizado?: () => void
  /** La autorización cambió (se envió, o la persona firmó mientras se esperaba): la página recarga «Qué sigue». */
  onEstadoCambio?: () => void
  /** Gerencia o miembro solo lectura: ve el estado pero no envía ni corrige. */
  soloLectura?: boolean
  /** Estudio cerrado o rechazado: sin acciones. */
  expedienteEstado?: string
}

function formatDate(dateStr: string | null | undefined): string {
  if (!dateStr) return '—'
  return new Date(dateStr).toLocaleDateString('es-CO', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

// Ley 1581 art. 8, Decreto 1377 art. 9 y 20: solo el titular revoca, ante Cofianza.
const CANALES_REVOCACION: { value: IRevocarInput['canal']; label: string }[] = [
  { value: 'correo', label: 'Correo electrónico' },
  { value: 'whatsapp', label: 'WhatsApp' },
  { value: 'llamada', label: 'Llamada telefónica' },
  { value: 'escrito', label: 'Escrito' },
]

const hoyBogota = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Bogota' })

const METODO_LABELS: Record<string, string> = {
  canvas: 'Firma manuscrita digital',
  otp: 'Verificación por código OTP',
  // Adenda 1 §7: aceptación por casilla, sin OTP (Decreto 1377/2013 art. 7).
  casilla: 'Aceptación por casilla',
}

// Adenda 6.1 §2: por cuál canal llegó el enlace con que la persona aceptó.
const CANAL_ENLACE_LABELS: Record<string, string> = {
  whatsapp: 'WhatsApp',
  correo: 'Correo',
}

export function AutorizacionSection({
  expedienteId,
  solicitanteEmail,
  solicitanteTelefono,
  solicitanteNombre,
  solicitanteApellido,
  solicitanteDocumento,
  solicitanteTipoDocumento,
  onContactoActualizado,
  onEstadoCambio,
  soloLectura: soloLecturaProp = false,
  expedienteEstado,
}: AutorizacionSectionProps) {
  // Con el estudio cerrado o rechazado no se reenvía ni se corrige (la API lo rechaza).
  const vocab = useTextoA7()
  const soloLectura = soloLecturaProp || expedienteEstado === 'cerrado' || expedienteEstado === 'rechazado'
  // Refresco en sitio cuando el detalle del estudio recarga.
  const version = useRefrescoExpediente()
  const [autorizacion, setAutorizacion] = useState<IAutorizacion | null>(null)
  // Opción B (Adenda 2 §7): el pago es de la inmobiliaria y no se ha hecho. La
  // solicitud le sale al prospecto cuando se confirme ese pago, no antes.
  const [faltaPagoGestor, setFaltaPagoGestor] = useState(false)
  const [loading, setLoading] = useState(true)
  // No se pudo LEER el estado: no es «sin autorización». Pintarlo como vacío
  // ofrecía «Enviar», que la API cuenta como reenvío y vence el enlace vivo.
  const [errorCarga, setErrorCarga] = useState(false)
  const [sending, setSending] = useState(false)
  // Reenviar con el enlace vivo lo vence y gasta un reenvío: se confirma.
  const [confirmReenvio, setConfirmReenvio] = useState(false)
  const [errCorreo, setErrCorreo] = useState('')
  const [errTel, setErrTel] = useState('')
  const [errDoc, setErrDoc] = useState('')
  // Revocar = registrar la solicitud que el TITULAR le hizo a Cofianza. Solo
  // Cofianza (admin/operador); el gestor no revoca por él: cancela el estudio.
  const { hasRole } = usePermissions()
  const puedeRegistrarRevocacion = hasRole(['administrador', 'operador_analista'])
  // BLQ §4.5 y §8.2: Cofianza no tiene límite de reenvíos y es quien reenvía tras «no soy yo».
  const esCofianza = puedeRegistrarRevocacion
  const [showCorregir, setShowCorregir] = useState(false)
  const [showOtraPersona, setShowOtraPersona] = useState(false)
  // BLQ §7: la traza (con lo digitado por el prospecto) es solo de Cofianza.
  const veTraza = hasRole(['administrador', 'operador_analista', 'gerencia_consulta'])
  const [showRevocar, setShowRevocar] = useState(false)
  const [revocarMotivo, setRevocarMotivo] = useState('')
  const [revocarCanal, setRevocarCanal] = useState<IRevocarInput['canal'] | ''>('')
  const [revocarFecha, setRevocarFecha] = useState('')
  // Dos titulares con firma vigente (cambio de solicitante): a cuál corresponde la revocación.
  const [titularElegido, setTitularElegido] = useState('')
  // Detalle de la firma: evidencia legal y texto literal firmado (colapsables).
  const [showEvidencia, setShowEvidencia] = useState(false)
  const [showTexto, setShowTexto] = useState(false)
  // Corrección del contacto destino antes de (re)enviar el enlace. Antes la
  // card ni mostraba a dónde se enviaba — con el dato mal escrito, reenviar
  // era inútil y no había forma de arreglarlo.
  const [editContacto, setEditContacto] = useState(false)
  const [emailEdit, setEmailEdit] = useState('')
  const [telEdit, setTelEdit] = useState('')
  // undefined = el padre no lo pasó: no se asume que falte.
  const sinDocumento = solicitanteDocumento !== undefined && !solicitanteDocumento?.trim()
  const [tipoDocEdit, setTipoDocEdit] = useState('cc')
  const [numDocEdit, setNumDocEdit] = useState('')

  const fetchStatus = useCallback(async (): Promise<IAutorizacion | null | undefined> => {
    try {
      const data = await autorizacionService.getStatus(expedienteId)
      setAutorizacion(data)
      // Solo sin autorización enviada: es la única pantalla donde cambia el texto.
      const pago = data ? null : await pagoEstudioService.getEstado(expedienteId).catch(() => null)
      const paga = pago?.paga
      setFaltaPagoGestor(!!pago && paga === 'gestor' && (pago.estado === 'pendiente' || pago.estado === 'fallido'))
      setErrorCarga(false)
      return data
    } catch {
      // Con un estado ya cargado (polling) se sigue mostrando el último.
      setErrorCarga(true)
      return undefined
    } finally {
      setLoading(false)
    }
  }, [expedienteId])

  useEffect(() => {
    fetchStatus()
  }, [fetchStatus, version])

  // §6.3: con el orden invertido, la firma del arrendatario es lo que dispara
  // el cobro y la ejecución del estudio. Sin polling el gestor no se enteraba
  // de la firma hasta refrescar a mano. Mismo intervalo que PagoEstudioSection.
  // Con el enlace vencido ya no hay firma que esperar (el backend la marca
  // 'expirado' solo cuando alguien abre el link), y con la pestaña oculta no
  // se pregunta.
  // Adenda 6 §2 / 6.1: la autorización se firmó con el texto V3.1 (casilla 4A, dos finalidades opcionales).
  const esV3 = esTextoV3(autorizacion?.version_terminos)
  const tokenExpiracion = autorizacion?.token_expiracion
  useEffect(() => {
    if (autorizacion?.estado !== 'pendiente') return
    if (tokenExpiracion && new Date(tokenExpiracion).getTime() < Date.now()) return
    const id = setInterval(async () => {
      if (document.hidden) return
      const fresca = await fetchStatus()
      // Firmó (o venció): la página recarga «Qué sigue» y las demás tarjetas. undefined = no se pudo leer.
      if (fresca !== undefined && fresca?.estado !== 'pendiente') onEstadoCambio?.()
    }, 12000)
    return () => clearInterval(id)
  }, [autorizacion?.estado, tokenExpiracion, fetchStatus, onEstadoCambio])

  const handleEnviarEnlace = async () => {
    // Overrides de contacto (solo si el gestor está corrigiendo y difieren).
    let contacto: { email?: string; telefono?: string; tipo_documento?: string; numero_documento?: string } | undefined
    if (editContacto) {
      const emailNuevo = emailEdit.trim().toLowerCase()
      if (!emailNuevo || !/.+@.+\..+/.test(emailNuevo)) {
        setErrCorreo('Escriba un correo válido: ahí le llega el enlace.')
        document.getElementById('autorizacion-section-correo')?.focus()
        return
      }
      const problemaTel = problemaCelularCorregido(telEdit, solicitanteTelefono)
      if (problemaTel) {
        setErrTel(problemaTel)
        document.getElementById('autorizacion-section-tel')?.focus()
        return
      }
      contacto = {
        ...(emailNuevo !== (solicitanteEmail ?? '').toLowerCase() ? { email: emailNuevo } : {}),
        ...(!celularVacio(telEdit) && telEdit !== (solicitanteTelefono ?? '') ? { telefono: telEdit } : {}),
      }
      if (!contacto.email && !contacto.telefono) contacto = undefined
    }
    if (sinDocumento) {
      const numero = numDocEdit.trim()
      if (numero.length < 5) {
        setErrDoc('Escriba el número de documento del prospecto (mínimo 5 caracteres).')
        document.getElementById('autorizacion-section-num-doc')?.focus()
        return
      }
      contacto = { ...contacto, tipo_documento: tipoDocEdit, numero_documento: numero }
    }
    setSending(true)
    try {
      await autorizacionService.enviarEnlace(expedienteId, contacto)
      toast.success('Solicitud de autorización enviada al prospecto')
      // Trae el estado derivado y los reenvíos que quedan; el banner se atiende (BLQ §2.6).
      void fetchStatus()
      window.dispatchEvent(new Event(EVENTO_BLOQUEOS))
      if (contacto) {
        setEditContacto(false)
        onContactoActualizado?.()
      } else {
        onEstadoCambio?.()
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error al enviar enlace'
      toast.error(msg)
      // Otro reenvío pudo gastar el último mientras tanto: traer los reenvíos que quedan y el contacto ya guardado.
      if (err instanceof ApiClientError && err.code === 'MAX_REENVIOS_ENLACE') {
        void fetchStatus()
        if (contacto) onContactoActualizado?.()
      }
    } finally {
      setSending(false)
    }
  }

  // Bloque compartido "a dónde se envía" + corrección — visible en todos los
  // estados que ofrecen (re)enviar el enlace.
  const documentoFaltante = sinDocumento && !soloLectura && (
    <div className="mb-3 space-y-2">
      <p className="text-xs text-amber-700">
        El prospecto se registró sin documento. Escríbalo para enviarle la solicitud: se guarda en sus datos.
      </p>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-5">
        <div className="sm:col-span-2">
          <label htmlFor="autorizacion-section-tipo-doc" className="block text-[11px] font-medium text-gray-500 mb-1">Tipo de documento</label>
          <select id="autorizacion-section-tipo-doc"
            value={tipoDocEdit}
            onChange={(e) => {
              setTipoDocEdit(e.target.value)
              setNumDocEdit(documentoAlCambiarTipo(tipoDocEdit, e.target.value, numDocEdit))
            }}
            disabled={sending}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-primary-500 disabled:opacity-50"
          >
            <option value="cc">Cédula de Ciudadanía</option>
            <option value="ce">Cédula de Extranjería</option>
            <option value="ppt">PPT</option>
            <option value="pep">PEP</option>
            {/* Sin NIT: Adenda de precios §6.1, no se estudian arrendatarios con NIT. */}
          </select>
        </div>
        <div className="sm:col-span-3">
          <label htmlFor="autorizacion-section-num-doc" className="block text-[11px] font-medium text-gray-500 mb-1">Número de documento</label>
          <input id="autorizacion-section-num-doc"
            inputMode={tecladoDocumento(tipoDocEdit)}
            value={numDocEdit}
            onChange={(e) => { setNumDocEdit(documentoAlEscribir(tipoDocEdit, e.target.value)); setErrDoc('') }}
            disabled={sending}
            aria-invalid={!!errDoc}
            aria-describedby={errDoc ? 'autorizacion-section-num-doc-error' : undefined}
            className={`w-full px-3 py-2 border rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-primary-500 disabled:opacity-50 ${errDoc ? 'border-red-300' : 'border-gray-300'}`}
          />
          {errDoc && <p id="autorizacion-section-num-doc-error" className="mt-1 text-xs text-red-600">{errDoc}</p>}
        </div>
      </div>
    </div>
  )

  const contactoDestino = (
    <div className="rounded-lg border border-gray-200 bg-gray-50 p-3 text-sm">
      {documentoFaltante}
      {!editContacto ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-gray-600">
            Se enviará a{' '}
            <span className="font-medium text-gray-800">{solicitanteEmail || 'correo no registrado'}</span>
            {solicitanteTelefono && (
              <>
                {' '}y WhatsApp <span className="font-medium text-gray-800">{solicitanteTelefono}</span>
              </>
            )}
          </p>
          {!soloLectura && (
            <button
              type="button"
              onClick={() => {
                setEmailEdit(solicitanteEmail ?? '')
                setTelEdit(solicitanteTelefono ?? '')
                setEditContacto(true)
              }}
              className="text-xs font-semibold text-primary-700 hover:text-primary-800"
            >
              Corregir contacto
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-2">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <label htmlFor="autorizacion-section-correo" className="block text-[11px] font-medium text-gray-500 mb-1">Correo</label>
              <input id="autorizacion-section-correo"
                type="email"
                value={emailEdit}
                onChange={(e) => { setEmailEdit(e.target.value); setErrCorreo('') }}
                disabled={sending}
                placeholder="correo@ejemplo.com"
                aria-invalid={!!errCorreo}
                aria-describedby={errCorreo ? 'autorizacion-section-correo-error' : undefined}
                className={`w-full px-3 py-2 border rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-primary-500 disabled:opacity-50 ${errCorreo ? 'border-red-300' : 'border-gray-300'}`}
              />
              {errCorreo && <p id="autorizacion-section-correo-error" className="mt-1 text-xs text-red-600">{errCorreo}</p>}
              <SugerenciaCorreo correo={emailEdit} onUsar={(v) => { setEmailEdit(v); setErrCorreo('') }} disabled={sending} />
            </div>
            <div>
              <PhoneInput
                id="autorizacion-section-tel"
                label="WhatsApp (opcional)"
                value={telEdit}
                onChange={(v) => { setTelEdit(v); setErrTel('') }}
                error={errTel}
                disabled={sending}
                placeholder="300 123 4567"
              />
              {!!solicitanteTelefono && celularVacio(telEdit) && (
                <p className="mt-1 text-xs text-gray-600">Si lo deja vacío, sigue el WhatsApp registrado.</p>
              )}
            </div>
          </div>
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] text-gray-500">
              {vocab('Al enviar, el contacto corregido se guarda también en los datos del solicitante.')}
            </p>
            <button
              type="button"
              onClick={() => { setEditContacto(false); setErrCorreo(''); setErrTel('') }}
              className="text-xs font-medium text-gray-500 hover:text-gray-700"
            >
              Cancelar corrección
            </button>
          </div>
        </div>
      )}
    </div>
  )

  const cerrarRevocar = () => {
    setShowRevocar(false)
    setRevocarMotivo('')
    setRevocarCanal('')
    setRevocarFecha('')
  }

  const revocacionCompleta = !!revocarCanal && fechaCompleta(revocarFecha) && revocarMotivo.trim().length >= 10

  const { revocar, revocarDe, revocando, titularesAElegir, cancelarEleccion } = useRevocarAutorizacion(expedienteId, () => {
    cerrarRevocar()
    fetchStatus()
  })

  const handleRevocar = async () => {
    if (!revocarCanal || !fechaCompleta(revocarFecha) || revocarMotivo.trim().length < 10) {
      toast.error('Indique la fecha, el canal y el soporte de la solicitud (mín. 10 caracteres)')
      return
    }
    setTitularElegido('')
    await revocar({
      canal: revocarCanal,
      fecha_solicitud: revocarFecha,
      motivo: revocarMotivo.trim(),
    })
  }

  if (loading) {
    return (
      <div role="status" className="space-y-3 bg-white border border-gray-200 rounded-lg p-4 sm:p-6">
        <span className="sr-only">Cargando autorización…</span>
        <Skeleton className="h-5 w-48" />
        <SkeletonText lineas={2} />
      </div>
    )
  }

  if (errorCarga && !autorizacion) {
    return (
      <div className="bg-white border border-gray-200 rounded-lg p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 p-4">
          <p className="text-sm text-red-700">
            No pudimos consultar la autorización de este estudio. Reintente antes de enviar nada al prospecto.
          </p>
          <button
            type="button"
            onClick={() => {
              setLoading(true)
              void fetchStatus()
            }}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-red-300 bg-white px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-100"
          >
            <IconRefresh size={16} /> Reintentar
          </button>
        </div>
      </div>
    )
  }

  const estado = autorizacion?.estado
  // PASO 5 (Flujo §8). El bloque §8.2 (situación laboral, dónde labora,
  // ingreso declarado) SOLO viene si el backend decidió que este rol es interno
  // de Cofianza: para inmobiliaria y propietario esas claves ni siquiera están
  // en el JSON. La promesa del §8.2 se sostiene ahí, no en este render.
  const perfil = autorizacion?.perfil_prospecto ?? null
  // El banner del §12 sólo mientras el reporte sea la ÚLTIMA palabra. Si
  // después hubo una firma, el gestor ya corrigió y reenvió: seguir gritando
  // "el enlace se detuvo y no se consultó ninguna central de riesgo" encima de
  // un expediente ya autorizado, cobrado y ejecutado es información falsa y
  // permanente. (El backend además limpia el reporte cuando el prospecto
  // vuelve a confirmar identidad; esto cubre que esa escritura best-effort
  // fallara.)
  const reporteVigente =
    !!perfil?.identidad_reporte &&
    !(
      autorizacion?.autorizado_en &&
      perfil.identidad_reporte_en &&
      new Date(autorizacion.autorizado_en) > new Date(perfil.identidad_reporte_en)
    )
  // BLQ §8. undefined = API anterior al bloque 2: queda el banner del §12.
  const bloqueo = autorizacion?.estado_bloqueo
  // Adenda 3 V2 §9: la primera vez sobre la cédula, la inmobiliaria corrige el
  // contacto y reenvía una vez; el documento no (otra cédula es otra persona).
  const identidadRechazadaExterno = bloqueo === 'identidad_rechazada' && !esCofianza
  const reenvioUnaVez = identidadRechazadaExterno && autorizacion?.reenvio_no_soy_yo === 'una_vez'
  const reenvioSoloCofianza = identidadRechazadaExterno && !reenvioUnaVez
  const sinReenvios = !esCofianza && autorizacion?.reenvios_restantes === 0
  const corregible =
    !soloLectura && !sinDocumento && !!autorizacion && estado !== 'autorizado' && !identidadRechazadaExterno
  // Pasado el límite la API no guarda la corrección: solo cierra el estudio.
  const sinCorrecciones = corregible && autorizacion?.correcciones_restantes === 0
  // Sin correcciones del documento, el nombre se sigue pudiendo corregir. Sin
  // reenvíos no: corregir vence el enlace y ya no habría cómo mandar otro.
  const puedeCorregir = corregible && !sinReenvios

  // Reenviar y corregir: compartido por pendiente, revocado y expirado. Con el
  // enlace vivo (pendiente) se confirma: lo vence y gasta un reenvío.
  const acciones = (etiqueta: string, primario: boolean) =>
    !soloLectura && (
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          {!reenvioSoloCofianza && (
            <button
              onClick={() => (estado === 'pendiente' ? setConfirmReenvio(true) : void handleEnviarEnlace())}
              disabled={sending || sinReenvios}
              className={
                primario
                  ? 'inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-primary-700 rounded-lg hover:bg-primary-800 disabled:opacity-50'
                  : 'inline-flex items-center gap-2 px-3 py-2 text-sm font-medium text-primary-700 bg-primary-50 border border-primary-200 rounded-lg hover:bg-primary-100 disabled:opacity-50'
              }
            >
              {sending ? <IconLoader size={16} className="animate-spin" /> : <IconMail size={16} />}
              {etiqueta}
            </button>
          )}
          {puedeCorregir && (
            <button
              type="button"
              onClick={() => setShowCorregir(true)}
              className="inline-flex items-center gap-2 px-3 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50"
            >
              <IconPencil size={14} />
              Corregir datos
            </button>
          )}
          {!reenvioSoloCofianza && <InfoTip texto={puedeCorregir ? `${AYUDA.reenviar} ${AYUDA.corregir}` : AYUDA.reenviar} />}
        </div>
        {puedeCorregir && estado === 'pendiente' && (
          <p className="text-xs text-gray-600">
            ¿Quedó mal escrito el nombre o el documento? Corríjalo con «Corregir datos» antes de que la persona
            autorice y reenvíele el enlace: autoriza con los datos correctos.
          </p>
        )}
        {sinCorrecciones && (
          <p className="text-xs text-gray-600">
            Ya usó todas las correcciones del documento en este estudio (el nombre todavía se puede corregir). Si el
            documento sigue mal, cancele este estudio y cree uno nuevo.
          </p>
        )}
        {reenvioSoloCofianza ? (
          <p className="text-xs text-gray-600">Para continuar, <ContactoCofianzaInline />.</p>
        ) : sinReenvios ? (
          <p className="text-xs text-red-700">
            Alcanzó el máximo de reenvíos de este estudio. Para continuar, <ContactoCofianzaInline />.
          </p>
        ) : (
          !esCofianza &&
          autorizacion?.reenvios_restantes != null && (
            <p className="text-xs text-gray-500">Reenvíos restantes: {autorizacion.reenvios_restantes}</p>
          )
        )}
      </div>
    )

  const hayPerfil8 =
    !!perfil &&
    (perfil.situacion_laboral != null ||
      perfil.donde_labora != null ||
      perfil.ingreso_declarado_cop != null ||
      perfil.presentacion != null)

  return (
    <div className="bg-white border border-gray-200 rounded-lg p-6">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div className="flex items-center gap-2">
          <IconShield size={20} className="text-primary-600" />
          <h3 className="text-base font-semibold text-gray-900">Autorización Habeas Data</h3>
          <InfoTip texto={AYUDA.autorizacion} lado="derecha" />
        </div>
        {estado && <Badge estado={estado} />}
      </div>

      {/*
        §12: "El prospecto reporta que no es el. El estudio se detiene, se marca
        para revision y se notifica al solicitante y a Cofianza."

        Va ARRIBA de todo y fuera de cualquier rama de estado, porque en los
        datos la autorizacion queda como 'expirado' — indistinguible de un
        enlace caducado si no fuera por este banner. La correccion la hace el
        gestor aqui (donde esta auditada y scopeada) y reenvia el enlace: la
        pantalla publica NUNCA reescribe el documento del solicitante.
      */}
      {bloqueo === 'bloqueado_documento' && (
        <div role="alert" className="flex items-start gap-3 bg-red-50 border border-red-200 rounded-lg p-4 mb-4">
          <IconAlertTriangle size={18} className="text-red-600 mt-0.5 shrink-0" />
          <div className="space-y-1">
            <p className="text-sm font-semibold text-red-800">Bloqueado por documento</p>
            <p className="text-xs text-red-700">
              {autorizacion?.motivo_bloqueo === 'datos_incorrectos'
                ? 'El prospecto indicó que sus datos registrados no son correctos y el enlace se detuvo.'
                : 'El número de documento que escribió el prospecto no coincide con el registrado y el enlace se detuvo.'}{' '}
              No se consultó ninguna central de riesgo, no se consumió cupo ni se generó ningún cobro adicional.
              Verifique los datos con el prospecto: si el documento está mal, corríjalo; si está bien, solo reenvíe
              el enlace.
            </p>
            {autorizacion?.motivo_bloqueo === 'datos_incorrectos' && perfil?.identidad_reporte_detalle && (
              <p className="text-xs italic text-red-700">«{perfil.identidad_reporte_detalle}»</p>
            )}
          </div>
        </div>
      )}
      {/* Adenda 3 V2 §9: el registro permanente de la cédula, en cualquier estudio (solo Cofianza). */}
      {esCofianza && (autorizacion?.historial_cedula?.length ?? 0) > 0 && (
        <p className="flex items-start gap-2 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 mb-4">
          <IconUserX size={14} className="mt-0.5 shrink-0" />
          <span>
            Esta cédula tiene registro:{' '}
            {(['no_soy_yo', 'listas_restrictivas'] as const)
              .map((t) => [t, autorizacion!.historial_cedula!.filter((h) => h.tipo === t).length] as const)
              .filter(([, n]) => n > 0)
              .map(([t, n]) => `${n} ${t === 'no_soy_yo' ? '«no soy yo»' : 'coincidencia en listas restrictivas'}`)
              .join(' y ')}
            , el último el {new Date(autorizacion!.historial_cedula![0].created_at).toLocaleDateString('es-CO')}.
          </span>
        </p>
      )}
      {bloqueo === 'identidad_rechazada' && (
        <div role="alert" className="flex items-start gap-3 bg-amber-50 border border-amber-200 rounded-lg p-4 mb-4">
          <IconUserX size={18} className="text-amber-600 mt-0.5 shrink-0" />
          <div className="space-y-1">
            <p className="text-sm font-semibold text-amber-800">Identidad rechazada por el titular</p>
            <p className="text-xs text-amber-700">
              Quien abrió el enlace dice que no es el titular de estos datos. El enlace se detuvo y no se consultó
              ninguna central de riesgo.
              {reenvioUnaVez ? (
                <> Puede corregir el celular o el correo y reenviar el enlace una sola vez. Si la cédula es de otra persona, abra un estudio para ella.</>
              ) : (
                !esCofianza && <> Para continuar, <ContactoCofianzaInline />.</>
              )}
            </p>
            {/* Adenda 3 V2 §9: otra cédula es otra persona (estudio nuevo con el mismo pago). */}
            {!soloLectura && (reenvioUnaVez || (esCofianza && autorizacion?.reenvio_no_soy_yo)) && (
              <button
                type="button"
                onClick={() => setShowOtraPersona(true)}
                className="mt-1 inline-flex min-h-10 items-center rounded-lg border border-amber-300 bg-white px-3 py-2 text-xs font-medium text-amber-900 hover:bg-amber-100"
              >
                La cédula es de otra persona
              </button>
            )}
            {perfil?.identidad_reporte_detalle && (
              <p className="text-xs italic text-amber-700">«{perfil.identidad_reporte_detalle}»</p>
            )}
          </div>
        </div>
      )}
      {bloqueo === 'pendiente_reenvio' && (
        <div role="status" className="flex items-start gap-3 bg-sky-50 border border-sky-200 rounded-lg p-4 mb-4">
          <IconClock size={18} className="text-sky-600 mt-0.5 shrink-0" />
          <div className="space-y-1">
            <p className="text-sm font-semibold text-sky-800">Pendiente de reenvío</p>
            <p className="text-xs text-sky-700">
              Se corrigió el documento del prospecto. Reenvíe el enlace para que autorice con el dato correcto.
            </p>
          </div>
        </div>
      )}

      {bloqueo === undefined && reporteVigente && (
        <div className="flex items-start gap-3 bg-amber-50 border border-amber-200 rounded-lg p-4 mb-4">
          <IconUserX size={18} className="text-amber-600 mt-0.5 shrink-0" />
          <div className="space-y-1">
            <p className="text-sm font-medium text-amber-800">
              {perfil.identidad_reporte === 'no_soy_yo'
                ? 'Quien abrió el enlace dice que NO es el titular de estos datos'
                : // También cuando el número de documento que escribió no coincidió con la ficha (§8.1).
                  'Los datos registrados no coinciden con los de quien abrió el enlace'}
            </p>
            <p className="text-xs text-amber-700">
              Reportado el {formatDate(perfil.identidad_reporte_en)}. El enlace se detuvo y no se consultó
              ninguna central de riesgo. Corrija los datos {vocab('del solicitante')} y envíe un enlace nuevo.
            </p>
            {perfil.identidad_reporte_detalle && (
              <p className="text-xs italic text-amber-700">«{perfil.identidad_reporte_detalle}»</p>
            )}
          </div>
        </div>
      )}

      {/* Sin autorizacion (la API respondió que no hay; el error va arriba) */}
      {!autorizacion && (
        <div className="space-y-3">
          {faltaPagoGestor ? (
            <div className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4">
              <IconAlertTriangle size={18} className="mt-0.5 shrink-0 text-amber-600" />
              <div>
                <p className="text-sm font-medium text-amber-800">Falta el pago del estudio</p>
                <p className="mt-1 text-xs text-amber-700">
                  Eligió pagarlo usted en Mercado Pago y el pago aún no se confirma: complételo en la sección de
                  pago de este estudio. La solicitud de autorización le llega al prospecto cuando se confirme.
                </p>
              </div>
            </div>
          ) : (
            // Sin «el cobro se le pide después»: eso solo es cierto en la opción C.
            <p className="text-sm text-gray-500">
              El prospecto debe autorizar la consulta en centrales de riesgo antes de que corra la evaluación.
            </p>
          )}
          {contactoDestino}
          {!soloLectura && (
            <button
              onClick={handleEnviarEnlace}
              disabled={sending}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-primary-700 rounded-lg hover:bg-primary-800 disabled:opacity-50"
            >
              {sending ? (
                <IconLoader size={16} className="animate-spin" />
              ) : (
                <IconMail size={16} />
              )}
              Enviar solicitud de autorización al prospecto
            </button>
          )}
        </div>
      )}

      {/* Pendiente */}
      {estado === 'pendiente' && (
        <div className="space-y-3">
          <div className="flex items-start gap-3 bg-yellow-50 border border-yellow-200 rounded-lg p-4">
            <IconClock size={18} className="text-yellow-600 mt-0.5 shrink-0" />
            <div>
              <p className="text-sm font-medium text-yellow-800">Solicitud de autorización enviada</p>
              <p className="text-xs text-yellow-600 mt-1">
                Enviada el {formatDate(autorizacion?.created_at)}.
                {autorizacion?.token_expiracion && (
                  <> Vence el {formatDate(autorizacion.token_expiracion)}.</>
                )}
              </p>
            </div>
          </div>
          {contactoDestino}
          {acciones('Reenviar enlace', false)}
        </div>
      )}

      {/* Autorizado */}
      {estado === 'autorizado' && (
        <div className="space-y-3">
          <div className="flex items-start gap-3 bg-green-50 border border-green-200 rounded-lg p-4">
            <IconCheck size={18} className="text-green-600 mt-0.5 shrink-0" />
            <div className="space-y-1">
              <p className="text-sm font-medium text-green-800">
                Autorizado el {formatDate(autorizacion?.autorizado_en)}
              </p>
              {autorizacion?.metodo_firma && (
                <p className="text-xs text-green-600">
                  Método: {METODO_LABELS[autorizacion.metodo_firma] || autorizacion.metodo_firma}
                </p>
              )}
              {/* El hash va solo en «Evidencia de la firma»: aquí era jerga. */}
            </div>
          </div>

          {/* Consentimientos del solicitante: los obligatorios van implícitos
              en la firma; los opcionales quedan tal como él los eligió. */}
          <div className="border border-gray-200 rounded-lg p-4">
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-3">
              Consentimientos otorgados
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5 text-sm">
              {[
                { txt: 'Tratamiento de datos personales', on: true, oblig: true },
                { txt: 'Consulta y reporte a centrales de riesgo', on: true, oblig: true },
                { txt: 'Historial de comportamiento de pago', on: true, oblig: true },
                { txt: 'Analítica y personalización', on: !!autorizacion?.consent_analitica, oblig: false },
                { txt: 'Ofertas y comunicaciones comerciales', on: !!autorizacion?.consent_comercial, oblig: false },
                // Adenda 6 §2 / 6.1: el texto V3.1 no ofrece la tercera finalidad y trae la casilla 4A (cotejo biométrico).
                ...(esV3
                  ? [
                      {
                        // Sin el dato (no se pudo leer) no se afirma que no lo autorizó.
                        txt:
                          autorizacion?.consent_cotejo_biometrico === undefined
                            ? 'Cotejo biométrico (numeral 4A): no se pudo consultar'
                            : 'Cotejo biométrico (numeral 4A)',
                        on: !!autorizacion?.consent_cotejo_biometrico,
                        oblig: false,
                      },
                    ]
                  : [{ txt: 'Historial como referencia ante terceros', on: !!autorizacion?.consent_historial_referencia, oblig: false }]),
              ].map((c) => (
                <div key={c.txt} className="flex items-center justify-between gap-2">
                  <span className={`flex items-center gap-1.5 ${c.on ? 'text-gray-800' : 'text-gray-500'}`}>
                    <IconCheck size={14} className={c.on ? 'text-green-600' : 'text-gray-300'} />
                    {c.txt}
                  </span>
                  <span className={`text-[10px] font-semibold uppercase ${c.oblig ? 'text-gray-500' : c.on ? 'text-green-600' : 'text-gray-500'}`}>
                    {c.oblig ? 'Obligatorio' : c.on ? 'Aceptado' : 'No aceptado'}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Evidencia legal de la firma (colapsable) */}
          <div className="border border-gray-200 rounded-lg">
            <button
              onClick={() => setShowEvidencia((v) => !v)}
              className="w-full flex items-center justify-between px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              <span className="flex items-center gap-2"><IconShield size={14} /> Evidencia de la firma</span>
              <span className="text-xs text-gray-500">{showEvidencia ? 'Ocultar' : 'Ver'}</span>
            </button>
            {showEvidencia && (
              <dl className="px-4 pb-4 pt-1 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-xs">
                <div>
                  <dt className="text-gray-500">Método</dt>
                  <dd className="text-gray-900 font-medium">{METODO_LABELS[autorizacion?.metodo_firma || ''] || autorizacion?.metodo_firma || '—'}</dd>
                </div>
                <div>
                  <dt className="text-gray-500">Versión de términos</dt>
                  <dd className="text-gray-900 font-medium">{autorizacion?.version_terminos || '—'}</dd>
                </div>
                <div>
                  <dt className="text-gray-500">Dirección IP</dt>
                  <dd className="text-gray-900 font-mono">{autorizacion?.ip_autorizacion || '—'}</dd>
                </div>
                <div>
                  <dt className="text-gray-500">Dispositivo (user-agent)</dt>
                  <dd className="text-gray-900 break-all">{autorizacion?.user_agent || '—'}</dd>
                </div>
                {/* Adenda 6.1 §2: el canal por el que llegó el enlace y (solo Cofianza) a qué número o correo se envió.
                    Sin el dato (API anterior o lectura fallida) no se muestra; un enlace sin marca es de antes. */}
                {autorizacion?.canal_enlace !== undefined && (
                  <div>
                    <dt className="text-gray-500">Canal del enlace</dt>
                    <dd className="text-gray-900 font-medium">
                      {autorizacion.canal_enlace ? CANAL_ENLACE_LABELS[autorizacion.canal_enlace] : 'Sin registro (enlace anterior)'}
                    </dd>
                  </div>
                )}
                {autorizacion?.canal_enlace && autorizacion.destino_enlace !== undefined && (
                  <div>
                    <dt className="text-gray-500">Enviado a</dt>
                    <dd className="text-gray-900 break-all">{autorizacion.destino_enlace || 'Sin registro del envío'}</dd>
                  </div>
                )}
                <div className="sm:col-span-2">
                  <dt className="text-gray-500">Hash SHA-256 del documento</dt>
                  <dd className="text-gray-900 font-mono break-all select-all">{autorizacion?.hash_documento || '—'}</dd>
                </div>
              </dl>
            )}
          </div>

          {/* Texto legal literal que el solicitante firmó */}
          {autorizacion?.texto_autorizado && (
            <div className="border border-gray-200 rounded-lg">
              <button
                onClick={() => setShowTexto((v) => !v)}
                className="w-full flex items-center justify-between px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                <span>Texto de la autorización firmada</span>
                <span className="text-xs text-gray-500">{showTexto ? 'Ocultar' : 'Ver'}</span>
              </button>
              {showTexto && (
                <div className="px-4 pb-4 max-h-72 overflow-y-auto">
                  <p className="text-xs text-gray-600 whitespace-pre-wrap">{autorizacion.texto_autorizado}</p>
                </div>
              )}
            </div>
          )}

          {puedeRegistrarRevocacion && !showRevocar && (
            <button
              onClick={() => setShowRevocar(true)}
              className="inline-flex items-center gap-2 px-3 py-2 text-sm font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100"
            >
              <IconAlertTriangle size={14} />
              Revocar autorización
            </button>
          )}

          {/* Registrar la revocación que pidió el titular (Ley 1581 art. 8) */}
          {puedeRegistrarRevocacion && showRevocar && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-4 space-y-3">
              <div>
                <p className="text-sm font-medium text-red-800">Registrar la revocación del titular</p>
                <p className="text-xs text-red-700 mt-0.5">
                  Solo el titular puede revocar su autorización, y lo hace ante Cofianza. Registre cuándo y por
                  dónde la pidió y el soporte.
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-xs font-medium text-red-800">
                  Fecha de la solicitud
                  <input
                    type="date"
                    value={revocarFecha}
                    max={hoyBogota()}
                    onChange={(e) => setRevocarFecha(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-red-300 bg-white p-2 text-sm text-gray-900 focus:ring-red-500 focus:border-red-500"
                  />
                </label>
                <label className="block text-xs font-medium text-red-800">
                  Canal
                  <select
                    value={revocarCanal}
                    onChange={(e) => setRevocarCanal(e.target.value as IRevocarInput['canal'] | '')}
                    className="mt-1 w-full rounded-lg border border-red-300 bg-white p-2 text-sm text-gray-900 focus:ring-red-500 focus:border-red-500"
                  >
                    <option value="">Elija el canal</option>
                    {CANALES_REVOCACION.map((c) => (
                      <option key={c.value} value={c.value}>{c.label}</option>
                    ))}
                  </select>
                </label>
              </div>
              <label className="block text-xs font-medium text-red-800">
                Soporte o nota
                <textarea
                  value={revocarMotivo}
                  onChange={(e) => setRevocarMotivo(e.target.value)}
                  placeholder="Radicado, asunto del correo o resumen de la llamada (mín. 10 caracteres)"
                  rows={3}
                  maxLength={1000}
                  className="mt-1 w-full rounded-lg border border-red-300 bg-white p-2 text-sm text-gray-900 focus:ring-red-500 focus:border-red-500"
                />
              </label>
              <div className="flex gap-2">
                <button
                  onClick={handleRevocar}
                  disabled={revocando || !revocacionCompleta}
                  className="inline-flex items-center gap-2 px-3 py-2 text-sm font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-50"
                >
                  {revocando && <IconLoader size={14} className="animate-spin" />}
                  Registrar revocación
                </button>
                <button
                  onClick={cerrarRevocar}
                  className="px-3 py-2 text-sm text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50"
                >
                  Cancelar
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Revocado */}
      {estado === 'revocado' && (
        <div className="space-y-3">
          <div className="flex items-start gap-3 bg-red-50 border border-red-200 rounded-lg p-4">
            <IconAlertTriangle size={18} className="text-red-600 mt-0.5 shrink-0" />
            <div>
              <p className="text-sm font-medium text-red-800">Autorización revocada</p>
              {autorizacion?.motivo_revocacion && (
                <p className="text-xs text-red-600 mt-1">{autorizacion.motivo_revocacion}</p>
              )}
              <p className="text-xs text-red-500 mt-1">
                Registrada el {formatDate(autorizacion?.fecha_revocacion)}
              </p>
            </div>
          </div>
          {contactoDestino}
          {acciones('Reenviar enlace', true)}
        </div>
      )}

      {/* Expirado */}
      {estado === 'expirado' && (
        <div className="space-y-3">
          {!bloqueo && (
            <div className="flex items-start gap-3 bg-gray-50 border border-gray-200 rounded-lg p-4">
              <IconClock size={18} className="text-gray-500 mt-0.5 shrink-0" />
              <div>
                <p className="text-sm font-medium text-gray-700">El enlace de autorización venció</p>
                <p className="text-xs text-gray-500 mt-1">
                  Enviado el {formatDate(autorizacion?.created_at)}
                </p>
              </div>
            </div>
          )}
          {contactoDestino}
          {acciones('Reenviar enlace', true)}
        </div>
      )}

      {/*
        PASO 5 (Flujo §8.2 y §8.3): lo que el prospecto declaró en su celular.
        Solo llega a los roles internos de Cofianza — el backend omite estas
        claves del JSON para inmobiliaria y propietario, así que este bloque no
        renderiza para ellos sin ningún condicional de rol aquí.

        La etiqueta "declarado por el prospecto" NO es decorativa: es lo que
        impide que dentro de seis meses alguien lo confunda con el ingreso que
        infiere el buró. La Política V4.1 §4.2 excluye explícitamente el
        autorreportado del scorecard, y este número no entra al DTI ni a la
        relación canon/ingreso por ningún camino.

        ponytail: el §8.3 se queda en mostrar la intención. Prellenar
        CoarrendatarioInviteForm exigiría bajar el dato por dos cards más, y la
        cédula del coarrendatario (obligatoria al invitar) no se le pide al
        prospecto de todos modos: el gestor va a teclear ese campo igual.
      */}
      {veTraza && autorizacion && <TrazaAutorizacion expedienteId={expedienteId} />}

      {hayPerfil8 && perfil && (
        <div className="mt-4 border border-gray-200 rounded-lg p-4 space-y-3">
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
            Lo que nos contó el prospecto
          </p>
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-sm">
            {perfil.situacion_laboral && (
              <div>
                <dt className="text-xs text-gray-500">Situación laboral</dt>
                <dd className="text-gray-900 font-medium capitalize">{perfil.situacion_laboral}</dd>
              </div>
            )}
            {perfil.situacion_laboral === 'independiente' && perfil.tiene_rut != null && (
              <div>
                <dt className="text-xs text-gray-500">RUT activo</dt>
                <dd className="text-gray-900 font-medium">{perfil.tiene_rut ? 'Sí' : 'No (informal)'}</dd>
              </div>
            )}
            {perfil.donde_labora && (
              <div>
                <dt className="text-xs text-gray-500">Dónde labora</dt>
                <dd className="text-gray-900 font-medium flex items-center gap-1.5">
                  <IconBuilding2 size={13} className="text-gray-500" />
                  {perfil.donde_labora}
                </dd>
              </div>
            )}
            {perfil.ingreso_declarado_cop != null && (
              <div className="sm:col-span-2">
                <dt className="text-xs text-gray-500">Ingreso mensual</dt>
                <dd className="text-gray-900 font-medium">
                  ${perfil.ingreso_declarado_cop.toLocaleString('es-CO')}
                  <span className="ml-2 text-[10px] font-semibold uppercase tracking-wide text-amber-700 bg-amber-50 border border-amber-200 rounded px-1.5 py-0.5">
                    declarado por el prospecto · no entra al puntaje
                  </span>
                  {perfil.discrepancia_ingreso?.hay && (
                    <span className="ml-2 text-[10px] font-semibold uppercase tracking-wide text-red-700 bg-red-50 border border-red-200 rounded px-1.5 py-0.5">
                      revisar diferencia ({perfil.discrepancia_ingreso.desviacion_pct} % frente a lo estimado)
                    </span>
                  )}
                </dd>
                <p className="text-[11px] text-gray-500 mt-1">
                  No se le muestra a la inmobiliaria ni al propietario.
                </p>
              </div>
            )}
            {perfil.presentacion && (
              <div className="sm:col-span-2">
                {/* Reporte de Gerencia (21-nov, punto 3): es lo que declaró al autorizar, no el estado actual
                    del coarrendatario; «Se presenta: Solo» junto a uno invitado se leía como contradicción. */}
                <dt className="text-xs text-gray-500">Se presentó como</dt>
                {/* flex-wrap + min-w-0 + break-all: el correo es una palabra
                    indivisible y la celda del grid es minmax(0,1fr) — sin esto
                    un correo largo desborda la tarjeta y mete scroll horizontal
                    en toda la página del expediente vista en un móvil. */}
                <dd className="text-gray-900 font-medium flex flex-wrap items-center gap-1.5">
                  <IconUsers size={13} className="text-gray-500 shrink-0" />
                  {perfil.presentacion === 'acompanado' ? 'Con un coarrendatario' : 'Solo'}
                  {perfil.coarrendatario_intencion && (
                    <span className="text-gray-600 font-normal min-w-0 break-all">
                      — {perfil.coarrendatario_intencion.nombre} {perfil.coarrendatario_intencion.apellido}
                      {perfil.coarrendatario_intencion.email && ` · ${perfil.coarrendatario_intencion.email}`}
                      {perfil.coarrendatario_intencion.telefono && ` · ${perfil.coarrendatario_intencion.telefono}`}
                    </span>
                  )}
                </dd>
                <p className="text-[11px] text-gray-500 mt-1">
                  Lo declaró al autorizar; la invitación real y su estado están en la tarjeta del coarrendatario.
                </p>
              </div>
            )}
          </dl>
        </div>
      )}

      <ConfirmDialog
        isOpen={confirmReenvio}
        onClose={() => setConfirmReenvio(false)}
        onConfirm={handleEnviarEnlace}
        isLoading={sending}
        title="¿Reenviar el enlace?"
        message={`El enlace que tiene el prospecto dejará de funcionar y le llegará uno nuevo.${
          !esCofianza && autorizacion?.reenvios_restantes != null
            ? ` Este reenvío cuenta: ${
                autorizacion.reenvios_restantes === 1
                  ? 'es el último que le queda en este estudio.'
                  : `le quedan ${autorizacion.reenvios_restantes} en este estudio.`
              }`
            : ''
        }`}
        confirmLabel="Reenviar enlace"
      />

      <ConfirmDialog
        isOpen={!!titularesAElegir}
        onClose={() => {
          cancelarEleccion()
          setTitularElegido('')
        }}
        onConfirm={() => revocarDe(titularElegido)}
        isLoading={revocando}
        confirmDisabled={!titularElegido}
        variant="danger"
        title="¿De quién es la solicitud de revocación?"
        message={
          <fieldset className="space-y-3">
            <legend className="text-sm text-gray-700">
              Este estudio tiene autorizaciones vigentes de más de un solicitante porque hubo un cambio de solicitante.
              Elija la persona que pidió la revocación: solo se revoca su autorización y no se puede deshacer.
            </legend>
            {(titularesAElegir ?? []).map((t) => (
              <label
                key={t.solicitante_id}
                className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-gray-200 p-3 text-sm text-gray-900 has-[:checked]:border-red-300 has-[:checked]:bg-red-50"
              >
                <input
                  type="radio"
                  name="titular-revocacion"
                  value={t.solicitante_id}
                  checked={titularElegido === t.solicitante_id}
                  onChange={() => setTitularElegido(t.solicitante_id)}
                  className="h-4 w-4 shrink-0 text-red-600 focus:ring-red-500"
                />
                <IconUserX size={16} className="shrink-0 text-gray-500" aria-hidden="true" />
                <span className="min-w-0 break-words">{t.nombre}</span>
              </label>
            ))}
          </fieldset>
        }
        confirmLabel="Registrar revocación"
      />

      {/* Adenda 6 §2: las fotos de los cotejos (de las dos personas) se consultan aquí en cualquier estado de la
          autorización: el cotejo del solicitante corre antes de firmar, y las fotos de un intento fallido se conservan
          aunque nadie firme. El botón solo aparece para Cofianza y si hay algo que ver (VerBiometria lo decide). */}
      <VerBiometria expedienteId={expedienteId} contenedor="mt-3 flex justify-end" />

      {showOtraPersona && <OtraPersonaModal isOpen onClose={() => setShowOtraPersona(false)} expedienteId={expedienteId} />}

      {showCorregir && (
        <CorregirDocumentoModal
          isOpen
          onClose={() => setShowCorregir(false)}
          expedienteId={expedienteId}
          tipoActual={solicitanteTipoDocumento}
          numeroActual={solicitanteDocumento}
          nombreActual={solicitanteNombre}
          apellidoActual={solicitanteApellido}
          correccionesRestantes={autorizacion?.correcciones_restantes}
          onReenviar={sinReenvios ? undefined : () => void handleEnviarEnlace()}
          onCorregido={() => {
            void fetchStatus()
            onContactoActualizado?.()
          }}
        />
      )}
    </div>
  )
}
