/**
 * Pruebas de lib/telefono (node:test). Correr con: npx tsx --test lib/telefono.test.ts
 * Mismos casos que el API: un fijo de Colombia no pasa como celular.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { celularVacio, noEsCelularColombiano, problemaCelular } from './telefono'

test('un celular de Colombia, escrito de varias formas, es celular', () => {
  for (const t of ['+57 300 111 2233', '+573001112233', '3001112233', '573001112233', '0057 300 111 2233', '(300) 111-2233']) {
    assert.equal(noEsCelularColombiano(t), false, t)
  }
})

test('un fijo de Colombia no es celular', () => {
  for (const t of ['+57 601 555 1234', '6015551234', '576015551234', '0057 604 555 1234']) {
    assert.equal(noEsCelularColombiano(t), true, t)
  }
})

test('los de otros países y lo vacío no se juzgan', () => {
  for (const t of ['+1 305 555 0101', '+34 612 345 678', '', null, undefined]) {
    assert.equal(noEsCelularColombiano(t), false, String(t))
  }
})

test('el celular de un registro: 10 dígitos en Colombia; en otros países, el largo de cada uno', () => {
  for (const t of [
    '+57 3001112233',
    '3001112233',
    '+52 5512345678',
    '+34 612345678',
    '+56 912345678',
    '+507 61234567',
    '+55 11912345678',
    '+1-809 8095550101',
  ]) {
    assert.equal(problemaCelular(t), null, t)
  }
  for (const t of ['+57 300111223', '+57 13055551234', '300111']) {
    assert.equal(problemaCelular(t), 'El celular debe tener 10 dígitos', t)
  }
  assert.equal(problemaCelular('+34 6123'), 'Escriba el celular completo')
  // Un número de otro país pegado con este elegido.
  for (const t of ['+593 1234567890123', '+52 13055551234']) {
    assert.equal(problemaCelular(t), 'Revise el celular: elija el país y escriba el número sin el indicativo', t)
  }
})

test('sin número, aunque PhoneInput deje el indicativo', () => {
  for (const t of ['', '+57 ', '+57', '+1-809 ', null, undefined]) {
    assert.equal(celularVacio(t), true, String(t))
    assert.equal(problemaCelular(t), 'Celular requerido', String(t))
  }
  assert.equal(celularVacio('+573001112233'), false)
})
