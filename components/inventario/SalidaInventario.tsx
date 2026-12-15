'use client'

/**
 * Lo propio de la SALIDA y la INSPECCION (módulo de inventario v1.1, numerales 7 y 8.1): contra qué entrada se comparan,
 * la fecha de restitución y el plazo de la salida (7.5, con la marca de fuera de plazo), sus diferencias (7.8) y, al
 * cerrar (7.9), el PDF comparativo con la foto de la entrada junto a la de hoy.
 */

import { useState } from 'react'
import {
  IconAlertTriangle,
  IconChevronRight,
  IconClock,
  IconDownload,
  IconExternalLink,
  IconFileCheck,
  IconCompare,
  IconLoader,
} from '@/components/icons'
import { Button } from '@/components/ui/Button'
import type { VistaInventario } from '@/hooks/useCapturaInventario'
import { formatDate, formatDateTime } from '@/lib/constants'
import { NOMBRE_COMPARACION, rutaCaptura } from '@/lib/inventario/reglas'
import type { IDiferenciaSalida, IDocumentoEnFirme } from '@/types/inventario'

const ENLACE =
  'inline-flex min-h-10 items-center gap-1 font-medium underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500'

/** 7.1 y 7.5: la entrada contra la que se compara y, en la salida, la restitución y su plazo. */
export function ResumenComparativo({ vista, enLinea }: { vista: VistaInventario; enLinea: boolean }) {
  const comp = vista.comparativo
  if (!comp) return null
  const entrada = comp.entrada
  const salida = vista.tipo === 'salida'
  return (
    <section aria-labelledby="titulo-comparativo" className="space-y-1 rounded-lg border border-gray-200 bg-white px-4 py-3 text-sm text-gray-800">
      <h2 id="titulo-comparativo" className="flex items-center gap-2 font-semibold text-gray-900">
        <IconCompare className="h-4 w-4 shrink-0 text-gray-500" aria-hidden />
        Se compara con {entrada?.tipo === 'ingreso_total' ? 'el ingreso Cofianza Total' : 'la entrada'}
      </h2>
      {entrada && (
        <p>
          Versión {entrada.version}
          {entrada.en_firme_en ? `, en firme desde el ${formatDateTime(entrada.en_firme_en)} (hora de Colombia)` : ''}. Cada elemento
          se marca frente a cómo quedó en ella.
        </p>
      )}
      {salida && comp.fecha_restitucion && (
        <p>
          Restitución del inmueble: {formatDate(comp.fecha_restitucion)}.
          {comp.plazo_inicio_hasta ? ` Plazo para iniciar la salida: hasta el ${formatDate(comp.plazo_inicio_hasta)}.` : ''}
        </p>
      )}
      {salida && comp.fuera_de_plazo && (
        <p className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-amber-900">
          <IconAlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span>
            <span className="font-medium">Iniciada fuera de plazo.</span> Queda registrado así en el inventario y en su PDF.
          </span>
        </p>
      )}
      {entrada && (
        <a href={rutaCaptura(entrada.id)} className={ENLACE}>
          Ver la entrada{enLinea ? '' : ' (necesita conexión si no la ha abierto en este celular)'}
          <IconChevronRight className="h-4 w-4 shrink-0" aria-hidden />
        </a>
      )}
    </section>
  )
}

/** 7.4 y 7.8: las diferencias de la salida (daño, faltante, suciedad y llaves que faltan). */
export function DiferenciasSalida({ diferencias, cerrada }: { diferencias: IDiferenciaSalida[]; cerrada: boolean }) {
  return (
    <section aria-labelledby="titulo-diferencias" className="rounded-lg border border-gray-200 bg-white px-4 py-3 text-sm text-gray-800">
      <h2 id="titulo-diferencias" className="font-semibold text-gray-900">
        Diferencias con la entrada ({diferencias.length})
      </h2>
      {diferencias.length === 0 ? (
        <p className="mt-1 text-gray-600">
          {cerrada ? 'La salida se cerró sin diferencias con la entrada.' : 'Por ahora, ninguna: nada marcado como daño, faltante o suciedad y, de las llaves ya contadas, no falta ninguna.'}
        </p>
      ) : (
        <>
          <ul className="mt-2 space-y-1.5">
            {diferencias.map((d) => (
              <li key={`${d.tipo}-${d.id}`} className="break-words">
                <span className="font-medium text-gray-900">{d.donde}:</span>{' '}
                <span className="font-medium text-red-800">
                  {NOMBRE_COMPARACION[d.comparacion]}
                  {d.cantidad ? ` (${d.cantidad})` : ''}
                </span>
                {d.descripcion ? `. ${d.descripcion}` : ''}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-gray-600">
            {cerrada
              ? 'Quedaron registradas al cerrar la salida y no se pueden agregar otras después.'
              : 'Al cerrar la salida quedan registradas y ya no se pueden agregar otras.'}
          </p>
        </>
      )}
    </section>
  )
}

/** 8.1 y 8.2: el PDF comparativo, que se genera al cerrar (sin firma), con su huella y la página para verificarlo. */
export function DocumentoComparativo({
  d,
  salida,
  enLinea,
  onAbrir,
}: {
  d: IDocumentoEnFirme
  /** La inspección no tiene diferencias: su PDF no trae esa sección. */
  salida: boolean
  enLinea: boolean
  onAbrir: () => Promise<void> | void
}) {
  const [abriendo, setAbriendo] = useState(false)
  const abrir = async () => {
    setAbriendo(true)
    try {
      await onAbrir()
    } finally {
      setAbriendo(false)
    }
  }
  return (
    <section aria-labelledby="titulo-pdf" className="space-y-2 rounded-lg border border-primary-200 bg-primary-50 px-4 py-3 text-sm">
      <h2 id="titulo-pdf" className="flex items-center gap-2 font-semibold text-gray-900">
        <IconFileCheck className="h-4 w-4 shrink-0 text-primary-700" aria-hidden />
        PDF del inventario
      </h2>
      {d.listo ? (
        <>
          <p className="text-gray-700">
            {d.generado_en ? `Generado el ${formatDateTime(d.generado_en)} (hora de Colombia). ` : ''}
            {salida
              ? 'Muestra la foto de la entrada junto a la de hoy, las diferencias, la huella de cada foto y el registro de auditoría.'
              : 'Muestra cada elemento como estaba en la entrada y como está hoy, con las fotos lado a lado, la huella de cada foto y el registro de auditoría.'}
          </p>
          {d.sha256 && (
            <p className="text-xs text-gray-600">
              Huella SHA-256 del PDF: <span className="break-all font-mono text-gray-800">{d.sha256}</span>
            </p>
          )}
        </>
      ) : (
        <p className="flex items-start gap-2 text-gray-700" role="status">
          <IconClock className="mt-0.5 h-4 w-4 shrink-0 text-gray-500" aria-hidden />
          <span>Se está generando: toque «Descargar PDF» en un momento.</span>
        </p>
      )}
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
        <Button className="min-h-11 w-full sm:w-auto" onClick={() => void abrir()} disabled={!enLinea || abriendo}>
          {abriendo ? <IconLoader className="h-4 w-4 animate-spin" aria-hidden /> : <IconDownload className="h-4 w-4" aria-hidden />}
          Descargar PDF
        </Button>
        {d.listo && d.verificacion_url && (
          <a
            href={d.verificacion_url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center justify-center gap-1.5 text-sm font-medium text-primary-700 underline-offset-2 hover:underline"
          >
            Página para verificarlo
            <IconExternalLink className="h-4 w-4" aria-hidden />
            <span className="sr-only">(abre en otra pestaña)</span>
          </a>
        )}
      </div>
      {!enLinea && <p className="text-xs text-gray-600">Para descargarlo necesita conexión.</p>}
      {d.listo && d.verificacion_url && (
        <p className="text-xs text-gray-600">
          Quien tenga el PDF puede cargarlo en esa página: compara su huella con la que guardó Cofianza y dice si fue alterado.
          El enlace también va impreso en el PDF.
        </p>
      )}
    </section>
  )
}
