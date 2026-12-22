/**
 * Pruebas de lib/correoParecido (node:test). Correr con: npx tsx --test lib/correoParecido.test.ts
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { correoEnmascarado, correoSugerido } from './correoParecido'

test('un dominio a una letra de uno conocido, o con la terminación mal escrita, sugiere el conocido', () => {
  for (const [mal, bien] of [
    ['gamil.com', 'gmail.com'],
    ['gmial.com', 'gmail.com'],
    ['gmai.com', 'gmail.com'],
    ['gmaill.com', 'gmail.com'],
    ['gnail.com', 'gmail.com'],
    ['gmail.co', 'gmail.com'],
    ['gmail.con', 'gmail.com'],
    ['gmail.com.co', 'gmail.com'],
    ['gmail.com.', 'gmail.com'],
    ['gmail', 'gmail.com'],
    ['GAMIL.COM', 'gmail.com'],
    ['gamil.con', 'gmail.com'],
    ['hotmal.com', 'hotmail.com'],
    ['hotmial.es', 'hotmail.es'],
    ['outlok.com', 'outlook.com'],
    ['yaho.com.co', 'yahoo.com.co'],
    ['yahoo.co', 'yahoo.com'],
    ['icoud.com', 'icloud.com'],
  ]) {
    assert.equal(correoSugerido(`Ana.Ruiz@${mal}`), `Ana.Ruiz@${bien}`, mal)
  }
})

test('los conocidos, los de empresas y los de otros proveedores no se tocan', () => {
  for (const d of [
    'gmail.com', 'hotmail.com', 'hotmail.es', 'outlook.com', 'outlook.es', 'yahoo.com', 'yahoo.es', 'yahoo.com.co', 'icloud.com',
    'mail.com', 'email.com', 'ymail.com', 'cloud.com', 'live.com', 'hotmart.com', 'yahoo.com.mx', 'outlook.fr', 'gmail.empresa.co',
    'mail.empresa.com', 'inmobiliaria-ejemplo.co', 'empresa.com.co', 'itcloud.com.co', 'icloud.com.co', 'gmai.com.co',
  ]) {
    assert.equal(correoSugerido(`ana@${d}`), null, d)
  }
})

test('lo vacío o a medio escribir no sugiere nada', () => {
  for (const c of ['', null, undefined, 'ana', 'ana@', '@gamil.com', 'ana@@gamil.com', 'ana ruiz@gamil.com']) {
    assert.equal(correoSugerido(c), null, String(c))
  }
})

test('la máscara es la de la API: dos letras y el dominio', () => {
  assert.equal(correoEnmascarado('ana.ruiz@correo.co'), 'an***@correo.co')
  assert.equal(correoEnmascarado('a@correo.co'), 'a***@correo.co')
})
