/**
 * Pruebas de lib/sesionMarcador (node:test). Correr con: npx tsx --test lib/sesionMarcador.test.ts
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { tieneMarcadorDeSesion } from './sesionMarcador'

test('reconoce el marcador entre otras cookies', () => {
  assert.equal(tieneMarcadorDeSesion('hp-session=1'), true)
  assert.equal(tieneMarcadorDeSesion('tema=oscuro; hp-session=1; otra=x'), true)
  assert.equal(tieneMarcadorDeSesion('tema=oscuro;hp-session=1'), true)
})

test('sin el marcador, o con un nombre parecido, no hay sesión', () => {
  assert.equal(tieneMarcadorDeSesion(''), false)
  assert.equal(tieneMarcadorDeSesion('tema=oscuro'), false)
  assert.equal(tieneMarcadorDeSesion('no-hp-session=1'), false)
  assert.equal(tieneMarcadorDeSesion('hp-session-vieja=1'), false)
  assert.equal(tieneMarcadorDeSesion('valor=hp-session'), false)
})

// Un `cookies()` o `headers()` en estos archivos hace que Next renderice TODAS las rutas en el servidor en cada visita
// (pasó del 15-oct al 7-dic-2026: la landing, la vitrina y el login salían sin caché). El build no avisa.
test('los archivos raíz de app/ no leen cookies ni cabeceras en el servidor', () => {
  for (const archivo of ['not-found.tsx', 'layout.tsx', 'global-error.tsx', 'error.tsx']) {
    const fuente = readFileSync(new URL(`../app/${archivo}`, import.meta.url), 'utf8')
    assert.doesNotMatch(fuente, /from ['"]next\/headers['"]/, `app/${archivo} importa next/headers`)
  }
})
