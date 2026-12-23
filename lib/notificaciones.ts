/**
 * Lógica de presentación de las notificaciones (campana y /notificaciones). Pura: sin React ni red.
 *
 * - `presentacionDeTipo`: ícono y tono de cada tipo. Los tipos conocidos van en la tabla; uno nuevo de la API sale
 *   con el ícono de su familia (lo que va antes del primer punto) y el tono que sugiere su nombre, en vez de la
 *   campana gris que salía para todo lo que la tabla no nombraba (más de la mitad de los tipos).
 * - `agruparPorAsunto`: una fila por asunto (el estudio, el contrato o el inmueble al que lleva el aviso), con el
 *   aviso más reciente al frente y el resto resumido. Un estudio con cinco avisos ocupa una fila, no cinco.
 * - `tramoDeFecha`, `horaCorta`, `tiempoRelativo`: fechas de la lista.
 *
 * Pruebas: npx tsx --test lib/notificaciones.test.ts
 */

import type { INotificacion } from '@/services/notificacionService'

// ============================================================
// Ícono y tono por tipo
// ============================================================

/** El color dice qué tan grave es; `pago`, `firma` y `marca` son los tres de siempre que nombran un trámite. */
export type TonoNotificacion = 'exito' | 'aviso' | 'problema' | 'info' | 'neutro' | 'pago' | 'firma' | 'marca'

/** Nombres de la librería de íconos (components/icons) sin el prefijo Icon. */
export type IconoNotificacion =
  | 'AlertTriangle' | 'Bell' | 'Building2' | 'Calendar' | 'CheckCircle' | 'ClipboardList' | 'Clock' | 'CreditCard'
  | 'FileCheck' | 'FileText' | 'FolderOpen' | 'Home' | 'Id' | 'Mail' | 'Paperclip' | 'Pencil' | 'Plug' | 'Receipt' | 'Refresh'
  | 'Shield' | 'ShieldCheck' | 'TrendingUp' | 'UserCheck' | 'UserX' | 'Users' | 'Wallet' | 'Whatsapp' | 'X'

export interface PresentacionNotificacion {
  icono: IconoNotificacion
  tono: TonoNotificacion
}

type Entrada = [IconoNotificacion, TonoNotificacion]

const POR_TIPO: Record<string, Entrada> = {
  // Visitas
  'cita.solicitada': ['Calendar', 'info'],
  'cita.confirmada': ['CheckCircle', 'exito'],
  'cita.reprogramada': ['Refresh', 'info'],
  'cita.cancelada': ['X', 'problema'],
  'cita.acuse_solicitante': ['UserCheck', 'exito'],
  'cita.confirmacion_asistencia': ['UserCheck', 'exito'],
  // Estudios
  'estudio.habilitado': ['Shield', 'marca'],
  'estudio.aprobado': ['ShieldCheck', 'exito'],
  'estudio.aprobado.propietario': ['ShieldCheck', 'exito'],
  'estudio.rechazado': ['AlertTriangle', 'aviso'],
  'estudio.rechazado.propietario': ['AlertTriangle', 'aviso'],
  'estudio.condicionado': ['AlertTriangle', 'aviso'],
  'estudio.condicionado.propietario': ['AlertTriangle', 'aviso'],
  'estudio.revision_manual': ['ClipboardList', 'aviso'],
  'estudio.antecedentes_tardios': ['AlertTriangle', 'aviso'],
  'estudio.fallido': ['AlertTriangle', 'problema'],
  'estudio.caducado': ['Clock', 'aviso'],
  'estudio.reasignado': ['Home', 'info'],
  'estudio.limite_correcciones_documento': ['AlertTriangle', 'problema'],
  'estudio.listas_confirmadas.gerencia': ['AlertTriangle', 'problema'],
  'estudio.listas_locales': ['AlertTriangle', 'problema'],
  'estudio.listas_sin_verificar': ['AlertTriangle', 'aviso'],
  'estudio.saldo_transunion': ['AlertTriangle', 'aviso'],
  'estudio.consulta_adicional': ['AlertTriangle', 'aviso'],
  'estudio.solicitud_sin_continuidad': ['X', 'aviso'],
  // Autorización y segundo firmante
  // BLQ §2.1: prioritaria (payload.prioridad='alta'); el banner de la oficina virtual la repite.
  'autorizacion.bloqueo_documento': ['UserX', 'problema'],
  'autorizacion.firmada': ['UserCheck', 'exito'],
  'autorizacion.identidad_reportada': ['UserX', 'problema'],
  'autorizacion.no_soy_yo.gerencia': ['UserX', 'problema'],
  'coarrendatario.invitado': ['Mail', 'neutro'],
  'coarrendatario.acepto': ['UserCheck', 'exito'],
  'coarrendatario.rechazo': ['UserX', 'aviso'],
  'coarrendatario.espera': ['Clock', 'aviso'],
  'coarrendatario.no_soy_yo': ['UserX', 'aviso'],
  'coarrendatario.documento_incorrecto': ['Id', 'aviso'],
  // Entregas fallidas
  'whatsapp.no_entregado': ['Whatsapp', 'problema'],
  'correo.no_entregado': ['Mail', 'problema'],
  'mora.whatsapp_fallido': ['Whatsapp', 'problema'],
  // Pagos, cupos y facturas
  'pago.disponible': ['CreditCard', 'pago'],
  'pago.confirmado': ['Receipt', 'pago'],
  'pago.no_conciliado': ['AlertTriangle', 'problema'],
  // P1 y P22: evaluación por devolver y contracargo de una compra de créditos.
  'pago.reembolso_pendiente': ['AlertTriangle', 'problema'],
  'creditos.contracargo': ['AlertTriangle', 'problema'],
  // P1/P22: contracargo ganado — restituir a mano la compra o el cobro.
  'pago.contracargo_ganado': ['AlertTriangle', 'aviso'],
  'creditos.saldo_bajo': ['Wallet', 'aviso'],
  'credito.cortesia': ['Wallet', 'exito'],
  'credito.usado_por_cofianza': ['Wallet', 'info'],
  // P1: cobro reembolsado que ya tenía factura: falta su nota crédito en Factus.
  'factura.nota_credito': ['Receipt', 'aviso'],
  'factura.automatica_fallida': ['Receipt', 'problema'],
  'tarifa.cuenta_emitida': ['Receipt', 'info'],
  'tarifa.recordatorio_pago': ['Clock', 'aviso'],
  // Contratos y firma
  'contrato.pendiente_firma': ['Pencil', 'firma'],
  'contrato.vigente': ['FileCheck', 'exito'],
  'contrato.prorrogado': ['Refresh', 'exito'],
  'contrato.fianza_activa': ['ShieldCheck', 'exito'],
  'contrato.firma_incompleta': ['AlertTriangle', 'problema'],
  'contrato.firma_error': ['AlertTriangle', 'problema'],
  'contrato.cancelado': ['X', 'problema'],
  'contrato.clausulas_autorizadas': ['FileCheck', 'exito'],
  // Adenda 1 contratos: reserva del inmueble vencida (respuesta 15) y canon sobre el tope escalado a la Gerencia (§2.4).
  'contrato.reserva_vencida': ['Clock', 'aviso'],
  'contrato.tope_canon': ['TrendingUp', 'problema'],
  // Firma completa: la prima de vinculación queda causada (cuenta por cobrar).
  'contrato.prima_por_cobrar': ['Receipt', 'aviso'],
  'contrato.prima_reporte_remision': ['Receipt', 'aviso'],
  'firma.bloqueada': ['AlertTriangle', 'aviso'],
  'firma.identidad_revision': ['Id', 'aviso'],
  // Migración de cartera
  'migracion.listas_confirmada': ['AlertTriangle', 'problema'],
  'migracion.arrendatario_identificado': ['ShieldCheck', 'exito'],
  // Equipo, inmuebles y documentos
  'soporte.subido': ['Paperclip', 'neutro'],
  'documento.rechazado': ['Paperclip', 'aviso'],
  expediente_asignado: ['FolderOpen', 'neutro'],
  inmueble_asignado: ['Home', 'neutro'],
  'inmobiliaria.registrada': ['Building2', 'info'],
  // Registro de un propietario (aviso a los administradores, reunión con Gerencia del 18-dic).
  'propietario.registrado': ['UserCheck', 'info'],
  'inmobiliaria.rol_cambiado': ['Users', 'neutro'],
  'inmobiliaria.miembro_salio': ['UserX', 'aviso'],
  'inmobiliaria.miembro_acepto': ['Users', 'exito'],
  'solicitud.vitrina': ['Home', 'info'],
  'interesado.vitrina': ['Home', 'info'],
  // Inventario (módulo de inventario v1.1): firma (6.2 a 6.5) y contracargo de una compra de inventarios.
  'inventario.firma_fallida': ['AlertTriangle', 'problema'],
  'inventario.firma_incompleta': ['AlertTriangle', 'problema'],
  'inventario.sin_firma': ['AlertTriangle', 'aviso'],
  'inventario.firma_asesor': ['Pencil', 'firma'],
  'inventario.firmado': ['CheckCircle', 'exito'],
  'inventario.en_firme': ['FileCheck', 'exito'],
  'inventarios.contracargo': ['AlertTriangle', 'problema'],
  // Integración nuby: avisos de la copia de inmuebles.
  'integracion.nuby': ['Plug', 'aviso'],
}

/** Lo que sale para un tipo que la tabla no nombra, según su familia. */
const POR_FAMILIA: Record<string, Entrada> = {
  cita: ['Calendar', 'info'],
  estudio: ['Shield', 'info'],
  autorizacion: ['UserCheck', 'info'],
  coarrendatario: ['Users', 'neutro'],
  contrato: ['FileText', 'info'],
  firma: ['Pencil', 'firma'],
  pago: ['CreditCard', 'pago'],
  credito: ['Wallet', 'info'],
  creditos: ['Wallet', 'info'],
  factura: ['Receipt', 'info'],
  tarifa: ['Receipt', 'info'],
  mora: ['AlertTriangle', 'aviso'],
  migracion: ['FolderOpen', 'neutro'],
  inmobiliaria: ['Building2', 'neutro'],
  inmueble: ['Home', 'info'],
  interesado: ['Home', 'info'],
  solicitud: ['Home', 'info'],
  soporte: ['Paperclip', 'neutro'],
  documento: ['Paperclip', 'neutro'],
  inventario: ['ClipboardList', 'info'],
  inventarios: ['ClipboardList', 'info'],
  whatsapp: ['Whatsapp', 'problema'],
  correo: ['Mail', 'problema'],
}

const SIN_FAMILIA: Entrada = ['Bell', 'neutro']

// El nombre del tipo dice si algo falló, pide atención o salió bien. Se mira en ese orden: «firma_incompleta» o
// «emision_fallida» son un problema aunque también lleven una palabra de las otras listas.
const SENAL_PROBLEMA = /fallid|error|no_entregado|bloque|contracargo|suplantacion|no_paga|no_recaudada|no_cuadra|conflicto|suspendid|alerta/
const SENAL_AVISO = /vencid|pendiente|por_|sin_|falta|incomplet|rechaz|cancelad|caducad|atraso|saldo_bajo|requerid|tardio|revision|excluid|no_soy_yo|incorrect|recorda|limite|reembolso|terminacion|listas/
const SENAL_EXITO = /aprobad|confirmad|firmad|vigente|acepto|activad|completo|cortesia|identificad|autorizad|prorrogad|habilitad/

export function presentacionDeTipo(tipo: string): PresentacionNotificacion {
  const conocida = POR_TIPO[tipo]
  if (conocida) return { icono: conocida[0], tono: conocida[1] }
  const corte = tipo.indexOf('.')
  const familia = corte === -1 ? tipo : tipo.slice(0, corte)
  const resto = corte === -1 ? '' : tipo.slice(corte + 1)
  const [icono, tonoFamilia] = POR_FAMILIA[familia] ?? SIN_FAMILIA
  const tono: TonoNotificacion = SENAL_PROBLEMA.test(resto)
    ? 'problema'
    : SENAL_AVISO.test(resto)
      ? 'aviso'
      : SENAL_EXITO.test(resto)
        ? 'exito'
        : tonoFamilia
  return { icono, tono }
}

/** BLQ §2.1: la API marca así el aviso que no puede esperar. */
export function esPrioritaria(n: Pick<INotificacion, 'payload'>): boolean {
  return n.payload?.prioridad === 'alta'
}

// ============================================================
// Una fila por asunto
// ============================================================

export interface HiloNotificaciones {
  /** El enlace del asunto; un aviso que no lleva a un registro concreto es su propio hilo. */
  clave: string
  /** El aviso que se muestra: el más reciente sin leer o, si no queda ninguno, el más reciente. */
  cabeza: INotificacion
  /** Todos los avisos del asunto, del más reciente al más antiguo. */
  avisos: INotificacion[]
  /** Ids de los que siguen sin leer (lo que se marca al abrir el asunto). */
  idsSinLeer: string[]
  prioritaria: boolean
  /** Los demás avisos del asunto, por título y con cuántas veces, sin contar la cabeza. */
  otros: Array<{ titulo: string; veces: number }>
}

const instante = (n: INotificacion): number => Date.parse(n.created_at) || 0

// Solo un enlace con el id de un registro es un asunto. «/interesados» o «/moras» son pantallas: dos avisos que
// llevan ahí pueden ser de dos personas distintas, y juntarlos escondería uno.
const CON_REGISTRO = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i

/**
 * Junta los avisos que llevan al mismo registro (estudio, contrato, inmueble…). Orden: primero los hilos con un aviso prioritario sin leer, después
 * por el aviso más reciente. No cambia la lista que recibe.
 */
export function agruparPorAsunto(items: readonly INotificacion[]): HiloNotificaciones[] {
  const porClave = new Map<string, INotificacion[]>()
  for (const n of items) {
    const clave = n.link && CON_REGISTRO.test(n.link) ? `link:${n.link}` : `id:${n.id}`
    const grupo = porClave.get(clave)
    if (grupo) grupo.push(n)
    else porClave.set(clave, [n])
  }

  const hilos: HiloNotificaciones[] = []
  for (const [clave, grupo] of porClave) {
    const avisos = [...grupo].sort((a, b) => instante(b) - instante(a))
    const sinLeer = avisos.filter((n) => !n.leida_at)
    // La prioritaria sin leer manda sobre una más reciente: es la que no puede quedar tapada.
    const cabeza = sinLeer.find(esPrioritaria) ?? sinLeer[0] ?? avisos[0]
    const otros: HiloNotificaciones['otros'] = []
    for (const n of avisos) {
      if (n.id === cabeza.id) continue
      const ya = otros.find((o) => o.titulo === n.titulo)
      if (ya) ya.veces += 1
      else otros.push({ titulo: n.titulo, veces: 1 })
    }
    hilos.push({
      clave,
      cabeza,
      avisos,
      idsSinLeer: sinLeer.map((n) => n.id),
      prioritaria: sinLeer.some(esPrioritaria),
      otros,
    })
  }

  return hilos.sort(
    (a, b) => Number(b.prioritaria) - Number(a.prioritaria) || instante(b.avisos[0]) - instante(a.avisos[0]),
  )
}

/**
 * La línea «También: …» de un hilo: los otros títulos, sin repetir el de la cabeza cuando el asunto solo trae el
 * mismo aviso varias veces (para eso ya está el contador). Vacío si no hay nada que añadir.
 */
export function resumenDeOtros(hilo: HiloNotificaciones, maximo = 2): string {
  const distintos = hilo.otros.filter((o) => o.titulo !== hilo.cabeza.titulo)
  if (!distintos.length) return ''
  const partes = distintos.slice(0, maximo).map((o) => (o.veces > 1 ? `${o.titulo} (${o.veces})` : o.titulo))
  const resto = distintos.length - partes.length
  return resto > 0 ? `${partes.join(' · ')} y ${resto} más` : partes.join(' · ')
}

/** «3 avisos»: cuántos junta la fila. Vacío con uno solo. */
export function conteoDeHilo(hilo: HiloNotificaciones): string {
  return hilo.avisos.length > 1 ? `${hilo.avisos.length} avisos` : ''
}

/** El número de la campana: exacto hasta 99. */
export function textoContador(n: number): string {
  return n > 99 ? '99+' : String(n)
}

// ============================================================
// Fechas
// ============================================================

export type TramoFecha = 'hoy' | 'ayer' | 'semana' | 'antes'

export const TITULO_TRAMO: Record<TramoFecha, string> = {
  hoy: 'Hoy',
  ayer: 'Ayer',
  semana: 'Últimos 7 días',
  antes: 'Anteriores',
}

const DIA_MS = 86_400_000

/** En qué tramo de la lista cae un aviso, con el reloj de quien la mira. */
export function tramoDeFecha(iso: string, ahora: Date): TramoFecha {
  const inicioHoy = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate()).getTime()
  const t = Date.parse(iso)
  if (Number.isNaN(t) || t >= inicioHoy) return 'hoy'
  if (t >= inicioHoy - DIA_MS) return 'ayer'
  if (t >= inicioHoy - 6 * DIA_MS) return 'semana'
  return 'antes'
}

/** Parte una lista ya ordenada (más recientes primero) en sus tramos, sin tramos vacíos. */
export function porTramos<T extends { created_at: string }>(items: readonly T[], ahora: Date): Array<{ tramo: TramoFecha; items: T[] }> {
  const tramos: Array<{ tramo: TramoFecha; items: T[] }> = []
  for (const n of items) {
    const tramo = tramoDeFecha(n.created_at, ahora)
    const ultimo = tramos[tramos.length - 1]
    if (ultimo && ultimo.tramo === tramo) ultimo.items.push(n)
    else tramos.push({ tramo, items: [n] })
  }
  return tramos
}

/** «hace 5 min», «hace 3 h», «hace 2 d» y, pasada la semana, «14 dic». */
export function tiempoRelativo(iso: string, ahora: Date): string {
  const min = Math.floor((ahora.getTime() - Date.parse(iso)) / 60_000)
  if (!(min >= 1)) return 'ahora'
  if (min < 60) return `hace ${min} min`
  const h = Math.floor(min / 60)
  if (h < 24) return `hace ${h} h`
  const d = Math.floor(h / 24)
  if (d < 7) return `hace ${d} d`
  return new Date(iso).toLocaleDateString('es-CO', { day: 'numeric', month: 'short' })
}

/** La hora de un aviso de hoy o de ayer (el tramo ya dice el día); para los demás, día y hora. */
export function fechaEnLista(iso: string, tramo: TramoFecha): string {
  const fecha = new Date(iso)
  const hora = fecha.toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' })
  if (tramo === 'hoy' || tramo === 'ayer') return hora
  return `${fecha.toLocaleDateString('es-CO', { day: 'numeric', month: 'short' })}, ${hora}`
}

/** Suma avisos a una lista sin repetirlos y la deja en orden, más recientes primero. Misma lista si no hay nuevos. */
export function incorporar(lista: INotificacion[], otros: readonly INotificacion[]): INotificacion[] {
  const ids = new Set(lista.map((n) => n.id))
  const nuevos = otros.filter((n) => !ids.has(n.id))
  return nuevos.length ? [...lista, ...nuevos].sort((a, b) => instante(b) - instante(a)) : lista
}

// ============================================================
// Paginación de «Sin leer»
// ============================================================

/**
 * Qué página pedir al «Cargar más». En «Sin leer» los avisos salen de la lista del servidor al marcarlos: pedir
 * «la página siguiente a la última» se saltaría tantos como se hayan leído. Se pide la página donde cae el primero
 * que falta (los que siguen vigentes en pantalla van antes) y lo repetido se descarta por id.
 */
export function paginaSiguiente(vigentesEnPantalla: number, porPagina: number): number {
  return Math.floor(Math.max(0, vigentesEnPantalla) / porPagina) + 1
}
