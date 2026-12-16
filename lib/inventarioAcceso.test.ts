/**
 * Piloto del módulo de inventario por inmobiliaria: la lectura de la cuenta (una por carga de página), el error de la
 * API y lo que dice la gestión de inmobiliarias (node:test).
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  INVENTARIOS_NO_DISPONIBLES,
  INVENTARIOS_ORG_CERRADA,
  accesoDeLaCuenta,
  accesoLeidoDeLaCuenta,
  accionPilotoInventarios,
  avisoPilotoInventarios,
  dialogoPilotoInventarios,
  esInventarioNoHabilitado,
  estadoPilotoInventarios,
  olvidarAccesoDeLaCuenta,
  pausadoEnCelular,
} from './inventario/acceso'

const fecha = (iso: string) => `[${iso.slice(0, 10)}]`

test('la cuenta se pregunta una sola vez aunque varias pantallas lo pidan a la vez', async () => {
  olvidarAccesoDeLaCuenta()
  let peticiones = 0
  const leer = async () => {
    peticiones++
    return true
  }
  const [a, b] = await Promise.all([accesoDeLaCuenta('u1', leer), accesoDeLaCuenta('u1', leer)])
  assert.equal(a, true)
  assert.equal(b, true)
  assert.equal(await accesoDeLaCuenta('u1', leer), true)
  assert.equal(peticiones, 1)
  assert.equal(accesoLeidoDeLaCuenta('u1'), true)
  // Otra cuenta no hereda la respuesta.
  assert.equal(accesoLeidoDeLaCuenta('u2'), undefined)
  assert.equal(await accesoDeLaCuenta('u2', async () => false), false)
  assert.equal(accesoLeidoDeLaCuenta('u2'), false)
  assert.equal(accesoLeidoDeLaCuenta('u1'), undefined)
})

test('mientras llega la respuesta no hay nada leído', async () => {
  olvidarAccesoDeLaCuenta()
  let responder: (v: boolean) => void = () => {}
  const enCurso = accesoDeLaCuenta('u1', () => new Promise<boolean>((r) => (responder = r)))
  assert.equal(accesoLeidoDeLaCuenta('u1'), undefined)
  responder(false)
  assert.equal(await enCurso, false)
  assert.equal(accesoLeidoDeLaCuenta('u1'), false)
})

test('un fallo no se guarda: la siguiente pantalla vuelve a preguntar', async () => {
  olvidarAccesoDeLaCuenta()
  await assert.rejects(accesoDeLaCuenta('u1', async () => Promise.reject(new Error('sin red'))))
  assert.equal(accesoLeidoDeLaCuenta('u1'), undefined)
  assert.equal(await accesoDeLaCuenta('u1', async () => true), true)
})

test('al cerrar sesión se olvida la respuesta', async () => {
  olvidarAccesoDeLaCuenta()
  let peticiones = 0
  const leer = async () => {
    peticiones++
    return true
  }
  await accesoDeLaCuenta('u1', leer)
  olvidarAccesoDeLaCuenta()
  assert.equal(accesoLeidoDeLaCuenta('u1'), undefined)
  await accesoDeLaCuenta('u1', leer)
  assert.equal(peticiones, 2)
})

test('el error de la API de una inmobiliaria sin el módulo se reconoce por su código', () => {
  assert.equal(esInventarioNoHabilitado({ code: 'INVENTARIO_NO_HABILITADO', statusCode: 404 }), true)
  assert.equal(esInventarioNoHabilitado({ code: 'INVENTARIO_NO_ENCONTRADO', statusCode: 404 }), false)
  assert.equal(esInventarioNoHabilitado(null), false)
  assert.equal(esInventarioNoHabilitado('INVENTARIO_NO_HABILITADO'), false)
})

test('el estado en la gestión de inmobiliarias: encendido con fecha y quién, apagado, y sin leer no dice «Apagado»', () => {
  assert.equal(
    estadoPilotoInventarios(
      { inventario_habilitado: true, inventario_habilitado_en: '2026-12-16T15:00:00Z', inventario_habilitado_por: 'Persona de Prueba' },
      fecha,
    ),
    'Encendidos el [2026-12-16] por Persona de Prueba',
  )
  assert.equal(estadoPilotoInventarios({ inventario_habilitado: true }, fecha), 'Encendidos')
  assert.equal(estadoPilotoInventarios({ inventario_habilitado: false }, fecha), 'Apagados')
  assert.equal(estadoPilotoInventarios({}, fecha), 'Apagados')
  const sinLeer = estadoPilotoInventarios({ inventario_habilitado: false, inventario_habilitado_no_leido: true }, fecha)
  assert.doesNotMatch(sinLeer, /Apagado/)
  assert.match(sinLeer, /No se pudo leer/)
})

test('qué se ofrece: no encender a una cerrada (sí apagarla), y nada sin poder leerlo', () => {
  assert.equal(accionPilotoInventarios({ estado: 'activa', inventario_habilitado: false }), 'encender')
  assert.equal(accionPilotoInventarios({ estado: 'activa', inventario_habilitado: true }), 'apagar')
  assert.equal(accionPilotoInventarios({ estado: 'cerrada', inventario_habilitado: false }), null)
  assert.equal(accionPilotoInventarios({ estado: 'cerrada', inventario_habilitado: true }), 'apagar')
  assert.equal(accionPilotoInventarios({ estado: 'activa', inventario_habilitado_no_leido: true }), null)
  assert.match(INVENTARIOS_ORG_CERRADA, /cerrada/)
})

test('los textos del diálogo y del aviso', () => {
  const encender = dialogoPilotoInventarios('Inmobiliaria Ejemplo', true)
  assert.equal(encender.titulo, '¿Encender los inventarios para Inmobiliaria Ejemplo?')
  assert.match(encender.mensaje, /podrán comprar e iniciar inventarios/)
  assert.match(encender.mensaje, /no recibe aviso automático/)
  const apagar = dialogoPilotoInventarios('Inmobiliaria Ejemplo', false)
  assert.equal(apagar.titulo, '¿Apagar los inventarios para Inmobiliaria Ejemplo?')
  // Dice todo lo que se pierde de vista (también la captura, los hechos y el saldo comprado) y que no se borra nada.
  for (const parte of [/seguir los que están en captura/, /consultar ni descargar/, /saldo de inventarios/, /No se borra nada/, /no podrán corregirla ni reenviarla/]) {
    assert.match(apagar.mensaje, parte)
  }
  assert.equal(avisoPilotoInventarios('Inmobiliaria Ejemplo', true), 'Inventarios encendidos para Inmobiliaria Ejemplo.')
  assert.equal(avisoPilotoInventarios('Inmobiliaria Ejemplo', false), 'Inventarios apagados para Inmobiliaria Ejemplo.')
})

test('con el módulo apagado, lo que quedó en el celular se conserva (no «ya no se puede enviar») y el texto pide ir a Cofianza', () => {
  const t = pausadoEnCelular('2 fotos')
  assert.match(t, /\(2 fotos\) se conserva aquí/)
  assert.doesNotMatch(t, /ya no se puede/)
  assert.match(INVENTARIOS_NO_DISPONIBLES, /comuníquese con Cofianza/)
})
