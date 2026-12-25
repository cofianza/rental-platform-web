/** Pruebas de lib/matriculaArrendador (node:test). Correr con: npx --yes tsx@4 --test lib/matriculaArrendador.test.ts */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  SIN_MATRICULA_ORG_CERRADA,
  puedeCambiarSinMatricula,
  AUTORIZACION_CAMBIO_EN_OTRA_SESION,
  AUTORIZACION_NO_VERIFICADA,
  FALTA_EXPEDIDA_POR,
  MATRICULA_PENDIENTE,
  RESUMEN_SIN_MATRICULA_AUTORIZADA,
  avisoCambioSinMatricula,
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
  assert.equal(matriculaEnResumen({ matricula: 'M-77', matriculaExpedidaPor: 'Alcaldía' }), 'N.º M-77, expedida por Alcaldía')
  // Con la autorización y un valor que no es número («000»), la API marca matriculaPendiente: manda eso.
  assert.equal(matriculaEnResumen({ matricula: '000', matriculaExpedidaPor: null, matriculaPendiente: true }), 'Pendiente (así saldrá en el contrato)')
  assert.equal(matriculaEnResumen({ matricula: '000', matriculaExpedidaPor: 'Alcaldía' }), 'N.º 000, expedida por Alcaldía')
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
  // Revisión del 30-nov: otras formas de escribir «no tengo» (la misma lista que la API).
  for (const v of ['S/N', 's/n', 'SN', 'Sin número', 'SIN NUMERO', 'Ninguno', 'ninguna', 'No', 'No tiene', 'No tiene matrícula', 'No tiene (matrícula)', 'No registra', 'En trámite', 'N/D', 'ND', 'Por definir', ' s / n ']) {
    assert.equal(sinNumeroMatricula(v), true, v)
  }
  // Sin falsos positivos: el marcador tiene que ser todo el valor.
  for (const v of ['0001', 'MA-000', '000 A', '000X', 'SN-123', 'No. 45', 'ND 12', 'S/N 7', 'NO 123', 'Sin número 4']) {
    assert.equal(sinNumeroMatricula(v), false, v)
  }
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
  for (const t of [NOTA_SIN_MATRICULA, NOTA_SIN_MATRICULA_LECTURA, mensajeCambioSinMatricula('X', false).join(' ')]) {
    assert.doesNotMatch(t, /conoce y acepta|declarará que su matrícula/)
  }
  // En modo lectura, sin instrucciones de edición.
  assert.doesNotMatch(NOTA_SIN_MATRICULA_LECTURA, /escriba|deja/)
  assert.match(ayudaMatriculaExpedidaPor(true), /Si escribe el número/)
  assert.match(ayudaMatriculaExpedidaPor(false), /sin ella no se puede generar/)
})

test('el estado de la autorización en la gestión de inmobiliarias', () => {
  const f = (iso: string) => iso.slice(0, 10)
  // Sin la autorización solo frena el campo vacío: no se dice que los contratos «exigen» la matrícula (un «000» pasa).
  const noAutorizada = estadoAutorizacionSinMatricula({}, f)
  assert.equal(
    noAutorizada,
    'No autorizada: con la matrícula de arrendador vacía no puede generar contratos; un valor como «000» o «N/A» se imprime como número.',
  )
  assert.doesNotMatch(noAutorizada, /exig/)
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
    'No se pudo leer la autorización. Recargue la página para intentarlo de nuevo.',
  )
  // La fila plegada: lo autorizado son los contratos (antes «Sin matrícula de arrendador: autorizada», ambiguo).
  assert.equal(RESUMEN_SIN_MATRICULA_AUTORIZADA, 'Contratos sin matrícula de arrendador: autorizados')
})

test('los diálogos dicen las consecuencias y que la inmobiliaria no recibe aviso', () => {
  const parrafosQuitar = mensajeCambioSinMatricula('Organización Ejemplo', true)
  const quitar = parrafosQuitar.join(' ')
  // El freno real: solo con el campo vacío.
  assert.match(quitar, /^Sin la autorización, Organización Ejemplo no podrá generar ni enviar a firma contratos, ni registrar inmuebles nuevos, mientras su matrícula de arrendador esté vacía/)
  // Revisión del 30-nov: un «000» o «N/A» guardado NO frena y vuelve a imprimirse; hay que pedir que lo corrijan.
  assert.match(quitar, /un valor que no es un número \(por ejemplo «000» o «N\/A»\) cuenta como número: no frena los contratos y volverá a imprimirse como número de matrícula\./)
  // Quien lo corrige es el titular, y solo con el número real (el formulario no deja guardarla vacía sin la autorización).
  assert.match(quitar, /pídale a su titular que escriba el número real en «Datos de mi inmobiliaria»; si no tiene matrícula, ese valor seguirá saliendo en sus contratos\./)
  assert.match(quitar, /Los contratos ya enviados a firma y los firmados no cambian\./)
  assert.match(quitar, /La inmobiliaria no recibe aviso automático\.$/)
  // Corto y sin jerga interna.
  assert.equal(parrafosQuitar.length, 3)
  assert.ok(quitar.length < 720, String(quitar.length))
  assert.doesNotMatch(quitar, /plantilla anterior|el asistente|plataforma de firma/)
  const autorizar = mensajeCambioSinMatricula('Organización Ejemplo', false).join(' ')
  assert.match(autorizar, /Si la inmobiliaria no escribe su número/)
  assert.match(autorizar, /si usa su propio contrato con el Anexo de condiciones, la declaración del arrendador en el Anexo no mencionará la matrícula/)
  assert.match(autorizar, /La inmobiliaria no recibe aviso automático\.$/)
  assert.equal(AUTORIZACION_CAMBIO_EN_OTRA_SESION, 'La autorización cambió en otra sesión. Ya se muestra cómo quedó.')
  assert.equal(
    AUTORIZACION_NO_VERIFICADA,
    'No pudimos verificar la autorización de Cofianza para contratar sin matrícula. Recargue la página para intentarlo de nuevo.',
  )
  // El aviso al guardar: al quitarla no dice que los contratos «vuelven a exigir» la matrícula.
  assert.equal(
    avisoCambioSinMatricula('Organización Ejemplo', true),
    'Autorización guardada: los contratos de Organización Ejemplo ya no exigen la matrícula de arrendador.',
  )
  const quitada = avisoCambioSinMatricula('Organización Ejemplo', false)
  assert.equal(
    quitada,
    'Autorización quitada. Si Organización Ejemplo tiene guardado un valor como «000», se imprimirá en sus contratos como número de matrícula: pídale a su titular que escriba el número real.',
  )
  assert.doesNotMatch(quitada, /exig/)
})

test('inmobiliaria cerrada: la autorización se ve pero no se cambia (la API responde 409), y se dice por qué', () => {
  assert.equal(puedeCambiarSinMatricula({ estado: 'activa' }), true)
  assert.equal(puedeCambiarSinMatricula({ estado: 'cerrada' }), false)
  // Sin poder leerla tampoco (no se sabe cómo está).
  assert.equal(puedeCambiarSinMatricula({ estado: 'activa', contratos_sin_matricula_no_leida: true }), false)
  assert.equal(SIN_MATRICULA_ORG_CERRADA, 'Esta inmobiliaria está cerrada: la autorización no se puede cambiar.')
})
