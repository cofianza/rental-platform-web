/**
 * Pruebas de lib/clausulasCanal (node:test). Correr con: npx tsx --test lib/clausulasCanal.test.ts
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { bloqueoPideCofianza, hallazgoPideCofianza } from './clausulasCanal'

/** El mensaje de la API (clausulas.reglas.ts, CATALOGO.modifica_contrato), tal cual. */
const MENSAJE_API =
  'Las cláusulas adicionales solo agregan: no pueden modificar, reemplazar, dejar sin efecto ni prevalecer sobre las cláusulas del contrato. Tampoco pueden cambiar la fecha de pago del canon (por adelantado, el primer día de cada período mensual), dar días de gracia ni poner la mora en otro día (el contrato la cuenta desde el día siguiente al de pago). Si necesita cambiar el texto del contrato, escriba a Cofianza: requiere autorización de la Gerencia General de Cofianza.'

test('el bloqueo de una cláusula que modifica el contrato lleva el canal', () => {
  assert.equal(bloqueoPideCofianza({ codigo: 'CLAUSULA_NO_PERMITIDA', mensaje: `«Nota aclaratoria»: ${MENSAJE_API}` }), true)
})

test('otros bloqueos de cláusula no, aunque el título que escribió la inmobiliaria nombre a Cofianza', () => {
  assert.equal(
    bloqueoPideCofianza({ codigo: 'CLAUSULA_NO_PERMITIDA', mensaje: '«Escriba a Cofianza»: La cláusula pide un depósito…' }),
    false,
  )
  assert.equal(bloqueoPideCofianza({ codigo: 'CLAUSULA_INHABILITADA', mensaje: MENSAJE_API }), false)
})

test('en el editor decide el código del hallazgo', () => {
  assert.equal(hallazgoPideCofianza({ codigo: 'modifica_contrato' }), true)
  assert.equal(hallazgoPideCofianza({ codigo: 'deposito' }), false)
  assert.equal(hallazgoPideCofianza({ codigo: 'revision_automatica' }), false)
})
