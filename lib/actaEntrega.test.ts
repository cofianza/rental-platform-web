/** El inventario de entrada en firme vale como acta de entrega (node:test, como las demás pruebas de lib). */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { alertaActa, textoActa } from './actaEntrega'

const base = { ultima: null, cerradoSinActa: false, cargaActa: true, conInventarios: false }

test('sin acta: los inventarios solo se mencionan a la inmobiliaria que los tiene', () => {
  assert.match(alertaActa({ cargaActa: true, conInventarios: true }), /vale como acta: al enviarlo a firma, elija este contrato/)
  assert.doesNotMatch(alertaActa({ cargaActa: true, conInventarios: false }), /Inventarios/)
  assert.doesNotMatch(alertaActa({ cargaActa: false, conInventarios: true }), /Inventarios/)
  assert.match(alertaActa({ cargaActa: true, conInventarios: true }), /al arrendatario como quien firma/)
  assert.match(textoActa({ ...base, conInventarios: true }), /firmado por el arrendatario.+cuando esté en firme/)
  assert.doesNotMatch(textoActa(base), /en firme/)
  assert.equal(textoActa({ ...base, cargaActa: false, conInventarios: true }), 'Todavía no se ha cargado.')
})

test('con acta: dice si es el inventario o un archivo que se cargó (una API anterior no lo manda)', () => {
  assert.match(textoActa({ ...base, ultima: { fecha: '1/1/2026', deInventario: true } }), /^El inventario de entrada quedó como acta el 1\/1\/2026/)
  assert.match(textoActa({ ...base, ultima: { fecha: '1/1/2026' } }), /^Cargada el 1\/1\/2026/)
})

test('cerrado sin acta', () => {
  assert.match(textoActa({ ...base, cerradoSinActa: true, cargaActa: false }), /se cerró sin acta/)
})
