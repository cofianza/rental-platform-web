/**
 * Pruebas de lib/coarrendatarioPublico (node:test). Correr con: npx tsx --test lib/coarrendatarioPublico.test.ts
 *
 * WEB-04: el enlace de un segundo firmante que ya salió del estudio no muestra el formulario de autorizar.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  AVISO_RESPUESTA_NO_REGISTRADA,
  esInvitacionRetirada,
  faseInicialInvitacion,
  TEXTO_ACEPTACION_EN_CURSO,
  TEXTO_YA_NO_HACE_PARTE,
  TITULO_ACEPTACION_EN_CURSO,
} from './coarrendatarioPublico'

test('la API responde 410 COARRENDATARIO_RETIRADO: es la invitación de alguien que ya salió', () => {
  assert.equal(esInvitacionRetirada({ statusCode: 410, code: 'COARRENDATARIO_RETIRADO' }), true)
  assert.equal(esInvitacionRetirada({ statusCode: 404, code: 'COARRENDATARIO_NOT_FOUND' }), false)
  assert.equal(esInvitacionRetirada({ statusCode: 410, code: 'OTRO' }), false)
  assert.equal(esInvitacionRetirada(new Error('x')), false)
  assert.equal(esInvitacionRetirada(null), false)
})

test('la fase con que abre el enlace según el estado de la invitación', () => {
  assert.equal(faseInicialInvitacion('pendiente_aceptacion'), 'lista')
  assert.equal(faseInicialInvitacion('aceptado'), 'aceptado')
  assert.equal(faseInicialInvitacion('estudio_completado'), 'aceptado')
  assert.equal(faseInicialInvitacion('rechazado_invitacion'), 'rechazado')
  // Nunca el formulario para quien ya salió (aunque una API la mande con ese estado).
  assert.equal(faseInicialInvitacion('retirado'), 'retirado')
})

test('una aceptación en curso: ni el formulario ni «Ya aceptó»', () => {
  // La API la manda como pendiente (para una web anterior) con la marca.
  assert.equal(faseInicialInvitacion('pendiente_aceptacion', true), 'en_curso')
  assert.equal(faseInicialInvitacion('pendiente_aceptacion', false), 'lista')
  // Quien ya salió ve su pantalla aunque llegue la marca.
  assert.equal(faseInicialInvitacion('retirado', true), 'retirado')
})

test('el texto de la aceptación en curso: en usted y sin prometer que quedó registrada', () => {
  assert.match(TEXTO_ACEPTACION_EN_CURSO, /Vuelva a abrir este enlace/)
  // Al reabrirse, una invitación que venció (o un estudio que siguió sin ella) ya no se puede responder.
  assert.match(TEXTO_ACEPTACION_EN_CURSO, /si no, podrá responder de nuevo mientras la invitación siga vigente\.$/)
  assert.match(AVISO_RESPUESTA_NO_REGISTRADA, /^No registramos su respuesta/)
  assert.doesNotMatch(`${TITULO_ACEPTACION_EN_CURSO} ${TEXTO_ACEPTACION_EN_CURSO} ${AVISO_RESPUESTA_NO_REGISTRADA}`, /\btu\b|\bvuelve\b|listo|ya aceptó|buró|score/i)
})

test('el texto final: en usted, sin culpa ni motivo, y que no tiene que hacer nada', () => {
  assert.equal(TEXTO_YA_NO_HACE_PARTE, 'Ya no hace parte de este estudio. No tiene que hacer nada.')
  assert.doesNotMatch(TEXTO_YA_NO_HACE_PARTE, /lista|rechaz|motivo|culpa|retir/i)
})
