/** Pruebas de lib/matriculaArrendador (node:test). Correr con: npx --yes tsx@4 --test lib/matriculaArrendador.test.ts */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  MATRICULA_PENDIENTE,
  NOTA_SIN_MATRICULA,
  ayudaMatriculaExpedidaPor,
  documentoObligatorio,
  estadoAutorizacionSinMatricula,
  matriculaEnResumen,
} from './matriculaArrendador'

test('el resumen del contrato: con matrícula, la matrícula; sin ella y autorizada, «Pendiente»; si no, sin registrar', () => {
  assert.equal(matriculaEnResumen({ matricula: 'M-77', matriculaExpedidaPor: 'Alcaldía' }), 'N° M-77, expedida por Alcaldía')
  assert.equal(matriculaEnResumen({ matricula: 'M-77', matriculaExpedidaPor: null, matriculaPendiente: true }), 'N° M-77')
  assert.equal(matriculaEnResumen({ matricula: null, matriculaExpedidaPor: null, matriculaPendiente: true }), MATRICULA_PENDIENTE)
  assert.equal(matriculaEnResumen({ matricula: null, matriculaExpedidaPor: null }), null)
  assert.equal(MATRICULA_PENDIENTE, 'Pendiente')
})

test('el documento de la matrícula solo deja de ser obligatorio con la autorización', () => {
  assert.equal(documentoObligatorio('matricula_arrendador', true, true), false)
  assert.equal(documentoObligatorio('matricula_arrendador', true, false), true)
  assert.equal(documentoObligatorio('rut', true, true), true)
  assert.equal(documentoObligatorio('poder_notarial', false, true), false)
})

test('textos en usted y sin prometer lo que la API no hace', () => {
  assert.match(NOTA_SIN_MATRICULA, /su inmobiliaria/)
  // «Pendiente» solo si deja el número en blanco (con el número escrito se imprime normal).
  assert.match(NOTA_SIN_MATRICULA, /Si deja el número en blanco, en el contrato saldrá «Pendiente»/)
  assert.match(NOTA_SIN_MATRICULA, /si lo escribe, escriba también la entidad que la expidió/)
  assert.match(ayudaMatriculaExpedidaPor(true), /Si escribe el número/)
  assert.match(ayudaMatriculaExpedidaPor(false), /sin ella no se puede generar/)
})

test('el estado de la autorización en la gestión de inmobiliarias', () => {
  const f = (iso: string) => iso.slice(0, 10)
  assert.equal(estadoAutorizacionSinMatricula({}, f), 'No autorizada: los contratos de la inmobiliaria exigen la matrícula de arrendador.')
  assert.equal(
    estadoAutorizacionSinMatricula(
      { contratos_sin_matricula: true, contratos_sin_matricula_en: '2026-11-30T15:00:00Z', contratos_sin_matricula_por: 'Laura Admin' },
      f,
    ),
    'Autorizada el 2026-11-30 por Laura Admin: la inmobiliaria puede generar contratos sin matrícula de arrendador; si no la registra, el contrato dice «Pendiente».',
  )
  assert.equal(
    estadoAutorizacionSinMatricula({ contratos_sin_matricula: true }, f),
    'Autorizada: la inmobiliaria puede generar contratos sin matrícula de arrendador; si no la registra, el contrato dice «Pendiente».',
  )
})
