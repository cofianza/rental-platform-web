/**
 * Pruebas de lib/notariaSinMargen (node:test). Correr con: npx tsx --test lib/notariaSinMargen.test.ts
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { avisoNotariaSinMargen, MOTIVO_SIN_MARGEN, pasosNotariaSinMargen } from './notariaSinMargen'

test('decisión del 30-nov-2026: dice por qué va a notaría, qué hacer y hasta cuándo, en usted', () => {
  const t = avisoNotariaSinMargen('02/12/2026, 11:00 a. m.')
  assert.match(t, /cotejo de identidad ya está aprobado/)
  assert.match(t, /menos de tres días/)
  assert.match(t, /notaría/)
  assert.match(t, /regist?ra aquí con la fecha del sello antes del 02\/12\/2026, 11:00 a\. m\. \(hora de Colombia\)/)
  assert.match(t, /No hace falta un estudio nuevo/)
  assert.doesNotMatch(t, /\btú\b|\btu\b|cancele/)
})

test('no repite el motivo del cotejo no completado ni promete quién paga la notaría', () => {
  const t = `${MOTIVO_SIN_MARGEN} ${pasosNotariaSinMargen('x')}`
  assert.doesNotMatch(t, /no completó|a costo|a su costo/i)
})
