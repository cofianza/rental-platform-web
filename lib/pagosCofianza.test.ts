/** Pruebas de lib/pagosCofianza (node:test). Correr con: npx --yes tsx@4 --test lib/pagosCofianza.test.ts */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { pagosPendientesCofianza } from './pagosCofianza'

const cuenta = (o: Record<string, unknown> = {}) =>
  ({ estado: 'emitida', saldo_cop: 31669, periodo: '2026-12-01', vence_en: '2026-12-12', situacion: 'vencida', ...o }) as never

test('sin cuentas con saldo, no hay aviso', () => {
  assert.equal(pagosPendientesCofianza([], '2026-12-18'), null)
  assert.equal(pagosPendientesCofianza([cuenta({ saldo_cop: 0, situacion: 'pagada' })], '2026-12-18'), null)
  assert.equal(pagosPendientesCofianza([cuenta({ estado: 'borrador', saldo_cop: null, situacion: 'borrador' })], '2026-12-18'), null)
})

test('una cuenta vencida: su saldo, y vencida', () => {
  assert.deepEqual(pagosPendientesCofianza([cuenta()], '2026-12-18'), {
    n: 1,
    total: 31669,
    vencidas: 1,
    primera: { periodo: '2026-12-01', vence_en: '2026-12-12', saldo: 31669, vencida: true },
  })
})

test('varias: suma los saldos y la primera es la que vence antes', () => {
  const r = pagosPendientesCofianza(
    [cuenta({ periodo: '2027-01-01', vence_en: '2027-01-10', saldo_cop: '18426.4', situacion: 'emitida' }), cuenta()],
    '2026-12-18',
  )
  assert.equal(r?.n, 2)
  assert.equal(r?.total, 31669 + 18426)
  assert.equal(r?.vencidas, 1)
  assert.equal(r?.primera.periodo, '2026-12-01')
})

test('al día: no vencida mientras no pase la fecha', () => {
  const r = pagosPendientesCofianza([cuenta({ vence_en: '2026-12-20', situacion: 'emitida' })], '2026-12-18')
  assert.equal(r?.vencidas, 0)
  assert.equal(r?.primera.vencida, false)
})
