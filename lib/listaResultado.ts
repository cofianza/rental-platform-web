/**
 * Lo puro de la lista de estudios de la Adenda 7 (§7): a dónde lleva «Qué
 * hacer», la fecha de «Vence», cuánto hace que salió el enlace y qué se dice de
 * quien todavía no autoriza. Los textos de cada fila los decide la API.
 */

import type { FiltroLista, IFilaEspera, IFilaListaResultado, IQueHacer } from '@/types/listaResultado'

/**
 * Los enlaces que ya existen (Inicio, el detalle, Contratos) llegan con el filtro de la lista de siempre
 * (`estudio_filtro`) y `search`: se traducen al filtro de la adenda que los contiene.
 */
export function filtroDesdeUrl(f: string | null): FiltroLista {
  if (f === 'requiere_accion' || f === 'en_estudio' || f === 'con_contrato' || f === 'todos') return f
  if (f === 'espera_autorizacion' || f === 'sin_autorizar' || f === 'en_proceso' || f === 'sin_estudio') return 'en_estudio'
  return f ? 'todos' : 'requiere_accion'
}

/**
 * El enlace de «Qué hacer». Quien no puede editar (solo lectura, Gerencia) no
 * tiene nada que hacer: ve el contrato si lo hay, o el estudio.
 */
export function rutaQueHacer(fila: Pick<IFilaListaResultado, 'expediente_id' | 'contrato'> & { que_hacer: IQueHacer }, puedeEditar: boolean): { href: string; texto: string } {
  const id = fila.expediente_id
  const q = fila.que_hacer
  const estudio = `/expedientes/${id}`
  if (q.destino === 'contrato' && fila.contrato) {
    return { href: fila.contrato.v3 ? `${estudio}/contrato` : `/contratos/${fila.contrato.id}`, texto: puedeEditar ? q.texto : 'Ver contrato' }
  }
  if (!puedeEditar) return { href: estudio, texto: 'Ver estudio' }
  if (q.destino === 'crear_contrato') return { href: `${estudio}/contrato${q.canon_cop ? `?canon=${q.canon_cop}` : ''}`, texto: q.texto }
  return { href: estudio, texto: q.texto }
}

/** «15 ene 2027», hora de Colombia (como en el diseño de la adenda). null sin fecha. */
export function fechaCorta(iso: string | null | undefined): string | null {
  if (!iso) return null
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return null
  const partes = new Intl.DateTimeFormat('es-CO', { timeZone: 'America/Bogota', day: 'numeric', month: 'short', year: 'numeric' }).formatToParts(d)
  const de = (t: string) => partes.find((p) => p.type === t)?.value ?? ''
  return `${de('day')} ${de('month').replace('.', '')} ${de('year')}`
}

/** «hace 2 horas», «ayer», «hace 3 días». null sin fecha. */
export function haceCuanto(iso: string | null | undefined, ahora: number = Date.now()): string | null {
  if (!iso) return null
  const t = Date.parse(iso)
  if (Number.isNaN(t)) return null
  const minutos = Math.max(0, Math.floor((ahora - t) / 60_000))
  if (minutos < 1) return 'hace un momento'
  const rtf = new Intl.RelativeTimeFormat('es-CO', { numeric: 'auto' })
  if (minutos < 60) return rtf.format(-minutos, 'minute')
  const horas = Math.floor(minutos / 60)
  if (horas < 24) return rtf.format(-horas, 'hour')
  return rtf.format(-Math.floor(horas / 24), 'day')
}

/** §7.4: la línea de quien todavía no autoriza. */
export function textoEspera(fila: Pick<IFilaEspera, 'enlace' | 'bloqueo'>, ahora: number = Date.now()): string {
  if (fila.bloqueo === 'identidad_rechazada') return 'La persona respondió que los datos no son suyos. Abra el estudio para ver cómo seguir.'
  if (fila.bloqueo === 'bloqueado_documento') return 'El enlace se detuvo por un problema con el documento. Revíselo desde el estudio: corríjalo si está mal o reenvíe el enlace si está bien.'
  if (!fila.enlace) return 'Todavía no se le ha enviado el enlace para autorizar la consulta.'
  const cuando = haceCuanto(fila.enlace.enviado_en, ahora)
  if (fila.enlace.vencido) return cuando ? `El enlace que se le envió ${cuando} ya no sirve.` : 'El enlace que se le envió ya no sirve.'
  return cuando ? `Esperando que autorice la consulta desde el enlace que recibió ${cuando}.` : 'Esperando que autorice la consulta desde el enlace que recibió.'
}
