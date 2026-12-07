/**
 * Pruebas de la condición de coarrendatario y de partirObservaciones en components/expedientes/textoVisible
 * (la web no tiene vitest; se usa node:test). Correr con:
 * node --import <hook que resuelve imports relativos sin extensión a .ts> --test lib/textoVisible.test.ts
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  MENSAJE_COARRENDATARIO_OBLIGATORIO,
  MENSAJE_ESTA_CERCA,
  MENSAJE_ESTA_CERCA_DECIDE_ANALISTA,
  mensajeCondicionCoarrendatario,
  motivoCoarrendatario,
  partirObservaciones,
  plazoParaAceptar,
  seCierraSiVence,
  siNoAceptaATiempo,
  textoPlazoInvitadoVencido,
  sinCierreEvaluacionNueva,
  textoCondicionCoarrendatario,
  textoVisible,
} from '../components/expedientes/textoVisible'

const base = { vence_en: '2026-11-03T15:00:00.000Z', vencida: false, ingreso_adicional_requerido: null, reglas_ingreso: [] as string[] }

test('seCierraSiVence: obligatoria o reglas de ingreso; solo por puntaje, revisión', () => {
  assert.equal(seCierraSiVence(base), false)
  assert.equal(seCierraSiVence({ ...base, reglas_ingreso: ['dti_mayor_65'] }), true)
  assert.equal(seCierraSiVence({ ...base, obligatoria: true }), true)
})

test('obligatoria: no dice «aprobado con condición»; el prospecto y el gestor con su texto', () => {
  const c = { ...base, obligatoria: true }
  assert.equal(textoCondicionCoarrendatario(c, { prospecto: true }), 'Para continuar, su estudio necesita un coarrendatario antes del 03/11/2026.')
  const gestor = textoCondicionCoarrendatario(c)
  assert.match(gestor, /^Sin un coarrendatario que califique antes del 03\/11\/2026, el estudio se cierra como no aprobado\./)
  assert.doesNotMatch(gestor, /aprobado con condición/)
  // Sin obligatoria, igual que antes.
  assert.equal(textoCondicionCoarrendatario(base), 'Está cerca: aprobado con condición de presentar un coarrendatario antes del 03/11/2026.')
})

test('vencida: con obligatoria se cierra; solo por puntaje, revisión', () => {
  assert.match(textoCondicionCoarrendatario({ ...base, vencida: true, obligatoria: true }), /se cerrará como no aprobado/)
  assert.match(textoCondicionCoarrendatario({ ...base, vencida: true }), /revisión de un analista/)
})

test('mensajeCondicionCoarrendatario: el literal del §6.9 solo sin obligatoria ni R2 (Adenda 4 R3)', () => {
  assert.equal(mensajeCondicionCoarrendatario({}), MENSAJE_ESTA_CERCA)
  assert.equal(mensajeCondicionCoarrendatario({ obligatoria: true }), MENSAJE_COARRENDATARIO_OBLIGATORIO)
  assert.equal(mensajeCondicionCoarrendatario({ obligatoria: true, decide_analista: true }), MENSAJE_COARRENDATARIO_OBLIGATORIO)
  const r2 = mensajeCondicionCoarrendatario({ decide_analista: true })
  assert.equal(r2, MENSAJE_ESTA_CERCA_DECIDE_ANALISTA)
  assert.doesNotMatch(r2, /segundos/)
  assert.match(r2, /un analista de Cofianza decide su estudio/)
})

test('al coarrendatario su motivo dice «No califica», no «Rechazo automático»', () => {
  assert.equal(motivoCoarrendatario('Rechazo automático: no cumple una condición.'), 'No califica: no cumple una condición.')
  assert.equal(motivoCoarrendatario('Otro motivo.'), 'Otro motivo.')
  assert.equal(motivoCoarrendatario('Mínimo 450; se rechaza sin calcular.'), 'Mínimo 450; se decide sin calcular.')
})

// ── Motivos de la revisión, separados del resumen de la central ──
const OBS_DATACREDITO =
  'Resultado de DataCrédito: puntaje 773; 3 créditos vigentes; saldo total $ 18.450.000; ingreso estimado por la central $ 4.300.000. ' +
  'El caso pasa a revisión de un analista de Cofianza. No fue posible confirmar la vigencia del documento con la Registraduría. ' +
  'Algunas fuentes de antecedentes no respondieron. No se pudo completar la validación de identidad: se verifica por otro medio.'

test('partirObservaciones: los motivos sin el resumen ni el aviso; los datos aparte', () => {
  const r = partirObservaciones(textoVisible(OBS_DATACREDITO))
  assert.deepEqual(r.motivos, [
    'No fue posible confirmar la vigencia del documento con la Registraduría.',
    'Algunas fuentes de antecedentes no respondieron.',
    'No se pudo completar la validación de identidad: se verifica por otro medio.',
  ])
  assert.equal(r.datos, 'DataCrédito, puntaje 773; 3 créditos vigentes; saldo total $18.450.000; ingreso estimado por la central $4.300.000.')
})

test('partirObservaciones: a la inmobiliaria le llega sin el puntaje y la lista es la misma', () => {
  const r = partirObservaciones(textoVisible(OBS_DATACREDITO, { externo: true }))
  assert.equal(r.datos, '')
  assert.equal(r.motivos.length, 3)
})

test('partirObservaciones: sin el aviso solo es resumen el formato de la central', () => {
  const sinAviso = 'TransUnion no entregó puntaje: la persona no tiene historial. El ingreso declarado difiere del estimado.'
  assert.deepEqual(partirObservaciones(sinAviso), {
    datos: 'TransUnion no entregó puntaje: la persona no tiene historial.',
    motivos: ['El ingreso declarado difiere del estimado.'],
    conAviso: false,
  })
  const legado = 'Score CreditVision: 741. Obligaciones totales: 4. Saldo total: $25.756.'
  assert.deepEqual(partirObservaciones(legado), { datos: legado, motivos: [], conAviso: false })
  assert.deepEqual(partirObservaciones('Solo un motivo escrito por el analista.'), { datos: '', motivos: ['Solo un motivo escrito por el analista.'], conAviso: false })
  assert.deepEqual(partirObservaciones(null), { datos: '', motivos: [], conAviso: false })
})

test('partirObservaciones: en registro manual, «Score…»/«Saldo…» del analista siguen siendo motivos', () => {
  const manual = 'Saldo total alto frente al ingreso. Score bajo en la otra central.'
  assert.deepEqual(partirObservaciones(manual).motivos, ['Saldo total alto frente al ingreso.', 'Score bajo en la otra central.'])
  assert.equal(partirObservaciones(manual).datos, '')
})

test('partirObservaciones: sin motivos (formato viejo para la agencia) avisa que hubo aviso', () => {
  const r = partirObservaciones('Score CreditVision: 741. Obligaciones totales: 4. Saldo total: $25.756. El caso pasa a revisión de un analista de Cofianza.')
  assert.deepEqual(r, { datos: 'Score CreditVision: 741. Obligaciones totales: 4. Saldo total: $25.756.', motivos: [], conAviso: true })
})

test('partirObservaciones: sin aviso, no parte dentro de las alertas de DataCrédito', () => {
  const r = partirObservaciones(
    'Resultado de DataCrédito: puntaje 640; 2 créditos vigentes; alertas: Documento reportado como extraviado. Verificar con el titular; Consulta reciente.',
  )
  assert.deepEqual(r.motivos, [])
  assert.equal(r.datos, 'DataCrédito, puntaje 640; 2 créditos vigentes; alertas: Documento reportado como extraviado. Verificar con el titular; Consulta reciente.')
  const conCondicion = partirObservaciones('Resultado de DataCrédito: puntaje 640; alertas: Uno. Dos. Condición pendiente: coarrendatario. ')
  assert.equal(conCondicion.datos, 'DataCrédito, puntaje 640; alertas: Uno. Dos.')
  assert.deepEqual(conCondicion.motivos, [])
})

test('partirObservaciones: el aviso de listas por confirmar no es una viñeta', () => {
  const r = partirObservaciones(
    'Resultado de TransUnion: puntaje 702. El caso pasa a revisión de un analista de Cofianza. El caso pasa a revisión de Cofianza antes de decidir. No se pudo completar la validación de identidad.',
  )
  assert.deepEqual(r.motivos, ['No se pudo completar la validación de identidad.'])
  const solo = partirObservaciones('Resultado de TransUnion: puntaje 702. El caso pasa a revisión de Cofianza antes de decidir.')
  assert.deepEqual(solo, { datos: 'TransUnion, puntaje 702.', motivos: [], conAviso: true })
})

test('partirObservaciones: la condición vencida no es motivo', () => {
  const r = partirObservaciones('Resultado de TransUnion: puntaje 702. El caso pasa a revisión de un analista de Cofianza. Condición pendiente: coarrendatario. El ingreso no alcanza.')
  assert.deepEqual(r.motivos, ['El ingreso no alcanza.'])
})

// Revisión de lógica de la Adenda 6 §7 (punto 4): bajo «La evaluación crediticia actual ya no sirve…» el cierre «qué
// hacer» de cada motivo sobra (la nota ya dice que es un estudio nuevo con su cobro), también con los textos nuevos.
test('sinCierreEvaluacionNueva: quita el cierre de los motivos de una evaluación que ya no sirve', () => {
  const base = 'La evaluación se completó el 25/11/2026 y ya tiene más de 30 días calendario.'
  assert.equal(sinCierreEvaluacionNueva(`${base} Para continuar, cree un estudio nuevo (con su propio cobro).`), base)
  assert.equal(sinCierreEvaluacionNueva(`${base} Se requiere una evaluación nueva: cree un estudio nuevo (con su propio cobro).`), base)
  // Los de antes siguen.
  assert.equal(sinCierreEvaluacionNueva(`${base} Se requiere nueva evaluación.`), base)
  assert.equal(sinCierreEvaluacionNueva(`${base} Se requiere una nueva evaluación.`), base)
  assert.equal(sinCierreEvaluacionNueva(`${base} Hay que renovar la evaluación.`), base)
  // Solo al final, y nada más.
  const crc = 'Al certificado de riesgo (CRC) le quedan menos de tres días de vigencia (vence el 18/09/2026 a las 11:00): no alcanza para el proceso de firma.'
  assert.equal(sinCierreEvaluacionNueva(`${crc} Para continuar, cree un estudio nuevo (con su propio cobro).`), crc)
  assert.equal(sinCierreEvaluacionNueva(base), base)
  assert.equal(sinCierreEvaluacionNueva('Para continuar, cree un estudio nuevo (con su propio cobro). Escríbanos.'), 'Para continuar, cree un estudio nuevo (con su propio cobro). Escríbanos.')
})

test('plazoParaAceptar: el plazo de la condición, sin pasar del vencimiento del enlace', () => {
  const plazo = '2026-12-20T15:00:00.000Z'
  assert.equal(plazoParaAceptar(plazo, '2026-12-14T15:00:00.000Z'), '2026-12-14T15:00:00.000Z')
  assert.equal(plazoParaAceptar(plazo, '2026-12-28T15:00:00.000Z'), plazo)
  assert.equal(plazoParaAceptar(plazo, null), plazo)
  assert.equal(plazoParaAceptar(plazo), plazo)
})

test('siNoAceptaATiempo: un solo texto por desenlace; sin saberlo, sin promesa', () => {
  assert.equal(siNoAceptaATiempo('rechazo'), '; si no, su estudio no podrá aprobarse.')
  assert.equal(siNoAceptaATiempo('revision'), '; si no, un analista de Cofianza revisará su estudio sin esa persona.')
  assert.equal(siNoAceptaATiempo(null), '.')
  assert.equal(siNoAceptaATiempo(undefined), '.')
})

test('textoPlazoInvitadoVencido: nombra a la persona y no habla de un plazo que ya pasó', () => {
  const t = textoPlazoInvitadoVencido('Luis')
  assert.match(t, /^Enviamos la invitación a Luis, pero el plazo/)
  assert.doesNotMatch(t, /dentro del plazo/)
})
