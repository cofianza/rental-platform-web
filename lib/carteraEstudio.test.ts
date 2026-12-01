/** Pruebas de lib/carteraEstudio (node:test). Correr con: npx --yes tsx@4 --test lib/carteraEstudio.test.ts */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { inmuebleDeLaCartera } from './carteraEstudio'

const INMUEBLE = { id: 'inm-1' }

test('Cofianza con inmueble: la búsqueda y el registro van a la cartera de ese inmueble', () => {
  assert.equal(inmuebleDeLaCartera({ inmueble: INMUEBLE }, 'administrador'), 'inm-1')
  assert.equal(inmuebleDeLaCartera({ inmueble: INMUEBLE }, 'operador_analista'), 'inm-1')
})

test('estudio sin propiedad de Cofianza: nada cambia (aunque quede un inmueble elegido antes)', () => {
  assert.equal(inmuebleDeLaCartera({ sinInmueble: true, inmueble: INMUEBLE }, 'administrador'), undefined)
  assert.equal(inmuebleDeLaCartera({ inmueble: null }, 'administrador'), undefined)
})

test('la inmobiliaria y el propietario: sus llamadas no cambian', () => {
  assert.equal(inmuebleDeLaCartera({ inmueble: INMUEBLE }, 'inmobiliaria'), undefined)
  assert.equal(inmuebleDeLaCartera({ inmueble: INMUEBLE }, 'propietario'), undefined)
  assert.equal(inmuebleDeLaCartera({ inmueble: INMUEBLE }, undefined), undefined)
})
