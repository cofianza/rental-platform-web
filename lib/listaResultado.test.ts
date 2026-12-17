/** Pruebas de lib/listaResultado (node:test). Correr con: npx --yes tsx@4 --test lib/listaResultado.test.ts */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fechaCorta, filtroDesdeUrl, haceCuanto, rutaQueHacer, textoEspera } from './listaResultado'

const fila = (destino: 'estudio' | 'crear_contrato' | 'contrato', extra: { canon_cop?: number; contrato?: { id: string; v3: boolean } | null } = {}) => ({
  expediente_id: 'exp-1',
  contrato: extra.contrato ?? null,
  que_hacer: { texto: 'Hacer algo', destino, ...(extra.canon_cop ? { canon_cop: extra.canon_cop } : {}) },
})

test('«Qué hacer»: el estudio, el asistente con el canon aprobado o el contrato', () => {
  assert.deepEqual(rutaQueHacer(fila('estudio'), true), { href: '/expedientes/exp-1', texto: 'Hacer algo' })
  assert.deepEqual(rutaQueHacer(fila('crear_contrato', { canon_cop: 1500000 }), true), { href: '/expedientes/exp-1/contrato?canon=1500000', texto: 'Hacer algo' })
  assert.deepEqual(rutaQueHacer(fila('crear_contrato'), true), { href: '/expedientes/exp-1/contrato', texto: 'Hacer algo' })
  assert.equal(rutaQueHacer(fila('contrato', { contrato: { id: 'c-1', v3: true } }), true).href, '/expedientes/exp-1/contrato')
  assert.equal(rutaQueHacer(fila('contrato', { contrato: { id: 'c-1', v3: false } }), true).href, '/contratos/c-1')
  // Sin el contrato en la fila, al estudio (nunca un enlace roto).
  assert.equal(rutaQueHacer(fila('contrato'), true).href, '/expedientes/exp-1')
})

test('quien solo ve no abre el asistente: va al estudio', () => {
  assert.deepEqual(rutaQueHacer(fila('crear_contrato', { canon_cop: 1500000 }), false), { href: '/expedientes/exp-1', texto: 'Ver estudio' })
  assert.deepEqual(rutaQueHacer(fila('contrato', { contrato: { id: 'c-1', v3: false } }), false), { href: '/contratos/c-1', texto: 'Ver contrato' })
  assert.deepEqual(rutaQueHacer(fila('estudio'), false), { href: '/expedientes/exp-1', texto: 'Ver estudio' })
})

test('«Vence»: día, mes corto y año, hora de Colombia', () => {
  assert.equal(fechaCorta('2027-01-15T15:00:00.000Z'), '15 ene 2027')
  // 3 a. m. en UTC del 16 = todavía el 15 en Bogotá.
  assert.equal(fechaCorta('2027-01-16T03:00:00.000Z'), '15 ene 2027')
  assert.equal(fechaCorta(null), null)
  assert.equal(fechaCorta('no es fecha'), null)
})

test('cuánto hace que salió el enlace', () => {
  const ahora = Date.parse('2026-12-17T15:00:00.000Z')
  assert.equal(haceCuanto('2026-12-17T14:59:40.000Z', ahora), 'hace un momento')
  assert.equal(haceCuanto('2026-12-17T14:55:00.000Z', ahora), 'hace 5 minutos')
  assert.equal(haceCuanto('2026-12-17T13:00:00.000Z', ahora), 'hace 2 horas')
  assert.equal(haceCuanto('2026-12-16T12:00:00.000Z', ahora), 'ayer')
  assert.equal(haceCuanto('2026-12-14T12:00:00.000Z', ahora), 'hace 3 días')
  assert.equal(haceCuanto(null, ahora), null)
})

test('§7.4: la línea de quien todavía no autoriza', () => {
  const ahora = Date.parse('2026-12-17T15:00:00.000Z')
  const enlace = (vencido: boolean) => ({ enviado_en: '2026-12-17T13:00:00.000Z', vence_en: null, vencido })
  assert.equal(textoEspera({ enlace: enlace(false), bloqueo: null }, ahora), 'Esperando que autorice la consulta desde el enlace que recibió hace 2 horas.')
  assert.equal(textoEspera({ enlace: enlace(true), bloqueo: null }, ahora), 'El enlace que se le envió hace 2 horas ya no sirve.')
  assert.equal(textoEspera({ enlace: null, bloqueo: null }, ahora), 'Todavía no se le ha enviado el enlace para autorizar la consulta.')
  assert.match(textoEspera({ enlace: enlace(false), bloqueo: 'identidad_rechazada' }, ahora), /Abra el estudio para ver cómo seguir/)
  assert.match(textoEspera({ enlace: enlace(false), bloqueo: 'bloqueado_documento' }, ahora), /corríjalo si está mal o reenvíe el enlace si está bien/)
})

test('filtroDesdeUrl: los enlaces de la lista de siempre caen en el filtro de la adenda que los contiene', () => {
  assert.equal(filtroDesdeUrl(null), 'requiere_accion')
  assert.equal(filtroDesdeUrl('requiere_accion'), 'requiere_accion')
  assert.equal(filtroDesdeUrl('con_contrato'), 'con_contrato')
  assert.equal(filtroDesdeUrl('espera_autorizacion'), 'en_estudio')
  assert.equal(filtroDesdeUrl('aprobado'), 'todos')
})
