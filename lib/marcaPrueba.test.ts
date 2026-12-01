/** Punto 5 del reporte de la Oficina Virtual: textos y reglas de la marca de prueba (node:test, como las demás pruebas de lib). Datos ficticios. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  AYUDA_ETIQUETA_PRUEBA,
  MARCA_CAMBIADA_ACTUALIZANDO,
  NOTA_MOSTRAR_PRUEBA,
  QUIEN_VE_ESTUDIO_PRUEBA,
  TEXTO_ETIQUETA_PRUEBA,
  detalleMarcaPrueba,
  esMarcaCambiada,
  puedeMarcarPrueba,
  textosMarcaPrueba,
} from './marcaPrueba'

const fecha = (iso: string) => `[${iso.slice(0, 10)}]`

test('solo administrador y operador marcan; Gerencia consulta y los demás roles no', () => {
  assert.equal(puedeMarcarPrueba('administrador'), true)
  assert.equal(puedeMarcarPrueba('operador_analista'), true)
  for (const rol of ['gerencia_consulta', 'inmobiliaria', 'propietario', 'solicitante', undefined, null]) assert.equal(puedeMarcarPrueba(rol), false)
})

test('los textos dicen qué pasa en cada sentido, en usted y con «estudio»', () => {
  const marcar = textosMarcaPrueba(false)
  assert.equal(marcar.boton, 'Marcar como prueba')
  assert.match(marcar.mensaje, /deja de contar en las cifras de estudios/)
  // No promete lo que la marca no hace: visitas y pagos siguen registrados.
  assert.match(marcar.mensaje, /sus visitas y sus pagos siguen registrados/)
  assert.match(marcar.mensaje, /No se borra nada ni cambia su estado/)
  assert.match(marcar.mensaje, /puede quitar la marca/)
  // Revisión del 30-nov: la API ya no deja generar ni iniciar contrato sobre un estudio de prueba; se dice al marcar.
  assert.match(marcar.mensaje, /Mientras tenga la marca no se le puede generar contrato\./)
  const quitar = textosMarcaPrueba(true)
  assert.equal(quitar.boton, 'Quitar marca de prueba')
  assert.match(quitar.mensaje, /vuelve a contar/)
  for (const t of [marcar, quitar]) {
    for (const s of Object.values(t)) {
      assert.doesNotMatch(s, /\b(tú|tu|puedes|quieres)\b/i)
      assert.doesNotMatch(s, /expediente|buró/i)
    }
  }
  assert.equal(TEXTO_ETIQUETA_PRUEBA, 'Prueba')
  assert.match(NOTA_MOSTRAR_PRUEBA, /no cuentan en las pestañas ni salen en la exportación/)
  // Revisión del 30-nov: con el filtro encendido, el total «N estudios» de arriba sí los cuenta; se dice.
  assert.match(NOTA_MOSTRAR_PRUEBA, /El total de arriba sí los incluye\.$/)
})

test('revisión 30-nov: el aviso del detalle no dice que nadie lo ve en las listas (el solicitante sí)', () => {
  assert.equal(AYUDA_ETIQUETA_PRUEBA, 'Estudio de prueba: no cuenta en las cifras de estudios.')
  assert.doesNotMatch(AYUDA_ETIQUETA_PRUEBA, /listas/)
  assert.equal(QUIEN_VE_ESTUDIO_PRUEBA, 'La inmobiliaria o el propietario no lo ven en su lista; el solicitante sí lo ve en la suya.')
})

test('revisión 30-nov: el 409 de «otra persona cambió la marca» se reconoce por su código y dice que se recargó', () => {
  assert.equal(esMarcaCambiada({ code: 'MARCA_PRUEBA_CAMBIADA' }), true)
  assert.equal(esMarcaCambiada({ code: 'MARCA_PRUEBA_CON_CONTRATO' }), false)
  assert.equal(esMarcaCambiada(new Error('x')), false)
  assert.equal(esMarcaCambiada(null), false)
  // El aviso sale antes de que termine la recarga: no afirma que ya se recargó ni pide recargar a mano.
  assert.match(MARCA_CAMBIADA_ACTUALIZANDO, /Estamos actualizando el estudio/)
  assert.doesNotMatch(MARCA_CAMBIADA_ACTUALIZANDO, /Recargue|Se volvió a cargar/)
})

test('el aviso del detalle: quién, cuándo y el motivo, si los hay', () => {
  assert.equal(
    detalleMarcaPrueba({ es_prueba: true, marcada_en: '2026-11-30T15:00:00Z', marcada_por: 'Persona Ficticia', motivo: ' Estudio de ejemplo ' }, fecha),
    'Lo marcó Persona Ficticia el [2026-11-30]. Motivo: Estudio de ejemplo',
  )
  assert.equal(
    detalleMarcaPrueba({ es_prueba: true, marcada_en: '2026-11-30T15:00:00Z', marcada_por: null, motivo: null }, fecha),
    'Lo marcó el equipo de Cofianza el [2026-11-30].',
  )
  assert.equal(detalleMarcaPrueba({ es_prueba: true, marcada_en: null, marcada_por: null, motivo: '' }, fecha), '')
})
