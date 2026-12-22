import test from 'node:test'
import assert from 'node:assert/strict'
import { faltaronFotos, interpretarBorrador, retomarBorrador } from './inventario/borradorObservacion'

const b = { destino_id: 'el1', texto: 'La puerta no cierra', fotos: 2, enviada: null }

test('recupera el texto y cuántas fotos había', () => {
  assert.deepEqual(interpretarBorrador(JSON.stringify(b)), b)
  assert.deepEqual(interpretarBorrador(JSON.stringify({ ...b, texto: '', fotos: 1 })), { ...b, texto: '', fotos: 1 })
})

test('sin nada escrito ni fotos, o dañado, no hay borrador', () => {
  for (const crudo of [null, '', 'no es json', 'null', '{}', JSON.stringify({ ...b, texto: '  ', fotos: 0 }), JSON.stringify({ ...b, texto: 5 })])
    assert.equal(interpretarBorrador(crudo), null)
})

test('conserva el id del envío que no se confirmó; si está incompleto, lo descarta', () => {
  const enviada = { id: 'o1', creada_en: '2026-12-22T10:00:00Z' }
  assert.deepEqual(interpretarBorrador(JSON.stringify({ ...b, enviada }))?.enviada, enviada)
  assert.equal(interpretarBorrador(JSON.stringify({ ...b, enviada: { id: 'o1' } }))?.enviada, null)
})

const enviado = { ...b, enviada: { id: 'o1', creada_en: 'x' } }
const llegada = (id: string, fotos: number, texto = b.texto) => ({ id, texto, fotos: Array(fotos).fill(1) })

test('no retoma lo que ya llegó a Cofianza ni lo de un elemento que ya no está', () => {
  const destinos = new Set(['el1'])
  assert.equal(retomarBorrador(b, destinos, [llegada('o9', 0)]), b)
  assert.equal(retomarBorrador(enviado, destinos, []), enviado)
  assert.equal(retomarBorrador(enviado, destinos, [llegada('o1', 2, ' La puerta  no cierra')]), null)
  assert.equal(retomarBorrador(b, new Set(['otro']), []), null)
})

test('si llegó y después cambió el texto, lo nuevo se retoma como otra observación', () => {
  const corregido = { ...enviado, texto: 'La puerta y la chapa no cierran' }
  assert.deepEqual(retomarBorrador(corregido, new Set(['el1']), [llegada('o1', 0)]), { ...corregido, enviada: null })
})

test('dice si la observación llegó sin todas sus fotos', () => {
  assert.equal(faltaronFotos(enviado, [llegada('o1', 1)]), true)
  assert.equal(faltaronFotos(enviado, [llegada('o1', 2)]), false)
  assert.equal(faltaronFotos(enviado, []), false)
  assert.equal(faltaronFotos(b, [llegada('o1', 0)]), false)
})
