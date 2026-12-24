import { test } from 'node:test'
import assert from 'node:assert/strict'
import { conTextos, enPalabras, hayFiltros } from './bitacora'

const fila = {
  id: '1',
  usuario_id: null,
  usuario_nombre: null,
  accion: 'foto_agregada',
  entidad: 'foto_inmueble',
  entidad_id: null,
  detalle: null,
  ip: null,
  created_at: '2026-01-01T00:00:00Z',
}

test('los textos de la API se muestran tal cual', () => {
  const textos = {
    accion_texto: 'Foto del inmueble agregada',
    entidad_texto: 'Foto de un inmueble',
    registro: { texto: 'Inmueble A-1', ruta: '/inmuebles/1' },
    actor: { texto: 'Persona Ejemplo', detalle: 'Administrador' },
    resumen: 'Foto de fachada',
    cambios: [{ campo: 'Orden', antes: '1', despues: '2' }],
    datos: [{ etiqueta: 'Orden', valor: '2' }],
  }
  assert.deepEqual(conTextos({ ...fila, ...textos }), { ...fila, ...textos })
})

test('ni la página ni el orden son un filtro', () => {
  const filtros = { page: 3, limit: 50, userId: '', action: '', entityType: '', dateFrom: '', dateTo: '', sortOrder: 'asc' as const }
  assert.equal(hayFiltros(filtros), false)
  for (const campo of ['userId', 'action', 'entityType', 'dateFrom', 'dateTo']) assert.equal(hayFiltros({ ...filtros, [campo]: 'x' }), true)
})

test('una API que aún no manda los textos no tumba la lista ni muestra códigos', () => {
  const log = conTextos(fila)
  assert.equal(log.accion_texto, 'Foto agregada')
  assert.equal(log.actor.texto, 'Sistema')
  assert.deepEqual([log.registro, log.resumen, log.cambios, log.datos], [null, null, [], []])
  assert.equal(conTextos({ ...fila, usuario_nombre: 'Persona Ejemplo' }).actor.texto, 'Persona Ejemplo')
  assert.equal(enPalabras(''), '')
})
