'use client'

/**
 * Las fotos de un espacio, elemento, contador o juego de llaves: las que ya tiene Cofianza y las guardadas en el
 * celular que faltan por enviar. Se ven en miniatura; al tocarlas, en grande.
 */

import { useRef, useState } from 'react'
import { IconAlertTriangle, IconCamera, IconClock, IconImage, IconMapPin, IconX } from '@/components/icons'
import type { FotoVista } from '@/hooks/useCapturaInventario'
import { useCerrarConAtras, useTrampaFoco } from '@/hooks/useTrampaFoco'
import { MAX_FOTOS_POR_DESTINO } from '@/lib/inventario/reglas'
import { formatDateTime } from '@/lib/constants'
import { cn } from '@/lib/utils'

interface FilaProps {
  fotos: FotoVista[]
  editable: boolean
  /** Qué se fotografía, para los textos de lectura de pantalla. */
  nombre: string
  onTomar?: () => void
  onVer: (f: FotoVista) => void
  onQuitar: (f: FotoVista) => void
}

function Miniatura({ foto }: { foto: FotoVista }) {
  const [rota, setRota] = useState(false)
  if (!foto.url || rota) {
    return (
      <span className="flex h-full w-full items-center justify-center bg-gray-100 text-gray-400">
        <IconImage className="h-6 w-6" aria-hidden />
      </span>
    )
  }
  // Miniatura del celular (blob:) o enlace firmado de Cofianza: next/image no aplica.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={foto.url} alt="" className="h-full w-full object-cover" onError={() => setRota(true)} />
}

export function FotosFila({ fotos, editable, nombre, onTomar, onVer, onQuitar }: FilaProps) {
  const rechazadas = fotos.filter((f) => f.estado === 'rechazada')
  // Cofianza recibe hasta MAX_FOTOS_POR_DESTINO por espacio, elemento, contador o llave.
  const lleno = fotos.length - rechazadas.length >= MAX_FOTOS_POR_DESTINO
  return (
    <div className="space-y-2">
      <ul className="flex flex-wrap gap-3 pr-1 pt-1" aria-label={`Fotos de ${nombre}`}>
        {fotos.map((f, i) => {
          const sinEnviar = f.estado === 'pendiente' || f.estado === 'enviada'
          return (
            <li key={f.id} className="relative">
              <button
                type="button"
                onClick={() => onVer(f)}
                aria-label={`Ver foto ${i + 1}${sinEnviar ? ', sin enviar' : ''}${f.estado === 'rechazada' ? ', no recibida' : ''}${f.lejana ? ', tomada lejos' : ''}`}
                className={cn(
                  'block h-16 w-16 overflow-hidden rounded-lg ring-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500',
                  f.estado === 'rechazada' ? 'ring-2 ring-red-500' : f.lejana ? 'ring-2 ring-amber-500' : 'ring-gray-200',
                )}
              >
                <Miniatura foto={f} />
              </button>
              {sinEnviar && (
                <span className="pointer-events-none absolute bottom-1 left-1 rounded-full bg-white/90 p-0.5 text-gray-700 shadow">
                  <IconClock className="h-3.5 w-3.5" aria-hidden />
                </span>
              )}
              {f.lejana && (
                <span className="pointer-events-none absolute bottom-1 right-1 rounded-full bg-amber-500 p-0.5 text-white shadow">
                  <IconMapPin className="h-3.5 w-3.5" aria-hidden />
                </span>
              )}
              {editable && (
                <button
                  type="button"
                  onClick={() => onQuitar(f)}
                  aria-label={`Quitar foto ${i + 1}`}
                  className="group absolute -right-3 -top-3 flex h-10 w-10 items-center justify-center rounded-full focus-visible:outline-none"
                >
                  <span className="flex h-7 w-7 items-center justify-center rounded-full border border-gray-200 bg-white text-gray-600 shadow-sm group-hover:text-red-700 group-focus-visible:ring-2 group-focus-visible:ring-primary-500">
                    <IconX className="h-3.5 w-3.5" aria-hidden />
                  </span>
                </button>
              )}
            </li>
          )
        })}
        {editable && onTomar && !lleno && (
          <li>
            <button
              type="button"
              onClick={onTomar}
              className="flex h-16 w-16 flex-col items-center justify-center gap-0.5 rounded-lg border-2 border-dashed border-gray-300 text-xs font-medium text-gray-700 hover:border-primary-500 hover:text-primary-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
            >
              <IconCamera className="h-5 w-5" aria-hidden />
              Foto
              <span className="sr-only"> de {nombre}</span>
            </button>
          </li>
        )}
      </ul>
      {editable && onTomar && lleno && (
        <p className="text-xs text-gray-600">Máximo {MAX_FOTOS_POR_DESTINO} fotos aquí. Para tomar otra, quite una.</p>
      )}
      {rechazadas.length > 0 && (
        <ul className="space-y-1">
          {rechazadas.map((f) => (
            <li key={f.id} className="flex items-start gap-1.5 text-xs text-red-700">
              <IconAlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
              {f.motivo ?? 'Cofianza no recibió esta foto. Quítela y tómela de nuevo.'}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** La foto en grande. La guardada en el celular se ve en vista previa hasta que llegue a Cofianza. */
export function VisorFoto({ foto, onCerrar }: { foto: FotoVista; onCerrar: () => void }) {
  const raizRef = useRef<HTMLDivElement>(null)
  const [rota, setRota] = useState(false)
  useTrampaFoco(raizRef, onCerrar)
  useCerrarConAtras(onCerrar)

  return (
    <div
      ref={raizRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label="Foto"
      className="fixed inset-0 z-50 flex flex-col bg-black/95 text-white focus:outline-none"
    >
      <div className="flex items-center gap-3 px-4 pb-2 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <p className="min-w-0 flex-1 text-xs text-white/80">
          Tomada {formatDateTime(foto.capturada_en)}
          {foto.estado === 'en_cofianza' ? '' : ' · vista previa, sin enviar'}
        </p>
        <button
          type="button"
          onClick={onCerrar}
          aria-label="Cerrar"
          className="flex h-11 w-11 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
        >
          <IconX className="h-5 w-5" aria-hidden />
        </button>
      </div>
      <div className="flex min-h-0 flex-1 items-center justify-center p-2">
        {foto.url && !rota ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={foto.url} alt="" className="max-h-full max-w-full object-contain" onError={() => setRota(true)} />
        ) : (
          <p className="text-sm">
            {foto.url ? 'No se pudo cargar la foto. Vuelva a intentarlo en un momento.' : 'La foto no se puede mostrar sin conexión.'}
          </p>
        )}
      </div>
      {foto.lejana && (
        <p className="flex items-center justify-center gap-1.5 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] text-sm text-amber-300">
          <IconMapPin className="h-4 w-4" aria-hidden />
          Tomada lejos de donde se tomaron las demás.
        </p>
      )}
    </div>
  )
}
