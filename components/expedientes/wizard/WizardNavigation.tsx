/**
 * WizardNavigation - HP-247
 * Botones de navegacion del wizard
 */

'use client'

import { IconLoader, IconArrowLeft, IconArrowRight } from '@/components/icons'
import { WIZARD_MESSAGES, WIZARD_STEPS } from './constants'

interface WizardNavigationProps {
  currentStep: number
  onPrevious: () => void
  onNext: () => void
  onCancel: () => void
  canProceed: boolean
  isSubmitting?: boolean
  onSubmit?: () => void
  /** Por qué "Siguiente" está deshabilitado. Se muestra junto al botón para que
   *  el bloqueo no parezca un fallo de la app. */
  blockedReason?: string
}

export function WizardNavigation({
  currentStep,
  onPrevious,
  onNext,
  onCancel,
  canProceed,
  isSubmitting = false,
  onSubmit,
  blockedReason,
}: WizardNavigationProps) {
  const isFirstStep = currentStep === 1
  const isLastStep = currentStep === WIZARD_STEPS.length

  const handleNextClick = () => {
    if (isLastStep && onSubmit) {
      onSubmit()
    } else {
      onNext()
    }
  }

  return (
    <div className="flex flex-col-reverse gap-3 border-t border-gray-200 pt-6 sm:flex-row sm:items-center sm:justify-between">
      {/* Lado izquierdo: Cancelar o Anterior */}
      {isFirstStep ? (
        <button
          type="button"
          onClick={onCancel}
          disabled={isSubmitting}
          className="inline-flex w-full items-center justify-center rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-700 transition-colors hover:bg-gray-50 disabled:opacity-50 sm:w-auto min-h-10"
        >
          {WIZARD_MESSAGES.CANCEL}
        </button>
      ) : (
        <button
          type="button"
          onClick={onPrevious}
          disabled={isSubmitting}
          className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-700 transition-colors hover:bg-gray-50 disabled:opacity-50 sm:w-auto min-h-10"
        >
          <IconArrowLeft size={16} />
          {WIZARD_MESSAGES.PREVIOUS}
        </button>
      )}

      {/* Lado derecho: Siguiente o Crear */}
      <div className="flex flex-col items-stretch gap-2 sm:flex-row sm:items-center">
        {!canProceed && blockedReason && (
          <p className="text-xs text-gray-500 sm:mr-1 sm:text-right" role="status">
            {blockedReason}
          </p>
        )}
        <button
          type="button"
          onClick={handleNextClick}
          disabled={!canProceed || isSubmitting}
          className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-primary-700 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-primary-800 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto min-h-10"
        >
          {isSubmitting ? (
            <>
              <IconLoader size={16} className="animate-spin" />
              {WIZARD_MESSAGES.CREATING}
            </>
          ) : isLastStep ? (
            WIZARD_MESSAGES.CONFIRM_CREATE
          ) : (
            <>
              {WIZARD_MESSAGES.NEXT}
              <IconArrowRight size={16} />
            </>
          )}
        </button>
      </div>
    </div>
  )
}
