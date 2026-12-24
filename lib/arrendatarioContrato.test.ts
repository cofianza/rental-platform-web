/**
 * Pruebas de lib/arrendatarioContrato (node:test). Correr con: npx tsx --test lib/arrendatarioContrato.test.ts
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { arrendatarioDelContrato } from './arrendatarioContrato'

const expedientes = { numero: '2099-0001', solicitantes: { nombre: 'Solicitante', apellido: 'De Prueba' } }

test('el contrato va a nombre de quien figura en él, aunque el estudio lo haya pedido otra persona', () => {
  assert.equal(arrendatarioDelContrato({ arrendatario_contrato_nombre: ' Segunda Firmante Prueba ', expedientes }), 'Segunda Firmante Prueba')
})

test('sin ese dato (plantilla anterior, migrado o sin generar), el solicitante; sin ninguno, «—»', () => {
  for (const nombre of [undefined, null, '  ']) {
    assert.equal(arrendatarioDelContrato({ arrendatario_contrato_nombre: nombre, expedientes }), 'Solicitante De Prueba')
  }
  assert.equal(arrendatarioDelContrato({ expedientes: { numero: '2099-0001', solicitantes: { nombre: 'Solicitante', apellido: null } } }), 'Solicitante')
  assert.equal(arrendatarioDelContrato({ expedientes: { numero: '2099-0001', solicitantes: null } }), '—')
  assert.equal(arrendatarioDelContrato({ expedientes: null }), '—')
})
