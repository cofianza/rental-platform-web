/**
 * Pruebas de rutaInterna e idDeUrl (node:test). Correr con: npx tsx --test lib/utils.test.ts
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { idDeUrl, rutaInterna } from './utils'

test('rutaInterna deja pasar las rutas internas de siempre', () => {
  assert.equal(rutaInterna('/expedientes/123?tab=pagos#resumen'), '/expedientes/123?tab=pagos#resumen')
  assert.equal(rutaInterna('/configuracion/cuenta'), '/configuracion/cuenta')
  assert.equal(rutaInterna('/inmuebles?search=Jos%C3%A9'), '/inmuebles?search=Jos%C3%A9')
})

test('rutaInterna rechaza lo que lleva a otro dominio', () => {
  for (const r of ['//evil.example', '/\\evil.example', '/\t/evil.example', 'https://evil.example', 'evil.example', '', null, undefined]) {
    assert.equal(rutaInterna(r as string), null, String(r))
  }
})

test('rutaInterna rechaza lo que se resuelve a «//otro-sitio» (auditoría 4-dic)', () => {
  for (const r of ['/..//evil.example', '/./\\evil.example', '/x/..//evil.example', '/a/b/../..//evil.example?x=1']) {
    assert.equal(rutaInterna(r), null, r)
  }
})

test('rutaInterna devuelve la ruta resuelta, no la escrita', () => {
  assert.equal(rutaInterna('/a/../expedientes'), '/expedientes')
  assert.equal(rutaInterna('/./dashboard'), '/dashboard')
})

test('idDeUrl acepta solo un uuid', () => {
  const id = '123e4567-e89b-42d3-a456-426614174000'
  assert.equal(idDeUrl(id), id)
  assert.equal(idDeUrl(id.toUpperCase()), id.toUpperCase())
  for (const v of ['../..//evil.example', `${id}/../..//evil.example`, `${id}?x=1`, '123', '', null, undefined]) {
    assert.equal(idDeUrl(v as string), null, String(v))
  }
})
