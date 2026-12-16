'use client'

/**
 * Lo propio de la SALIDA y la INSPECCION (módulo de inventario v1.1, numerales 7 y 8.1): contra qué entrada se comparan,
 * la fecha de restitución y el plazo de la salida (7.5, con la marca de fuera de plazo), sus diferencias (7.8), la firma
 * de la salida (7.6: quien recibe y, si está presente, el arrendatario) y, al cerrar (7.9), el PDF comparativo con la
 * foto de la entrada junto a la de hoy. El de la salida espera las firmas; el de la inspección se genera al cerrarla.
 */

import { useState } from 'react'
import {
  IconAlertTriangle,
  IconCheckCircle,
  IconChevronRight,
  IconClock,
  IconDownload,
  IconExternalLink,
  IconFileCheck,
  IconFileText,
  IconCompare,
  IconLoader,
  IconPencil,
} from '@/components/icons'
import { Button } from '@/components/ui/Button'
import { FotosFila } from '@/components/inventario/FotosInventario'
import type { FotoVista, VistaInventario } from '@/hooks/useCapturaInventario'
import { formatDate, formatDateTime } from '@/lib/constants'
import { NOMBRE_COMPARACION, NOMBRE_ESTADO_FIRMANTE, rutaCaptura } from '@/lib/inventario/reglas'
import { cn } from '@/lib/utils'
import type {
  CualDocumentoInventario,
  EsperaDocumentoEnFirme,
  IDiferenciaSalida,
  IDocumentoEnFirme,
  IFirmaInventario,
  IObservacionEntrada,
} from '@/types/inventario'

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

/**
 * Lo que el arrendatario anotó de un elemento, contador o juego de llaves al firmar la entrada (6.3), con sus fotos:
 * en la SALIDA y la INSPECCION se ve junto a cómo quedó en la entrada. Nada si no anotó nada (o la API es anterior).
 */
export function ObservacionesEntrada({
  observaciones,
  nombre,
  onVerFoto,
}: {
  observaciones: IObservacionEntrada[] | undefined
  /** Qué es, para los textos de lectura de pantalla de las fotos. */
  nombre: string
  onVerFoto: (f: FotoVista) => void
}) {
  if (!observaciones?.length) return null
  return (
    <ul className="space-y-2">
      {observaciones.map((o) => (
        <li key={o.id} className="space-y-1.5">
          <p className="whitespace-pre-line break-words text-xs text-gray-700">
            <span className="font-medium text-gray-900">Observación del arrendatario en la entrada:</span> {o.texto}
          </p>
          {o.fotos.length > 0 && (
            <FotosFila
              fotos={o.fotos.map((f) => ({ id: f.id, url: f.url, estado: 'en_cofianza', capturada_en: o.creada_en }))}
              editable={false}
              nombre={`la observación del arrendatario sobre ${nombre}`}
              onVer={onVerFoto}
              onQuitar={() => undefined}
            />
          )}
        </li>
      ))}
    </ul>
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

const PLATAFORMA = 'con el enlace que le llegó por WhatsApp desde Auco, la plataforma de firma'

/** Cómo va la firma de la salida, en una línea. Quien mira puede ser el asesor, otro miembro o Cofianza. */
function situacionFirma(
  firma: IFirmaInventario,
  d: IDocumentoEnFirme | null | undefined,
  reenviable: boolean,
  /** Quien podría reenviarla ya no puede (pasó el plazo o su PDF ya se generó): se le dice qué le queda. */
  sinReenvio: boolean,
): { texto: string; tono: 'info' | 'ok' | 'error' | 'alerta' } {
  const intento = firma.intento
  const usar = reenviable
    ? ' Use «Cambiar datos y reenviar».'
    : sinReenvio
      ? ' Ya no se puede reenviar: si hace falta, corríjala con una versión nueva.'
      : ''
  // Con el PDF ya generado, lo que firmen después queda solo en el documento de la plataforma de firma.
  const tarde = d?.listo && d.sin_firmas
  if (!intento) return { texto: `No se pudo enviar a firmar.${usar}`, tono: 'error' }
  const firmo = (q: 'firmante' | 'asesor') => intento.firmantes.find((f) => f.quien === q)?.estado === 'firmado'
  const conArrendatario = intento.firmantes.some((f) => f.quien === 'firmante')
  switch (intento.estado) {
    case 'creando':
      return { texto: 'Enviando a la plataforma de firma… Si algo falla, le llega un aviso a quien la envió.', tono: 'info' }
    case 'completo':
      return {
        texto: `${conArrendatario ? 'Firmaron quien recibe el inmueble y el arrendatario' : 'Firmó quien recibe el inmueble'}${
          firma.firmado_en ? ` (${formatDateTime(firma.firmado_en)}, hora de Colombia)` : ''
        }.`,
        tono: 'ok',
      }
    case 'fallido':
      return { texto: `${intento.motivo ?? 'No se pudo enviar a firmar.'}${usar}`, tono: 'error' }
    case 'cancelado':
      return { texto: `${intento.motivo ?? 'El envío a firmar se anuló.'}${usar}`, tono: 'error' }
    case 'incompleto':
      return { texto: `La firma no se completó.${intento.motivo ? ` ${intento.motivo}` : ''}${usar}`, tono: 'error' }
    default: {
      // Firma primero quien recibe; solo entonces la plataforma de firma le escribe al arrendatario.
      const falta = !firmo('asesor')
        ? `Falta la firma de quien recibe el inmueble, ${PLATAFORMA}${
            conArrendatario ? '; cuando firme, al arrendatario le llega el suyo' : ''
          }.`
        : `Quien recibe el inmueble ya firmó. Falta la firma del arrendatario, ${PLATAFORMA}.`
      return tarde
        ? { texto: `${falta} El PDF de la salida ya se generó: esa firma queda en el documento de la plataforma de firma, no en el PDF.`, tono: 'alerta' }
        : { texto: `Enviada a firmar. ${falta}`, tono: 'info' }
    }
  }
}

/**
 * 7.6: la firma de una SALIDA cerrada. Firma quien recibe (el asesor que la cerró, primero) y, si estuvo presente, el
 * arrendatario después; si no estuvo, recibe por correo el enlace para conocerla. No cambia el estado de la salida ni abre plazo
 * de observaciones. Se puede corregir y reenviar mientras su PDF espera las firmas (`reenviar_hasta`).
 */
export function FirmaSalida({
  firma,
  documento,
  puedeReenviar,
  enLinea,
  onReenviar,
  onAbrirDocumento,
}: {
  firma: IFirmaInventario
  documento: IDocumentoEnFirme | null | undefined
  /** El asesor de la inmobiliaria: puede corregir y reenviar. */
  puedeReenviar: boolean
  enLinea: boolean
  onReenviar: () => void
  onAbrirDocumento: (cual: CualDocumentoInventario) => Promise<void> | void
}) {
  const intento = firma.intento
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
  const s = situacionFirma(firma, documento, reenviable, puedeReenviar && !firma.puede_reenviar)
  const conocimiento = intento?.conocimiento ?? null
  const Icono = s.tono === 'ok' ? IconCheckCircle : s.tono === 'info' ? IconClock : IconAlertTriangle
  return (
    <section aria-labelledby="titulo-firma" className="space-y-3 rounded-lg border border-gray-200 bg-white px-4 py-3 text-sm text-gray-800">
      <h2 id="titulo-firma" className="flex items-center gap-2 font-semibold text-gray-900">
        <IconFileText className="h-4 w-4 shrink-0 text-gray-500" aria-hidden />
        Firma de la salida
      </h2>
      <p
        role="status"
        className={cn(
          'flex items-start gap-2',
          s.tono === 'error'
            ? 'rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-red-800'
            : s.tono === 'alerta'
              ? 'text-amber-900'
              : s.tono === 'ok'
                ? 'text-primary-800'
                : 'text-gray-800',
        )}
      >
        <Icono className={cn('mt-0.5 h-4 w-4 shrink-0', s.tono === 'info' && 'text-gray-500')} aria-hidden />
        <span>{s.texto}</span>
      </p>

      {intento && intento.numero > 1 && <p className="text-gray-700">Envío {intento.numero}.</p>}
      {intento && (
        <ul className="space-y-1" aria-label="Quién firma">
          {intento.firmantes.map((f) => (
            <li key={f.quien} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
              <span className="min-w-0 break-words">
                {f.nombre}
                <span className="text-gray-500"> · {f.quien === 'asesor' ? 'recibe el inmueble' : 'arrendatario'}</span>
                {(f.celular || f.email) && (
                  <span className="block break-all text-xs text-gray-500">{[f.celular, f.email].filter(Boolean).join(' · ')}</span>
                )}
              </span>
              <span
                className={cn(
                  'text-xs font-medium',
                  f.estado === 'firmado' ? 'text-primary-700' : f.estado === 'rechazado' || f.estado === 'bloqueado' ? 'text-red-700' : 'text-gray-600',
                )}
              >
                {NOMBRE_ESTADO_FIRMANTE[f.estado]}
              </span>
            </li>
          ))}
          {conocimiento && (
            <li className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
              <span className="min-w-0 break-words">
                {conocimiento.nombre}
                <span className="text-gray-500"> · arrendatario, no estuvo presente</span>
                <span className="block break-all text-xs text-gray-500">{conocimiento.email}</span>
              </span>
              <span className="text-xs font-medium text-gray-600">
                {conocimiento.enviado_en
                  ? `No firma · enlace enviado por correo (${formatDateTime(conocimiento.enviado_en)})`
                  : 'No firma · el enlace todavía no ha salido por correo'}
              </span>
            </li>
          )}
        </ul>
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
            <Button variante={s.tono === 'error' ? 'primary' : 'secondary'} className="min-h-11 w-full sm:w-auto" onClick={onReenviar} disabled={!enLinea}>
              <IconPencil className="h-4 w-4" aria-hidden />
              Cambiar datos y reenviar
            </Button>
          )}
        </div>
      )}
      {reenviable && firma.reenviar_hasta && (
        <p className="text-xs text-gray-600">
          Se puede reenviar hasta el {formatDateTime(firma.reenviar_hasta)} (hora de Colombia). Después, el PDF de la salida se
          genera con las firmas que haya.
        </p>
      )}
      {!enLinea && (intento?.documento || reenviable) && <p className="text-xs text-gray-600">Para esto necesita conexión.</p>}
    </section>
  )
}

/** Por qué el PDF de la salida todavía no está y hasta cuándo se espera (lo calcula la API). */
function textoEsperaSalida(espera: EsperaDocumentoEnFirme, hasta: string | null | undefined): string {
  const fecha = hasta ? `${formatDateTime(hasta)} (hora de Colombia)` : null
  switch (espera) {
    case 'firmas':
      return fecha
        ? `Se genera cuando firmen la salida. Si el ${fecha} falta alguna firma, se genera con las que haya.`
        : 'Se genera cuando firmen la salida; si falta alguna firma, se genera con las que haya un día después del cierre.'
    case 'archivo':
      return fecha
        ? `Ya firmaron. Se genera cuando Cofianza guarde el documento firmado que devuelve la plataforma de firma, a más tardar el ${fecha}.`
        : 'Ya firmaron. Se genera cuando Cofianza guarde el documento firmado que devuelve la plataforma de firma.'
    default:
      return 'Se está generando: toque «Descargar PDF» en un momento.'
  }
}

/**
 * 8.1 y 8.2: el PDF comparativo, con su huella y la página para verificarlo. El de la inspección se genera al cerrarla
 * (no se firma); el de la salida espera las firmas (7.6) y, si no llegan a tiempo, sale con las que haya.
 */
export function DocumentoComparativo({
  d,
  salida,
  enFirma = false,
  enLinea,
  onAbrir,
}: {
  d: IDocumentoEnFirme
  /** La inspección no tiene diferencias: su PDF no trae esa sección. */
  salida: boolean
  /** SALIDA: su último envío a firma sigue abierto (todavía puede llegar una firma). */
  enFirma?: boolean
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
  // Mientras espera las firmas (o el documento firmado) no hay PDF que pedir: el que salió a firma está en «Firma de la salida».
  const descargable = d.listo || !d.espera || d.espera === 'generando'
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
              ? 'Muestra la foto de la entrada junto a la de la salida, las diferencias, las firmas, la huella de cada foto y el registro de auditoría.'
              : 'Muestra cada elemento como estaba en la entrada y como está hoy, con las fotos lado a lado, la huella de cada foto y el registro de auditoría.'}
            {d.sin_firmas &&
              ` Se generó sin alguna de las firmas${
                enFirma ? ': las que lleguen después quedan en el documento de la plataforma de firma, no en este PDF' : ''
              }.`}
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
          <span>{textoEsperaSalida(d.espera ?? 'generando', d.espera_hasta)}</span>
        </p>
      )}
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
        {descargable && (
          <Button className="min-h-11 w-full sm:w-auto" onClick={() => void abrir()} disabled={!enLinea || abriendo}>
            {abriendo ? <IconLoader className="h-4 w-4 animate-spin" aria-hidden /> : <IconDownload className="h-4 w-4" aria-hidden />}
            Descargar PDF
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
      {!enLinea && descargable && <p className="text-xs text-gray-600">Para descargarlo necesita conexión.</p>}
      {d.listo && d.verificacion_url && (
        <p className="text-xs text-gray-600">
          Quien tenga el PDF puede cargarlo en esa página: compara su huella con la que guardó Cofianza y dice si fue alterado.
          El enlace también va impreso en el PDF.
        </p>
      )}
    </section>
  )
}
