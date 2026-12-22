/** Pruebas de lib/confirmarPagoEstudio (node:test). Correr con: npx --yes tsx@4 --test lib/confirmarPagoEstudio.test.ts */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { confirmacionDePago as confirmacion } from './confirmarPagoEstudio'

type Estado = Parameters<typeof confirmacion>[0]
const confirmacionDePago = (e: Estado) => confirmacion(e, true)
const estado = (e: Partial<Omit<Estado, 'pago'>> & { correo?: string | null } = {}): Estado => ({
  estado: 'sin_definir',
  paga: null,
  monto: 95200,
  pago: e.correo === undefined ? null : ({ email_pagador: e.correo } as unknown as Estado['pago']),
  ...e,
})
const saldo = (disponible_cop: number | null) => ({ aplicado_cop: 0, disponible_cop, total_cop: 95200 })
const prospecto = { paga: 'arrendatario' as const, correo: 'ana@ejemplo.com' }

test('sin saldo y sin enlace que anular no se confirma nada', () => {
  assert.equal(confirmacionDePago(estado()), null)
  assert.equal(confirmacionDePago(estado({ estado: 'esperando_autorizacion', paga: 'arrendatario', saldo_a_favor: saldo(0) })), null)
  assert.equal(confirmacionDePago(estado({ estado: 'fallido', paga: 'gestor', correo: 'yo@ejemplo.com' })), null)
})

test('gastar el saldo a favor siempre se confirma, con la cifra', () => {
  for (const e of [
    estado({ saldo_a_favor: saldo(95200) }),
    estado({ estado: 'esperando_autorizacion', paga: 'arrendatario', saldo_a_favor: saldo(200000) }),
    estado({ estado: 'fallido', paga: 'gestor', correo: 'yo@ejemplo.com', saldo_a_favor: saldo(95200) }),
  ]) {
    assert.equal(confirmacionDePago(e)?.mensaje, 'Se descuentan $95.200 de su saldo a favor y el estudio queda pagado, sin pasar por Mercado Pago.')
  }
  const parcial = confirmacionDePago(estado({ saldo_a_favor: saldo(50000) }))
  assert.equal(parcial?.mensaje, 'Se aplican $50.000 de su saldo a favor y usted paga $45.200 en Mercado Pago.')
  assert.equal(parcial?.boton, 'Ir a Mercado Pago')
})

test('anular el enlace del prospecto siempre se confirma, con su correo', () => {
  for (const e of ['pendiente', 'fallido'] as const) {
    assert.equal(confirmacionDePago(estado({ estado: e, ...prospecto }))?.mensaje, 'Se anula el enlace de pago enviado a ana@ejemplo.com y usted paga $95.200 en Mercado Pago.')
  }
  assert.match(confirmacionDePago(estado({ estado: 'pendiente', paga: 'arrendatario', correo: null }))?.mensaje ?? '', /enviado al prospecto y usted paga/)
  assert.equal(
    confirmacionDePago(estado({ estado: 'pendiente', ...prospecto, saldo_a_favor: saldo(95200) }))?.mensaje,
    'Se anula el enlace de pago enviado a ana@ejemplo.com, se descuentan $95.200 de su saldo a favor y el estudio queda pagado, sin pasar por Mercado Pago.',
  )
})

test('sin poder leer su saldo, se dice que se usaría primero, por cualquiera de los botones', () => {
  const orden = 'Si tiene saldo a favor, se usa primero; el resto de los $95.200 se paga en Mercado Pago.'
  assert.equal(confirmacionDePago(estado({ saldo_a_favor: saldo(null) }))?.mensaje, orden)
  assert.equal(
    confirmacionDePago(estado({ estado: 'pendiente', ...prospecto, saldo_a_favor: saldo(null) }))?.mensaje,
    `Se anula el enlace de pago enviado a ana@ejemplo.com. ${orden}`,
  )
})

test('a Cofianza no se le habla de un saldo a favor que no puede tener', () => {
  const e = estado({ estado: 'pendiente', ...prospecto, saldo_a_favor: saldo(null) })
  assert.equal(confirmacion(e, false)?.mensaje, 'Se anula el enlace de pago enviado a ana@ejemplo.com y usted paga $95.200 en Mercado Pago.')
  assert.equal(confirmacion(estado({ saldo_a_favor: saldo(null) }), false), null)
})

test('un pago en proceso, hecho o suyo ya abierto no ofrece otro', () => {
  for (const e of ['procesando', 'completado', 'reembolsado'] as const) assert.equal(confirmacionDePago(estado({ estado: e, ...prospecto })), null)
  assert.equal(confirmacionDePago(estado({ estado: 'pendiente', paga: 'gestor', correo: 'yo@ejemplo.com', saldo_a_favor: saldo(95200) })), null)
})
