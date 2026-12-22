/**
 * Pruebas de lib/notificaciones (node:test). Correr con: npx tsx --test lib/notificaciones.test.ts
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { INotificacion } from '@/services/notificacionService'
import {
  agruparPorAsunto,
  conteoDeHilo,
  incorporar,
  paginaSiguiente,
  porTramos,
  presentacionDeTipo,
  resumenDeOtros,
  textoContador,
  tiempoRelativo,
  tramoDeFecha,
} from './notificaciones'

let serie = 0
/** Enlace ficticio a un estudio: solo los enlaces con id de registro se agrupan. */
const estudio = (k: number) => `/expedientes/00000000-0000-4000-8000-${String(k).padStart(12, '0')}`
const aviso = (p: Partial<INotificacion> = {}): INotificacion => ({
  id: `n${++serie}`,
  user_id: 'u1',
  tipo: 'estudio.aprobado',
  titulo: 'Estudio aprobado',
  mensaje: 'El estudio fue aprobado.',
  link: estudio(1),
  payload: null,
  leida_at: null,
  created_at: '2026-03-10T15:00:00.000Z',
  ...p,
})

// ── Ícono y tono ─────────────────────────────────────────────

test('los tipos de la tabla conservan su ícono y su tono', () => {
  assert.deepEqual(presentacionDeTipo('cita.confirmada'), { icono: 'CheckCircle', tono: 'exito' })
  assert.deepEqual(presentacionDeTipo('contrato.pendiente_firma'), { icono: 'Pencil', tono: 'firma' })
  assert.deepEqual(presentacionDeTipo('whatsapp.no_entregado'), { icono: 'Whatsapp', tono: 'problema' })
  assert.deepEqual(presentacionDeTipo('correo.no_entregado'), { icono: 'Mail', tono: 'problema' })
  assert.deepEqual(presentacionDeTipo('estudio.revision_manual'), { icono: 'ClipboardList', tono: 'aviso' })
})

test('una coincidencia confirmada en listas no sale como buena noticia', () => {
  assert.equal(presentacionDeTipo('estudio.listas_confirmadas.gerencia').tono, 'problema')
  assert.equal(presentacionDeTipo('migracion.listas_confirmada').tono, 'problema')
})

test('un tipo que la tabla no nombra sale con el ícono de su familia y el tono de su nombre', () => {
  assert.deepEqual(presentacionDeTipo('tarifa.emision_fallida'), { icono: 'Receipt', tono: 'problema' })
  assert.deepEqual(presentacionDeTipo('migracion.auditoria_vencida'), { icono: 'FolderOpen', tono: 'aviso' })
  assert.deepEqual(presentacionDeTipo('migracion.lote_activado'), { icono: 'FolderOpen', tono: 'exito' })
  assert.deepEqual(presentacionDeTipo('mora.reporte_completo'), { icono: 'AlertTriangle', tono: 'exito' })
  assert.deepEqual(presentacionDeTipo('cita.creada'), { icono: 'Calendar', tono: 'info' })
  assert.deepEqual(presentacionDeTipo('firma.envio_fallido'), { icono: 'Pencil', tono: 'problema' })
  // Un problema gana aunque el nombre lleve también una palabra de aviso o de éxito.
  assert.equal(presentacionDeTipo('tarifa.terminacion_durante_emision_fallida').tono, 'problema')
})

test('solo una familia desconocida cae en la campana gris', () => {
  assert.deepEqual(presentacionDeTipo('algo_nuevo.creado'), { icono: 'Bell', tono: 'neutro' })
  assert.deepEqual(presentacionDeTipo(''), { icono: 'Bell', tono: 'neutro' })
})

test('ningún tipo que la API manda hoy cae en la campana gris', () => {
  const tipos = [
    'autorizacion.firmada', 'autorizacion.no_soy_yo.gerencia', 'autorizacion.identidad_reportada', 'cita.creada',
    'coarrendatario.espera', 'coarrendatario.no_ponderado', 'coarrendatario.documento_incorrecto', 'contrato.cancelado',
    'contrato.clausulas_autorizadas', 'credito.cortesia', 'creditos.saldo_bajo', 'documento.rechazado',
    'estudio.antecedentes_tardios', 'estudio.caducado', 'estudio.devolucion_por_revisar', 'estudio.fallido',
    'estudio.resultado.sin_inmueble', 'factura.automatica_fallida', 'firma.conflicto', 'firma.suplantacion_fianza_activa',
    'inmobiliaria.registrada', 'inmueble.reservado_por_otro', 'interesado.vitrina', 'migracion.acta_incompleta',
    'mora.fase_3', 'mora.reportada', 'propietario.registrado', 'tarifa.atraso', 'tarifa.cuenta_emitida', 'tarifa.saldo_a_favor',
    'expediente_asignado', 'inmueble_asignado',
  ]
  for (const tipo of tipos) assert.notEqual(presentacionDeTipo(tipo).icono, 'Bell', tipo)
  assert.equal(presentacionDeTipo('firma.suplantacion_fianza_activa').tono, 'problema')
  assert.equal(presentacionDeTipo('inmueble.reservado_por_otro').tono, 'aviso')
})

// ── Una fila por asunto ──────────────────────────────────────

test('los avisos que llevan al mismo sitio quedan en una sola fila, con el más reciente al frente', () => {
  const hilos = agruparPorAsunto([
    aviso({ id: 'a', titulo: 'Invitación enviada', created_at: '2026-03-10T10:00:00Z' }),
    aviso({ id: 'b', titulo: 'El prospecto ya autorizó', created_at: '2026-03-10T12:00:00Z' }),
    aviso({ id: 'c', link: estudio(2), created_at: '2026-03-10T11:00:00Z' }),
  ])
  assert.equal(hilos.length, 2)
  assert.equal(hilos[0].cabeza.id, 'b')
  assert.deepEqual(hilos[0].avisos.map((n) => n.id), ['b', 'a'])
  assert.deepEqual(hilos[0].idsSinLeer, ['b', 'a'])
  assert.equal(conteoDeHilo(hilos[0]), '2 avisos')
  assert.equal(resumenDeOtros(hilos[0]), 'Invitación enviada')
  assert.equal(hilos[1].cabeza.id, 'c')
  assert.equal(conteoDeHilo(hilos[1]), '')
  assert.equal(resumenDeOtros(hilos[1]), '')
})

test('el mismo aviso repetido se cuenta, no se lista', () => {
  const repetidos = ['a', 'b', 'c'].map((id, i) =>
    aviso({ id, tipo: 'whatsapp.no_entregado', titulo: 'WhatsApp no entregado', created_at: `2026-03-10T1${i}:00:00Z` }),
  )
  const [hilo] = agruparPorAsunto(repetidos)
  assert.equal(conteoDeHilo(hilo), '3 avisos')
  assert.equal(resumenDeOtros(hilo), '')
  assert.deepEqual(hilo.otros, [{ titulo: 'WhatsApp no entregado', veces: 2 }])
})

test('la línea «También» junta los repetidos y corta con «y N más»', () => {
  const [hilo] = agruparPorAsunto([
    aviso({ titulo: 'Revisión manual requerida', created_at: '2026-03-10T15:00:00Z' }),
    aviso({ titulo: 'WhatsApp no entregado', created_at: '2026-03-10T14:00:00Z' }),
    aviso({ titulo: 'WhatsApp no entregado', created_at: '2026-03-10T13:00:00Z' }),
    aviso({ titulo: 'El prospecto ya autorizó', created_at: '2026-03-10T12:00:00Z' }),
    aviso({ titulo: 'Invitación enviada', created_at: '2026-03-10T11:00:00Z' }),
  ])
  assert.equal(hilo.cabeza.titulo, 'Revisión manual requerida')
  assert.equal(resumenDeOtros(hilo), 'WhatsApp no entregado (2) · El prospecto ya autorizó y 1 más')
  assert.equal(resumenDeOtros(hilo, 5), 'WhatsApp no entregado (2) · El prospecto ya autorizó · Invitación enviada')
})

test('la cabeza es el más reciente SIN LEER; con todo leído, el más reciente', () => {
  const [mixto] = agruparPorAsunto([
    aviso({ id: 'leida', leida_at: '2026-03-10T16:00:00Z', created_at: '2026-03-10T15:00:00Z' }),
    aviso({ id: 'pendiente', created_at: '2026-03-10T09:00:00Z' }),
  ])
  assert.equal(mixto.cabeza.id, 'pendiente')
  assert.deepEqual(mixto.idsSinLeer, ['pendiente'])

  const [leido] = agruparPorAsunto([
    aviso({ id: 'vieja', leida_at: '2026-03-10T16:00:00Z', created_at: '2026-03-09T15:00:00Z' }),
    aviso({ id: 'nueva', leida_at: '2026-03-10T16:00:00Z', created_at: '2026-03-10T15:00:00Z' }),
  ])
  assert.equal(leido.cabeza.id, 'nueva')
  assert.deepEqual(leido.idsSinLeer, [])
})

test('un asunto con un aviso prioritario sin leer va primero y lo muestra, aunque haya otro más reciente', () => {
  const hilos = agruparPorAsunto([
    aviso({ id: 'reciente', link: estudio(9), created_at: '2026-03-10T18:00:00Z' }),
    aviso({ id: 'eco', link: estudio(1), created_at: '2026-03-10T12:00:00Z' }),
    aviso({ id: 'bloqueo', link: estudio(1), payload: { prioridad: 'alta' }, created_at: '2026-03-10T08:00:00Z' }),
  ])
  assert.equal(hilos[0].cabeza.id, 'bloqueo')
  assert.equal(hilos[0].prioritaria, true)
  assert.equal(hilos[1].cabeza.id, 'reciente')
})

test('una prioritaria ya leída no adelanta su asunto', () => {
  const hilos = agruparPorAsunto([
    aviso({ id: 'reciente', link: estudio(9), created_at: '2026-03-10T18:00:00Z' }),
    aviso({ id: 'bloqueo', link: estudio(1), payload: { prioridad: 'alta' }, leida_at: '2026-03-10T09:00:00Z', created_at: '2026-03-10T08:00:00Z' }),
  ])
  assert.equal(hilos[0].cabeza.id, 'reciente')
  assert.equal(hilos[1].prioritaria, false)
})

test('los avisos sin enlace no se juntan entre sí, y la lista de entrada no cambia', () => {
  const entrada = [aviso({ id: 'x', link: null }), aviso({ id: 'y', link: null })]
  const copia = [...entrada]
  assert.equal(agruparPorAsunto(entrada).length, 2)
  assert.deepEqual(entrada, copia)
})

test('dos avisos que llevan a una pantalla general no se juntan: pueden ser de personas distintas', () => {
  const hilos = agruparPorAsunto(['x', 'y'].map((id) => aviso({ id, link: '/interesados', titulo: 'Nuevo interesado en su inmueble' })))
  assert.deepEqual(hilos.map((h) => h.avisos.length), [1, 1])
})

test('incorporar no repite, ordena y devuelve la misma lista si no hay nada nuevo', () => {
  const a = aviso({ id: 'a', created_at: '2026-03-10T10:00:00Z' })
  const b = aviso({ id: 'b', created_at: '2026-03-10T09:00:00Z' })
  const nueva = aviso({ id: 'z', created_at: '2026-03-10T11:00:00Z' })
  assert.deepEqual(incorporar([a, b], [b, nueva]).map((n) => n.id), ['z', 'a', 'b'])
  const lista = [a, b]
  assert.equal(incorporar(lista, [a]), lista)
})

test('el contador de la campana es exacto hasta 99', () => {
  assert.equal(textoContador(1), '1')
  assert.equal(textoContador(99), '99')
  assert.equal(textoContador(100), '99+')
  assert.equal(textoContador(238), '99+')
})

// ── Fechas (con el reloj local de quien mira) ────────────────

const AHORA = new Date(2026, 2, 10, 15, 30) // martes 10 de marzo, 3:30 p. m.
const local = (dia: number, hora: number, min = 0) => new Date(2026, 2, dia, hora, min).toISOString()

test('los tramos se cortan a medianoche, no a 24 horas', () => {
  assert.equal(tramoDeFecha(local(10, 0, 5), AHORA), 'hoy')
  assert.equal(tramoDeFecha(local(9, 23, 55), AHORA), 'ayer')
  assert.equal(tramoDeFecha(local(9, 0, 0), AHORA), 'ayer')
  assert.equal(tramoDeFecha(local(8, 23, 59), AHORA), 'semana')
  assert.equal(tramoDeFecha(local(4, 0, 0), AHORA), 'semana')
  assert.equal(tramoDeFecha(local(3, 23, 59), AHORA), 'antes')
  // Un reloj adelantado o una fecha ilegible no inventan un tramo.
  assert.equal(tramoDeFecha(local(11, 9), AHORA), 'hoy')
  assert.equal(tramoDeFecha('no es fecha', AHORA), 'hoy')
})

test('porTramos respeta el orden y no deja tramos vacíos', () => {
  const tramos = porTramos(
    [{ created_at: local(10, 9) }, { created_at: local(10, 8) }, { created_at: local(2, 8) }],
    AHORA,
  )
  assert.deepEqual(tramos.map((t) => [t.tramo, t.items.length]), [['hoy', 2], ['antes', 1]])
  assert.deepEqual(porTramos([], AHORA), [])
})

test('tiempoRelativo: minutos, horas, días y, pasada la semana, la fecha', () => {
  assert.equal(tiempoRelativo(local(10, 15, 30), AHORA), 'ahora')
  assert.equal(tiempoRelativo(local(10, 15, 25), AHORA), 'hace 5 min')
  assert.equal(tiempoRelativo(local(10, 12, 30), AHORA), 'hace 3 h')
  assert.equal(tiempoRelativo(local(8, 15, 30), AHORA), 'hace 2 d')
  assert.match(tiempoRelativo(local(1, 15, 30), AHORA), /^1 /)
  // Reloj del equipo atrasado respecto al servidor: nunca «hace -3 min».
  assert.equal(tiempoRelativo(local(10, 15, 33), AHORA), 'ahora')
  assert.equal(tiempoRelativo('no es fecha', AHORA), 'ahora')
})

// ── Paginación ───────────────────────────────────────────────

test('«Cargar más» pide la página donde cae el primer aviso que falta', () => {
  // «Todas»: nada sale de la lista, así que es la página siguiente de siempre.
  assert.equal(paginaSiguiente(50, 50), 2)
  assert.equal(paginaSiguiente(100, 50), 3)
  // «Sin leer»: de 50 cargadas se leyeron 20; las 30 vigentes siguen en la página 1 del servidor.
  assert.equal(paginaSiguiente(30, 50), 1)
  assert.equal(paginaSiguiente(0, 50), 1)
  assert.equal(paginaSiguiente(-3, 50), 1)
})
