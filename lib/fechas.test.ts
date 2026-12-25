import { test } from 'node:test'
import assert from 'node:assert/strict'
import { formatDate, formatDateTime } from './constants'

test('una sola forma de fecha: «28 dic 2026», hora de Colombia', () => {
  assert.equal(formatDate('2026-12-28'), '28 dic 2026')
  // 02:00 UTC del 29 sigue siendo el 28 en Colombia.
  assert.equal(formatDate('2026-12-29T02:00:00.000Z'), '28 dic 2026')
  assert.equal(formatDate('2026-09-01'), '1 sept 2026')
  assert.equal(formatDate('0020-1'), '—')
})

test('con hora: «28 dic 2026, 7:00 p. m.»', () => {
  assert.equal(formatDateTime('2026-12-29T00:00:00.000Z').replace(/\s/g, ' '), '28 dic 2026, 7:00 p. m.')
  assert.equal(formatDateTime('nada'), '—')
})
