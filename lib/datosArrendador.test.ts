/** Pruebas de lib/datosArrendador (node:test). Correr con: npx --yes tsx@4 --test lib/datosArrendador.test.ts */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  RUTA_DATOS_INMOBILIARIA,
  RUTAS_VIEJAS_DATOS_INMOBILIARIA,
  faltantesParaContratos,
  faltantesSoloContratos,
  problemasParaGuardar,
  rutaDatosConRegreso,
  tituloDatosArrendador,
} from './datosArrendador'

test('punto 13: un solo lugar, «Datos de mi inmobiliaria» (el propietario lo ve con su nombre)', () => {
  assert.equal(tituloDatosArrendador('inmobiliaria'), 'Datos de mi inmobiliaria')
  assert.equal(tituloDatosArrendador('propietario'), 'Mis datos de propietario')
  assert.equal(tituloDatosArrendador(undefined), 'Datos de mi inmobiliaria')
  assert.equal(rutaDatosConRegreso('/inmuebles/nuevo'), '/configuracion/datos-inmobiliaria?returnTo=%2Finmuebles%2Fnuevo')
})

test('punto 13: las rutas viejas redirigen a la nueva (next.config.ts), sin conservar su página', () => {
  const config = readFileSync(new URL('../next.config.ts', import.meta.url), 'utf8')
  for (const vieja of RUTAS_VIEJAS_DATOS_INMOBILIARIA) {
    assert.match(config, new RegExp(`source: '${vieja}', destination: '${RUTA_DATOS_INMOBILIARIA}', permanent: false`))
    assert.throws(() => readFileSync(new URL(`../app/(dashboard)${vieja}/page.tsx`, import.meta.url)))
  }
  readFileSync(new URL(`../app/(dashboard)${RUTA_DATOS_INMOBILIARIA}/page.tsx`, import.meta.url))
})

const COMPLETO = {
  razon_social: 'Inmobiliaria Ejemplo S.A.S.',
  nit: '900123456-8',
  representante_legal: 'Ana Ejemplo',
  domicilio_direccion: 'Calle 10 # 20-30',
  domicilio_ciudad: 'Medellín',
  matricula_arrendador: '12345',
  whatsapp_recaudo: '+57 3001112233',
  email_recaudo: 'recaudo@ejemplo.com',
  cuenta_recaudo_banco: 'Banco Ejemplo',
  cuenta_recaudo_tipo: 'ahorros',
  cuenta_recaudo_numero: '1234567890',
  cuenta_recaudo_titular_nombre: 'Inmobiliaria Ejemplo S.A.S.',
  cuenta_recaudo_titular_nit: '900123456-8',
}
const INMO = { esInmobiliaria: true, matricula: 'obligatoria' } as const

test('se guarda lo que haya: que falte un dato no impide guardar', () => {
  assert.deepEqual(problemasParaGuardar({}, true), [])
  assert.deepEqual(problemasParaGuardar({ whatsapp_recaudo: '+57 ' }, true), [])
  assert.deepEqual(problemasParaGuardar(COMPLETO, true), [])
})

test('un dato mal escrito sí impide guardar', () => {
  assert.match(problemasParaGuardar({ whatsapp_recaudo: '+57 300' }, true)[0], /WhatsApp/)
  assert.match(problemasParaGuardar({ email_recaudo: 'recaudo@' }, true)[0], /correo válido/)
  assert.equal(problemasParaGuardar({ nit: '900123456-1' }, true).length, 1)
  assert.equal(problemasParaGuardar({ nit: '900123456-1' }, false).length, 0)
  assert.match(problemasParaGuardar({ representante_legal_tipo_documento: 'cc' }, true)[0], /tipo y número juntos/)
})

test('lo que falta para los contratos se dice aparte', () => {
  assert.deepEqual(faltantesParaContratos(COMPLETO, INMO), [])
  assert.deepEqual(faltantesParaContratos({ ...COMPLETO, cuenta_recaudo_banco: ' ', whatsapp_recaudo: '+57 ' }, INMO), [
    'Banco de la cuenta de recaudo',
    'WhatsApp del arrendador: es donde recibe el enlace para firmar el contrato',
  ])
  // El propietario no tiene razón social, NIT ni matrícula.
  assert.equal(faltantesParaContratos({}, { esInmobiliaria: false, matricula: 'obligatoria' }).some((x) => /NIT$|Razón|Matrícula/.test(x)), false)
})

test('la matrícula se pide solo si es obligatoria; autorizada, un número pide su entidad', () => {
  const sin = { ...COMPLETO, matricula_arrendador: null }
  assert.deepEqual(faltantesParaContratos(sin, INMO), ['Matrícula de arrendador'])
  assert.deepEqual(faltantesParaContratos(sin, { esInmobiliaria: true, matricula: 'opcional' }), [])
  assert.deepEqual(faltantesParaContratos(sin, { esInmobiliaria: true, matricula: 'no_leida' }), [])
  assert.match(faltantesParaContratos(COMPLETO, { esInmobiliaria: true, matricula: 'opcional' })[0], /Matrícula expedida por/)
})

test('lo que solo pide el contrato va aparte: publicar un inmueble no lo necesita', () => {
  const conTodo = { ...COMPLETO, representante_legal_tipo_documento: 'cc', representante_legal_documento: '1000000', matricula_expedida_por: 'Alcaldía' }
  assert.deepEqual(faltantesSoloContratos(conTodo, INMO), [])
  assert.deepEqual(faltantesSoloContratos({ ...conTodo, representante_legal_documento: ' ', matricula_expedida_por: null }, INMO), [
    'Tipo y número de documento del representante legal',
    'Matrícula expedida por',
  ])
  // Autorizada sin matrícula, el contrato no la imprime; sin poder leer la autorización, no se pide.
  assert.deepEqual(faltantesSoloContratos({ ...conTodo, matricula_expedida_por: null }, { esInmobiliaria: true, matricula: 'opcional' }), [])
  assert.deepEqual(faltantesSoloContratos({ ...conTodo, matricula_expedida_por: null }, { esInmobiliaria: true, matricula: 'no_leida' }), [])
  assert.deepEqual(faltantesSoloContratos({}, { esInmobiliaria: false, matricula: 'obligatoria' }), [])
})
