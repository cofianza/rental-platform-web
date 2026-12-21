/**
 * Hook para manejar el estado del wizard de creacion de expedientes - HP-247
 */

'use client'

import { useState, useCallback, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import type { IInmueble } from '@/types/inmueble'
import type { ISolicitante, ISolicitanteCreateData } from '@/types/solicitante'
import { solicitanteService } from '@/services/solicitanteService'
import { expedienteService } from '@/services/expedienteService'
import { coarrendatarioService, type IInvitarCoarrendatarioInput } from '@/services/coarrendatarioService'
import { esNombreValido } from '@/components/expedientes/CoarrendatarioInviteForm'
import { ApiClientError } from '@/lib/api'
import { esPersonaJuridica } from '@/components/expedientes/wizard/constants'
import { MSG_DESTINACION_BLOQUEO } from '@/lib/destinacionInmueble'
import { useAuthStore } from '@/stores/auth.store'
import { inmuebleDeLaCartera } from '@/lib/carteraEstudio'
import { textoA7 } from '@/lib/vocabularioA7'

// ============================================
// Tipos del Wizard
// ============================================

export interface WizardStep1Data {
  inmueble: IInmueble | null
  hasActiveExpediente: boolean
  /** El canon supera el tope: solo avisa (Adenda de precios §7.1; antes bloqueaba, Flujo §4.4). */
  excedeTope?: boolean
  /**
   * Reporte Oficina Virtual, punto 8: el inmueble elegido es comercial o mixto y el
   * interruptor de la Gerencia está apagado: el estudio no se puede crear (Adenda de
   * precios §6.1). Llega así por el atajo «Evaluar candidato» de un inmueble.
   */
  destinacionBloqueada?: boolean
  /** Adenda 3 V2 §6.1: se puede agregar el coarrendatario desde el asistente. */
  coarrendatarioDesdeInicio?: boolean
  /** Estudio sin propiedad (solo Cofianza): canon objetivo y destinación en lugar del inmueble. */
  sinInmueble?: boolean
  canonObjetivo?: number
  destinacion?: 'vivienda' | 'comercial'
}

/** Coarrendatario desde el inicio: todos los campos obligatorios, también el celular. */
export type CoarrendatarioWizard = Required<IInvitarCoarrendatarioInput>

export interface WizardStep2Data {
  solicitante: ISolicitante | null
  isNewSolicitante: boolean
  formData: ISolicitanteCreateData | null
  /**
   * Inmueble del paso 1 (lo copia updateStep1): el §5.2 mide contra él si un
   * estudio vigente de esta persona se puede reutilizar.
   */
  inmuebleId?: string
  /**
   * El documento escrito ya tenía ficha con OTRO contacto: se cargó la ficha
   * (el enlace va a su contacto) y esto es lo que se escribió, para ofrecer
   * actualizarla. Mientras exista, «Siguiente» espera la decisión.
   */
  contactoPropuesto?: { email: string; telefono: string } | null
}

/** Flujo de Gerencia, modulo de estudios, §6: las tres formas de pago del estudio. */
export type FormaPagoEstudio = 'credito' | 'inmobiliaria' | 'prospecto'

export interface WizardStep3Data {
  /**
   * §6 "PASO 3 — CONFIGURACIÓN": "En este paso se define cómo se paga el
   * estudio. Existen tres opciones y el solicitante elige una." '' = sin
   * elegir todavía, que es lo único que impide avanzar al paso 4.
   */
  forma_pago: FormaPagoEstudio | ''
  notas: string
  analista_id: string
  /** Miembro de la inmobiliaria responsable (multi-tenant Fase 3.1). '' = sin asignar/auto. */
  miembro_responsable_id: string
  /** Nombre legible del miembro responsable (solo para mostrarlo en Confirmación). */
  miembro_responsable_nombre?: string
}

export interface WizardData {
  step1: WizardStep1Data
  step2: WizardStep2Data
  step3: WizardStep3Data
}

export interface WizardErrors {
  step1: Record<string, string>
  step2: Record<string, string>
  step3: Record<string, string>
}

// ============================================
// Estado inicial
// ============================================

const initialStep1: WizardStep1Data = {
  inmueble: null,
  hasActiveExpediente: false,
  excedeTope: false,
}

const initialStep2: WizardStep2Data = {
  solicitante: null,
  isNewSolicitante: false,
  formData: null,
}

const initialStep3: WizardStep3Data = {
  forma_pago: '',
  notas: '',
  analista_id: '',
  miembro_responsable_id: '',
  miembro_responsable_nombre: '',
}

const initialData: WizardData = {
  step1: initialStep1,
  step2: initialStep2,
  step3: initialStep3,
}

const initialErrors: WizardErrors = {
  step1: {},
  step2: {},
  step3: {},
}

// ============================================
// Borrador en sessionStorage
// ============================================

/**
 * PORQUÉ: el estado del asistente vive en memoria, así que tocar cualquier
 * pestaña del shell (o recargar) borraba un solicitante recién diligenciado sin
 * aviso. Guardamos un borrador por pestaña para poder ofrecer "continuar".
 * sessionStorage (no localStorage): datos personales que no deben sobrevivir al
 * cierre de la pestaña. Cerrar sesión lo borra (authService) y solo lo recupera
 * la cuenta que lo diligenció.
 */
const DRAFT_KEY = 'expediente_wizard_draft'

interface WizardDraft {
  /** La cuenta que lo diligenció: solo esa lo recupera. */
  userId?: string
  currentStep: number
  data: WizardData
}

/**
 * El borrador de ESTA cuenta, o null. Uno de otra cuenta (o sin dueño) se
 * borra: lleva datos personales de un tercero y no puede pasar a quien entre
 * después en la misma pestaña. Sin la cuenta cargada no se decide nada.
 */
function leerBorrador(userId: string | undefined): WizardDraft | null {
  if (!userId) return null
  try {
    const raw = sessionStorage.getItem(DRAFT_KEY)
    if (!raw) return null
    const draft = JSON.parse(raw) as WizardDraft
    if (draft?.userId !== userId || !draft?.data?.step1) {
      sessionStorage.removeItem(DRAFT_KEY)
      return null
    }
    return draft
  } catch {
    return null
  }
}

// ============================================
// Validadores
// ============================================

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
// Celular colombiano (con o sin +57) — atajo local.
const PHONE_CO_REGEX = /^(\+57)?3\d{9}$/
// Cualquier número internacional en E.164: '+' + código de país + 7 a 14 dígitos.
const PHONE_INTL_REGEX = /^\+\d{8,15}$/

/** Acepta celular CO local (3XXXXXXXXX) o internacional con código de país (+52...). */
function isValidPhone(raw: string): boolean {
  const limpio = raw.replace(/[\s-]/g, '')
  return PHONE_CO_REGEX.test(limpio) || PHONE_INTL_REGEX.test(limpio)
}

/**
 * Flujo §5.1: celular y correo del solicitante son obligatorios — el enlace
 * de autorización va por WhatsApp con copia al correo. Aplica también al
 * solicitante YA REGISTRADO: una ficha vieja puede no tenerlos. Mismo
 * predicado que `canProceed` usa para el solicitante nuevo.
 */
export function solicitanteTieneContacto(
  s: { email?: string | null; telefono?: string | null } | null | undefined,
): boolean {
  return !!s && !!s.telefono?.trim() && EMAIL_REGEX.test(s.email ?? '')
}

export const MSG_SOLICITANTE_SIN_CONTACTO =
  'El arrendatario necesita celular y correo para recibir la solicitud. Use Editar para completarlos.'

/** Celular comparable: solo dígitos y sin el 57 de Colombia delante. */
const celularComparable = (t?: string | null) => (t ?? '').replace(/\D/g, '').replace(/^57(?=\d{10}$)/, '')

/**
 * §5.2 + §5.1: el documento escrito ya tiene ficha en esta cartera. Se usa la
 * ficha (una persona, una ficha) y, si lo escrito trae otro contacto, se guarda
 * para ofrecer actualizarla antes de confirmar: el enlace va al contacto de la
 * ficha, no a lo que se tecleó.
 */
export function step2ConFicha(
  ficha: ISolicitante,
  escrito?: Pick<ISolicitanteCreateData, 'email' | 'telefono'> | null,
): Partial<WizardStep2Data> {
  const email = escrito?.email?.trim() ?? ''
  const telefono = escrito?.telefono?.trim() ?? ''
  const distinto =
    (!!email && email.toLowerCase() !== (ficha.email ?? '').trim().toLowerCase()) ||
    (!!telefono && celularComparable(telefono) !== celularComparable(ficha.telefono))
  return {
    solicitante: ficha,
    isNewSolicitante: false,
    formData: null,
    contactoPropuesto: distinto ? { email, telefono } : null,
  }
}

function validateStep1(data: WizardStep1Data): Record<string, string> {
  const errors: Record<string, string> = {}

  if (data.sinInmueble) {
    if (!data.canonObjetivo || data.canonObjetivo <= 0) errors.canonObjetivo = 'Indique el canon objetivo'
    if (!data.destinacion) errors.destinacion = 'Elija vivienda o comercial'
    return errors
  }
  if (!data.inmueble) {
    errors.inmueble = 'Debe seleccionar un inmueble'
  } else if (data.destinacionBloqueada) {
    errors.inmueble = MSG_DESTINACION_BLOQUEO
  }

  return errors
}

function validateStep2(data: WizardStep2Data): Record<string, string> {
  const errors: Record<string, string> = {}

  // Si no hay solicitante existente ni es nuevo
  if (!data.solicitante && !data.isNewSolicitante) {
    errors.solicitante = 'Debe buscar o crear un arrendatario'
    return errors
  }

  // §5.1 sobre un solicitante existente: sin celular válido y correo no hay
  // a dónde mandar el enlace. El formato se exige igual que al crearlo.
  if (data.solicitante) {
    const s = data.solicitante
    if (!solicitanteTieneContacto(s) || !isValidPhone(s.telefono ?? '')) {
      errors.solicitante = MSG_SOLICITANTE_SIN_CONTACTO
      return errors
    }
  }

  // Si es nuevo solicitante, validar formulario
  if (data.isNewSolicitante && data.formData) {
    const form = data.formData

    if (!form.tipo_persona) {
      errors.tipo_persona = 'Tipo de persona requerido'
    }
    if (!form.nombre?.trim()) {
      errors.nombre = 'Nombre requerido'
    }
    if (!form.apellido?.trim()) {
      errors.apellido = 'Apellido requerido'
    }
    if (!form.tipo_documento) {
      errors.tipo_documento = 'Tipo de documento requerido'
    }
    if (!form.numero_documento?.trim()) {
      errors.numero_documento = 'Número de documento requerido'
    }
    if (!form.email?.trim()) {
      errors.email = 'Correo requerido'
    } else if (!EMAIL_REGEX.test(form.email)) {
      errors.email = 'Correo inválido'
    }
    if (!form.telefono?.trim()) {
      errors.telefono = 'Escriba el celular: ahí le llega por WhatsApp la solicitud de autorización.'
    } else if (!isValidPhone(form.telefono)) {
      errors.telefono = 'Celular colombiano (3XXXXXXXXX) o internacional con código de país (ej. +52 1234567890)'
    }
  }

  return errors
}

/** Mismos criterios que la invitación del panel, más el celular (le llega por WhatsApp). */
export function validateCoarrendatario(
  c: CoarrendatarioWizard,
  titular: { email?: string | null; numero_documento?: string | null } | null,
): Record<string, string> {
  const errors: Record<string, string> = {}
  if (!c.nombre.trim()) errors.nombre = 'Escriba el nombre.'
  else if (!esNombreValido(c.nombre.trim())) errors.nombre = 'El nombre solo puede tener letras.'
  if (!c.apellido.trim()) errors.apellido = 'Escriba el primer apellido.'
  else if (!esNombreValido(c.apellido.trim())) errors.apellido = 'El apellido solo puede tener letras.'
  if (!c.numero_documento.trim()) errors.numero_documento = 'Escriba el número de documento.'
  else if (titular?.numero_documento && c.numero_documento.replace(/\D/g, '') === titular.numero_documento.replace(/\D/g, ''))
    errors.numero_documento = 'Es el documento del arrendatario: escriba el del segundo firmante.'
  if (!c.email.trim()) errors.email = 'Escriba el correo: ahí le llega la invitación.'
  else if (!EMAIL_REGEX.test(c.email.trim())) errors.email = 'Revise el correo: parece incompleto.'
  else if (titular?.email && c.email.trim().toLowerCase() === titular.email.trim().toLowerCase())
    errors.email = 'Es el correo del arrendatario: escriba el del segundo firmante.'
  if (!c.telefono.trim()) errors.telefono = 'Escriba el celular: ahí le llega la invitación por WhatsApp.'
  else if (!isValidPhone(c.telefono)) errors.telefono = 'Celular colombiano (3XXXXXXXXX) o internacional con código de país'
  return errors
}

function validateStep3(data: WizardStep3Data): Record<string, string> {
  const errors: Record<string, string> = {}

  if (!data.forma_pago) {
    errors.forma_pago = 'Elija quién paga el estudio'
  }

  if (data.notas && data.notas.length > 5000) {
    errors.notas = 'Las notas no deben exceder 5000 caracteres'
  }

  return errors
}

// ============================================
// Hook principal
// ============================================

export function useExpedienteWizard() {
  const router = useRouter()

  // Estado del wizard
  const [currentStep, setCurrentStep] = useState(1)
  const [data, setData] = useState<WizardData>(initialData)
  const [errors, setErrors] = useState<WizardErrors>(initialErrors)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  // 3.1: si el solicitante ya tiene un expediente activo para este inmueble, el
  // backend devuelve el expediente existente para que ofrezcamos "Ver expediente".
  const [existingExpediente, setExistingExpediente] = useState<{ id: string; numero: string | null } | null>(null)
  // Adenda 3 V2 §6.1: coarrendatario desde el inicio (null = sin coarrendatario).
  // Fuera de `data` a propósito: no va al borrador del navegador (datos de un tercero).
  const [coarrendatario, setCoarrendatario] = useState<CoarrendatarioWizard | null>(null)
  const [coaErrors, setCoaErrors] = useState<Record<string, string>>({})
  // Sin propiedad no hay coarrendatario en v1 (canal sin inmobiliaria).
  const conCoarrendatario = !!data.step1.coarrendatarioDesdeInicio && !data.step1.sinInmueble && !!coarrendatario
  const titularDelPaso2 = data.step2.solicitante ?? data.step2.formData
  const rol = useAuthStore((st) => st.user?.rol)
  const userId = useAuthStore((st) => st.user?.id)
  const inmuebleCarteraId = inmuebleDeLaCartera(data.step1, rol)

  // ============================================
  // Borrador (anti-pérdida de datos)
  // ============================================

  // "Hay algo que perder": inmueble elegido, solicitante elegido o formulario
  // de solicitante nuevo empezado.
  const hayDatos = !!data.step1.inmueble || !!data.step1.canonObjetivo || !!data.step2.solicitante || !!data.step2.formData

  const clearDraft = useCallback(() => {
    try {
      sessionStorage.removeItem(DRAFT_KEY)
    } catch {
      // Modo privado / storage bloqueado: sin borrador, todo lo demás sigue igual.
    }
  }, [])

  useEffect(() => {
    if (!hayDatos || !userId) return
    try {
      sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ userId, currentStep, data } satisfies WizardDraft))
    } catch {
      // Cuota llena o storage bloqueado: el asistente funciona igual, solo que
      // sin red de seguridad.
    }
  }, [hayDatos, userId, currentStep, data])

  /** Restaura el borrador guardado. Devuelve false si no había o no se pudo leer. */
  const restoreDraft = useCallback((): boolean => {
    try {
      const draft = leerBorrador(userId)
      if (!draft) return false
      setData({
        step1: { ...initialStep1, ...draft.data.step1 },
        step2: { ...initialStep2, ...draft.data.step2 },
        step3: { ...initialStep3, ...draft.data.step3 },
      })
      setCurrentStep(draft.currentStep >= 1 && draft.currentStep <= 4 ? draft.currentStep : 1)
      return true
    } catch {
      return false
    }
  }, [userId])

  /** true si hay un borrador de esta cuenta que ofrecer (sin restaurarlo todavía). */
  const hasDraft = useCallback((): boolean => !!leerBorrador(userId), [userId])

  // ============================================
  // Navegacion
  // ============================================

  const goToStep = useCallback((step: number) => {
    if (step >= 1 && step <= 4) {
      setCurrentStep(step)
    }
  }, [])

  const nextStep = useCallback(async () => {
    // Validar paso actual
    let stepErrors: Record<string, string> = {}

    if (currentStep === 1) {
      stepErrors = validateStep1(data.step1)
      setErrors(prev => ({ ...prev, step1: stepErrors }))
    } else if (currentStep === 2) {
      stepErrors = validateStep2(data.step2)
      setErrors(prev => ({ ...prev, step2: stepErrors }))
      const errCoa = conCoarrendatario ? validateCoarrendatario(coarrendatario!, titularDelPaso2) : {}
      setCoaErrors(errCoa)
      if (Object.keys(errCoa).length > 0) return false
    } else if (currentStep === 3) {
      stepErrors = validateStep3(data.step3)
      setErrors(prev => ({ ...prev, step3: stepErrors }))
    }

    // Si hay errores, no avanzar
    if (Object.keys(stepErrors).length > 0) {
      return false
    }

    // §5.2: «Crear arrendatario» con un documento que ya tiene ficha. Antes se
    // seguía y el API reutilizaba la ficha en silencio, con su contacto viejo.
    // Si la búsqueda falla se sigue: el envío vuelve a mirarlo (submitExpediente).
    if (currentStep === 2 && data.step2.isNewSolicitante && data.step2.formData) {
      const form = data.step2.formData
      const ficha = await solicitanteService
        .searchByDocument(form.tipo_documento, form.numero_documento.trim(), inmuebleCarteraId)
        .catch(() => null)
      if (ficha) {
        setData(prev => ({ ...prev, step2: { ...prev.step2, ...step2ConFicha(ficha, form) } }))
        toast.info('Esta persona ya estaba registrada: usamos su ficha. Revise su contacto antes de continuar.')
        return false
      }
    }

    // Avanzar
    if (currentStep < 4) {
      setCurrentStep(prev => prev + 1)
      return true
    }
    return false
  }, [currentStep, data, conCoarrendatario, coarrendatario, titularDelPaso2, inmuebleCarteraId])

  const prevStep = useCallback(() => {
    if (currentStep > 1) {
      setCurrentStep(prev => prev - 1)
    }
  }, [currentStep])

  // ============================================
  // Actualizacion de datos
  // ============================================

  const updateStep1 = useCallback((newData: Partial<WizardStep1Data>) => {
    setData(prev => ({
      ...prev,
      step1: { ...prev.step1, ...newData },
      // El paso 2 no recibe el paso 1: el §5.2 necesita saber qué propiedad es.
      step2:
        newData.inmueble !== undefined
          ? { ...prev.step2, inmuebleId: newData.inmueble?.id }
          : prev.step2,
    }))
    // Limpiar errores del campo actualizado
    if (newData.inmueble !== undefined || newData.canonObjetivo !== undefined || newData.destinacion !== undefined || newData.sinInmueble !== undefined) {
      setErrors(prev => ({ ...prev, step1: {} }))
    }
  }, [])

  const updateStep2 = useCallback((newData: Partial<WizardStep2Data>) => {
    setData(prev => ({
      ...prev,
      step2: {
        ...prev.step2,
        // Otro solicitante (o ninguno): el contacto propuesto era del anterior.
        ...(newData.solicitante !== undefined ? { contactoPropuesto: null } : {}),
        ...newData,
      },
    }))
  }, [])

  const updateStep2Field = useCallback((field: string, value: unknown) => {
    setData(prev => ({
      ...prev,
      step2: {
        ...prev.step2,
        formData: {
          ...prev.step2.formData,
          [field]: value
        } as ISolicitanteCreateData
      }
    }))
    // Limpiar error del campo
    if (errors.step2[field]) {
      setErrors(prev => {
        const newStep2 = { ...prev.step2 }
        delete newStep2[field]
        return { ...prev, step2: newStep2 }
      })
    }
  }, [errors.step2])

  const updateStep3 = useCallback((newData: Partial<WizardStep3Data>) => {
    setData(prev => ({
      ...prev,
      step3: { ...prev.step3, ...newData }
    }))
    // Limpiar errores
    setErrors(prev => ({ ...prev, step3: {} }))
  }, [])

  // ============================================
  // Validacion
  // ============================================

  const validateCurrentStep = useCallback((): boolean => {
    let stepErrors: Record<string, string> = {}

    if (currentStep === 1) {
      stepErrors = validateStep1(data.step1)
      setErrors(prev => ({ ...prev, step1: stepErrors }))
    } else if (currentStep === 2) {
      stepErrors = validateStep2(data.step2)
      setErrors(prev => ({ ...prev, step2: stepErrors }))
    } else if (currentStep === 3) {
      stepErrors = validateStep3(data.step3)
      setErrors(prev => ({ ...prev, step3: stepErrors }))
    }

    return Object.keys(stepErrors).length === 0
  }, [currentStep, data])

  const canProceed = useCallback((): boolean => {
    if (currentStep === 1) {
      // §4.4: el flujo se detiene aqui, antes de capturar al prospecto y de
      // crear nada. Antes se validaba solo al enviar: el gestor recorria los
      // cuatro pasos para chocar al final con un expediente ya creado.
      // Adenda de precios §7.1: el canon sobre el tope ya no detiene el paso 1 (solo avisa).
      return data.step1.sinInmueble
        ? !!data.step1.canonObjetivo && data.step1.canonObjetivo > 0 && !!data.step1.destinacion
        : !!data.step1.inmueble && !data.step1.destinacionBloqueada
    }
    if (currentStep === 2) {
      // El coarrendatario, si se agregó, con todos sus campos (el formato se valida al pulsar «Siguiente»).
      if (conCoarrendatario && Object.values(coarrendatario!).some((v) => !v.trim())) return false
      // §5.1: un solicitante ya registrado también necesita celular y correo,
      // y si se escribió otro contacto hay que decidir cuál vale.
      if (data.step2.solicitante) {
        // Punto 3 (2026-09-25): persona jurídica/NIT no se estudia (409 en la API).
        return !data.step2.contactoPropuesto && solicitanteTieneContacto(data.step2.solicitante)
          && !esPersonaJuridica(data.step2.solicitante)
      }
      if (data.step2.isNewSolicitante && data.step2.formData) {
        const form = data.step2.formData
        return !!(
          form.tipo_persona &&
          form.nombre?.trim() &&
          form.apellido?.trim() &&
          form.tipo_documento &&
          form.numero_documento?.trim() &&
          form.telefono?.trim() &&
          // Solo que haya correo: el formato lo valida validateStep2 al pulsar
          // «Siguiente» y lo dice bajo el campo (con el botón gris no había cómo).
          form.email?.trim() &&
          !esPersonaJuridica(form)
        )
      }
      return false
    }
    if (currentStep === 3) {
      // §6: elegir la forma de pago es obligatorio — es lo que decide qué se
      // dispara al confirmar. Las notas y el responsable siguen siendo opcionales.
      return !!data.step3.forma_pago
    }
    return true
  }, [currentStep, data, conCoarrendatario, coarrendatario])

  // ============================================
  // Submit
  // ============================================

  const submitExpediente = useCallback(async (): Promise<string | null> => {
    // El estudio se crea antes de iniciarlo: sin forma de pago válida quedaba
    // creado (y el coarrendatario invitado) pero sin habilitar. Se revisa antes
    // de crear nada.
    const errores3 = validateStep3(data.step3)
    if (Object.keys(errores3).length > 0) {
      setErrors(prev => ({ ...prev, step3: errores3 }))
      setCurrentStep(3)
      toast.error(Object.values(errores3)[0])
      return null
    }

    setIsSubmitting(true)
    setSubmitError(null)
    setExistingExpediente(null)

    try {
      let solicitanteId = data.step2.solicitante?.id

      // Si es nuevo solicitante, crearlo primero. Si el documento ya existía,
      // el backend reutiliza la ficha (3.1) y avisamos al gestor para que
      // verifique los datos y las solicitudes previas de esa persona.
      if (data.step2.isNewSolicitante && data.step2.formData) {
        const newSolicitante = await solicitanteService.createSolicitante(data.step2.formData, inmuebleCarteraId)
        solicitanteId = newSolicitante.id
        // Carrera (la ficha apareció después de «Siguiente») con otro contacto:
        // no se crea el estudio, porque el enlace saldría al contacto viejo.
        const conFicha = newSolicitante.reutilizado ? step2ConFicha(newSolicitante, data.step2.formData) : null
        if (conFicha?.contactoPropuesto) {
          setData(prev => ({ ...prev, step2: { ...prev.step2, ...conFicha } }))
          setCurrentStep(2)
          toast.warning('Esta persona ya estaba registrada con otro contacto. Confirme cuál usar antes de enviar.', { duration: 8000 })
          return null
        }
        if (newSolicitante.reutilizado) {
          toast.warning(
            'Esta persona ya estaba registrada; reutilizamos su ficha. Revise sus datos y sus estudios previos por si este es uno nuevo.',
            { duration: 8000 },
          )
        }
      }

      if (!solicitanteId) {
        throw new Error('No se pudo obtener el ID del arrendatario')
      }

      // Crear expediente
      const expediente = await expedienteService.createExpediente({
        ...(data.step1.sinInmueble
          ? { canon_objetivo_cop: data.step1.canonObjetivo, destinacion_objetivo: data.step1.destinacion }
          : { inmueble_id: data.step1.inmueble!.id }),
        solicitante_id: solicitanteId,
        analista_id: data.step3.analista_id || undefined,
        miembro_responsable_id: data.step3.miembro_responsable_id || undefined,
        notas: data.step3.notas || undefined,
      })

      // Adenda 3 V2 §6.1: el coarrendatario se invita ANTES de pedir la
      // autorización del titular (cada uno se consulta apenas autoriza). Si no
      // se pudo, no se inicia: el gestor lo corrige en el estudio y elige ahí
      // la forma de pago.
      if (conCoarrendatario) {
        const c = coarrendatario!
        try {
          await coarrendatarioService.invitar(expediente.id, {
            nombre: c.nombre.trim(),
            apellido: c.apellido.trim(),
            tipo_documento: c.tipo_documento,
            numero_documento: c.numero_documento.trim(),
            email: c.email.trim(),
            telefono: c.telefono.trim(),
          })
        } catch (coaErr) {
          const detalle = (coaErr instanceof ApiClientError ? textoA7(coaErr.message) : 'Error desconocido').replace(/\.$/, '')
          const nombreTitular = (data.step2.solicitante ?? data.step2.formData)?.nombre?.trim() || 'la persona'
          toast.warning(
            `Creamos el estudio, pero no pudimos invitar al segundo firmante: ${detalle}. A ${nombreTitular} todavía no le enviamos nada: invite al segundo firmante desde el estudio y elija ahí quién paga.`,
            { duration: 12000 },
          )
          clearDraft()
          router.push(`/expedientes/${expediente.id}`)
          return expediente.id
        }
      }

      // §7 "PASO 4 — CONFIRMACIÓN": "Al enviar, el sistema genera un enlace
      // único e irrepetible y lo remite por WhatsApp al celular registrado,
      // con copia al correo electrónico. El estudio queda en estado ESPERANDO
      // AUTORIZACIÓN." Eso lo hace iniciarEstudio en UNA llamada.
      //
      // Si esta segunda llamada falla, el expediente YA existe: perderlo sería
      // peor que entrar sin estudio, así que navegamos igual y le decimos al
      // gestor qué le quedó pendiente (puede elegir el pago desde el panel).
      try {
        const inicio = await expedienteService.iniciarEstudio(expediente.id, {
          forma_pago: data.step3.forma_pago as FormaPagoEstudio,
          notas: data.step3.notas || undefined,
        })
        // Opción B (Adenda 2 §7): el gestor paga ya en Mercado Pago. Al volver,
        // /pago/resultado concilia el pago y lo trae de vuelta al estudio.
        if (inicio.payment_link_url) {
          clearDraft()
          toast.success('Estudio creado. Lo llevamos a Mercado Pago para pagarlo.')
          window.location.assign(inicio.payment_link_url)
          return expediente.id
        }
        // La respuesta de iniciarEstudio ({ expediente, estudio, forma_pago,
        // cita_omitida }) no confirma ninguna entrega — ni WhatsApp/correo ni
        // el enlace de pago de la opción C: la API los manda fire-and-forget.
        // No se afirma lo que no se sabe.
        toast.success('Estudio creado. Le avisamos cuando el prospecto autorice.')
      } catch (inicioErr) {
        const detalle = (inicioErr instanceof ApiClientError ? textoA7(inicioErr.message) : 'Error desconocido').replace(/\.$/, '')
        toast.warning(
          `Creamos el estudio, pero la solicitud no se terminó de enviar: ${detalle}. En el estudio, elija de nuevo quién paga para enviarla.`,
          { duration: 10000 },
        )
      }

      // El estudio ya existe: el borrador dejó de tener sentido y no debe
      // ofrecerse "continuar" con datos ya enviados.
      clearDraft()
      router.push(`/expedientes/${expediente.id}`)

      return expediente.id
    } catch (err) {
      let message = 'Error al crear estudio'

      if (err instanceof ApiClientError) {
        // Manejar errores especificos del backend
        if (err.code === 'INMUEBLE_CON_EXPEDIENTE_ACTIVO') {
          // Flujo §4.2: tener otro expediente/estudio en curso ya NO es motivo
          // para mandar al gestor a otro inmueble — varios candidatos se
          // evalúan en paralelo sobre la misma propiedad. Lo que sí sigue
          // bloqueando es duplicar el MISMO solicitante sobre el MISMO
          // inmueble, que es lo que este error protege.
          message = 'Este arrendatario ya tiene un estudio activo para este inmueble. Abra el existente en vez de crear otro.'
        } else if (err.code === 'INMUEBLE_RESERVADO' || err.code === 'INMUEBLE_YA_RESERVADO') {
          // La propiedad se comprometió con un candidato aprobado que ya va
          // camino al contrato: es el único bloqueo por inmueble que queda.
          message = err.message
        } else {
          message = err.message
        }
        // Revisión del 1-dic: la persona elegida es ficha de OTRA cartera, de una inmobiliaria o de un propietario (un
        // estudio anterior o un inmueble cambiado en el paso 1). Se vuelve al paso 2: si ya está en la cartera de este
        // inmueble se usa esa ficha; si no, el formulario con su documento (el contacto de la otra cartera no se copia).
        if (err.code === 'SOLICITANTE_DE_OTRA_CARTERA') {
          const otra = data.step2.solicitante ?? data.step2.formData
          const tipo = otra?.tipo_documento ?? 'cc'
          const numero = otra?.numero_documento ?? ''
          const enEstaCartera = numero
            ? await solicitanteService.searchByDocument(tipo, numero, inmuebleCarteraId).catch(() => null)
            : null
          setData(prev => ({
            ...prev,
            step2: enEstaCartera
              ? { ...prev.step2, ...step2ConFicha(enEstaCartera) }
              : {
                  ...prev.step2,
                  solicitante: null,
                  isNewSolicitante: true,
                  contactoPropuesto: null,
                  formData: {
                    tipo_persona: otra?.tipo_persona ?? 'natural',
                    nombre: '',
                    apellido: '',
                    tipo_documento: tipo,
                    numero_documento: numero,
                    email: '',
                    telefono: '',
                  },
                },
          }))
          setCurrentStep(2)
          toast.warning(
            enEstaCartera
              ? 'Esta persona ya está registrada con el dueño de este inmueble: usamos esa ficha. Revise su contacto antes de continuar.'
              : 'Esta persona está registrada en la cartera de otra inmobiliaria o de otro propietario. Complete sus datos para registrarla en la cartera del dueño de este inmueble.',
            { duration: 8000 },
          )
          return null
        }
        // 3.1: el backend adjunta el expediente activo existente → guardamos su
        // id/numero para ofrecer "Ver expediente" en la confirmación.
        if (err.code === 'EXPEDIENTE_ACTIVO_DUPLICADO') {
          const det = err.details as unknown as { expediente_id?: string; expediente_numero?: string | null } | undefined
          if (det?.expediente_id) {
            setExistingExpediente({ id: det.expediente_id, numero: det.expediente_numero ?? null })
          }
        }
      } else if (err instanceof Error) {
        message = err.message
      }

      // Los errores de la API aún dicen «solicitante».
      message = textoA7(message)
      setSubmitError(message)
      toast.error(message)
      return null
    } finally {
      setIsSubmitting(false)
    }
  }, [data, router, clearDraft, conCoarrendatario, coarrendatario, inmuebleCarteraId])

  // ============================================
  // Reset
  // ============================================

  const resetWizard = useCallback(() => {
    setCurrentStep(1)
    setData(initialData)
    setErrors(initialErrors)
    setIsSubmitting(false)
    setSubmitError(null)
    setExistingExpediente(null)
    setCoarrendatario(null)
    setCoaErrors({})
    clearDraft()
  }, [clearDraft])

  // ============================================
  // Return
  // ============================================

  return {
    // Estado
    currentStep,
    data,
    errors,
    isSubmitting,
    submitError,
    existingExpediente,
    /** Hay algo diligenciado que se perdería al salir. */
    hayDatos,

    // Borrador
    hasDraft,
    restoreDraft,
    clearDraft,

    // Navegacion
    goToStep,
    nextStep,
    prevStep,

    // Actualizacion
    updateStep1,
    updateStep2,
    updateStep2Field,
    updateStep3,

    // Validacion
    validateCurrentStep,
    canProceed,

    // Coarrendatario desde el inicio (Adenda 3 V2 §6.1)
    coarrendatario,
    setCoarrendatario,
    coaErrors,
    setCoaErrors,

    // Submit
    submitExpediente,

    // Cofianza: el inmueble en cuya cartera se busca y registra a la persona (undefined: nada cambia)
    inmuebleCarteraId,

    // Reset
    resetWizard,
  }
}
