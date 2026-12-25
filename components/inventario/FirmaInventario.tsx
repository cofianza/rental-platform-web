'use client'

/**
 * La firma de un inventario cerrado (módulo de inventario v1.1, numerales 6.2 a 6.5): de qué contrato es anexo, quién
 * firma y cómo va, el plazo para firmar y agregar observaciones, el documento y lo que agregó quien firma desde su
 * enlace (anexo: no cambia lo del asesor). Si el envío falló o hay que corregir los datos: «Cambiar datos y reenviar».
 * El estado lo decide la firma del arrendatario o del propietario (6.4 y 6.5); la del asesor solo completa el documento.
 * En firme, el PDF definitivo (8.1) con su huella y la página pública para verificarlo (8.2).
 */

import { useMemo, useState } from 'react'
import {
  IconAlertTriangle,
  IconCheckCircle,
  IconClock,
  IconDownload,
  IconExternalLink,
  IconFileCheck,
  IconFileText,
  IconImage,
  IconLoader,
  IconPencil,
} from '@/components/icons'
import { Button } from '@/components/ui/Button'
import type { FotoVista, VistaInventario } from '@/hooks/useCapturaInventario'
import { formatDate, formatDateTime } from '@/lib/constants'
import { NOMBRE_ESTADO_FIRMANTE, nombresDeDestinos } from '@/lib/inventario/reglas'
import { cn } from '@/lib/utils'
import type {
  CualDocumentoInventario,
  EsperaDocumentoEnFirme,
  IDocumentoEnFirme,
  IFirmaInventario,
  IObservacionFirmante,
} from '@/types/inventario'

const NOMBRE_CONTRATO = { arrendamiento: 'contrato de arrendamiento', mandato: 'contrato de mandato' } as const

const mayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)

/** Fecha y hora en Colombia: «el 03/03/2026, 10:00 a. m. (hora de Colombia)» (el formato ya termina en punto). */
const elDia = (iso: string) => `el ${formatDateTime(iso)} (hora de Colombia)`

/**
 * Lo que falta del asesor, si él ya firmó y el asesor todavía no (su enlace le llega por WhatsApp cuando firma el
 * otro). Si el PDF definitivo ya salió sin su firma, firmar ahora solo completa el documento de la plataforma de firma.
 */
function faltaElAsesor(faltaAsesor: boolean, d: IDocumentoEnFirme | null | undefined): string {
  if (!faltaAsesor) return ''
  const base = ' Falta la firma del asesor por la inmobiliaria, con el enlace que le llegó por WhatsApp.'
  if (d?.listo && d.sin_firma_asesor)
    return `${base} El PDF definitivo ya se generó sin ella: si firma ahora, su firma queda en el documento firmado de la plataforma de firma, no en el PDF definitivo.`
  if (!d?.listo && d?.espera === 'asesor' && d.espera_hasta)
    return `${base} Si firma antes del ${formatDateTime(d.espera_hasta)} (hora de Colombia), su firma queda en el PDF definitivo.`
  return base
}

/** El estado de la firma en una línea. `quien` es el arrendatario o el propietario; `asesor`, lo que falta de él. */
function situacion(
  estado: VistaInventario['estado'],
  f: IFirmaInventario,
  quien: string,
  asesor: string,
  reenviable: boolean,
): { texto: string; tono: 'info' | 'ok' | 'alerta' } {
  switch (estado) {
    case 'en_observaciones':
      return {
        texto: `${mayuscula(quien)} firmó${f.firmado_en ? ` ${elDia(f.firmado_en)}` : ''}.${
          f.plazo_hasta ? ` Queda en firme ${elDia(f.plazo_hasta)}; hasta entonces puede agregar observaciones.` : ''
        }${asesor}`,
        tono: 'ok',
      }
    case 'en_firme':
      return { texto: `En firme${f.en_firme_en ? ` desde ${elDia(f.en_firme_en)}` : ''}.${asesor}`, tono: 'ok' }
    case 'sin_firma':
      return {
        texto: `Venció el plazo${f.plazo_hasta ? ` (${formatDateTime(f.plazo_hasta)}, hora de Colombia)` : ''} sin la firma ${quien.replace(/^el /, 'del ')}. Si firma después, queda en firme en ese momento.${
          // Los recordatorios (6.3) salen mientras el envío siga abierto en la plataforma de firma.
          f.intento?.estado === 'en_firma'
            ? ` El envío sigue abierto: ${quien.replace(/^el /, 'al ')} le siguen llegando recordatorios.`
            : f.intento?.estado === 'creando'
              ? ' Se está enviando a firma otra vez; espere un momento.'
              : reenviable
                ? ' Para enviárselo otra vez, use «Cambiar datos y reenviar».'
                : ''
        }`,
        tono: 'alerta',
      }
    default:
      if (f.intento?.estado === 'creando')
        return { texto: 'Enviando a la plataforma de firma… Si algo falla, le llega un aviso.', tono: 'info' }
      return {
        texto: f.plazo_hasta
          ? `Enviado a firmar. ${mayuscula(quien)} tiene hasta ${elDia(f.plazo_hasta)} para firmar y agregar observaciones con fotos; cuando firme, firma el asesor por la inmobiliaria.`
          : 'Enviado a firmar.',
        tono: 'info',
      }
  }
}

/** Por qué el PDF definitivo todavía no está y hasta cuándo se espera (lo calcula la API). */
function textoEspera(espera: EsperaDocumentoEnFirme, hasta: string | null | undefined): string {
  const fecha = hasta ? `${formatDateTime(hasta)} (hora de Colombia)` : null
  switch (espera) {
    case 'asesor':
      return fecha
        ? `Se genera cuando el asesor firme por la inmobiliaria en la plataforma de firma. Si no ha firmado el ${fecha}, se genera sin su firma.`
        : 'Se genera cuando el asesor firme por la inmobiliaria en la plataforma de firma; si no firma, se genera sin su firma un día después de quedar en firme.'
    case 'archivo':
      return fecha
        ? `Se genera cuando Cofianza guarde el documento firmado que devuelve la plataforma de firma. Si no ha llegado el ${fecha}, se genera sin él.`
        : 'Se genera cuando Cofianza guarde el documento firmado que devuelve la plataforma de firma; si no llega, se genera sin él un día después de la firma.'
    default:
      return 'Se está generando: toque «Descargar PDF definitivo» en un momento.'
  }
}

/** 8.1 y 8.2: el PDF definitivo del inventario en firme, su huella y la página para verificarlo. */
export function DocumentoEnFirme({
  d,
  quien,
  enLinea,
  onAbrir,
}: {
  d: IDocumentoEnFirme
  quien: string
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
  const descargable = d.listo || d.espera === 'generando'
  return (
    <div className="space-y-2 rounded-lg border border-primary-200 bg-primary-50 px-3 py-3">
      <h3 className="flex items-center gap-2 font-medium text-gray-900">
        <IconFileCheck className="h-4 w-4 shrink-0 text-primary-700" aria-hidden />
        PDF definitivo
      </h3>
      {d.listo ? (
        <>
          <p className="text-gray-700">
            {d.generado_en ? `Generado ${elDia(d.generado_en)}. ` : ''}Es el inventario en firme con las observaciones{' '}
            {quien === 'el propietario' ? 'del propietario' : 'del arrendatario'}, las firmas que había al generarlo, la
            huella de cada foto y el registro de auditoría.
            {d.sin_firma_asesor &&
              ' Se generó sin la firma del asesor: si firma después, su firma queda en el documento firmado de la plataforma de firma, no en este PDF.'}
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
          <span>{textoEspera(d.espera ?? 'generando', d.espera_hasta)}</span>
        </p>
      )}
      {(descargable || (d.listo && d.verificacion_url)) && (
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          {descargable && (
            <Button className="min-h-11 w-full sm:w-auto" onClick={() => void abrir()} disabled={!enLinea || abriendo}>
              {abriendo ? <IconLoader className="h-4 w-4 animate-spin" aria-hidden /> : <IconDownload className="h-4 w-4" aria-hidden />}
              Descargar PDF definitivo
            </Button>
          )}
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
      )}
      {d.listo && d.verificacion_url && (
        <p className="text-xs text-gray-600">
          Quien tenga el PDF puede cargarlo en esa página: compara su huella con la que guardó Cofianza y dice si fue
          alterado. El enlace también va impreso en el PDF.
        </p>
      )}
    </div>
  )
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
                  <img src={f.url} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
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

/** Quien firma con el asesor: el propietario (mandato o captación) o el arrendatario. */
export const quienFirmaInventario = (vista: VistaInventario, firma: IFirmaInventario): string =>
  (firma.intento ? firma.intento.anexo.contrato === 'mandato' : vista.tipo === 'captacion') ? 'el propietario' : 'el arrendatario'

interface Props {
  vista: VistaInventario
  firma: IFirmaInventario
  /** El asesor de la inmobiliaria: puede corregir y reenviar. */
  puedeReenviar: boolean
  enLinea: boolean
  onReenviar: () => void
  onAbrirDocumento: (cual: CualDocumentoInventario) => Promise<void> | void
  onVerFoto: (f: FotoVista) => void
}

export function FirmaInventario({ vista, firma, puedeReenviar, enLinea, onReenviar, onAbrirDocumento, onVerFoto }: Props) {
  const nombres = useMemo(() => nombresDeDestinos(vista), [vista])
  const intento = firma.intento
  const quien = quienFirmaInventario(vista, firma)
  const firmo = (q: 'firmante' | 'asesor') => intento?.firmantes.find((f) => f.quien === q)?.estado === 'firmado'
  // Un proceso que venció con la firma de quien recibe no es un fallo: esa firma cuenta (el inventario ya va en
  // observaciones o en firme); solo faltó la del asesor.
  const firmoSinAsesor = intento?.estado === 'incompleto' && firmo('firmante') && (vista.estado === 'en_observaciones' || vista.estado === 'en_firme')
  const fallo =
    !intento || intento.estado === 'fallido' || (intento.estado === 'incompleto' && !firmoSinAsesor) || intento.estado === 'cancelado'
  const faltaAsesor = intento?.estado === 'en_firma' && firmo('firmante') && !firmo('asesor')
  const reenviable = puedeReenviar && firma.puede_reenviar
  // Mientras se pide el enlace del documento, el botón no abre otra pestaña.
  const [abriendoDocumento, setAbriendoDocumento] = useState(false)
  const verDocumento = async (cual: CualDocumentoInventario) => {
    setAbriendoDocumento(true)
    try {
      await onAbrirDocumento(cual)
    } finally {
      setAbriendoDocumento(false)
    }
  }
  const s = situacion(
    vista.estado,
    firma,
    quien,
    firmoSinAsesor && !firmo('asesor')
      ? ' El proceso de firma venció sin la firma del asesor por la inmobiliaria.'
      : faltaElAsesor(faltaAsesor, firma.documento_en_firme),
    reenviable,
  )

  return (
    <section aria-labelledby="titulo-firma" className="space-y-3 rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm text-gray-800">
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
                ? (intento.motivo ?? 'No se pudo enviar a firmar.')
                : intento.estado === 'cancelado'
                  ? (intento.motivo ?? 'El envío a firmar se anuló.')
                  : `La firma no se completó.${intento.motivo ? ` ${intento.motivo}` : ''}`}
            {reenviable ? ' Use «Cambiar datos y reenviar».' : ''}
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
                  <span className="text-gray-500"> · {f.quien === 'asesor' ? 'asesor, por la inmobiliaria' : quien.replace('el ', '')}</span>
                  {(f.celular || f.email) && (
                    <span className="block text-xs text-gray-500">{[f.celular, f.email].filter(Boolean).join(' · ')}</span>
                  )}
                </span>
                <span className={cn('text-xs font-medium', f.estado === 'firmado' ? 'text-primary-700' : f.estado === 'rechazado' || f.estado === 'bloqueado' ? 'text-red-700' : 'text-gray-600')}>
                  {NOMBRE_ESTADO_FIRMANTE[f.estado]}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}

      {firma.documento_en_firme && (
        <DocumentoEnFirme
          d={firma.documento_en_firme}
          quien={quien}
          enLinea={enLinea}
          onAbrir={() => onAbrirDocumento('en_firme')}
        />
      )}

      {(intento?.documento || reenviable) && (
        <div className="flex flex-col gap-2 pt-1 sm:flex-row sm:flex-wrap">
          {intento?.documento && (
            <Button
              variante="secondary"
              className="min-h-11 w-full sm:w-auto"
              onClick={() => void verDocumento(intento.firmado ? 'firmado' : 'enviado')}
              disabled={!enLinea || abriendoDocumento}
            >
              {abriendoDocumento ? (
                <IconLoader className="h-4 w-4 animate-spin" aria-hidden />
              ) : (
                <IconFileText className="h-4 w-4" aria-hidden />
              )}
              {abriendoDocumento ? 'Abriendo…' : intento.firmado ? 'Ver documento firmado' : 'Ver documento enviado a firmar'}
            </Button>
          )}
          {reenviable && (
            <Button variante={fallo ? 'primary' : 'secondary'} className="min-h-11 w-full sm:w-auto" onClick={onReenviar} disabled={!enLinea}>
              <IconPencil className="h-4 w-4" aria-hidden />
              Cambiar datos y reenviar
            </Button>
          )}
        </div>
      )}
      {!enLinea && (intento?.documento || reenviable) && <p className="text-xs text-gray-600">Para esto necesita conexión.</p>}

      {firma.observaciones.length > 0 && (
        <div className="space-y-2 border-t border-gray-100 pt-3">
          <h3 className="font-medium text-gray-900">
            Observaciones {quien === 'el propietario' ? 'del propietario' : 'del arrendatario'} ({firma.observaciones.length})
          </h3>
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
