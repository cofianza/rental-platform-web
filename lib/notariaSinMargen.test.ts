/**
 * Pruebas de lib/notariaSinMargen (node:test). Correr con: npx tsx --test lib/notariaSinMargen.test.ts
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { avisoNotariaSinMargen, avisoNotariaSinMargenSoloLectura, MOTIVO_SIN_MARGEN, pasosNotariaSinMargen, textoCotejoYaNoHaceFalta } from './notariaSinMargen'

test('decisión del 30-nov-2026: dice por qué va a notaría, qué hacer y hasta cuándo, en usted', () => {
  const t = avisoNotariaSinMargen('02/12/2026, 11:00 a. m.')
  assert.match(t, /menos de tres días/)
  assert.match(t, /notaría/)
  assert.match(t, /regist?ra aquí con la fecha del sello antes del 02\/12\/2026, 11:00 a\. m\. \(hora de Colombia\)/)
  assert.match(t, /No hace falta un estudio nuevo/)
  assert.doesNotMatch(t, /\btú\b|\btu\b|cancele/)
})

test('ampliación del 30-nov-2026: el motivo vale con el cotejo aprobado o sin hacer (no lo nombra)', () => {
  assert.doesNotMatch(MOTIVO_SIN_MARGEN, /cotejo|aprobad/i)
})

test('no repite el motivo del cotejo no completado ni promete quién paga la notaría', () => {
  const t = `${MOTIVO_SIN_MARGEN} ${pasosNotariaSinMargen('x')} ${textoCotejoYaNoHaceFalta(1)} ${textoCotejoYaNoHaceFalta(2)}`
  assert.doesNotMatch(t, /no completó|a costo|a su costo|paga/i)
})

test('quien solo consulta no recibe instrucciones de hacer: lo hace la inmobiliaria', () => {
  const t = avisoNotariaSinMargenSoloLectura('02/12/2026, 11:00 a. m.')
  assert.match(t, /La inmobiliaria debe prepararlo y registrarlo/)
  assert.doesNotMatch(t, /lo descarga|lo registra aquí/)
})

test('con cotejos pendientes y sin margen: ya no hace(n) falta, en singular o plural (sin WhatsApp)', () => {
  assert.match(textoCotejoYaNoHaceFalta(1), /^Ya no hace falta el cotejo de identidad que faltaba/)
  assert.match(textoCotejoYaNoHaceFalta(2), /^Ya no hacen falta los cotejos de identidad que faltaban/)
  assert.doesNotMatch(`${textoCotejoYaNoHaceFalta(1)} ${textoCotejoYaNoHaceFalta(2)}`, /WhatsApp/)
})
