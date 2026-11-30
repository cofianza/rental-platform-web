/** Pruebas de lib/matriculaArrendador (node:test). Correr con: npx --yes tsx@4 --test lib/matriculaArrendador.test.ts */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  AUTORIZACION_CAMBIO_EN_OTRA_SESION,
  AUTORIZACION_NO_VERIFICADA,
  FALTA_EXPEDIDA_POR,
  MATRICULA_PENDIENTE,
  NOTA_SIN_MATRICULA,
  NOTA_SIN_MATRICULA_LECTURA,
  ayudaMatriculaExpedidaPor,
  documentoObligatorio,
  estadoAutorizacionSinMatricula,
  faltaDeMatriculaAutorizada,
  matriculaEnResumen,
  notaValorNoEsMatricula,
  sinNumeroMatricula,
  mensajeCambioSinMatricula,
} from './matriculaArrendador'

test('el resumen del contrato: con matrícula, la matrícula; sin ella y autorizada, «Pendiente»; si no, sin registrar', () => {
  assert.equal(matriculaEnResumen({ matricula: 'M-77', matriculaExpedidaPor: 'Alcaldía' }), 'N° M-77, expedida por Alcaldía')
  // Con la autorización y un valor que no es número («000»), la API marca matriculaPendiente: manda eso.
  assert.equal(matriculaEnResumen({ matricula: '000', matriculaExpedidaPor: null, matriculaPendiente: true }), 'Pendiente (así saldrá en el contrato)')
  assert.equal(matriculaEnResumen({ matricula: '000', matriculaExpedidaPor: 'Alcaldía' }), 'N° 000, expedida por Alcaldía')
  assert.equal(
    matriculaEnResumen({ matricula: null, matriculaExpedidaPor: null, matriculaPendiente: true }),
    'Pendiente (así saldrá en el contrato)',
  )
  assert.equal(matriculaEnResumen({ matricula: null, matriculaExpedidaPor: null }), null)
  assert.equal(MATRICULA_PENDIENTE, 'Pendiente')
})

test('el documento de la matrícula solo deja de ser obligatorio con la autorización', () => {
  assert.equal(documentoObligatorio('matricula_arrendador', true, true), false)
  assert.equal(documentoObligatorio('matricula_arrendador', true, false), true)
  assert.equal(documentoObligatorio('rut', true, true), true)
  assert.equal(documentoObligatorio('poder_notarial', false, true), false)
})

test('con la autorización, un número sin entidad se pide al guardar; sin número, nada', () => {
  assert.equal(faltaDeMatriculaAutorizada('M-1', null), FALTA_EXPEDIDA_POR)
  assert.equal(faltaDeMatriculaAutorizada('M-1', '  '), FALTA_EXPEDIDA_POR)
  assert.equal(faltaDeMatriculaAutorizada('M-1', 'Alcaldía'), null)
  assert.equal(faltaDeMatriculaAutorizada(null, null), null)
  assert.equal(faltaDeMatriculaAutorizada('  ', null), null)
  // Un valor que no es número («000», «N/A») tampoco pide la entidad.
  assert.equal(faltaDeMatriculaAutorizada('000', null), null)
  assert.equal(faltaDeMatriculaAutorizada('N/A', null), null)
})

test('A1: la misma regla que la API para lo que no es número de matrícula, y su nota', () => {
  for (const v of ['000', '0', '-', '.', 'N/A', 'n.a.', 'NA', 'No aplica', 'NO TIENE', 'Pendiente', 'pendiénte', 'SIN', 'xxx', '', '  ', null]) {
    assert.equal(sinNumeroMatricula(v), true, String(v))
  }
  for (const v of ['M-77', '10', '00012', 'MA-2019-0456', 'N/A2']) assert.equal(sinNumeroMatricula(v), false, v)
  assert.equal(
    notaValorNoEsMatricula('000'),
    'El valor «000» no es un número de matrícula: en el contrato saldrá «Pendiente». Si tiene matrícula, escriba el número real y la entidad que la expidió.',
  )
  assert.equal(notaValorNoEsMatricula(''), null)
  assert.equal(notaValorNoEsMatricula('M-77'), null)
})

test('textos en usted y sin prometer lo que la API no hace', () => {
  // «Pendiente» solo si deja el número en blanco (con el número escrito se imprime normal).
  assert.match(NOTA_SIN_MATRICULA, /Si deja el número en blanco, en el contrato saldrá «Pendiente»/)
  assert.match(NOTA_SIN_MATRICULA, /Si lo escribe, escriba también la entidad que la expidió/)
  // Se le anticipa el Anexo (solo con su propio contrato): la declaración no menciona la matrícula (Gerencia, 2-B).
  assert.match(NOTA_SIN_MATRICULA, /la declaración del arrendador en el Anexo no mencionará la matrícula/)
  assert.match(NOTA_SIN_MATRICULA_LECTURA, /si la inmobiliaria usa su propio contrato con el Anexo de condiciones, la declaración del arrendador en el Anexo no mencionará la matrícula/)
  // Nunca que la inmobiliaria declara la matrícula pendiente ni que Cofianza lo acepta (texto descartado por Gerencia).
  for (const t of [NOTA_SIN_MATRICULA, NOTA_SIN_MATRICULA_LECTURA, mensajeCambioSinMatricula('X', false)]) {
    assert.doesNotMatch(t, /conoce y acepta|declarará que su matrícula/)
  }
  // En modo lectura, sin instrucciones de edición.
  assert.doesNotMatch(NOTA_SIN_MATRICULA_LECTURA, /escriba|deja/)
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
  // Si no se pudo leer, nunca «No autorizada».
  assert.equal(
    estadoAutorizacionSinMatricula({ contratos_sin_matricula: false, contratos_sin_matricula_no_leida: true }, f),
    'No se pudo leer la autorización. Recargue para intentarlo de nuevo.',
  )
})

test('los diálogos dicen las consecuencias y que la inmobiliaria no recibe aviso', () => {
  const quitar = mensajeCambioSinMatricula('Organización Ejemplo', true)
  assert.match(quitar, /^Si Organización Ejemplo no tiene registrada su matrícula de arrendador, no podrá generar ni enviar a firma contratos \(tampoco los que ya tienen vista previa\) ni registrar inmuebles nuevos hasta registrar su número \(y, para los contratos, la entidad que la expidió\)\./)
  assert.match(quitar, /Los contratos ya enviados a firma desde el asistente, los que ya están en la plataforma de firma y los firmados no cambian\./)
  // Lo que de verdad pasa con la plantilla anterior: corregir la matrícula no los libera.
  assert.match(quitar, /no saldrán a firma: habrá que cancelarlos y generarlos de nuevo\./)
  assert.match(quitar, /La inmobiliaria no recibe aviso automático\.$/)
  const autorizar = mensajeCambioSinMatricula('Organización Ejemplo', false)
  assert.match(autorizar, /Si la inmobiliaria no escribe su número/)
  assert.match(autorizar, /si usa su propio contrato con el Anexo de condiciones, la declaración del arrendador en el Anexo no mencionará la matrícula/)
  assert.match(autorizar, /La inmobiliaria no recibe aviso automático\.$/)
  assert.equal(AUTORIZACION_CAMBIO_EN_OTRA_SESION, 'La autorización cambió en otra sesión. Ya se muestra cómo quedó.')
  assert.equal(
    AUTORIZACION_NO_VERIFICADA,
    'No pudimos verificar la autorización de Cofianza para contratar sin matrícula. Recargue para intentarlo de nuevo.',
  )
})
