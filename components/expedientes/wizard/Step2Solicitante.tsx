/**
 * Step2Solicitante - HP-247
 * Paso 2: Buscar o crear solicitante
 */

'use client'

import { useState, useCallback, useEffect, useRef } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import {
  IconSearch,
  IconLoader,
  IconCheck,
  IconX,
  IconPlus,
  IconPencil,
  IconFileCheck,
  IconArrowRight,
  IconAlertTriangle,
} from '@/components/icons'
import { PhoneInput } from '@/components/ui/PhoneInput'
import { SugerenciaCorreo } from '@/components/ui/SugerenciaCorreo'
import { MunicipioCombobox } from '@/components/registro/MunicipioCombobox'
import { useAuthStore } from '@/stores/auth.store'
import { solicitanteService } from '@/services/solicitanteService'
import { estudioService, type IEstudioVigente } from '@/services/estudioService'
import type { ISolicitante, ISolicitanteCreateData, TipoDocumento } from '@/types/solicitante'
import {
  solicitanteTieneContacto,
  step2ConFicha,
  MSG_SOLICITANTE_SIN_CONTACTO,
  type WizardStep2Data,
} from '@/hooks/useExpedienteWizard'
import {
  WIZARD_MESSAGES,
  TIPO_PERSONA_OPTIONS,
  TIPO_DOCUMENTO_OPTIONS,
  NIVEL_EDUCATIVO_OPTIONS,
  MSG_PERSONA_JURIDICA,
  esPersonaJuridica,
} from './constants'
import { cn, formatNumeroEstudio } from '@/lib/utils'
import { textoA7 } from '@/lib/vocabularioA7'
import { documentoAlCambiarTipo, documentoAlEscribir, tecladoDocumento } from '@/lib/documentoIdentidad'

interface Step2SolicitanteProps {
  data: WizardStep2Data
  errors: Record<string, string>
  onUpdate: (data: Partial<WizardStep2Data>) => void
  onUpdateField: (field: string, value: unknown) => void
  /**
   * Avisa al wizard padre cuando el formulario de edición de solicitante tiene
   * cambios SIN guardar. El padre lo usa para bloquear "Siguiente" y forzar
   * que el usuario guarde (o cancele) antes de avanzar.
   */
  onEditingDirtyChange?: (dirty: boolean) => void
  /**
   * Cofianza: el inmueble del estudio. La búsqueda por documento va a la cartera de ese inmueble (su inmobiliaria o
   * su propietario), no a la de otra inmobiliaria. undefined para los demás roles y el estudio sin propiedad.
   */
  inmuebleCarteraId?: string
}

// §5.2: el aviso de estudio vigente dice qué tan viejo es y qué salió, para decidir sin abrirlo.
const ROTULO_RESULTADO: Record<string, string> = {
  aprobado: 'aprobado',
  rechazado: 'no aprobado',
  condicionado: 'en revisión o con condición',
}

export function Step2Solicitante({
  data,
  errors,
  onUpdate,
  onUpdateField,
  onEditingDirtyChange,
  inmuebleCarteraId,
}: Step2SolicitanteProps) {
  // El mismo botón tiene otro nombre en la pantalla de Cofianza (la tarjeta de la evaluación).
  const esGestor = useAuthStore((st) => st.user?.rol === 'inmobiliaria' || st.user?.rol === 'propietario')
  // Estado local para busqueda. Default 'cc' (cédula): el caso 90% en Colombia,
  // así el usuario solo escribe el número y busca — un clic menos.
  const [searchTipoDoc, setSearchTipoDoc] = useState<TipoDocumento | ''>('cc')
  const [searchNumDoc, setSearchNumDoc] = useState('')
  const [isSearching, setIsSearching] = useState(false)
  const [searchError, setSearchError] = useState<string | null>(null)
  // §5.2: "Si ya existe un estudio vigente para ese mismo número de documento,
  // el sistema lo informa y ofrece consultarlo o reutilizarlo, en lugar de
  // crear uno nuevo y cobrarlo."
  const [estudioVigente, setEstudioVigente] = useState<IEstudioVigente | null>(null)
  // Solicitantes que esta inmobiliaria/propietario ya registró — para elegir
  // rápido sin escribir el documento. El backend los scopea por creado_por.
  const [recientes, setRecientes] = useState<ISolicitante[]>([])

  useEffect(() => {
    let active = true
    // Cofianza: los de la cartera del inmueble del estudio, no los últimos de cualquier inmobiliaria.
    solicitanteService
      .list({ limit: 6, inmuebleId: inmuebleCarteraId })
      .then((rows) => { if (active) setRecientes(rows) })
      .catch(() => { /* silencioso: el quick-pick es opcional */ })
    return () => { active = false }
  }, [inmuebleCarteraId])

  const handleSelectReciente = (s: ISolicitante) => {
    onUpdate({ solicitante: s, isNewSolicitante: false, formData: null })
  }

  // §5.2 también al elegir del quick-pick, al seleccionar uno existente o al
  // volver de un borrador: la búsqueda por documento no es el único camino.
  const inmuebleId = data.inmuebleId
  const consultarVigente = useCallback((tipo: string, numero: string) => {
    estudioService
      .buscarVigentePorDocumento(tipo, numero, inmuebleId)
      .then(setEstudioVigente)
      .catch(() => setEstudioVigente(null))
  }, [inmuebleId])
  // Documento ya consultado, para no repetir la llamada que handleSearch
  // hace en paralelo cuando el solicitante existe.
  const vigenteDocRef = useRef<string | null>(null)
  useEffect(() => {
    const s = data.solicitante
    if (!s) {
      vigenteDocRef.current = null
      return
    }
    const key = `${s.tipo_documento}:${s.numero_documento}`
    if (vigenteDocRef.current === key) return
    vigenteDocRef.current = key
    setEstudioVigente(null)
    consultarVigente(s.tipo_documento, s.numero_documento)
  }, [data.solicitante, consultarVigente])

  // Edición de un solicitante existente (PATCH inmediato). Estado local: no toca
  // el wizard hasta guardar; al guardar, reemplaza el solicitante seleccionado.
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editForm, setEditForm] = useState<ISolicitanteCreateData | null>(null)
  // Snapshot de los datos al abrir la edición — para saber si hay cambios sin
  // guardar (comparando contra el form actual) y mostrar el aviso.
  const [editBaseline, setEditBaseline] = useState<ISolicitanteCreateData | null>(null)
  const [isSavingEdit, setIsSavingEdit] = useState(false)
  const [editError, setEditError] = useState<string | null>(null)

  // ¿El form de edición difiere del original? (false si volvió a su valor inicial)
  const isEditDirty =
    !!editForm && !!editBaseline && JSON.stringify(editForm) !== JSON.stringify(editBaseline)

  // Avisar al wizard padre del estado "cambios sin guardar" para que bloquee
  // "Siguiente". Al desmontar (o salir de la edición) se limpia.
  useEffect(() => {
    onEditingDirtyChange?.(isEditDirty)
    return () => onEditingDirtyChange?.(false)
  }, [isEditDirty, onEditingDirtyChange])

  const handleEditExisting = (s: ISolicitante) => {
    setEditError(null)
    setEditingId(s.id)
    const initial: ISolicitanteCreateData = {
      tipo_persona: s.tipo_persona,
      nombre: s.nombre,
      apellido: s.apellido,
      tipo_documento: s.tipo_documento,
      numero_documento: s.numero_documento,
      email: s.email,
      telefono: s.telefono ?? undefined,
      direccion: s.direccion ?? undefined,
      departamento: s.departamento ?? undefined,
      ciudad: s.ciudad ?? undefined,
      ocupacion: s.ocupacion ?? undefined,
      actividad_economica: s.actividad_economica ?? undefined,
      empresa: s.empresa ?? undefined,
      ingresos_mensuales: s.ingresos_mensuales ?? undefined,
      nivel_educativo: s.nivel_educativo ?? undefined,
      parentesco: s.parentesco ?? undefined,
    }
    setEditForm(initial)
    setEditBaseline(initial)
  }

  const handleCancelEdit = () => {
    setEditingId(null)
    setEditForm(null)
    setEditBaseline(null)
    setEditError(null)
  }

  const handleSaveEdit = async () => {
    if (!editingId || !editForm) return
    setIsSavingEdit(true)
    setEditError(null)
    try {
      const updated = await solicitanteService.updateSolicitante(editingId, editForm)
      onUpdate({ solicitante: updated, isNewSolicitante: false, formData: null })
      setEditingId(null)
      setEditForm(null)
      setEditBaseline(null)
      toast.success('Arrendatario actualizado')
      // Refrescar el quick-pick para que muestre los datos actualizados.
      solicitanteService.list({ limit: 6, inmuebleId: inmuebleCarteraId }).then(setRecientes).catch(() => {})
    } catch (err) {
      const msg = err instanceof Error ? textoA7(err.message) : 'No se pudieron guardar los cambios'
      setEditError(msg)
      toast.error(msg)
    } finally {
      setIsSavingEdit(false)
    }
  }

  // Crear directo, sin tener que buscar primero. Con un número ya escrito se
  // busca (§5.2): antes «Crear arrendatario» se saltaba la consulta y el API
  // reutilizaba la ficha existente con su contacto viejo.
  const handleStartCreate = () => {
    if (searchTipoDoc && searchNumDoc.trim()) {
      void handleSearch()
      return
    }
    onUpdate({
      solicitante: null,
      isNewSolicitante: true,
      formData: {
        tipo_persona: 'natural',
        nombre: '',
        apellido: '',
        tipo_documento: searchTipoDoc || 'cc',
        numero_documento: searchNumDoc.trim(),
        email: '',
        telefono: '',
      },
    })
  }

  // Buscar solicitante por documento
  const handleSearch = useCallback(async () => {
    if (!searchTipoDoc || !searchNumDoc.trim()) {
      setSearchError('Ingrese tipo y número de documento')
      return
    }

    setIsSearching(true)
    setSearchError(null)
    // Limpiar el aviso anterior: si no, el estudio vigente de la persona
    // buscada antes seguiría en pantalla junto a los datos de otra.
    setEstudioVigente(null)
    vigenteDocRef.current = `${searchTipoDoc}:${searchNumDoc.trim()}`

    try {
      // El aviso del §5.2 es informativo: si la consulta falla, la búsqueda
      // del solicitante sigue su curso. Por eso va en paralelo y con catch.
      const [solicitante, vigente] = await Promise.all([
        solicitanteService.searchByDocument(searchTipoDoc, searchNumDoc.trim(), inmuebleCarteraId),
        estudioService
          .buscarVigentePorDocumento(searchTipoDoc, searchNumDoc.trim(), inmuebleId)
          .catch(() => null),
      ])
      setEstudioVigente(vigente)

      if (solicitante) {
        onUpdate({
          solicitante,
          isNewSolicitante: false,
          formData: null,
        })
      } else {
        // No encontrado → abrir directo el formulario de creación, prellenado
        // con lo que ya escribió. Antes había un paso intermedio "Crear nuevo"
        // (un clic extra); ahora fluye solo.
        onUpdate({
          solicitante: null,
          isNewSolicitante: true,
          formData: {
            tipo_persona: 'natural',
            nombre: '',
            apellido: '',
            tipo_documento: searchTipoDoc || 'cc',
            numero_documento: searchNumDoc.trim(),
            email: '',
            telefono: '',
          },
        })
      }
    } catch (err) {
      const message = err instanceof Error ? textoA7(err.message) : 'Error en la búsqueda'
      setSearchError(message)
    } finally {
      setIsSearching(false)
    }
  }, [searchTipoDoc, searchNumDoc, onUpdate, inmuebleId, inmuebleCarteraId])

  // §5.2 en el formulario de creación: al salir del documento se mira si esa
  // persona ya tiene ficha (se carga, con su contacto real) y estudio vigente.
  const docVerificadoRef = useRef<string | null>(null)
  const verificarDocumentoEscrito = useCallback(async () => {
    const form = data.formData
    const numero = form?.numero_documento?.trim()
    if (!form?.tipo_documento || !numero) return
    const key = `${form.tipo_documento}:${numero}`
    if (docVerificadoRef.current === key) return
    docVerificadoRef.current = key
    const [ficha, vigente] = await Promise.all([
      solicitanteService.searchByDocument(form.tipo_documento, numero, inmuebleCarteraId).catch(() => null),
      estudioService.buscarVigentePorDocumento(form.tipo_documento, numero, inmuebleId).catch(() => null),
    ])
    setEstudioVigente(vigente)
    if (ficha) {
      // Ya consultado arriba: que el efecto de data.solicitante no lo repita.
      vigenteDocRef.current = `${ficha.tipo_documento}:${ficha.numero_documento}`
      onUpdate(step2ConFicha(ficha, form))
      toast.info('Esta persona ya estaba registrada: usamos su ficha.')
    }
  }, [data.formData, inmuebleId, onUpdate, inmuebleCarteraId])

  // Ficha existente con otro contacto: actualizarla con lo que se escribió.
  const [isActualizandoContacto, setIsActualizandoContacto] = useState(false)
  const usarContactoEscrito = async () => {
    const s = data.solicitante
    const p = data.contactoPropuesto
    if (!s || !p) return
    setIsActualizandoContacto(true)
    try {
      const updated = await solicitanteService.updateSolicitante(s.id, {
        ...(p.email ? { email: p.email } : {}),
        ...(p.telefono ? { telefono: p.telefono } : {}),
      })
      onUpdate({ solicitante: updated })
      toast.success('Contacto actualizado en la ficha')
    } catch (err) {
      toast.error(err instanceof Error ? textoA7(err.message) : 'No se pudo actualizar el contacto')
    } finally {
      setIsActualizandoContacto(false)
    }
  }

  // Cancelar y volver a busqueda
  const handleCancelCreate = () => {
    onUpdate({
      solicitante: null,
      isNewSolicitante: false,
      formData: null,
    })
    setSearchTipoDoc('cc')
    setSearchNumDoc('')
    setEstudioVigente(null)
  }

  // Limpiar solicitante seleccionado
  const handleClearSelection = () => {
    onUpdate({
      solicitante: null,
      isNewSolicitante: false,
      formData: null,
    })
    setEstudioVigente(null)
  }

  // §5.2 — ya hay un estudio vigente para este documento. Se calcula ANTES de
  // los returns por rama: antes vivía solo en el modo búsqueda y nunca se
  // veía al elegir del quick-pick ni con el solicitante ya seleccionado.
  // Solo se promete reutilizar "sin volver a cobrarlo" lo que la reasignación
  // del §4.3 acepta para ESTA propiedad; si no, se dice que existe y por qué no sirve.
  const reutilizable = estudioVigente?.reutilizable === true
  const rotuloVigente = estudioVigente?.resultado ? ROTULO_RESULTADO[estudioVigente.resultado] : undefined
  const diasVigente = estudioVigente?.fecha_completado
    ? Math.max(0, Math.floor((Date.now() - new Date(estudioVigente.fecha_completado).getTime()) / 86_400_000))
    : null
  const bannerVigente = estudioVigente ? (
    <div
      className={cn(
        'rounded-xl border p-4',
        reutilizable ? 'border-primary-200 bg-primary-50/70' : 'border-amber-200 bg-amber-50',
      )}
    >
      <div className="flex items-start gap-3">
        <IconFileCheck
          size={18}
          className={cn('mt-0.5 shrink-0', reutilizable ? 'text-primary-600' : 'text-amber-600')}
        />
        <div className="min-w-0 flex-1">
          <p className={cn('text-sm font-semibold', reutilizable ? 'text-primary-900' : 'text-amber-900')}>
            {rotuloVigente && diasVigente !== null
              ? `Esta persona ya tiene un estudio ${diasVigente === 0 ? 'de hoy' : `de hace ${diasVigente} ${diasVigente === 1 ? 'día' : 'días'}`}: ${rotuloVigente}`
              : 'Esta persona ya tiene un estudio vigente'}
          </p>
          <p className={cn('mt-1 text-sm', reutilizable ? 'text-primary-800' : 'text-amber-800')}>
            {estudioVigente.expediente_numero
              ? `Estudio ${formatNumeroEstudio(estudioVigente.expediente_numero)}. `
              : ''}
            Le quedan {estudioVigente.dias_restantes}{' '}
            {estudioVigente.dias_restantes === 1 ? 'día' : 'días'} de vigencia.{' '}
            {!data.inmuebleId
              ? 'Ábralo en lugar de crear otro: si necesita otro inmueble, se vincula o se reasigna desde ese estudio.'
              : reutilizable
                ? `Puede reutilizarlo para esta propiedad sin volver a cobrarlo: ábralo y elija «${esGestor ? 'Usar en otro inmueble' : 'Reasignar a otra propiedad'}».`
                : `${textoA7(estudioVigente.motivo_no_reutilizable ?? '')} Si sigue con este asistente, se crea un estudio nuevo y se cobra de nuevo (otro cupo o pago).`.trim()}
          </p>
          {estudioVigente.expediente_id && (
            <Link
              href={`/expedientes/${estudioVigente.expediente_id}`}
              className={cn(
                'mt-2 inline-flex items-center gap-1 text-sm font-semibold',
                reutilizable ? 'text-primary-700 hover:text-primary-800' : 'text-amber-800 hover:text-amber-900',
              )}
            >
              Ver ese estudio
              <IconArrowRight size={14} />
            </Link>
          )}
        </div>
      </div>
    </div>
  ) : null

  // Editando un solicitante existente — reusa el formulario completo.
  if (editingId && editForm) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="flex items-center gap-2.5 font-display text-xl font-bold tracking-tight text-gray-900">
              <span className="inline-block h-2 w-2 rounded-full bg-primary-600" />
              Editar arrendatario
            </h2>
            <p className="mt-1 text-sm text-gray-500">Actualice los datos y guarde los cambios.</p>
          </div>
          <button type="button" onClick={handleCancelEdit} className="text-sm text-gray-500 hover:text-gray-700">
            Cancelar
          </button>
        </div>

        {bannerVigente}

        {editError && <p className="text-sm text-red-600">{editError}</p>}

        <SolicitanteForm
          formData={editForm}
          errors={{}}
          onUpdateField={(field, value) => setEditForm((prev) => (prev ? { ...prev, [field]: value } : prev))}
          edicion
        />

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleSaveEdit}
            disabled={isSavingEdit}
            className={cn(
              'inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-primary-700 rounded-lg hover:bg-primary-800 transition-colors disabled:opacity-50',
              isEditDirty && 'ring-2 ring-amber-400 ring-offset-2',
            )}
          >
            {isSavingEdit && <IconLoader size={16} className="animate-spin" />}
            Guardar cambios
          </button>
          <button
            type="button"
            onClick={handleCancelEdit}
            disabled={isSavingEdit}
            className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors disabled:opacity-50"
          >
            Cancelar
          </button>
          {/* Nota discreta en vez del banner de alarma: el bloqueo de
              "Siguiente" ya es visible justo debajo, no hace falta un recuadro
              de dos líneas ni un segundo botón "Guardar cambios". */}
          {isEditDirty && (
            <p className="text-sm text-amber-700 sm:ml-2" role="status">
              Guarde o cancele los cambios para poder continuar.
            </p>
          )}
        </div>
      </div>
    )
  }

  // Si hay solicitante seleccionado, mostrar card
  if (data.solicitante) {
    return (
      <div className="space-y-6">
        <div>
          <h2 className="flex items-center gap-2.5 font-display text-xl font-bold tracking-tight text-gray-900">
            <span className="inline-block h-2 w-2 rounded-full bg-primary-600" />
            {WIZARD_MESSAGES.STEP2_TITLE}
          </h2>
          <p className="mt-1 text-sm text-gray-500">
            {WIZARD_MESSAGES.SOLICITANTE_FOUND}
          </p>
        </div>

        {bannerVigente}

        <SolicitanteCard
          solicitante={data.solicitante}
          onClear={handleClearSelection}
          onEdit={() => handleEditExisting(data.solicitante!)}
        />

        {/* Punto 3 (2026-09-25): ficha previa de persona jurídica o con NIT —
            el asistente ya no las ofrece, pero una registrada antes sí llega. */}
        {esPersonaJuridica(data.solicitante) && (
          <div
            className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800"
            role="alert"
          >
            <IconAlertTriangle size={16} className="mt-0.5 shrink-0" />
            <span>{MSG_PERSONA_JURIDICA}</span>
          </div>
        )}

        {/* §5.2/§5.1: el documento ya tenía ficha con otro contacto. El enlace
            va al contacto de la ficha; aquí se decide cuál vale. */}
        {data.contactoPropuesto && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900" role="status">
            <div className="flex items-start gap-2">
              <IconAlertTriangle size={16} className="mt-0.5 shrink-0 text-amber-600" />
              <div className="min-w-0 space-y-1">
                <p className="font-semibold">Esta persona ya estaba registrada con otro contacto</p>
                <p>
                  Registrado: {data.solicitante.telefono || 'sin celular'} · {data.solicitante.email || 'sin correo'}
                </p>
                <p>
                  Escribió: {data.contactoPropuesto.telefono || '—'} · {data.contactoPropuesto.email || '—'}
                </p>
                <p className="text-amber-800">
                  El enlace de autorización se envía al contacto de la ficha. Elija cuál vale para continuar.
                </p>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={usarContactoEscrito}
                disabled={isActualizandoContacto}
                className="inline-flex items-center gap-2 rounded-lg bg-amber-600 px-3 py-1.5 text-sm font-semibold text-white transition-colors hover:bg-amber-700 disabled:opacity-50"
              >
                {isActualizandoContacto && <IconLoader size={14} className="animate-spin" />}
                Actualizar la ficha con el que escribí
              </button>
              <button
                type="button"
                onClick={() => onUpdate({ contactoPropuesto: null })}
                disabled={isActualizandoContacto}
                className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-sm font-medium text-amber-800 transition-colors hover:bg-amber-100 disabled:opacity-50"
              >
                Mantener el registrado
              </button>
            </div>
          </div>
        )}

        {/* §5.1: el enlace de autorización va por WhatsApp con copia al correo;
            una ficha vieja puede no tenerlos y "Siguiente" queda bloqueado. */}
        {!solicitanteTieneContacto(data.solicitante) && (
          <div
            className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800"
            role="status"
          >
            <IconAlertTriangle size={16} className="mt-0.5 shrink-0" />
            <span>{MSG_SOLICITANTE_SIN_CONTACTO}</span>
          </div>
        )}
        {errors.solicitante && <p className="text-sm text-red-600">{errors.solicitante}</p>}
      </div>
    )
  }

  // Si esta creando nuevo, mostrar formulario
  if (data.isNewSolicitante && data.formData) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="flex items-center gap-2.5 font-display text-xl font-bold tracking-tight text-gray-900">
              <span className="inline-block h-2 w-2 rounded-full bg-primary-600" />
              {WIZARD_MESSAGES.CREATE_NEW_SOLICITANTE}
            </h2>
            <p className="mt-1 text-sm text-gray-500">
              Complete todos los campos requeridos
            </p>
          </div>
          <button
            type="button"
            onClick={handleCancelCreate}
            className="text-sm text-gray-500 hover:text-gray-700"
          >
            Cancelar
          </button>
        </div>

        {bannerVigente}

        <SolicitanteForm
          formData={data.formData}
          errors={errors}
          onUpdateField={onUpdateField}
          onDocumentoBlur={verificarDocumentoEscrito}
        />
      </div>
    )
  }

  // Modo busqueda
  return (
    <div className="space-y-6">
      <div>
        <h2 className="flex items-center gap-2.5 font-display text-xl font-bold tracking-tight text-gray-900">
          <span className="inline-block h-2 w-2 rounded-full bg-primary-600" />
          {WIZARD_MESSAGES.STEP2_TITLE}
        </h2>
        <p className="mt-1 text-sm text-gray-500">
          {WIZARD_MESSAGES.STEP2_SUBTITLE}
        </p>
      </div>

      {/* Búsqueda — barra unificada (tipo + número + buscar en un solo grupo) */}
      <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
        <div className="flex items-start gap-3 mb-4">
          <span className="shrink-0 inline-flex h-10 w-10 items-center justify-center rounded-full bg-primary-50">
            <IconSearch size={20} className="text-primary-600" />
          </span>
          <div>
            <h3 className="text-base font-semibold text-gray-900">Buscar arrendatario</h3>
            <p className="text-xs text-gray-500 mt-0.5">
              Escriba el documento. Si no existe, abrimos el formulario para crearlo al instante.
            </p>
          </div>
        </div>

        {/* Input group: select de tipo + número + botón, unidos */}
        <div className="flex flex-col sm:flex-row sm:items-stretch gap-2 sm:gap-0">
          <select
            aria-label="Tipo de documento"
            value={searchTipoDoc}
            onChange={(e) => {
              setSearchTipoDoc(e.target.value as TipoDocumento | '')
              setSearchNumDoc(documentoAlCambiarTipo(searchTipoDoc, e.target.value, searchNumDoc))
            }}
            className="sm:w-auto sm:shrink-0 rounded-lg sm:rounded-r-none sm:border-r-0 border border-gray-300 bg-gray-50 px-3 py-3 text-sm font-medium text-gray-700 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:z-10"
          >
            {TIPO_DOCUMENTO_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          <input
            type="text"
            autoFocus
            inputMode={tecladoDocumento(searchTipoDoc)}
            value={searchNumDoc}
            onChange={(e) => setSearchNumDoc(documentoAlEscribir(searchTipoDoc, e.target.value))}
            placeholder="Número de documento"
            aria-label="Número de documento"
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                handleSearch()
              }
            }}
            className="flex-1 min-w-0 rounded-lg sm:rounded-none border border-gray-300 px-4 py-3 text-base focus:outline-none focus:ring-2 focus:ring-primary-500 focus:z-10"
          />

          <button
            type="button"
            onClick={handleSearch}
            disabled={isSearching || !searchTipoDoc || !searchNumDoc.trim()}
            className="rounded-lg sm:rounded-l-none px-6 py-3 bg-primary-700 text-white text-sm font-semibold hover:bg-primary-800 transition-colors disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center justify-center gap-2"
          >
            {isSearching ? <IconLoader size={18} className="animate-spin" /> : <IconSearch size={18} />}
            Buscar
          </button>
        </div>

        {bannerVigente && <div className="mt-3">{bannerVigente}</div>}

        {/* Error de busqueda */}
        {searchError && (
          <p className="text-sm text-red-600 mt-3">{searchError}</p>
        )}

        {/* Atajo: crear directo sin buscar */}
        <div className="mt-4 pt-4 border-t border-gray-100 flex items-center justify-between gap-3">
          <span className="text-sm text-gray-500">¿Es un arrendatario nuevo?</span>
          <button
            type="button"
            onClick={handleStartCreate}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-semibold text-primary-700 bg-primary-50 border border-primary-200 rounded-lg hover:bg-primary-100 transition-colors"
          >
            <IconPlus size={16} />
            Crear arrendatario
          </button>
        </div>
      </div>

      {/* Quick-pick: solicitantes ya registrados por este usuario */}
      {recientes.length > 0 && (
        <div>
          <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-gray-500">
            O elija uno que ya registró
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {recientes.map((s) => {
              const docLabel = TIPO_DOCUMENTO_OPTIONS.find((t) => t.value === s.tipo_documento)?.label
                || s.tipo_documento.toUpperCase()
              const iniciales = `${s.nombre?.[0] ?? ''}${s.apellido?.[0] ?? ''}`.toUpperCase() || '?'
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => handleSelectReciente(s)}
                  className="flex items-center gap-3 p-3 border border-gray-200 rounded-lg hover:border-primary-400 hover:bg-primary-50/40 text-left transition-colors"
                >
                  <span className="shrink-0 h-9 w-9 rounded-full bg-primary-100 flex items-center justify-center text-sm font-semibold text-primary-700">
                    {iniciales}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-medium text-gray-900 truncate">
                      {s.nombre} {s.apellido}
                    </span>
                    <span className="block text-xs text-gray-500 truncate">
                      {docLabel}: {s.numero_documento}
                    </span>
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      )}

      {/* Error de validacion */}
      {errors.solicitante && (
        <p className="text-sm text-red-600">{errors.solicitante}</p>
      )}
    </div>
  )
}

// ============================================
// Componente: Card de solicitante encontrado
// ============================================

function SolicitanteCard({
  solicitante,
  onClear,
  onEdit,
}: {
  solicitante: ISolicitante
  onClear: () => void
  onEdit?: () => void
}) {
  const tipoDocLabel = TIPO_DOCUMENTO_OPTIONS.find(
    (t) => t.value === solicitante.tipo_documento
  )?.label || solicitante.tipo_documento.toUpperCase()

  return (
    <div className="border border-green-200 bg-green-50 rounded-lg p-4">
      <div className="flex items-start justify-between">
        <div className="flex items-start gap-3">
          <div className="w-12 h-12 bg-green-100 rounded-full flex items-center justify-center">
            <IconCheck size={24} className="text-green-600" />
          </div>
          <div>
            <p className="font-medium text-gray-900">
              {solicitante.nombre} {solicitante.apellido}
            </p>
            <p className="text-sm text-gray-600">
              {tipoDocLabel}: {solicitante.numero_documento}
            </p>
            <p className="text-sm text-gray-500">{solicitante.email}</p>
            {solicitante.telefono && (
              <p className="text-sm text-gray-500">{solicitante.telefono}</p>
            )}
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {onEdit && (
            <button
              type="button"
              onClick={onEdit}
              title="Editar datos del arrendatario"
              className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-gray-600 hover:text-primary-700 hover:bg-white rounded-md"
            >
              <IconPencil size={14} /> Editar
            </button>
          )}
          <button
            type="button"
            onClick={onClear}
            title="Quitar selección"
            className="p-1 text-gray-500 hover:text-gray-600"
          >
            <IconX size={20} />
          </button>
        </div>
      </div>
    </div>
  )
}

// ============================================
// Componente: Formulario de nuevo solicitante
// ============================================

function SolicitanteForm({
  formData,
  errors,
  onUpdateField,
  onDocumentoBlur,
  edicion = false,
}: {
  formData: ISolicitanteCreateData
  errors: Record<string, string>
  onUpdateField: (field: string, value: unknown) => void
  /** Solo al crear: al salir del documento se busca la ficha y el estudio vigente (§5.2). */
  onDocumentoBlur?: () => void
  /** Editando una ficha: borrar el municipio manda null (el PATCH omite lo undefined; al crear, null no vale). */
  edicion?: boolean
}) {
  // Flujo de Gerencia, modulo de estudios, §5.1: los campos de este paso son
  // los MÍNIMOS para identificar y contactar al prospecto. Lo laboral y los
  // ingresos se los pregunta el §8.2 al propio prospecto en su pantalla, que
  // es donde el dato es fiable y donde el documento pide que se explique para
  // qué se usa. Aquí quedan detrás de un toggle: quien ya los tiene a mano
  // puede capturarlos, pero el camino rápido es el del documento.
  const [showMore, setShowMore] = useState(false)
  const accessToken = useAuthStore((s) => s.accessToken)
  const [municipio, setMunicipio] = useState<{ codigo: string; nombre: string } | null>(null)

  const inputClasses = (hasError: boolean) =>
    cn(
      'block w-full rounded-lg border px-3.5 py-2.5 text-base sm:text-sm',
      'focus:border-transparent focus:outline-none focus:ring-2 focus:ring-primary-500',
      hasError ? 'border-red-300' : 'border-gray-300'
    )

  const selectClasses = (hasError: boolean) =>
    cn(
      'block w-full rounded-lg border bg-white px-3.5 py-2.5 text-base sm:text-sm',
      'focus:border-transparent focus:outline-none focus:ring-2 focus:ring-primary-500',
      hasError ? 'border-red-300' : 'border-gray-300'
    )

  return (
    <div className="space-y-8">
      {/* Seccion: Datos Basicos */}
      <section>
        <h3 className="mb-4 text-[11px] font-bold uppercase tracking-wide text-gray-500">
          {WIZARD_MESSAGES.SECTION_DATOS_BASICOS}
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Tipo de persona */}
          <div>
            <label htmlFor="solicitante-formData-tipo_persona" className="block text-sm font-medium text-gray-700 mb-1">
              {WIZARD_MESSAGES.LABEL_TIPO_PERSONA} <span className="text-red-500">*</span>
            </label>
            <select id="solicitante-formData-tipo_persona"
              value={formData.tipo_persona || ''}
              onChange={(e) => onUpdateField('tipo_persona', e.target.value)}
              className={selectClasses(!!errors.tipo_persona)}
            >
              <option value="">Seleccionar...</option>
              {TIPO_PERSONA_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            {errors.tipo_persona && (
              <p className="mt-1 text-xs text-red-600">{errors.tipo_persona}</p>
            )}
          </div>

          {/* Espacio vacio para alinear */}
          <div />

          {/* Nombre */}
          <div>
            <label htmlFor="solicitante-formData-nombre" className="block text-sm font-medium text-gray-700 mb-1">
              {WIZARD_MESSAGES.LABEL_NOMBRE} <span className="text-red-500">*</span>
            </label>
            <input id="solicitante-formData-nombre"
              type="text"
              value={formData.nombre || ''}
              onChange={(e) => onUpdateField('nombre', e.target.value)}
              placeholder={WIZARD_MESSAGES.PLACEHOLDER_NOMBRE}
              className={inputClasses(!!errors.nombre)}
            />
            {errors.nombre && (
              <p className="mt-1 text-xs text-red-600">{errors.nombre}</p>
            )}
          </div>

          {/* Apellido */}
          <div>
            <label htmlFor="solicitante-formData-apellido" className="block text-sm font-medium text-gray-700 mb-1">
              {WIZARD_MESSAGES.LABEL_APELLIDO} <span className="text-red-500">*</span>
            </label>
            <input id="solicitante-formData-apellido"
              type="text"
              value={formData.apellido || ''}
              onChange={(e) => onUpdateField('apellido', e.target.value)}
              placeholder={WIZARD_MESSAGES.PLACEHOLDER_APELLIDO}
              className={inputClasses(!!errors.apellido)}
            />
            {errors.apellido && (
              <p className="mt-1 text-xs text-red-600">{errors.apellido}</p>
            )}
          </div>

          {/* Tipo de documento */}
          <div>
            <label htmlFor="solicitante-formData-tipo_documento" className="block text-sm font-medium text-gray-700 mb-1">
              {WIZARD_MESSAGES.LABEL_TIPO_DOCUMENTO} <span className="text-red-500">*</span>
            </label>
            <select id="solicitante-formData-tipo_documento"
              value={formData.tipo_documento || ''}
              onChange={(e) => {
                onUpdateField('tipo_documento', e.target.value)
                if (formData.numero_documento) {
                  onUpdateField('numero_documento', documentoAlCambiarTipo(formData.tipo_documento, e.target.value, formData.numero_documento))
                }
              }}
              onBlur={onDocumentoBlur}
              className={selectClasses(!!errors.tipo_documento)}
            >
              <option value="">Seleccionar...</option>
              {TIPO_DOCUMENTO_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            {errors.tipo_documento && (
              <p className="mt-1 text-xs text-red-600">{errors.tipo_documento}</p>
            )}
          </div>

          {/* Numero de documento */}
          <div>
            <label htmlFor="solicitante-formData-numero_documento" className="block text-sm font-medium text-gray-700 mb-1">
              {WIZARD_MESSAGES.LABEL_NUMERO_DOCUMENTO} <span className="text-red-500">*</span>
            </label>
            <input id="solicitante-formData-numero_documento"
              type="text"
              inputMode={tecladoDocumento(formData.tipo_documento)}
              value={formData.numero_documento || ''}
              onChange={(e) => onUpdateField('numero_documento', documentoAlEscribir(formData.tipo_documento, e.target.value))}
              onBlur={onDocumentoBlur}
              placeholder={WIZARD_MESSAGES.PLACEHOLDER_DOCUMENTO}
              className={inputClasses(!!errors.numero_documento)}
            />
            {errors.numero_documento && (
              <p className="mt-1 text-xs text-red-600">{errors.numero_documento}</p>
            )}
          </div>
        </div>
      </section>

      {/* Seccion: Contacto */}
      <section>
        <h3 className="mb-4 text-[11px] font-bold uppercase tracking-wide text-gray-500">
          {WIZARD_MESSAGES.SECTION_CONTACTO}
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Email */}
          <div>
            <label htmlFor="solicitante-formData-email" className="block text-sm font-medium text-gray-700 mb-1">
              {WIZARD_MESSAGES.LABEL_EMAIL} <span className="text-red-500">*</span>
            </label>
            <input id="solicitante-formData-email"
              type="email"
              value={formData.email || ''}
              onChange={(e) => onUpdateField('email', e.target.value)}
              placeholder={WIZARD_MESSAGES.PLACEHOLDER_EMAIL}
              className={inputClasses(!!errors.email)}
            />
            {errors.email && (
              <p className="mt-1 text-xs text-red-600">{errors.email}</p>
            )}
            <SugerenciaCorreo correo={formData.email} onUsar={(v) => onUpdateField('email', v)} />
            <p className="mt-1 text-xs text-gray-500">Le enviamos copia de cada enlace a este correo.</p>
          </div>

          {/* Telefono (= WhatsApp del arrendatario para autorizar y firmar) */}
          <div>
            <PhoneInput
              label={WIZARD_MESSAGES.LABEL_TELEFONO}
              required
              value={formData.telefono || ''}
              onChange={(v) => onUpdateField('telefono', v)}
              placeholder="300 123 4567"
              error={errors.telefono}
            />
            <p className="mt-1 text-xs text-gray-500">
              Le escribimos por WhatsApp a este número: primero la solicitud para autorizar la consulta y, si se
              aprueba, el enlace para firmar el contrato. Use el celular de la persona, no el de la oficina.
            </p>
          </div>
        </div>
      </section>

      {/* §5.1: todo lo que no es mínimo vive aquí detrás. */}
      <button
        type="button"
        onClick={() => setShowMore((v) => !v)}
        className="text-sm font-medium text-primary-700 hover:text-primary-800"
      >
        {showMore ? '− Ocultar datos adicionales' : '+ Agregar datos adicionales (opcional)'}
      </button>

      {showMore && (
        <>
      {/* Seccion: Ubicacion */}
      <section>
        <h3 className="mb-4 text-[11px] font-bold uppercase tracking-wide text-gray-500">
          {WIZARD_MESSAGES.SECTION_UBICACION}
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Direccion */}
          <div className="md:col-span-2">
            <label htmlFor="solicitante-formData-direccion" className="block text-sm font-medium text-gray-700 mb-1">
              {WIZARD_MESSAGES.LABEL_DIRECCION}
            </label>
            <input id="solicitante-formData-direccion"
              type="text"
              value={formData.direccion || ''}
              onChange={(e) => onUpdateField('direccion', e.target.value)}
              placeholder={WIZARD_MESSAGES.PLACEHOLDER_DIRECCION}
              className={inputClasses(false)}
            />
          </div>

          {/* Municipio: del listado oficial, «Municipio, Departamento» (reporte Oficina Virtual 25-nov, punto 4) */}
          <div className="md:col-span-2">
            <MunicipioCombobox
              id="solicitante-formData-ciudad"
              label={WIZARD_MESSAGES.LABEL_MUNICIPIO}
              ayuda="Búsquelo en el listado oficial de municipios de Colombia."
              placeholder={WIZARD_MESSAGES.PLACEHOLDER_MUNICIPIO}
              value={municipio}
              onChange={(v, m, opciones) => {
                setMunicipio(v)
                // Si el campo reconoció solo la ciudad guardada, no se toca: no es un cambio.
                if (opciones?.automatico) return
                const vacio = edicion ? null : undefined
                onUpdateField('ciudad', m?.name ?? vacio)
                onUpdateField('departamento', m?.department.name ?? vacio)
              }}
              guardado={formData.ciudad ? { ciudad: formData.ciudad, departamento: formData.departamento } : null}
              authToken={accessToken ?? undefined}
            />
          </div>
        </div>
      </section>

      {/* Seccion: Informacion Laboral */}
      <section>
        <h3 className="mb-4 text-[11px] font-bold uppercase tracking-wide text-gray-500">
          {WIZARD_MESSAGES.SECTION_LABORAL}
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Ocupacion */}
          <div>
            <label htmlFor="solicitante-formData-ocupacion" className="block text-sm font-medium text-gray-700 mb-1">
              {WIZARD_MESSAGES.LABEL_OCUPACION}
            </label>
            <input id="solicitante-formData-ocupacion"
              type="text"
              value={formData.ocupacion || ''}
              onChange={(e) => onUpdateField('ocupacion', e.target.value)}
              placeholder={WIZARD_MESSAGES.PLACEHOLDER_OCUPACION}
              className={inputClasses(false)}
            />
          </div>

          {/* Actividad economica */}
          <div>
            <label htmlFor="solicitante-formData-actividad_economica" className="block text-sm font-medium text-gray-700 mb-1">
              {WIZARD_MESSAGES.LABEL_ACTIVIDAD_ECONOMICA}
            </label>
            <input id="solicitante-formData-actividad_economica"
              type="text"
              value={formData.actividad_economica || ''}
              onChange={(e) => onUpdateField('actividad_economica', e.target.value)}
              placeholder={WIZARD_MESSAGES.PLACEHOLDER_ACTIVIDAD}
              className={inputClasses(false)}
            />
          </div>

          {/* Empresa */}
          <div>
            <label htmlFor="solicitante-formData-empresa" className="block text-sm font-medium text-gray-700 mb-1">
              {WIZARD_MESSAGES.LABEL_EMPRESA}
            </label>
            <input id="solicitante-formData-empresa"
              type="text"
              value={formData.empresa || ''}
              onChange={(e) => onUpdateField('empresa', e.target.value)}
              placeholder={WIZARD_MESSAGES.PLACEHOLDER_EMPRESA}
              className={inputClasses(false)}
            />
          </div>

          {/* Ingresos mensuales */}
          <div>
            <label htmlFor="solicitante-formData-ingresos_mensuales" className="block text-sm font-medium text-gray-700 mb-1">
              {WIZARD_MESSAGES.LABEL_INGRESOS}
            </label>
            {/* Texto con separador de miles, no type="number": ahí "150.000" quedaba en $150 y "2.600.000" en blanco. */}
            <input id="solicitante-formData-ingresos_mensuales"
              type="text"
              inputMode="numeric"
              value={formData.ingresos_mensuales ? formData.ingresos_mensuales.toLocaleString('es-CO') : ''}
              onChange={(e) => {
                const digitos = e.target.value.replace(/\D/g, '').slice(0, 12)
                onUpdateField('ingresos_mensuales', digitos ? Number(digitos) : undefined)
              }}
              placeholder={WIZARD_MESSAGES.PLACEHOLDER_INGRESOS}
              className={inputClasses(false)}
            />
          </div>
        </div>
      </section>

      {/* Seccion: Informacion Adicional */}
      <section>
        <h3 className="mb-4 text-[11px] font-bold uppercase tracking-wide text-gray-500">
          {WIZARD_MESSAGES.SECTION_ADICIONAL}
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Nivel educativo */}
          <div>
            <label htmlFor="solicitante-formData-nivel_educativo" className="block text-sm font-medium text-gray-700 mb-1">
              {WIZARD_MESSAGES.LABEL_NIVEL_EDUCATIVO}
            </label>
            <select id="solicitante-formData-nivel_educativo"
              value={formData.nivel_educativo || ''}
              onChange={(e) => onUpdateField('nivel_educativo', e.target.value || undefined)}
              className={selectClasses(false)}
            >
              <option value="">Seleccionar...</option>
              {NIVEL_EDUCATIVO_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {/* Parentesco */}
          <div>
            <label htmlFor="solicitante-formData-parentesco" className="block text-sm font-medium text-gray-700 mb-1">
              {WIZARD_MESSAGES.LABEL_PARENTESCO}
            </label>
            <input id="solicitante-formData-parentesco"
              type="text"
              value={formData.parentesco || ''}
              onChange={(e) => onUpdateField('parentesco', e.target.value)}
              placeholder={WIZARD_MESSAGES.PLACEHOLDER_PARENTESCO}
              className={inputClasses(false)}
            />
          </div>

          {/* Adenda 6 §8: «Habitará el inmueble» ya no va aquí: se lo pregunta a cada persona al autorizar. */}
        </div>
      </section>
        </>
      )}
    </div>
  )
}
