/** Módulo de inventario v1.1, numeral 11: el aviso de una compra iniciada sin confirmar (node:test). */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { textoCompraEnProceso } from './inventario/cobro'

test('sin compra en proceso (o con una API anterior que no manda el campo) no se avisa nada', () => {
  assert.equal(textoCompraEnProceso(null), null)
  assert.equal(textoCompraEnProceso(undefined), null)
})

test('dice cuántos, por cuánto y desde cuándo, sin afirmar que ya se pagó', () => {
  const t = (cantidad: number) => textoCompraEnProceso({ cantidad, total_cop: 119000, creada_en: '2026-12-22T20:15:00Z' }) ?? ''
  assert.match(t(1), /^Hay una compra de 1 inventario por \$119\.000 iniciada el 22\/12\/2026, 03:15.+ que todavía no se confirma\. Si ya la pagó, /)
  assert.match(t(10), /una compra de 10 inventarios por/)
  assert.match(t(1), /se suma a «Inventarios disponibles».+Si no la terminó, puede comprar\.$/)
})
