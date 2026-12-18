/** Pruebas de lib/vocabularioA7 (node:test). Correr con: npx --yes tsx@4 --test lib/vocabularioA7.test.ts */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { conVocabulario, textoA7 } from './vocabularioA7'

test('§4.4: las etiquetas de la web', () => {
  assert.equal(textoA7('Titular del estudio'), 'Arrendatario')
  assert.equal(textoA7('No califica'), 'No aprobado')
  assert.equal(textoA7('No califica: ingresos insuficientes'), 'No aprobado: ingresos insuficientes')
  assert.equal(textoA7('Solicitante anterior'), 'Persona anterior')
  assert.equal(textoA7('Segundo firmante (coarrendatario)'), 'Segundo firmante')
  assert.equal(textoA7('Requiere coarrendatario'), 'Requiere segundo firmante')
})

test('§4.4: frases con artículo, mayúscula y plural', () => {
  assert.equal(textoA7('Invite a un coarrendatario'), 'Invite a un segundo firmante')
  assert.equal(textoA7('El solicitante puede apelar ante Cofianza.'), 'El arrendatario puede apelar ante Cofianza.')
  assert.equal(textoA7('el contrato se hará solo con el titular.'), 'el contrato se hará solo con el arrendatario.')
  assert.equal(textoA7('Evaluación crediticia del titular'), 'Evaluación crediticia del arrendatario')
  assert.equal(textoA7('los coarrendatarios y los solicitantes'), 'los segundos firmantes y los arrendatarios')
  assert.equal(textoA7('Si califica, sigue. Si no califica, no.'), 'Si el segundo firmante queda aprobado, sigue. Si no queda aprobado, no.')
  // §4.5: la persona declarada que no queda no se llama «arrendatario» (puede serlo la otra).
  assert.equal(
    textoA7('El solicitante no cumple las condiciones. Puede reemplazarlo por otra persona desde el estudio.'),
    'Una de las personas del estudio no cumple las condiciones. Puede reemplazarla por otra desde el estudio.',
  )
  assert.match(textoA7('La operación está bloqueada por listas restrictivas. Retire al solicitante desde el estudio para continuar.'), /Retire desde el estudio a la persona con la coincidencia para continuar/)
  for (const e of ['No pasó', 'No alcanza', 'No alcanza como segundo firmante']) assert.equal(textoA7(e), 'No aprobado')
  assert.equal(
    textoA7('Cofianza está terminando una verificación del solicitante: cuando termine, podrá continuar.'),
    'Cofianza está terminando la verificación de una persona del estudio: cuando termine, podrá continuar.',
  )
  // «Si califica» tras «el estudio se cierra» se leía como si hablara del estudio: se nombra el sujeto.
  assert.equal(
    textoA7('Sin un coarrendatario que califique antes del 1 de enero, el estudio se cierra como no aprobado. Si califica, lo decide un analista de Cofianza con los dos.'),
    'Sin un segundo firmante que quede aprobado antes del 1 de enero, el estudio se cierra como no aprobado. Si el segundo firmante queda aprobado, lo decide un analista de Cofianza con los dos.',
  )
})

test('§4.5: la verificación de listas no nombra un rol', () => {
  assert.equal(textoA7('Cofianza verifica al solicitante'), 'Cofianza verifica a una persona del estudio')
})

test('no toca al titular de la inmobiliaria ni al titular de los datos, ni lo ya dicho con los roles nuevos', () => {
  for (const t of [
    'Pídale al titular de la inmobiliaria que lo haga.',
    'La persona dijo que no es el titular de estos datos.',
    'Arrendatario',
    'Segundo firmante',
    'El segundo firmante invitado aún no responde.',
    'No aprobado',
  ]) {
    assert.equal(textoA7(t), t)
  }
})

test('sin «X como X» ni palabras viejas en las frases traducidas', () => {
  for (const t of ['Se aprobó con esta persona como titular.', 'El coarrendatario no califica: el estudio sigue con el titular.']) {
    const r = textoA7(t)
    assert.doesNotMatch(r, /solicitante|coarrendatario|titular|califica/i)
    assert.doesNotMatch(r, /\b(arrendatario|segundo firmante)\b.*\bcomo \1\b/i)
  }
})

test('conVocabulario: apagado, tal cual; deja pasar null y undefined', () => {
  assert.equal(conVocabulario(false, 'Titular del estudio'), 'Titular del estudio')
  assert.equal(conVocabulario(true, 'Titular del estudio'), 'Arrendatario')
  assert.equal(conVocabulario(true, null), null)
  assert.equal(conVocabulario(true, undefined), undefined)
})
