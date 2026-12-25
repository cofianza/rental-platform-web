/** Módulo de inventario v1.1, numerales 9 y 10.3: los textos de las tareas y del indicador (node:test). */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  FILTROS_TAREAS,
  esFiltroTareas,
  porcentaje,
  textoDiferenciaPromedio,
  textoOrigen,
  textoPlazo,
  tituloTarea,
} from './inventario/tareas'

test('el título y el origen de cada tarea, con la fecha de Colombia (sin correrse un día)', () => {
  assert.equal(tituloTarea({ tipo: 'captacion' }), 'Inventario de captación')
  assert.equal(textoOrigen({ origen: 'inmueble_registrado', fecha_referencia: '2026-12-01', contrato: null }), 'Inmueble registrado el 1 dic 2026')
  const contrato = { id: 'c1', numero: 'CTO-2026-0001' }
  assert.equal(textoOrigen({ origen: 'contrato_firmado', fecha_referencia: '2026-12-05', contrato }), 'Entrega del contrato CTO-2026-0001 el 5 dic 2026')
  assert.equal(
    textoOrigen({ origen: 'contrato_firmado', fecha_referencia: '2026-12-05', contrato, fecha_de: 'entrega' }),
    'Entrega del contrato CTO-2026-0001 el 5 dic 2026',
  )
  assert.equal(
    textoOrigen({ origen: 'contrato_firmado', fecha_referencia: '2026-12-05', contrato, fecha_de: 'inicio' }),
    'Inicio del contrato CTO-2026-0001 el 5 dic 2026',
  )
  assert.equal(
    textoOrigen({ origen: 'contrato_firmado', fecha_referencia: '2026-12-05', contrato, fecha_de: 'firma' }),
    'Firma del contrato CTO-2026-0001 el 5 dic 2026',
  )
  assert.equal(
    textoOrigen({ origen: 'fin_de_periodo', fecha_referencia: '2026-12-31', contrato }),
    'El período del contrato CTO-2026-0001 termina el 31 dic 2026',
  )
  assert.equal(textoOrigen({ origen: 'terminacion', fecha_referencia: '2026-12-10', contrato: { id: 'c1', numero: null } }), 'Terminación del contrato el 10 dic 2026')
})

test('el plazo según la situación que manda la API', () => {
  assert.equal(textoPlazo({ situacion: 'pendiente', vence_el: '2026-12-03', iniciada_el: null, cerrada_en: null }), 'Plazo para iniciarlo: hasta el 3 dic 2026')
  assert.equal(textoPlazo({ situacion: 'pendiente', vence_el: '2026-12-03', iniciada_el: '2026-12-02', cerrada_en: null }), 'Iniciado el 2 dic 2026')
  assert.equal(textoPlazo({ situacion: 'vencida', vence_el: '2026-12-03', iniciada_el: null, cerrada_en: null }), 'Venció el plazo para iniciarlo el 3 dic 2026')
  assert.equal(
    textoPlazo({ situacion: 'vencida', vence_el: '2026-12-03', iniciada_el: '2026-12-04', cerrada_en: null }),
    'Iniciado el 4 dic 2026; el plazo era hasta el 3 dic 2026',
  )
  assert.equal(textoPlazo({ situacion: 'hecha', vence_el: '2026-12-03', iniciada_el: null, cerrada_en: '2026-12-04T15:00:00Z' }), 'Hecha el 4 dic 2026')
  assert.equal(textoPlazo({ situacion: 'no_aplica', vence_el: '2026-12-03', iniciada_el: null, cerrada_en: null }), 'No aplica')
})

test('las pestañas: «Por hacer» (abiertas, incluye las vencidas) no se confunde con «Vencidas»', () => {
  assert.deepEqual(
    FILTROS_TAREAS.map((f) => [f.id, f.nombre]),
    [
      ['abiertas', 'Por hacer'],
      ['vencidas', 'Vencidas'],
      ['hechas', 'Hechas'],
      ['no_aplica', 'No aplica'],
      ['todas', 'Todas'],
    ],
  )
})

test('filtros de la URL: solo los que existen', () => {
  assert.equal(esFiltroTareas('vencidas'), true)
  assert.equal(esFiltroTareas('cualquiera'), false)
  assert.equal(esFiltroTareas(null), false)
})

test('indicador: porcentaje y diferencia contra el promedio, con coma decimal', () => {
  assert.equal(porcentaje(12.5), '12,5 %')
  assert.equal(porcentaje(40), '40 %')
  assert.equal(textoDiferenciaPromedio(3.2), '3,2 puntos sobre el promedio')
  assert.equal(textoDiferenciaPromedio(-1), '1 punto bajo el promedio')
  assert.equal(textoDiferenciaPromedio(0), 'En el promedio')
})
