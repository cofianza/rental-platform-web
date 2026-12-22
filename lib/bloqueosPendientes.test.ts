/**
 * Pruebas de lib/bloqueosPendientes (node:test). Correr con: npx tsx --test lib/bloqueosPendientes.test.ts
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { MEMORIA_SIN_BLOQUEOS_MS, esperaHastaVencer, puedeOmitirConsulta, type UltimaRespuestaBloqueos } from './bloqueosPendientes'

const AHORA = 1_800_000_000_000
const vacia = (p: Partial<UltimaRespuestaBloqueos> = {}): UltimaRespuestaBloqueos => ({ usuario: 'u1', hora: AHORA, total: 0, ...p })

test('sin respuesta anterior se pregunta', () => {
  assert.equal(puedeOmitirConsulta(null, 'u1', AHORA), false)
})

test('la respuesta «sin bloqueos» vale menos de un minuto', () => {
  assert.equal(puedeOmitirConsulta(vacia(), 'u1', AHORA), true)
  assert.equal(puedeOmitirConsulta(vacia(), 'u1', AHORA + MEMORIA_SIN_BLOQUEOS_MS - 1), true)
  assert.equal(puedeOmitirConsulta(vacia(), 'u1', AHORA + MEMORIA_SIN_BLOQUEOS_MS), false)
  assert.equal(puedeOmitirConsulta(vacia(), 'u1', AHORA + 10 * MEMORIA_SIN_BLOQUEOS_MS), false)
})

test('con un bloqueo en la respuesta se pregunta en cada cambio de pantalla, aunque sea reciente', () => {
  assert.equal(puedeOmitirConsulta(vacia({ total: 1 }), 'u1', AHORA), false)
  assert.equal(puedeOmitirConsulta(vacia({ total: 4 }), 'u1', AHORA + 1_000), false)
})

test('la memoria no pasa de una cuenta a otra ni sirve sin sesión', () => {
  assert.equal(puedeOmitirConsulta(vacia(), 'u2', AHORA + 1_000), false)
  assert.equal(puedeOmitirConsulta(vacia(), undefined, AHORA + 1_000), false)
  assert.equal(puedeOmitirConsulta(vacia(), null, AHORA + 1_000), false)
})

test('un reloj que retrocede no alarga la memoria', () => {
  assert.equal(puedeOmitirConsulta(vacia(), 'u1', AHORA - 1), false)
})

test('la consulta omitida queda para cuando vence la memoria, nunca más tarde', () => {
  assert.equal(esperaHastaVencer(vacia(), AHORA), MEMORIA_SIN_BLOQUEOS_MS)
  assert.equal(esperaHastaVencer(vacia(), AHORA + 20_000), MEMORIA_SIN_BLOQUEOS_MS - 20_000)
  assert.equal(esperaHastaVencer(vacia(), AHORA + MEMORIA_SIN_BLOQUEOS_MS - 1), 1)
  // Ya vencida, o con el reloj movido: de inmediato o, como mucho, en un minuto.
  assert.equal(esperaHastaVencer(vacia(), AHORA + MEMORIA_SIN_BLOQUEOS_MS + 5_000), 0)
  assert.equal(esperaHastaVencer(vacia(), AHORA - 3_600_000), MEMORIA_SIN_BLOQUEOS_MS)
})
