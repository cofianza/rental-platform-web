'use client'

/**
 * La firma de un inventario cerrado (módulo de inventario v1.1, numerales 6.2 a 6.5): de qué contrato es anexo, quién
 * firma y cómo va, el plazo para firmar y agregar observaciones, el documento y lo que agregó quien firma desde su
 * enlace (anexo: no cambia lo del asesor). Si el envío falló o hay que corregir los datos: «Corregir y reenviar».
 */

import { useMemo } from 'react'
import { IconAlertTriangle, IconCheckCircle, IconClock, IconFileText, IconImage, IconPencil } from '@/components/icons'
import { Button } from '@/components/ui/Button'
import type { FotoVista, VistaInventario } from '@/hooks/useCapturaInventario'
import { formatDate, formatDateTime } from '@/lib/constants'
import { NOMBRE_ESTADO_FIRMANTE, nombresDeDestinos } from '@/lib/inventario/reglas'
import { cn } from '@/lib/utils'
import type { IFirmaInventario, IObservacionFirmante } from '@/types/inventario'

const NOMBRE_CONTRATO = { arrendamiento: 'contrato de arrendamiento', mandato: 'contrato de mandato' } as const

/** El estado de la firma en una línea (con el plazo, en hora de Colombia). */
function situacion(estado: VistaInventario['estado'], f: IFirmaInventario): { texto: string; tono: 'info' | 'ok' | 'alerta' } {
  const plazo = f.plazo_hasta ? formatDateTime(f.plazo_hasta) : null
  switch (estado) {
    case 'en_observaciones':
      return {
        texto: `Firmado${f.firmado_en ? ` el ${formatDateTime(f.firmado_en)}` : ''}. ${plazo ? `Queda en firme el ${plazo} (hora de Colombia); hasta entonces quien firma puede agregar observaciones.` : ''}`,
        tono: 'ok',
      }
    case 'en_firme':
      return { texto: `En firme${f.en_firme_en ? ` desde el ${formatDateTime(f.en_firme_en)}` : ''}.`, tono: 'ok' }
    case 'sin_firma':
      return {
        texto: `Venció el plazo${plazo ? ` (${plazo})` : ''} sin la firma de quien firma con usted. Si firma después, queda en firme en ese momento.`,
        tono: 'alerta',
      }
    default:
      return {
        texto: plazo
          ? `Enviado a firmar. Quien firma tiene hasta el ${plazo} (hora de Colombia) para firmar y agregar observaciones con fotos.`
          : 'Enviado a firmar.',
        tono: 'info',
      }
  }
}

function Observacion({
  o,
  nombre,
  onVerFoto,
}: {
  o: IObservacionFirmante
  nombre: string
  onVerFoto: (f: FotoVista) => void
}) {
  return (
    <li className="space-y-1.5 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2">
      <p className="text-xs font-medium text-gray-600">
        {nombre} · {formatDateTime(o.creada_en)}
      </p>
      <p className="whitespace-pre-line break-words text-gray-900">{o.texto}</p>
      {o.fotos.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label={`Fotos de la observación sobre ${nombre}`}>
          {o.fotos.map((f, i) => (
            <li key={f.id}>
              <button
                type="button"
                onClick={() => onVerFoto({ id: f.id, url: f.url, estado: 'en_cofianza', capturada_en: f.capturada_en })}
                aria-label={`Ver foto ${i + 1}`}
                className="block h-14 w-14 overflow-hidden rounded-lg ring-1 ring-gray-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
              >
                {f.url ? (
                  // Enlace firmado de Cofianza: next/image no aplica.
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={f.url} alt="" className="h-full w-full object-cover" />
                ) : (
                  <span className="flex h-full w-full items-center justify-center bg-gray-100 text-gray-400">
                    <IconImage className="h-5 w-5" aria-hidden />
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </li>
  )
}

interface Props {
  vista: VistaInventario
  firma: IFirmaInventario
  /** El asesor de la inmobiliaria: puede corregir y reenviar. */
  puedeReenviar: boolean
  enLinea: boolean
  onReenviar: () => void
  onAbrirDocumento: () => void
  onVerFoto: (f: FotoVista) => void
}

export function FirmaInventario({ vista, firma, puedeReenviar, enLinea, onReenviar, onAbrirDocumento, onVerFoto }: Props) {
  const nombres = useMemo(() => nombresDeDestinos(vista), [vista])
  const intento = firma.intento
  const fallo = !intento || intento.estado === 'fallido' || intento.estado === 'incompleto'
  const s = situacion(vista.estado, firma)
  const reenviable = puedeReenviar && firma.puede_reenviar

  return (
    <section aria-labelledby="titulo-firma" className="space-y-3 rounded-lg border border-gray-200 bg-white px-4 py-3 text-sm text-gray-800">
      <h2 id="titulo-firma" className="flex items-center gap-2 font-semibold text-gray-900">
        <IconFileText className="h-4 w-4 shrink-0 text-gray-500" aria-hidden />
        Firma
      </h2>

      {fallo ? (
        <p className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-red-800" role="status">
          <IconAlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span>
            {!intento
              ? 'No se pudo enviar a firmar.'
              : intento.estado === 'fallido'
                ? `No se pudo enviar a firmar${intento.motivo ? `: ${intento.motivo}` : '.'}`
                : `La firma no se completó${intento.motivo ? `: ${intento.motivo}` : '.'}`}
            {reenviable ? ' Revise los datos y reenvíelo.' : ''}
          </span>
        </p>
      ) : (
        <p
          className={cn(
            'flex items-start gap-2',
            s.tono === 'alerta' ? 'text-amber-900' : s.tono === 'ok' ? 'text-primary-800' : 'text-gray-800',
          )}
        >
          {s.tono === 'ok' ? (
            <IconCheckCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          ) : s.tono === 'alerta' ? (
            <IconAlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          ) : (
            <IconClock className="mt-0.5 h-4 w-4 shrink-0 text-gray-500" aria-hidden />
          )}
          <span>{s.texto}</span>
        </p>
      )}

      {intento && (
        <>
          <p className="break-words text-gray-700">
            Anexo del {NOMBRE_CONTRATO[intento.anexo.contrato]} N.º {intento.anexo.numero}
            {intento.anexo.fecha ? ` del ${formatDate(intento.anexo.fecha)}` : ''}.
            {intento.numero > 1 ? ` Envío ${intento.numero}.` : ''}
          </p>
          <ul className="space-y-1" aria-label="Quién firma">
            {intento.firmantes.map((f) => (
              <li key={f.quien} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                <span className="min-w-0 break-words">
                  {f.nombre}
                  <span className="text-gray-500"> · {f.quien === 'asesor' ? 'por la inmobiliaria' : 'quien firma con usted'}</span>
                </span>
                <span className={cn('text-xs font-medium', f.estado === 'firmado' ? 'text-primary-700' : f.estado === 'rechazado' || f.estado === 'bloqueado' ? 'text-red-700' : 'text-gray-600')}>
                  {NOMBRE_ESTADO_FIRMANTE[f.estado]}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}

      {(intento?.documento || reenviable) && (
        <div className="flex flex-col gap-2 pt-1 sm:flex-row sm:flex-wrap">
          {intento?.documento && (
            <Button variante="secondary" className="min-h-11 w-full sm:w-auto" onClick={onAbrirDocumento} disabled={!enLinea}>
              <IconFileText className="h-4 w-4" aria-hidden />
              {intento.firmado ? 'Ver documento firmado' : 'Ver documento enviado a firmar'}
            </Button>
          )}
          {reenviable && (
            <Button variante={fallo ? 'primary' : 'secondary'} className="min-h-11 w-full sm:w-auto" onClick={onReenviar} disabled={!enLinea}>
              <IconPencil className="h-4 w-4" aria-hidden />
              Corregir y reenviar
            </Button>
          )}
        </div>
      )}
      {!enLinea && (intento?.documento || reenviable) && <p className="text-xs text-gray-600">Para esto necesita conexión.</p>}

      {firma.observaciones.length > 0 && (
        <div className="space-y-2 border-t border-gray-100 pt-3">
          <h3 className="font-medium text-gray-900">Observaciones de quien firma ({firma.observaciones.length})</h3>
          <p className="text-xs text-gray-600">Son un anexo del inventario: no cambian lo que registró el asesor.</p>
          <ul className="space-y-2">
            {firma.observaciones.map((o) => (
              <Observacion key={o.id} o={o} nombre={nombres.get(o.destino_id) ?? 'Elemento'} onVerFoto={onVerFoto} />
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}
