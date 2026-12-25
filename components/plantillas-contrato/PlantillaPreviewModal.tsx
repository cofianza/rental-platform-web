'use client'

import { Modal } from '@/components/ui/Modal'
import { IconX } from '@/components/icons'
import { nombreVariable, type VariablePlantilla } from '@/types/plantilla-contrato'

interface PlantillaPreviewModalProps {
  isOpen: boolean
  nombre: string
  html: string
  variables: VariablePlantilla[]
  onClose: () => void
}

export function PlantillaPreviewModal({
  isOpen,
  nombre,
  html,
  variables,
  onClose,
}: PlantillaPreviewModalProps) {
  if (!isOpen) return null

  return (
    <Modal isOpen onClose={onClose} bare ariaLabel="Vista previa de la plantilla" closeOnBackdrop className="rounded-xl w-full max-w-4xl max-h-[90vh] overflow-hidden mx-4 flex flex-col">
      {/* Header */}
      <div className="flex items-start justify-between gap-3 px-4 py-4 sm:px-6 border-b border-gray-200 shrink-0">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold text-gray-900 break-words">
            Vista Previa: {nombre}
          </h2>
          <p className="text-xs text-gray-500 mt-0.5">
            Con datos de ejemplo; los campos sin ejemplo salen entre corchetes, p. ej. [inmueble.direccion]
          </p>
        </div>
        <button type="button" data-modal-close aria-label="Cerrar"
          onClick={onClose}
          className="p-1.5 text-gray-500 hover:text-gray-600 rounded-md hover:bg-gray-100"
        >
          <IconX size={20} />
        </button>
      </div>

      {/* Variables usadas */}
      {variables.length > 0 && (
        <div className="px-4 py-3 sm:px-6 bg-gray-50 border-b border-gray-200 shrink-0">
          <p className="text-xs font-medium text-gray-600 mb-1.5">
            Variables utilizadas ({variables.length}):
          </p>
          <div className="flex flex-wrap gap-1.5">
            {variables.map(nombreVariable).map((v) => (
              <span
                key={v}
                className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-teal-100 text-teal-800"
              >
                {v}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* HTML preview */}
      {/* En iframe: el <style> de la plantilla (body, h2, table…) no se sale al panel. */}
      <div className="flex-1 overflow-y-auto p-2 sm:p-6">
        <iframe
          srcDoc={html}
          sandbox=""
          title="Vista previa de la plantilla"
          className="w-full h-[70vh] border-0 bg-white"
        />
      </div>

      {/* Footer */}
      <div className="px-4 py-3 sm:px-6 border-t border-gray-200 shrink-0">
        <button
          onClick={onClose}
          className="px-4 py-2 text-sm font-semibold text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 min-h-10"
        >
          Cerrar
        </button>
      </div>
    </Modal>
  )
}
