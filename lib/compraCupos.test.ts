import { test } from 'node:test'
import assert from 'node:assert/strict'
import { avisoVueltaCompra, compraEnProceso } from './compraCupos'

test('la API decide qué compra sigue en proceso; sin su marca, toda pendiente', () => {
  assert.equal(compraEnProceso({ estado: 'pendiente', en_proceso: false }), false)
  assert.equal(compraEnProceso({ estado: 'pendiente', en_proceso: true }), true)
  assert.equal(compraEnProceso({ estado: 'pendiente' }), true)
  assert.equal(compraEnProceso({ estado: 'completado' }), false)
})

test('«Pago confirmado» solo si la compra ya se acreditó', () => {
  assert.equal(avisoVueltaCompra('success', 'completado')?.tono, 'success')
  const pendiente = avisoVueltaCompra('success', 'pendiente')
  assert.equal(pendiente?.tono, 'info')
  assert.match(pendiente!.texto, /todavía no se ha confirmado.*no compre otra vez/)
  // Sin poder leerla no se afirma que siga sin confirmar.
  for (const estado of [null, undefined]) {
    const aviso = avisoVueltaCompra('success', estado)
    assert.equal(aviso?.tono, 'info')
    assert.match(aviso!.texto, /No pudimos comprobar su compra.*no compre otra vez/)
  }
})

test('un pago por confirmar y uno que no se completó no se confunden', () => {
  assert.match(avisoVueltaCompra('pending')!.texto, /todavía no se ha confirmado/)
  for (const aviso of [avisoVueltaCompra('failed'), avisoVueltaCompra('cancelled'), avisoVueltaCompra('success', 'fallido')]) {
    assert.match(aviso!.texto, /No se completó el pago/)
    assert.doesNotMatch(aviso!.texto, /rechaz/i)
  }
})

test('sin vuelta de la pasarela no hay aviso', () => {
  assert.equal(avisoVueltaCompra(null), null)
  assert.equal(avisoVueltaCompra('otra'), null)
})
