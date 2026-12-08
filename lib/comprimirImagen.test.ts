/** Pruebas de lib/comprimirImagen (node:test). Correr con: npx --yes tsx@4 --test lib/comprimirImagen.test.ts */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { medidasReducidas, convieneReducir, nombreJpg, comprimirImagen, LADO_MAXIMO, PESO_SIN_TOCAR } from './comprimirImagen'

test('una foto de celular 4032×3024 baja a 2560 por el lado largo, sin deformarse', () => {
  assert.deepEqual(medidasReducidas(4032, 3024), { ancho: 2560, alto: 1920 })
  assert.deepEqual(medidasReducidas(3024, 4032), { ancho: 1920, alto: 2560 })
})

test('una foto más chica que el máximo no se agranda', () => {
  assert.deepEqual(medidasReducidas(1200, 800), { ancho: 1200, alto: 800 })
  assert.deepEqual(medidasReducidas(LADO_MAXIMO, 10), { ancho: LADO_MAXIMO, alto: 10 })
})

test('solo se intenta con JPEG, PNG o WebP pesados o muy grandes', () => {
  assert.equal(convieneReducir('image/jpeg', PESO_SIN_TOCAR + 1, 1000, 800), true)
  assert.equal(convieneReducir('image/png', 100, 4000, 3000), true)
  assert.equal(convieneReducir('image/webp', 100, 1000, 800), false)
  assert.equal(convieneReducir('image/gif', 9_000_000, 4000, 3000), false)
})

test('el nombre pasa a .jpg', () => {
  assert.equal(nombreJpg('fachada.PNG'), 'fachada.jpg')
  assert.equal(nombreJpg('sala.final.webp'), 'sala.final.jpg')
  assert.equal(nombreJpg('sin-extension'), 'sin-extension.jpg')
  assert.equal(nombreJpg('.png'), 'foto.jpg')
})

test('fuera del navegador devuelve el mismo archivo', async () => {
  const f = new File([new Uint8Array(10)], 'a.jpg', { type: 'image/jpeg' })
  assert.equal(await comprimirImagen(f), f)
})
