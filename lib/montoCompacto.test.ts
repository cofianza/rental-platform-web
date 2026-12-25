/** Dinero corto de las tarjetas: una sola forma en toda la web (node:test, como las demás pruebas de lib). */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { formatMontoCompacto } from './constants'

test('millones con coma decimal y «M» separada', () => {
  assert.equal(formatMontoCompacto(9_600_000), '$9,6 M')
  assert.equal(formatMontoCompacto(13_480_000), '$13,5 M')
  assert.equal(formatMontoCompacto(2_000_000), '$2 M')
  assert.equal(formatMontoCompacto(1_250_000_000), '$1.250 M')
})

test('miles en «mil», sin llegar a «1.000 mil»', () => {
  assert.equal(formatMontoCompacto(850_000), '$850 mil')
  assert.equal(formatMontoCompacto(999_499), '$999 mil')
  assert.equal(formatMontoCompacto(999_600), '$1 M')
})

test('por debajo de mil, completo', () => {
  assert.equal(formatMontoCompacto(0), '$0')
  assert.equal(formatMontoCompacto(950), '$950')
})
