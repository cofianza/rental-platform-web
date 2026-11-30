/**
 * Pruebas de lib/notariaSinMargen (node:test). Correr con: npx tsx --test lib/notariaSinMargen.test.ts
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { avisoNotariaSinMargen, avisoNotariaSinMargenSoloLectura, MOTIVO_SIN_MARGEN, pasosNotariaSinMargen, textoEsperaCotejoSinMargen } from './notariaSinMargen'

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

test('quien solo consulta no recibe instrucciones de hacer: lo hace la inmobiliaria', () => {
  const t = avisoNotariaSinMargenSoloLectura('02/12/2026, 11:00 a. m.')
  assert.match(t, /La inmobiliaria debe prepararlo y registrarlo/)
  assert.doesNotMatch(t, /lo descarga|lo registra aquí/)
})

test('con cotejos pendientes y sin margen: al terminar va a notaría, sin prometer WhatsApp ni decir quién paga', () => {
  const t = textoEsperaCotejoSinMargen('02/12/2026, 11:00 a. m.')
  assert.match(t, /cuando terminen el cotejo, el contrato se firmará con firma autenticada en notaría/)
  assert.match(t, /antes del 02\/12\/2026, 11:00 a\. m\. \(hora de Colombia\)/)
  assert.doesNotMatch(t, /WhatsApp|a costo|a su costo/)
})
