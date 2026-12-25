/**
 * Pagina de Creacion de Expediente - HP-247
 * Wizard de 4 pasos para crear un nuevo expediente
 */

'use client'

import { Suspense, useEffect, useRef, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { toast } from 'sonner'
import {
  WizardStepIndicator,
  WizardNavigation,
  Step1InmuebleSelection,
  Step2Solicitante,
  Step3Configuration,
  Step4Confirmation,
} from '@/components/expedientes/wizard'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { useExpedienteWizard } from '@/hooks/useExpedienteWizard'
import { CoarrendatarioInicio } from '@/components/expedientes/wizard/CoarrendatarioInicio'
import { inmuebleService } from '@/services/inmuebleService'
import { expedienteService } from '@/services/expedienteService'
import { estudioService } from '@/services/estudioService'
import { solicitanteService } from '@/services/solicitanteService'
import { IconAlertTriangle } from '@/components/icons'
import { Skeleton, SkeletonText } from '@/components/ui/Skeleton'
import { estudioSegunDestinacion } from '@/lib/destinacionInmueble'

// useSearchParams en Next.js 16 requiere estar dentro de Suspense para que
// el render bloqueante no rompa el static export. Wrapper minimo.
export default function NuevoExpedientePage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto w-full max-w-3xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
          <Skeleton className="h-8 w-56 max-w-full" />
          <Skeleton className="h-12 w-full rounded-lg" />
          <div className="rounded-xl border border-gray-200 bg-white p-5 sm:p-7">
            <SkeletonText lineas={5} />
          </div>
        </div>
      }
    >
      <NuevoExpedienteContent />
    </Suspense>
  )
}

function NuevoExpedienteContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const inmueblePreseleccionId = searchParams.get('inmueble_id')

  const {
    currentStep,
    data,
    errors,
    isSubmitting,
    submitError,
    existingExpediente,
    hayDatos,
    hasDraft,
    restoreDraft,
    clearDraft,
    nextStep,
    prevStep,
    goToStep,
    updateStep1,
    updateStep2,
    updateStep2Field,
    updateStep3,
    canProceed,
    submitExpediente,
    coarrendatario,
    setCoarrendatario,
    coaErrors,
    setCoaErrors,
    inmuebleCarteraId,
  } = useExpedienteWizard()

  // Salir del asistente borra todo lo diligenciado: pedimos confirmación en vez
  // de navegar en seco.
  const [confirmCancel, setConfirmCancel] = useState(false)
  // Borrador de una sesión anterior (pestaña recargada, salto a otra pestaña
  // del shell): se ofrece continuar en vez de perderlo en silencio.
  const [ofrecerBorrador, setOfrecerBorrador] = useState(false)

  // Pre-seleccion del inmueble cuando se llega via /expedientes/nuevo?inmueble_id=X
  // (eg. desde la pagina de detalle de inmueble). Hace fetch del inmueble +
  // check de expediente activo y avanza al step 2 — el usuario no tiene que
  // volver a buscar lo que ya eligio.
  const prefillRanRef = useRef(false)
  const [prefillLoading, setPrefillLoading] = useState(false)
  // El paso 2 avisa cuando el form de edición de solicitante tiene cambios sin
  // guardar — bloqueamos "Siguiente" hasta que el usuario guarde o cancele.
  const [step2EditDirty, setStep2EditDirty] = useState(false)
  useEffect(() => {
    if (!inmueblePreseleccionId || prefillRanRef.current) return
    prefillRanRef.current = true
    setPrefillLoading(true)
    ;(async () => {
      try {
        // §4.4: el tope de canon también se mira en este atajo — antes saltaba
        // al paso 2 sin validarlo y el gestor chocaba con el bloqueo al final.
        const [inmueble, tope] = await Promise.all([
          inmuebleService.getInmuebleById(inmueblePreseleccionId),
          estudioService.getTopeCanon().catch(() => null),
        ])
        const topeCanon = tope?.tope_cop ?? null
        // Reporte Oficina Virtual, punto 8: un inmueble comercial o mixto no salta al paso 2.
        // Apagado el interruptor (o sin leerlo) se bloquea; encendido, se ve el aviso del paso 1.
        const reglaDestinacion = estudioSegunDestinacion(inmueble, tope?.estudios_comercial_pj_habilitados === true)
        let hasActiveExpediente = false
        let coarrendatarioDesdeInicio = false
        try {
          const check = await expedienteService.checkActiveExpediente(inmueble.id)
          hasActiveExpediente = !!check.hasActiveExpediente
          coarrendatarioDesdeInicio = check.coarrendatarioDesdeInicio && !!inmueble.inmobiliaria_id
        } catch {
          // Falla no bloqueante: el step 1 ya valida.
        }
        const excedeTope = topeCanon !== null && Number(inmueble.valor_arriendo ?? 0) > topeCanon
        updateStep1({
          inmueble,
          hasActiveExpediente,
          excedeTope,
          coarrendatarioDesdeInicio,
          destinacionBloqueada: reglaDestinacion === 'bloqueo',
        })

        // Si venimos de un INTERESADO de la vitrina, pre-llenar el solicitante
        // (nuevo) con sus datos de contacto: /expedientes/nuevo?inmueble_id=..&
        // nombre=..&apellido=..&telefono=..&email=.. — el dueño solo completa el
        // documento. No pisa nada si no vienen esos params.
        const preNombre = searchParams.get('nombre')
        const preEmail = searchParams.get('email')
        const preTelefono = searchParams.get('telefono')
        // Evaluar de nuevo a quien ya se estudió (EvaluarEnEstudioNuevo): la misma persona, ya registrada.
        const preSolicitanteId = searchParams.get('solicitante_id')
        // Si no se puede leer, el paso 2 queda para buscarla por documento.
        const preSolicitante = preSolicitanteId
          ? await solicitanteService.getSolicitanteById(preSolicitanteId).catch(() => null)
          : null
        if (preSolicitante) {
          updateStep2({ solicitante: preSolicitante, isNewSolicitante: false, formData: null })
        } else if (preNombre || preEmail || preTelefono) {
          updateStep2({
            solicitante: null,
            isNewSolicitante: true,
            formData: {
              tipo_persona: 'natural',
              nombre: preNombre ?? '',
              apellido: searchParams.get('apellido') ?? '',
              tipo_documento: 'cc',
              numero_documento: '',
              email: preEmail ?? '',
              telefono: preTelefono ?? '',
            },
          })
        }
        // Con el canon por encima del tope nos quedamos en el paso 1 para que el
        // gestor vea el aviso (Adenda de precios §7.1: ya no bloquea, avanza él).
        // Igual con la destinación comercial o mixta: bloqueo o aviso, se ve en el paso 1.
        if (!excedeTope && reglaDestinacion === 'libre') goToStep(2)
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : 'No pudimos cargar el inmueble seleccionado',
        )
      } finally {
        setPrefillLoading(false)
      }
    })()
  }, [inmueblePreseleccionId, updateStep1, updateStep2, goToStep, searchParams])

  // Si se llega con inmueble preseleccionado, ese flujo manda: no ofrecemos el
  // borrador viejo. Solo se pregunta una vez, al montar.
  const draftCheckedRef = useRef(false)
  useEffect(() => {
    if (draftCheckedRef.current) return
    draftCheckedRef.current = true
    if (inmueblePreseleccionId) return
    if (hasDraft()) setOfrecerBorrador(true)
  }, [inmueblePreseleccionId, hasDraft])

  // Recargar o cerrar la pestaña también perdía todo: el navegador pide
  // confirmación con su propio diálogo (no se puede personalizar el texto).
  useEffect(() => {
    if (!hayDatos || isSubmitting) return
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [hayDatos, isSubmitting])

  // Manejar cancelar
  const handleCancel = () => {
    if (hayDatos) {
      setConfirmCancel(true)
      return
    }
    router.push('/expedientes')
  }

  const salirSinGuardar = () => {
    clearDraft()
    setConfirmCancel(false)
    router.push('/expedientes')
  }

  // Renderizar paso actual
  const renderStep = () => {
    switch (currentStep) {
      case 1:
        return (
          <Step1InmuebleSelection
            data={data.step1}
            errors={errors.step1}
            onUpdate={updateStep1}
          />
        )
      case 2:
        return (
          <>
            <Step2Solicitante
              data={data.step2}
              errors={errors.step2}
              onUpdate={updateStep2}
              onUpdateField={updateStep2Field}
              onEditingDirtyChange={setStep2EditDirty}
              inmuebleCarteraId={inmuebleCarteraId}
            />
            {data.step1.coarrendatarioDesdeInicio && !data.step1.sinInmueble && (
              <CoarrendatarioInicio
                value={coarrendatario}
                errors={coaErrors}
                onChange={setCoarrendatario}
                onClearError={(c) => setCoaErrors((prev) => ({ ...prev, [c]: '' }))}
              />
            )}
          </>
        )
      case 3:
        return (
          <Step3Configuration
            data={data.step3}
            errors={errors.step3}
            onUpdate={updateStep3}
            sinInmueble={!!data.step1.sinInmueble}
          />
        )
      case 4:
        return (
          <Step4Confirmation
            data={data}
            coarrendatario={data.step1.coarrendatarioDesdeInicio && !data.step1.sinInmueble ? coarrendatario : null}
            isSubmitting={isSubmitting}
            submitError={submitError}
            existingExpediente={existingExpediente}
            onSubmit={submitExpediente}
            onEditStep={goToStep}
          />
        )
      default:
        return null
    }
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="mx-auto max-w-3xl px-4 py-6 pb-24 sm:px-6 sm:py-8 sm:pb-8">
        {/* Header */}
        <div className="mb-6 sm:mb-8">
          <h1 className="text-2xl font-bold text-gray-900 md:text-3xl">
            Nuevo estudio
          </h1>
          <p className="mt-1 text-sm text-gray-500">
            Elija el inmueble, la persona a evaluar y quién paga. Al final le enviamos a esa persona un enlace por
            WhatsApp y correo para que autorice la consulta a las centrales de riesgo.
          </p>
        </div>

        {/* Borrador recuperable de una salida anterior */}
        {ofrecerBorrador && (
          <div className="mb-6 flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <IconAlertTriangle size={20} className="mt-0.5 shrink-0 text-amber-600" />
              <div>
                <p className="text-sm font-semibold text-amber-900">Tenía un estudio a medias</p>
                <p className="text-sm text-amber-800">
                  Guardamos lo que había diligenciado en esta pestaña.
                </p>
              </div>
            </div>
            <div className="flex shrink-0 gap-2">
              <button
                type="button"
                onClick={() => {
                  if (!restoreDraft()) toast.error('No pudimos recuperar el borrador')
                  setOfrecerBorrador(false)
                }}
                className="inline-flex items-center justify-center rounded-lg min-h-10 bg-primary-700 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-primary-800"
              >
                Continuar
              </button>
              <button
                type="button"
                onClick={() => {
                  clearDraft()
                  setOfrecerBorrador(false)
                }}
                className="rounded-lg border border-amber-300 bg-white px-4 py-2 text-sm font-semibold text-amber-800 transition-colors hover:bg-amber-100 min-h-10"
              >
                Empezar de cero
              </button>
            </div>
          </div>
        )}

        {/* Step Indicator */}
        <div className="mb-6 sm:mb-8">
          <WizardStepIndicator
            currentStep={currentStep}
            onStepClick={goToStep}
          />
        </div>

        {/* Contenido del paso */}
        <div className="mb-6 rounded-xl border border-gray-200 bg-white p-5 sm:p-7">
          {prefillLoading ? (
            <div role="status" className="space-y-4">
              <span className="sr-only">Cargando inmueble seleccionado…</span>
              <Skeleton className="h-6 w-48 max-w-full" />
              <SkeletonText lineas={4} />
            </div>
          ) : (
            renderStep()
          )}
        </div>

        {/* Navegacion (no mostrar en paso 4 porque tiene su propio boton) */}
        {currentStep < 4 && (
          <WizardNavigation
            currentStep={currentStep}
            canProceed={canProceed() && !step2EditDirty}
            isSubmitting={isSubmitting}
            onPrevious={prevStep}
            onNext={nextStep}
            onCancel={handleCancel}
            blockedReason={
              step2EditDirty
                ? 'Guarde o cancele la edición del arrendatario para continuar'
                : currentStep === 1 && data.step1.destinacionBloqueada
                  ? 'Quite el inmueble y elija uno de vivienda para continuar.'
                  : undefined
            }
          />
        )}

        {/* Boton cancelar en paso 4 */}
        {currentStep === 4 && !isSubmitting && (
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={prevStep}
              className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2.5 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-100 hover:text-gray-900"
            >
              Anterior
            </button>
            <button
              type="button"
              onClick={handleCancel}
              className="rounded-lg px-4 py-2.5 text-sm font-medium text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-700"
            >
              Cancelar
            </button>
          </div>
        )}

        <ConfirmDialog
          isOpen={confirmCancel}
          onClose={() => setConfirmCancel(false)}
          onConfirm={salirSinGuardar}
          title="¿Salir sin crear el estudio?"
          message="Se perderá lo que lleva diligenciado."
          confirmLabel="Salir"
          variant="danger"
        />
      </div>
    </div>
  )
}
