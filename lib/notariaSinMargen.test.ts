/**
 * Pruebas de lib/notariaSinMargen (node:test). Correr con: npx tsx --test lib/notariaSinMargen.test.ts
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  avisoNotariaSinMargen,
  avisoNotariaSinMargenSoloLectura,
  cotejoYaNoRequerido,
  MOTIVO_SIN_MARGEN,
  notariaParaArrendatario,
  pasosNotariaSinMargen,
  salidaReasignarDisponible,
  textoCotejoYaNoHaceFalta,
} from './notariaSinMargen'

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

test('no repite el motivo del cotejo no completado y dice que la notaría la paga el arrendatario (Gerencia, 10-dic)', () => {
  const t = `${MOTIVO_SIN_MARGEN} ${pasosNotariaSinMargen('x')} ${textoCotejoYaNoHaceFalta(1)} ${textoCotejoYaNoHaceFalta(2)}`
  assert.doesNotMatch(t, /no completó/i)
  assert.match(MOTIVO_SIN_MARGEN, /a costo del arrendatario/)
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

test('revisión adversaria: en la ventana sin margen las salidas del canon no ofrecen «Reasignar» (la API responde 409)', () => {
  const base = { evaluacionCompletada: true, condicionCoarrendatario: false, notariaSinMargen: false }
  // Fuera de la ventana (o con la API anterior / el interruptor apagado: sin el dato), como siempre.
  assert.equal(salidaReasignarDisponible(base), true)
  assert.equal(salidaReasignarDisponible({ ...base, notariaSinMargen: true }), false)
  // Las condiciones de antes siguen: evaluación sin terminar o con la condición del coarrendatario en pie.
  assert.equal(salidaReasignarDisponible({ ...base, evaluacionCompletada: false }), false)
  assert.equal(salidaReasignarDisponible({ ...base, condicionCoarrendatario: true }), false)
})

test('revisión adversaria (B6): un cotejo pendiente que ya no se pide = notaría por falta de margen para el arrendatario', () => {
  assert.equal(cotejoYaNoRequerido([{ estado: 'pendiente', no_requerida: true }]), true)
  // El del coarrendatario también cuenta (el contrato entero va a notaría).
  assert.equal(cotejoYaNoRequerido([{ estado: 'completada' }, { estado: 'pendiente', no_requerida: true }]), true)
  // Pendiente y todavía requerido, completado, sin filas o una API anterior (sin el dato): lo de siempre.
  assert.equal(cotejoYaNoRequerido([{ estado: 'pendiente' }]), false)
  assert.equal(cotejoYaNoRequerido([{ estado: 'pendiente', no_requerida: false }]), false)
  assert.equal(cotejoYaNoRequerido([{ estado: 'completada', no_requerida: true }]), false)
  assert.equal(cotejoYaNoRequerido([]), false)
})

test('tarjeta del arrendatario: con el contrato ya en notaría manda su motivo («a su costo» si fue por el cotejo, aunque otro cotejo ya no se pida)', () => {
  const noRequerida = [{ estado: 'completada' }, { estado: 'pendiente', no_requerida: true }]
  // Notaría por un cotejo no completado: el cotejo pendiente de la otra persona ya no se pide, pero NO es «sin margen».
  assert.deepEqual(notariaParaArrendatario({ firmaNotaria: true, verificaciones: noRequerida }), { enNotaria: true, sinMargen: false })
  assert.deepEqual(notariaParaArrendatario({ firmaNotaria: true, motivo: null, verificaciones: [] }), { enNotaria: true, sinMargen: false })
  // Notaría por falta de margen (lo dice el contrato).
  assert.deepEqual(notariaParaArrendatario({ firmaNotaria: true, motivo: 'sin_margen_auco', verificaciones: [] }), { enNotaria: true, sinMargen: true })
  // Todavía sin preparar para notaría (B6): el cotejo que ya no se pide lo anticipa.
  assert.deepEqual(notariaParaArrendatario({ firmaNotaria: false, verificaciones: noRequerida }), { enNotaria: true, sinMargen: true })
  // Lo de siempre: firma digital.
  assert.deepEqual(notariaParaArrendatario({ firmaNotaria: false, verificaciones: [{ estado: 'pendiente' }] }), { enNotaria: false, sinMargen: false })
  assert.deepEqual(notariaParaArrendatario({ firmaNotaria: false, verificaciones: [] }), { enNotaria: false, sinMargen: false })
})
