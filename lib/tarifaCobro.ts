/**
 * Reglas de pantalla del cobro de la tarifa mensual: textos de cada situación,
 * contadores y qué acción se ofrece en cada cuenta y línea. La API es la que
 * decide (estas reglas solo evitan ofrecer botones que siempre fallarían).
 */

import type { ICuentaCobro, ILineaCobro, SituacionCuenta } from '@/types/tarifaCobro'
import { pagosPendientesCofianza, tieneSaldoPorPagar } from '@/lib/pagosCofianza'

export const SITUACION_LABELS: Record<SituacionCuenta, string> = {
  borrador: 'Borrador',
  bloqueada_fiscal: 'Bloqueada (datos fiscales)',
  emitiendo: 'Emitiendo',
  emitida: 'Emitida',
  pagada: 'Pagada',
  parcial: 'Pago parcial',
  vencida: 'Vencida',
  anulada: 'Anulada',
}

/** Las situaciones del filtro del plan (§4), en ese orden. */
export const SITUACIONES_FILTRO: SituacionCuenta[] = ['borrador', 'bloqueada_fiscal', 'emitida', 'pagada', 'parcial', 'vencida']

export function contarCuentas(cuentas: Pick<ICuentaCobro, 'situacion' | 'nota_credito_pendiente'>[]) {
  const porSituacion = {} as Record<SituacionCuenta, number>
  for (const s of Object.keys(SITUACION_LABELS) as SituacionCuenta[]) porSituacion[s] = 0
  for (const c of cuentas) porSituacion[c.situacion]++
  return { porSituacion, notaCredito: cuentas.filter((c) => c.nota_credito_pendiente).length }
}

type Rol = string | undefined

/** Primer día del mes siguiente a una fecha AAAA-MM-DD. */
export function primerDiaMesSiguiente(f: string): string {
  const [a, m] = f.split('-').map(Number)
  return new Date(Date.UTC(a, m, 1)).toISOString().slice(0, 10)
}

/** Mes (AAAA-MM-01) desde el que rige una condición fechada: el de la fecha si cae el 1.º, si no el siguiente (periodoDesde de la API). */
export const periodoDesde = (f: string) => (f.slice(8, 10) === '01' ? f.slice(0, 10) : primerDiaMesSiguiente(f))

/** 'AAAA-MM-DD' → «octubre de 2027». */
export const mesTexto = (f: string) =>
  new Date(`${f.slice(0, 7)}-01T12:00:00`).toLocaleDateString('es-CO', { month: 'long', year: 'numeric' })

/**
 * El mes (AAAA-MM-01) ya cortado hoy (AAAA-MM-DD, Bogotá): el último día del
 * mes se corta el siguiente. Mismo cálculo que mesCortado de la API.
 */
export function mesCortado(hoy: string): string {
  const siguiente = primerDiaMesSiguiente(hoy)
  return Date.parse(siguiente) - Date.parse(hoy) === 86_400_000 ? siguiente : `${hoy.slice(0, 7)}-01`
}

/** Último día del mes anterior a un periodo (AAAA-MM-01): el corte de su cuenta. */
export function corteDeCuenta(periodo: string): string {
  const [a, m] = periodo.split('-').map(Number)
  return new Date(Date.UTC(a, m - 1, 0)).toISOString().slice(0, 10)
}

/** Vence el día 10 del mes de la cuenta (venceCuenta de la API). */
export const venceDeCuenta = (periodo: string) => `${periodo.slice(0, 7)}-10`

/**
 * El vencimiento con que saldría una cuenta emitida hoy: el día 10, o 10 días
 * desde la emisión si sale tarde (venceAlEmitir de la API).
 */
export function venceAlEmitir(venceEn: string, hoy: string): string {
  const minimo = new Date(Date.parse(hoy) + 10 * 86_400_000).toISOString().slice(0, 10)
  return venceEn > minimo ? venceEn : minimo
}

/**
 * El calendario del cobro visto desde hoy (AAAA-MM-DD, Bogotá). La cuenta del
 * mes M cobra la tarifa de M por adelantado: la API la arma el último día de
 * M-1 (el corte, mesCortado) y la emite en esa misma pasada; vence el 10 de M.
 * `actual` = la última cuenta ya cortada; `siguiente` = la próxima.
 */
export function calendarioCobro(hoy: string) {
  const actual = mesCortado(hoy)
  const siguiente = primerDiaMesSiguiente(actual)
  const fechas = (periodo: string) => ({ periodo, corte: corteDeCuenta(periodo), vence: venceDeCuenta(periodo) })
  return { actual: fechas(actual), siguiente: fechas(siguiente) }
}

/**
 * Emitir: solo el administrador, desde borrador y desde el corte de su mes (la
 * cuenta del mes siguiente que abrió una línea tardía espera su corte; la API
 * responde 409). Reintentar la factura es volver a emitir una cuenta que quedó
 * en «emitiendo» (la API la retoma pasados 10 min y recupera la factura por la
 * referencia). Pagar: administrador u operador, con saldo pendiente.
 */
export function accionesDeCuenta(c: Pick<ICuentaCobro, 'estado' | 'saldo_cop' | 'periodo'>, rol: Rol, hoy: string) {
  const admin = rol === 'administrador'
  const cofianza = admin || rol === 'operador_analista'
  return {
    emitir: admin && c.estado === 'borrador' && c.periodo.slice(0, 10) <= mesCortado(hoy),
    reintentar: admin && c.estado === 'emitiendo',
    pagar: cofianza && c.estado === 'emitida' && Number(c.saldo_cop) > 0,
  }
}

/**
 * Pagar una línea: pendiente o no recaudada (el arrendatario de una Trasladada
 * pagó tarde), en una cuenta emitida. Anular: solo la Gerencia General
 * (`es_gerencia_general` de /auth/me, como en la API) y con la cuenta fuera de
 * «emitiendo»; una pagada no se anula. No recaudada (D11): el titular de la
 * inmobiliaria, solo en Trasladada, desde pendiente y con la cuenta emitida.
 */
export function accionesDeLinea(
  l: Pick<ILineaCobro, 'estado' | 'modalidad'>,
  estadoCuenta: string,
  rol: Rol,
  esGerenciaGeneral = false,
) {
  const viva = l.estado === 'pendiente' || l.estado === 'no_recaudada'
  return {
    pagar: viva && estadoCuenta === 'emitida' && (rol === 'administrador' || rol === 'operador_analista'),
    anular: viva && estadoCuenta !== 'emitiendo' && esGerenciaGeneral,
    noRecaudada: l.estado === 'pendiente' && l.modalidad === 'trasladada' && estadoCuenta === 'emitida' && rol === 'inmobiliaria',
  }
}

/** Días antes del aniversario en que se pide el canon reajustado (DIAS_AVISO_ANIVERSARIO de la API). */
const DIAS_AVISO_ANIVERSARIO = 30

/**
 * B9: el aniversario de fecha_inicio (cada 12 meses) en que se reajusta el canon,
 * si cae entre hoy y los próximos 30 días; si no, null. Mismo cálculo que
 * proximoAniversario de la API (el 29-feb cae el 28 en año no bisiesto).
 * También null si el mes desde el que rige ya está cortado: la API rechaza a la
 * inmobiliaria con CONDICION_RETROACTIVA (periodoDesde <= mesCortado de
 * tarifa-cobro.reglas.ts).
 */
export function aniversarioPorConfirmar(fechaInicio: string, hoy: string): string | null {
  const [a, m, d] = fechaInicio.slice(0, 10).split('-').map(Number)
  for (let anio = Math.max(a + 1, Number(hoy.slice(0, 4))); ; anio++) {
    const dia = Math.min(d, new Date(Date.UTC(anio, m, 0)).getUTCDate())
    const f = `${anio}-${String(m).padStart(2, '0')}-${String(dia).padStart(2, '0')}`
    if (f < hoy) continue
    if ((Date.parse(f) - Date.parse(hoy)) / 86_400_000 > DIAS_AVISO_ANIVERSARIO) return null
    return periodoDesde(f) > mesCortado(hoy) ? f : null
  }
}

/**
 * Lo que el titular de la inmobiliaria debe pagar hoy: las cuentas emitidas con
 * saldo (la API ya deja fuera las líneas no recaudadas y las cuentas en sombra),
 * la más antigua primero, su total y el vencimiento más próximo. null si está al día.
 */
export function porPagar<C extends Pick<ICuentaCobro, 'id' | 'estado' | 'saldo_cop' | 'situacion' | 'vence_en' | 'periodo' | 'referencia'>>(
  cuentas: C[],
  hoy: string,
) {
  // Total y vencidas salen del mismo cálculo que el aviso del Inicio: las dos pantallas dan la misma cifra.
  const resumen = pagosPendientesCofianza(cuentas, hoy)
  if (!resumen) return null
  const pendientes = cuentas.filter(tieneSaldoPorPagar).sort((a, b) => a.vence_en.localeCompare(b.vence_en))
  return {
    cuentas: pendientes,
    total: resumen.total,
    vence: resumen.primera.vence_en.slice(0, 10),
    vencidas: resumen.vencidas,
    referencias: pendientes.map((c) => c.referencia).filter((r): r is string => !!r),
  }
}

/** Correo con el comprobante: asunto con las referencias, para que Cofianza lo cruce con la cuenta. */
export function correoComprobante(correo: string, referencias: string[], total: string, inmobiliaria?: string | null) {
  const refs = referencias.join(', ')
  const asunto = refs ? `Comprobante de pago ${refs}` : 'Comprobante de pago de la tarifa mensual'
  const cuerpo =
    `Adjunto el comprobante de la transferencia por ${total}` +
    (refs ? ` de ${referencias.length === 1 ? 'la cuenta de cobro' : 'las cuentas de cobro'} ${refs}.` : '.') +
    (inmobiliaria ? `\n\n${inmobiliaria}` : '')
  // La dirección también va codificada: un «?» o «&» en el correo configurado no puede agregar destinatarios.
  return `mailto:${encodeURIComponent(correo.trim()).replace(/%40/g, '@')}?subject=${encodeURIComponent(asunto)}&body=${encodeURIComponent(cuerpo)}`
}
