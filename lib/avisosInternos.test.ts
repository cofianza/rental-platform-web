/** Pruebas de lib/avisosInternos (node:test). Correr con: npx --yes tsx@4 --test lib/avisosInternos.test.ts */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { celularE164, validarAvisos } from './avisosInternos'

test('celularE164: sin espacios ni guiones; solo el indicativo es «sin celular»', () => {
  assert.equal(celularE164('+57 3001234567'), '+573001234567')
  assert.equal(celularE164('+1-809 5550100'), '+18095550100')
  assert.equal(celularE164('+57 '), '')
  assert.equal(celularE164(''), '')
})

test('Colombia y otro país pasan; el nombre queda en una línea', () => {
  const r = validarAvisos([
    { nombre: ' Gerencia ', telefono: '+57 3001234567' },
    { nombre: 'Socio\n externo', telefono: '+52 5512345678' },
  ])
  assert.deepEqual(r.errores, {})
  assert.deepEqual(r.lista, [
    { nombre: 'Gerencia', telefono: '+573001234567' },
    { nombre: 'Socio externo', telefono: '+525512345678' },
  ])
})

test('una fila vacía del todo se descarta sin error', () => {
  assert.deepEqual(validarAvisos([{ nombre: ' ', telefono: '+57 ' }]), { lista: [], errores: {} })
})

test('marca cada fila: sin nombre, sin celular, fijo de Colombia, número corto y repetido', () => {
  const { lista, errores } = validarAvisos([
    { nombre: '', telefono: '+57 3001234567' },
    { nombre: 'Sin celular', telefono: '+57 ' },
    { nombre: 'Fijo', telefono: '+57 6011234567' },
    { nombre: 'Corto', telefono: '+52 123' },
    { nombre: 'Uno', telefono: '+57 3007654321' },
    { nombre: 'Otra vez', telefono: '+573007654321' },
  ])
  assert.deepEqual(lista, [{ nombre: 'Uno', telefono: '+573007654321' }])
  assert.deepEqual(Object.keys(errores).map(Number), [0, 1, 2, 3, 5])
  assert.match(errores[0].nombre ?? '', /nombre/)
  assert.equal(errores[1].telefono, 'Escriba el celular.')
  assert.match(errores[2].telefono ?? '', /10 dígitos/)
  assert.match(errores[3].telefono ?? '', /no válido/)
  assert.match(errores[5].telefono ?? '', /ya está/)
})
