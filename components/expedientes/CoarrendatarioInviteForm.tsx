/**
 * CoarrendatarioInviteForm — formulario para invitar a un coarrendatario
 * cuando el estudio está en revisión ('condicionado') o, desde la Decisión 2
 * (2026-09-25), aprobado y todavía sin contrato (el beneficio sobre la prima,
 * si lo hay, lo manda la API: `beneficioPrima`). Compartido por:
 *   - el SOLICITANTE (audience='solicitante'), desde CoarrendatarioCard y, sin
 *     cuenta, desde su enlace personal /cargar-documentos (P18).
 *   - el GESTOR (audience='gestor'): inmobiliaria / propietario / admin /
 *     operador, desde CoarrendatarioPropietarioCard. Útil cuando es la
 *     inmobiliaria quien lleva el expediente y agrega al coarrendatario en
 *     nombre del inquilino.
 *
 * Quien lo monta decide a qué endpoint va (`invitar`): el panel o el enlace
 * con token. Al enviar, llama onInvited() para que el padre refresque.
 */

'use client'

import { useUsuarioVista } from '@/components/expedientes/VerComo'
import { useTextoA7, useVocabularioA7 } from './VocabularioA7'
import { useId, useState } from 'react'
import { toast } from 'sonner'
import { PhoneInput } from '@/components/ui/PhoneInput'
import { SugerenciaCorreo } from '@/components/ui/SugerenciaCorreo'
import { documentoAlCambiarTipo, documentoAlEscribir, tecladoDocumento } from '@/lib/documentoIdentidad'
import { formatCurrency } from '@/lib/constants'
import { IconUsers, IconArrowRight, IconCalendar, IconDollarSign, IconAlertTriangle } from '@/components/icons'
import type { IInvitarCoarrendatarioInput } from '@/services/coarrendatarioService'
import { ADVERTENCIA_INGRESO_ADICIONAL, esRolInterno, fechaCondicion, mensajeCondicionCoarrendatario, seCierraSiVence } from './textoVisible'

// Sin tarjeta de identidad (el servicio es solo para mayores de edad), ni
// pasaporte (los burós colombianos no lo consultan: la evaluación fallaría), ni
// NIT: el coarrendatario es una persona natural (el contrato lo rechaza y el
// enlace del prospecto solo acepta estas dos).
/**
 * Mismo filtro que el API (src/lib/textoSinEnlaces.ts): letras, espacios,
 * apóstrofo, punto y guion, y sin dominios («www.x.co», «pago.info»). El nombre
 * va en el correo y el WhatsApp a un tercero. Validarlo aquí evita el error, y
 * desde el enlace del prospecto, gastar uno de sus intentos del día.
 */
const CON_ENLACE = /[<>]|h(?:tt|xx)ps?:|[\p{L}\p{M}\d-][.．。｡]\p{L}{2,}/iu
export const esNombreValido = (v: string) => /^\p{L}[\p{L}\p{M}'’´ .-]*$/u.test(v) && !CON_ENLACE.test(v)

export const TIPO_DOC_OPTIONS: Array<{ value: IInvitarCoarrendatarioInput['tipo_documento']; label: string }> = [
  { value: 'cc', label: 'Cédula de Ciudadanía' },
  { value: 'ce', label: 'Cédula de Extranjería' },
  { value: 'ppt', label: 'Permiso por Protección Temporal (PPT)' },
  { value: 'pep', label: 'Permiso Especial de Permanencia (PEP)' },
]

interface CoarrendatarioInviteFormProps {
  /** Envía la invitación: el panel (por estudio) o el enlace del prospecto (por token). */
  invitar: (input: IInvitarCoarrendatarioInput) => Promise<unknown>
  audience: 'solicitante' | 'gestor'
  /** Lo que el prospecto YA nos contó en el paso 2 de la autorizacion
   *  ("con quien vas a vivir"). Ahi se le prometio que no tendria que repetir
   *  nada; si el estudio queda condicionado y esta card llega vacia, la
   *  promesa se rompe y le toca teclear los mismos cuatro campos otra vez. */
  initial?: { nombre?: string; apellido?: string; email?: string; telefono?: string } | null
  onInvited?: () => void
  /** Estudio ya aprobado (Decisión 2): el coarrendatario es opcional. */
  aprobado?: boolean
  /** Con `aprobado`: la frase del beneficio sobre la prima, tal como la manda la API; sin ella no se menciona. */
  beneficioPrima?: string | null
  /** Adenda 3 §6: aprobado con condición de coarrendatario. Ahí NO es opcional.
   *  Qué pasa si no acepta antes de `vence_en` lo dice `siVence` (enlace) o las
   *  reglas de la condición (panel). `vence_en` falta donde la API no la manda. */
  condicion?: {
    vence_en?: string
    vencida?: boolean
    ingreso_adicional_requerido?: number | null
    reglas_ingreso?: string[]
    obligatoria?: boolean
    /** Adenda 4 R3: «Está cerca» con R2: decide un analista. */
    decide_analista?: boolean
    siVence?: 'rechazo' | 'revision' | null
  } | null
  /** Adenda 3 V2 §6.1: el titular todavía no se evalúa (coarrendatario desde el inicio). */
  antesDeLaDecision?: boolean
  /**
   * Para quien gestiona: el estudio está aprobado con la condición de sumar un
   * coarrendatario (Adenda 3 §6). Invitarlo es lo que falta, así que el botón es el
   * principal; sin la condición (en revisión o aprobado) es opcional.
   */
  condicionGestor?: boolean
  /** La persona entra en lugar de otra que ya salió del estudio: textos de «persona nueva». */
  personaNueva?: boolean
  /** Con `personaNueva`: entra como segundo firmante sin que salga nadie (Adenda 7 §4.2). */
  agrega?: boolean
  /**
   * Adenda 7 (pantalla de resultado): el formulario va dentro de un modal que ya tiene título. Se abre de una, explica
   * con el texto de la opción que se eligió (sin «solicitante» ni «coarrendatario», §4.4) y «Cancelar» cierra el modal.
   */
  enModal?: { texto: string; onCancelar: () => void }
}

type Campo = 'nombre' | 'apellido' | 'numDoc' | 'email' | 'telefono'

/**
 * La API no deja invitar en este estudio (p. ej. propietario directo, COARRENDATARIO_CANAL_PROPIETARIO):
 * su motivo queda a la vista en lugar del formulario, no en un toast de 4 s.
 */
const SIN_INVITACION = ['COARRENDATARIO_CANAL_PROPIETARIO']

// Errores de la API que van junto a un campo (UX #4): el correo, el WhatsApp o
// el documento del titular. El mensaje no trae el dato del titular.
const CAMPO_DEL_ERROR: Record<string, Campo> = {
  COARRENDATARIO_MISMO_EMAIL: 'email',
  COARRENDATARIO_MISMO_TELEFONO: 'telefono',
  COARRENDATARIO_MISMO_DOCUMENTO: 'numDoc',
}

export function CoarrendatarioInviteForm({
  invitar,
  audience,
  initial,
  onInvited,
  aprobado = false,
  beneficioPrima = null,
  condicion = null,
  antesDeLaDecision = false,
  condicionGestor = false,
  personaNueva = false,
  agrega = false,
  enModal,
}: CoarrendatarioInviteFormProps) {
  const esGestor = audience === 'gestor'
  // Adenda 7 §4.4: a quien gestiona, con la adenda, «segundo firmante» y «arrendatario» (solo al mostrar).
  const t = useTextoA7()
  const a7 = useVocabularioA7()
  const coa = t('coarrendatario')
  // Qué es el coarrendatario (revisión 11-nov, D3): texto neutral, porque con la Adenda 5 el invitado puede quedar
  // como arrendatario del contrato; tampoco es por fuerza quien vive en el inmueble.
  const noEsFiador = esGestor
    ? t('No es fiador ni necesita finca raíz: firma el contrato con el titular y los dos responden solidariamente por todas las obligaciones del contrato.')
    : 'No es fiador ni necesita finca raíz: firma el contrato con usted y los dos responden solidariamente por todas las obligaciones del contrato.'
  // Cofianza (también con «ver como» apagado) conserva su texto y su botón de siempre.
  const interno = esRolInterno(useUsuarioVista()?.rol)
  // Opcional para quien gestiona salvo con la condición: no compite con lo que sí le toca.
  const botonPrincipal = !esGestor || condicionGestor || interno
  const conCondicion = !esGestor && !!condicion
  const fechaLimite = condicion?.vence_en && !condicion.vencida ? fechaCondicion(condicion.vence_en) : null
  const cifra = condicion?.ingreso_adicional_requerido && condicion.ingreso_adicional_requerido > 0 ? condicion.ingreso_adicional_requerido : null
  // null = no sabemos qué pasa al vencer (API vieja en el enlace) o ya venció: no se dice nada.
  const seRechaza = !condicion || condicion.vencida
    ? null
    : condicion.siVence
      ? condicion.siVence === 'rechazo'
      : condicion.reglas_ingreso !== undefined || condicion.obligatoria !== undefined
        ? seCierraSiVence(condicion)
        : null
  const uid = useId()
  const idDe = (c: Campo) => `${uid}-${c}`
  const [errores, setErrores] = useState<Partial<Record<Campo, string>>>({})
  const limpiar = (c: Campo) => { if (errores[c]) setErrores((p) => ({ ...p, [c]: undefined })) }

  // Con datos precargados abrimos el formulario de una: esconderlo tras
  // "Agregar coarrendatario" ocultaria justo la prueba de que ya los tenemos.
  const [showForm, setShowForm] = useState(!!initial || !!enModal)
  const [noSePuede, setNoSePuede] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [nombre, setNombre] = useState(initial?.nombre ?? '')
  const [apellido, setApellido] = useState(initial?.apellido ?? '')
  const [tipoDoc, setTipoDoc] = useState<IInvitarCoarrendatarioInput['tipo_documento']>('cc')
  const [numDoc, setNumDoc] = useState('')
  const [email, setEmail] = useState(initial?.email ?? '')
  const [telefono, setTelefono] = useState(initial?.telefono ?? '')

  const handleInvitar = async () => {
    // Error junto a cada campo y foco en el primero: un toast genérico no
    // decía cuál faltaba.
    const e: Partial<Record<Campo, string>> = {}
    if (!nombre.trim()) e.nombre = 'Escriba el nombre.'
    else if (!esNombreValido(nombre.trim())) e.nombre = 'El nombre solo puede tener letras.'
    if (!apellido.trim()) e.apellido = 'Escriba los apellidos.'
    else if (!esNombreValido(apellido.trim())) e.apellido = 'El apellido solo puede tener letras.'
    if (!numDoc.trim()) e.numDoc = 'Escriba el número de documento.'
    if (!email.trim()) e.email = 'Escriba el correo: ahí le llega la invitación.'
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) e.email = 'Revise el correo: parece incompleto.'
    // CORR §3.1.3: obligatorio, porque la invitación también le llega por WhatsApp.
    if (telefono.replace(/\D/g, '').length < 10) e.telefono = 'Escriba el celular: ahí le llega la invitación por WhatsApp.'
    setErrores(e)
    const primero = (Object.keys(e) as Campo[])[0]
    if (primero) {
      document.getElementById(idDe(primero))?.focus()
      return
    }
    setSubmitting(true)
    try {
      await invitar({
        nombre: nombre.trim(),
        apellido: apellido.trim(),
        tipo_documento: tipoDoc,
        numero_documento: numDoc.trim(),
        email: email.trim(),
        telefono: telefono.trim(),
      })
      toast.success(`Invitación enviada a ${email}`)
      setShowForm(false)
      setNombre(''); setApellido(''); setNumDoc(''); setEmail(''); setTelefono('')
      onInvited?.()
    } catch (err) {
      const codigo = (err as { code?: string })?.code ?? ''
      const campo = CAMPO_DEL_ERROR[codigo]
      if (SIN_INVITACION.includes(codigo) && err instanceof Error) {
        setNoSePuede(err.message)
        setShowForm(false)
      } else if (campo && err instanceof Error) {
        setErrores({ [campo]: err.message })
        document.getElementById(idDe(campo))?.focus()
      } else {
        toast.error(err instanceof Error ? err.message : 'No se pudo enviar la invitación.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    // Para quien gestiona es una opción junto a la tarjeta del siguiente paso: marco
    // sobrio (sin el recuadro ámbar grueso, que competía con ella). Al prospecto, igual que antes.
    <div className={enModal ? 'space-y-4' : esGestor ? 'rounded-xl border border-gray-200 bg-white p-4 sm:p-5' : 'border-2 border-amber-300 bg-amber-50/60 rounded-lg p-5'}>
      {enModal && (
        <p className="text-sm leading-relaxed text-gray-700">
          {enModal.texto}{' '}
          <strong>No es fiador ni necesita finca raíz: firma el contrato con el arrendatario y los dos responden solidariamente por todas las obligaciones del contrato.</strong>
        </p>
      )}
      <div className={enModal ? 'hidden' : 'flex items-start gap-3 mb-3'}>
        <div className={`w-10 h-10 rounded-full items-center justify-center shrink-0 ${esGestor ? 'hidden sm:flex bg-gray-100' : 'flex bg-amber-100'}`}>
          <IconUsers size={20} className={esGestor ? 'text-gray-600' : 'text-amber-700'} />
        </div>
        <div>
          <h3 className="text-base font-semibold text-gray-900 mb-0.5">
            {agrega
              ? 'Cargue al segundo firmante'
              : personaNueva
              ? 'Cargue a la persona nueva'
              : esGestor
              ? t('Invite a un coarrendatario')
              : conCondicion
                ? 'Invite a su coarrendatario'
                : 'Puede sumar un coarrendatario (opcional)'}
          </h3>
          <p className="text-sm text-gray-700">
            {personaNueva ? (
              <>
                Escriba los datos de la persona que entra como segundo firmante. Le enviaremos una invitación a su correo y a su
                WhatsApp para que acepte y autorice su evaluación. <strong>{noEsFiador}</strong>
              </>
            ) : conCondicion ? (
              // Adenda 3 V2 §6.9: el texto literal, sin «fiador» ni «codeudor» y sin
              // presentarlo como una condición negativa. El plazo va en la lista de abajo.
              // Con la obligatoria (Adenda 4 V3 §8) o con R2 (R3) no aplica: decide un analista.
              condicion?.obligatoria ? mensajeCondicionCoarrendatario(condicion) : `Está cerca. ${mensajeCondicionCoarrendatario(condicion ?? {})}`
            ) : aprobado ? (
              <>
                {esGestor ? t('El estudio quedó aprobado y el solicitante puede firmar solo. ') : 'Su estudio fue aprobado y puede firmar solo. '}
                {beneficioPrima ? 'Si antes del contrato suma a un ' : 'Antes del contrato puede sumar a un '}
                <strong>{coa}</strong>
                {beneficioPrima ? `, ${beneficioPrima}` : ''}{/* Adenda 7 §4.2: desde la tercera persona consultada hay cobro; el valor lo avisa la API antes de cargarla. */}
                {a7 ? '.' : '; la evaluación del coarrendatario no tiene costo adicional.'}{' '}
                <strong>{noEsFiador}</strong>
              </>
            ) : esGestor && antesDeLaDecision ? (
              <>
                Puede agregar a un <strong>{coa}</strong> al estudio. Cada uno se consulta apenas autoriza (con el
                estudio pagado), y el estudio se decide con los dos. <strong>{noEsFiador}</strong>
              </>
            ) : esGestor && condicionGestor && !interno ? (
              <>
                Para seguir con el estudio en el plazo falta un <strong>{coa}</strong>. La persona puede agregarlo desde su
                enlace, o usted puede invitarlo aquí: se evalúa a ambos y el estudio se decide con los dos.{' '}
                <strong>{noEsFiador}</strong>
              </>
            ) : esGestor && interno ? (
              <>
                El estudio quedó condicionado. Puede invitar a un <strong>{coa}</strong>: se evalúa a ambos y el
                estudio se decide con los dos. <strong>{noEsFiador}</strong>
              </>
            ) : esGestor ? (
              <>
                El estudio está en revisión de Cofianza y no tiene que hacer nada para que avance. Si quiere reforzar el
                caso, puede invitar a un <strong>{coa}</strong>: se evalúa a ambos y el estudio se decide con los
                dos. <strong>{noEsFiador}</strong>
              </>
            ) : (
              <>
                Su estudio está en revisión con un analista de Cofianza; no tiene que hacer
                nada para que avance. Si quiere reforzar su caso, invite a un <strong>{coa}</strong>: se evalúa a
                los dos y el estudio se decide con ambos. <strong>{noEsFiador}</strong>
              </>
            )}
          </p>
          {conCondicion && (fechaLimite || cifra || seRechaza !== null) && (
            <ul className="mt-3 space-y-2 text-sm text-gray-800">
              {fechaLimite && (
                <li className="flex items-start gap-2">
                  <IconCalendar size={16} className="mt-0.5 shrink-0 text-amber-700" />
                  <span>Plazo: hasta el {fechaLimite}</span>
                </li>
              )}
              {cifra && (
                <li className="flex items-start gap-2">
                  <IconDollarSign size={16} className="mt-0.5 shrink-0 text-amber-700" />
                  <span>
                    Ingreso adicional que deben sumar entre los dos: {formatCurrency(cifra)}
                    <span className="mt-0.5 block text-xs text-gray-600">{ADVERTENCIA_INGRESO_ADICIONAL}</span>
                  </span>
                </li>
              )}
              {seRechaza !== null && (
                <li className="flex items-start gap-2">
                  <IconAlertTriangle size={16} className="mt-0.5 shrink-0 text-amber-700" />
                  <span>
                    {seRechaza
                      ? 'Si no lo agrega a tiempo: su estudio no podrá aprobarse.'
                      : 'Si no lo agrega a tiempo: una persona de nuestro equipo revisará su caso y le avisaremos el resultado.'}
                  </span>
                </li>
              )}
            </ul>
          )}
        </div>
      </div>

      {noSePuede ? (
        <p role="alert" className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          <IconAlertTriangle size={16} className="mt-0.5 shrink-0 text-amber-600" aria-hidden="true" />
          <span>{noSePuede}</span>
        </p>
      ) : !showForm ? (
        <button
          type="button"
          onClick={() => setShowForm(true)}
          className={
            botonPrincipal
              ? 'inline-flex min-h-10 items-center gap-2 px-4 text-sm font-semibold text-white bg-primary-700 rounded-lg hover:bg-primary-800 transition-colors shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-1'
              : 'inline-flex min-h-10 items-center gap-2 px-4 text-sm font-semibold text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500'
          }
        >
          {agrega ? 'Cargar al segundo firmante' : personaNueva ? 'Cargar a la persona nueva' : t(botonPrincipal ? 'Agregar coarrendatario' : 'Invitar a un coarrendatario')}
          <IconArrowRight size={16} aria-hidden="true" />
        </button>
      ) : (
        <div className={enModal ? 'space-y-3' : 'bg-white border border-amber-200 rounded-lg p-4 space-y-3'}>
          <p className="text-sm text-gray-700">
            {enModal
              ? 'Escriba los datos del segundo firmante. Le enviaremos una invitación a su correo y a su WhatsApp para que acepte y autorice su evaluación.'
              : initial?.nombre
              ? `Ya nos contó de ${initial.nombre}: complete sus datos y envíele la invitación.`
              : esGestor
                ? t('Escriba los datos del coarrendatario. Le enviaremos una invitación a su correo para que acepte y autorice su evaluación crediticia.')
                : 'Escriba los datos de la persona. Le enviaremos una invitación a su correo para que acepte y autorice su evaluación crediticia.'}
            {' '}Todos los campos son obligatorios.
          </p>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FormField id={idDe('nombre')} label="Nombre" value={nombre} error={errores.nombre} onChange={(v) => { setNombre(v); limpiar('nombre') }} />
            {/* Los dos, como en la cédula: van al contrato. A DataCrédito la API
                le manda solo el primero (primerApellidoDe, respeta los
                compuestos como «De La Hoz»). */}
            <FormField id={idDe('apellido')} label="Apellidos (como en la cédula)" value={apellido} error={errores.apellido} onChange={(v) => { setApellido(v); limpiar('apellido') }} />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-5">
            <div className="sm:col-span-2">
              <label htmlFor="coarrendatario-invite-form-tipo-doc" className="block text-xs font-medium text-gray-700 mb-1">Tipo de documento</label>
              <select id="coarrendatario-invite-form-tipo-doc"
                value={tipoDoc}
                onChange={(e) => {
              setTipoDoc(e.target.value as IInvitarCoarrendatarioInput['tipo_documento'])
              setNumDoc(documentoAlCambiarTipo(tipoDoc, e.target.value, numDoc))
            }}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
              >
                {TIPO_DOC_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-3">
              <FormField id={idDe('numDoc')} label="Número de documento" value={numDoc} error={errores.numDoc} onChange={(v) => { setNumDoc(documentoAlEscribir(tipoDoc, v)); limpiar('numDoc') }} inputMode={tecladoDocumento(tipoDoc)} />
            </div>
          </div>

          <FormField id={idDe('email')} label="Correo electrónico" type="email" value={email} error={errores.email} onChange={(v) => { setEmail(v); limpiar('email') }} enviando={submitting} />

          <PhoneInput
            label="Celular (WhatsApp): le llega la invitación también por ahí"
            value={telefono}
            onChange={(v) => { setTelefono(v); limpiar('telefono') }}
            error={errores.telefono}
          />

          <div className="flex flex-wrap gap-2 pt-1">
            <button
              onClick={handleInvitar}
              disabled={submitting}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-primary-700 rounded-lg hover:bg-primary-800 disabled:opacity-50 transition-colors min-h-10"
            >
              {submitting ? 'Enviando…' : 'Enviar invitación'}
            </button>
            <button
              onClick={() => (enModal ? enModal.onCancelar() : setShowForm(false))}
              disabled={submitting}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors min-h-10"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

export function FormField({
  id, label, value, onChange, error, type = 'text', inputMode, enviando,
}: {
  /** Un id por campo: el padre enfoca el primero con error. */
  id: string
  label: string; value: string; onChange: (v: string) => void; error?: string; type?: string
  inputMode?: React.HTMLAttributes<HTMLInputElement>['inputMode']
  /** Con el formulario en envío no se sugiere otro correo. */
  enviando?: boolean
}) {
  return (
    <div>
      <label htmlFor={id} className="block text-xs font-medium text-gray-700 mb-1">{label}</label>
      <input id={id}
        type={type}
        inputMode={inputMode}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={!!error}
        aria-describedby={error ? `${id}-error` : undefined}
        className={`w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 ${error ? 'border-red-300' : 'border-gray-300'}`}
      />
      {error && <p id={`${id}-error`} className="mt-1 text-xs text-red-600">{error}</p>}
      {type === 'email' && <SugerenciaCorreo correo={value} onUsar={onChange} disabled={enviando} />}
    </div>
  )
}
