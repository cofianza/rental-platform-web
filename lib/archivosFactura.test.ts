import assert from 'node:assert/strict'
import { test } from 'node:test'
import { archivosDescargables } from './archivosFactura'

const factura = { estado: 'emitida', factus_number: 'FE1', pdf_url: null, xml_url: null } as const

test('una factura emitida con número de Factus se descarga aunque no tenga dirección guardada', () => {
  assert.deepEqual(archivosDescargables(factura), { pdf: true, xml: true })
})

test('sin número de Factus, o sin estar emitida, solo lo que tenga dirección', () => {
  assert.deepEqual(archivosDescargables({ ...factura, factus_number: null }), { pdf: false, xml: false })
  assert.deepEqual(archivosDescargables({ ...factura, estado: 'cancelada' }), { pdf: false, xml: false })
  assert.deepEqual(archivosDescargables({ ...factura, factus_number: null, pdf_url: 'https://ejemplo.test/f.pdf' }), { pdf: true, xml: false })
})
