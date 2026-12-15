/**
 * Pruebas de lib/notificacionesEstado (node:test). Correr con: npx tsx --test lib/notificacionesEstado.test.ts
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { INotificacion } from '@/services/notificacionService'
import {
  ESTADO_INICIAL,
  conEntrante,
  conLeidas,
  conRecientes,
  conSinLeer,
  conTodasLeidas,
  leidaEn,
  sinLeidas,
  sinTodasLeidas,
  type EstadoNotificaciones,
} from './notificacionesEstado'

const aviso = (id: string, p: Partial<INotificacion> = {}): INotificacion => ({
  id,
  user_id: 'u1',
  tipo: 'estudio.aprobado',
  titulo: 'Estudio aprobado',
  mensaje: 'El estudio fue aprobado.',
  link: '/expedientes/e1',
  payload: null,
  leida_at: null,
  created_at: '2026-03-10T15:00:00.000Z',
  ...p,
})

const LEIDA = '2026-03-10T16:00:00.000Z'
const con = (ids: string[], total = ids.length): EstadoNotificaciones => conSinLeer(ESTADO_INICIAL, ids.map((id) => aviso(id)), total)

test('el número de sin leer es el total de la API, no cuántas hay cargadas', () => {
  const e = con(['a', 'b'], 238)
  assert.equal(e.sinLeer.length, 2)
  assert.equal(e.unreadCount, 238)
})

test('marcar descuenta del total real y saca el aviso de «sin leer»', () => {
  const e = conLeidas(con(['a', 'b', 'c'], 10), ['a', 'b'], LEIDA)
  assert.deepEqual(e.sinLeer.map((n) => n.id), ['c'])
  assert.equal(e.unreadCount, 8)
  // Marcar lo mismo otra vez no descuenta dos veces ni crea un estado nuevo.
  assert.equal(conLeidas(e, ['a'], LEIDA), e)
})

test('marcar un aviso que no está cargado (historial) también descuenta', () => {
  const e = conLeidas(con(['a'], 60), ['viejo'], LEIDA)
  assert.equal(e.unreadCount, 59)
  assert.deepEqual(e.sinLeer.map((n) => n.id), ['a'])
})

test('una respuesta pedida antes de que el marcado llegara al servidor no revive lo leído', () => {
  const marcado = conLeidas(con(['a', 'b'], 2), ['a'], LEIDA)
  const trasSondeo = conSinLeer(marcado, [aviso('a'), aviso('b')], 2)
  assert.deepEqual(trasSondeo.sinLeer.map((n) => n.id), ['b'])
  assert.equal(trasSondeo.unreadCount, 1)
  // Cuando el servidor ya lo sabe, el total llega bien y no se descuenta de más.
  const despues = conSinLeer(trasSondeo, [aviso('b')], 1)
  assert.equal(despues.unreadCount, 1)
})

test('si el servidor no acepta el marcado, el aviso vuelve a contar', () => {
  const marcado = conLeidas(con(['a', 'b'], 2), ['a', 'b'], LEIDA)
  const e = sinLeidas(marcado, ['a'])
  assert.equal(e.unreadCount, 1)
  assert.equal(e.leidasEn.a, undefined)
  assert.equal(e.leidasEn.b, LEIDA)
  // La recarga lo devuelve a la lista.
  assert.deepEqual(conSinLeer(e, [aviso('a')], 1).sinLeer.map((n) => n.id), ['a'])
  assert.equal(sinLeidas(e, ['nunca-marcado']), e)
})

test('un aviso nuevo por el canal en vivo entra arriba, cuenta y queda como último entrante', () => {
  const e = conEntrante(con(['a'], 5), aviso('nuevo', { created_at: '2026-03-10T17:00:00.000Z' }))
  assert.deepEqual(e.sinLeer.map((n) => n.id), ['nuevo', 'a'])
  assert.equal(e.unreadCount, 6)
  assert.equal(e.ultimaEntrante?.id, 'nuevo')
  // El mismo INSERT repetido (reconexión del canal) no cuenta dos veces.
  const repetido = conEntrante(e, aviso('nuevo', { created_at: '2026-03-10T17:00:00.000Z' }))
  assert.equal(repetido.unreadCount, 6)
  assert.equal(repetido.sinLeer.length, 2)
})

test('el eco del propio marcado no descuenta otra vez', () => {
  const marcado = conLeidas(con(['a', 'b'], 2), ['a'], LEIDA)
  assert.equal(conEntrante(marcado, aviso('a', { leida_at: LEIDA })), marcado)
})

test('lo que se lee en otra pestaña sale de la lista y descuenta', () => {
  const e = conEntrante(con(['a', 'b'], 7), aviso('a', { leida_at: LEIDA }))
  assert.deepEqual(e.sinLeer.map((n) => n.id), ['b'])
  assert.equal(e.unreadCount, 6)
  // También si el aviso leído no estaba entre los cargados.
  assert.equal(conEntrante(e, aviso('lejano', { leida_at: LEIDA })).unreadCount, 5)
})

test('«Marcar todas» deja el número en cero y los ecos del servidor no lo mueven', () => {
  const ahora = Date.parse('2026-03-10T18:00:00.000Z')
  const e = conTodasLeidas(con(['a', 'b'], 198), ahora)
  assert.equal(e.unreadCount, 0)
  assert.deepEqual(e.sinLeer, [])
  assert.equal(conEntrante(e, aviso('a', { leida_at: LEIDA })), e)
  assert.equal(conEntrante(e, aviso('no-cargado', { leida_at: LEIDA })), e)
  // Un sondeo pedido antes de que el servidor las marcara no las revive, ni las cargadas ni las 196 que no vinieron…
  const viejo = conSinLeer(e, [aviso('a'), aviso('b')], 198)
  assert.deepEqual(viejo.sinLeer, [])
  assert.equal(viejo.unreadCount, 0)
  // …pero uno que trae un aviso posterior sí cuenta ese, y lo que quede detrás de él.
  const mixto = conSinLeer(e, [aviso('posterior', { created_at: '2026-03-10T18:05:00.000Z' }), aviso('a')], 198)
  assert.deepEqual(mixto.sinLeer.map((n) => n.id), ['posterior'])
  assert.equal(mixto.unreadCount, 1)
  const todoPosterior = conSinLeer(e, [aviso('p2', { created_at: '2026-03-10T18:06:00.000Z' }), aviso('p1', { created_at: '2026-03-10T18:05:00.000Z' })], 5)
  assert.equal(todoPosterior.unreadCount, 5)
  // …y lo que llega después sí cuenta.
  const despues = conEntrante(e, aviso('posterior', { created_at: '2026-03-10T18:00:01.000Z' }))
  assert.equal(despues.unreadCount, 1)
  assert.deepEqual(despues.sinLeer.map((n) => n.id), ['posterior'])
})

test('con el reloj del equipo adelantado, lo que llega después de «Marcar todas» sigue contando', () => {
  const adelantado = Date.parse('2026-03-10T15:20:00.000Z')
  const e = conTodasLeidas(con(['a', 'b']), adelantado)
  assert.equal(conEntrante(e, aviso('nuevo', { created_at: '2026-03-10T15:05:00.000Z' })).unreadCount, 1)
})

test('el canal en vivo no reemplaza el texto que entregó la API', () => {
  const recortado = aviso('a', { mensaje: 'Texto recortado' })
  const base = conRecientes(conSinLeer(ESTADO_INICIAL, [recortado], 1), [recortado])
  const leida = conEntrante(base, aviso('a', { mensaje: 'Texto guardado', leida_at: LEIDA }))
  assert.equal(leida.recientes?.[0].mensaje, 'Texto recortado')
  assert.equal(leida.recientes?.[0].leida_at, LEIDA)
  assert.equal(conEntrante(base, aviso('a', { mensaje: 'Texto guardado' })), base)
})

test('si «Marcar todas» falla, vuelve lo que había aunque la recarga también falle', () => {
  const ahora = Date.parse('2026-03-10T18:00:00.000Z')
  const previo = conRecientes(con(['a', 'b'], 198), [aviso('a'), aviso('c', { leida_at: LEIDA })])
  const llegoOtro = conEntrante(conTodasLeidas(previo, ahora), aviso('nuevo', { created_at: '2026-03-10T18:30:00.000Z' }))
  const fallida = sinTodasLeidas(llegoOtro, previo)
  assert.deepEqual(fallida.sinLeer.map((n) => n.id), ['nuevo', 'a', 'b'])
  assert.equal(fallida.unreadCount, 199)
  assert.deepEqual(fallida.recientes?.map((n) => [n.id, Boolean(n.leida_at)]), [['nuevo', false], ['a', false], ['c', true]])
  assert.equal(fallida.todasLeidasHasta, null)
})

test('si marcar uno falla, la fila vuelve a «sin leer» sin esperar la recarga', () => {
  const previo = con(['a', 'b'], 2)
  const e = sinLeidas(conLeidas(previo, ['a'], LEIDA), ['a'], previo.sinLeer)
  assert.deepEqual(new Set(e.sinLeer.map((n) => n.id)), new Set(['a', 'b']))
  assert.equal(e.unreadCount, 2)
})

test('la pestaña «Todas» llega con lo que la sesión ya leyó aplicado', () => {
  const marcado = conLeidas(con(['a', 'b'], 2), ['a'], LEIDA)
  const e = conRecientes(marcado, [aviso('a'), aviso('b'), aviso('c', { leida_at: '2026-03-01T10:00:00.000Z' })])
  assert.deepEqual(e.recientes?.map((n) => Boolean(n.leida_at)), [true, false, true])
  // Y sigue al día con lo que se marca después y con lo que llega en vivo.
  const luego = conEntrante(conLeidas(e, ['b'], LEIDA), aviso('z', { created_at: '2026-03-10T19:00:00.000Z' }))
  assert.deepEqual(luego.recientes?.map((n) => [n.id, Boolean(n.leida_at)]), [['z', false], ['a', true], ['b', true], ['c', true]])
})

test('leidaEn: lo que dice la fila, lo marcado en la sesión o el «Marcar todas»', () => {
  const ahora = Date.parse('2026-03-10T18:00:00.000Z')
  const base = { leidasEn: { x: LEIDA }, todasLeidasHasta: ahora }
  assert.equal(leidaEn(base, aviso('x')), LEIDA)
  assert.equal(leidaEn(base, aviso('y', { leida_at: '2026-03-09T10:00:00.000Z' })), '2026-03-09T10:00:00.000Z')
  assert.equal(leidaEn(base, aviso('antes')), '2026-03-10T18:00:00.000Z')
  assert.equal(leidaEn(base, aviso('despues', { created_at: '2026-03-10T18:00:01.000Z' })), null)
  assert.equal(leidaEn({ leidasEn: {}, todasLeidasHasta: null }, aviso('z')), null)
})
