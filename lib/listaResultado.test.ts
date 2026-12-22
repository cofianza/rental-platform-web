/** Pruebas de lib/listaResultado (node:test). Correr con: npx --yes tsx@4 --test lib/listaResultado.test.ts */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  busquedaSinResultados,
  fechaCorta,
  filtroDesdeUrl,
  haceCuanto,
  quienVa,
  recordarVista,
  rutaDeLaLista,
  rutaQueHacer,
  textoEspera,
  urlDeVista,
  vistaDesdeUrl,
  type VistaLista,
} from './listaResultado'

const fila = (destino: 'estudio' | 'crear_contrato' | 'contrato', extra: { canon_cop?: number; contrato?: { id: string; v3: boolean } | null } = {}) => ({
  expediente_id: 'exp-1',
  contrato: extra.contrato ?? null,
  que_hacer: { texto: 'Hacer algo', destino, ...(extra.canon_cop ? { canon_cop: extra.canon_cop } : {}) },
})

test('«Qué hacer»: el estudio, el asistente con el canon aprobado o el contrato', () => {
  assert.deepEqual(rutaQueHacer(fila('estudio'), true), { href: '/expedientes/exp-1', texto: 'Hacer algo' })
  assert.deepEqual(rutaQueHacer(fila('crear_contrato', { canon_cop: 1500000 }), true), { href: '/expedientes/exp-1/contrato?canon=1500000', texto: 'Hacer algo' })
  assert.deepEqual(rutaQueHacer(fila('crear_contrato'), true), { href: '/expedientes/exp-1/contrato', texto: 'Hacer algo' })
  assert.equal(rutaQueHacer(fila('contrato', { contrato: { id: 'c-1', v3: true } }), true).href, '/expedientes/exp-1/contrato')
  assert.equal(rutaQueHacer(fila('contrato', { contrato: { id: 'c-1', v3: false } }), true).href, '/contratos/c-1')
  // Sin el contrato en la fila, al estudio (nunca un enlace roto).
  assert.equal(rutaQueHacer(fila('contrato'), true).href, '/expedientes/exp-1')
})

test('quien solo ve no abre el asistente: va al estudio', () => {
  assert.deepEqual(rutaQueHacer(fila('crear_contrato', { canon_cop: 1500000 }), false), { href: '/expedientes/exp-1', texto: 'Ver estudio' })
  assert.deepEqual(rutaQueHacer(fila('contrato', { contrato: { id: 'c-1', v3: false } }), false), { href: '/contratos/c-1', texto: 'Ver contrato' })
  assert.deepEqual(rutaQueHacer(fila('estudio'), false), { href: '/expedientes/exp-1', texto: 'Ver estudio' })
})

test('«Vence»: día, mes corto y año, hora de Colombia', () => {
  assert.equal(fechaCorta('2027-01-15T15:00:00.000Z'), '15 ene 2027')
  // 3 a. m. en UTC del 16 = todavía el 15 en Bogotá.
  assert.equal(fechaCorta('2027-01-16T03:00:00.000Z'), '15 ene 2027')
  assert.equal(fechaCorta(null), null)
  assert.equal(fechaCorta('no es fecha'), null)
})

test('cuánto hace que salió el enlace', () => {
  const ahora = Date.parse('2026-12-17T15:00:00.000Z')
  assert.equal(haceCuanto('2026-12-17T14:59:40.000Z', ahora), 'hace un momento')
  assert.equal(haceCuanto('2026-12-17T14:55:00.000Z', ahora), 'hace 5 minutos')
  assert.equal(haceCuanto('2026-12-17T13:00:00.000Z', ahora), 'hace 2 horas')
  assert.equal(haceCuanto('2026-12-16T12:00:00.000Z', ahora), 'ayer')
  assert.equal(haceCuanto('2026-12-14T12:00:00.000Z', ahora), 'hace 3 días')
  assert.equal(haceCuanto(null, ahora), null)
})

test('§7.4: la línea de quien todavía no autoriza', () => {
  const ahora = Date.parse('2026-12-17T15:00:00.000Z')
  const enlace = (vencido: boolean) => ({ enviado_en: '2026-12-17T13:00:00.000Z', vence_en: null, vencido })
  assert.equal(textoEspera({ enlace: enlace(false), bloqueo: null }, ahora), 'Esperando que autorice la consulta desde el enlace que recibió hace 2 horas.')
  assert.equal(textoEspera({ enlace: enlace(true), bloqueo: null }, ahora), 'El enlace que se le envió hace 2 horas ya no sirve.')
  assert.equal(textoEspera({ enlace: null, bloqueo: null }, ahora), 'Todavía no se le ha enviado el enlace para autorizar la consulta.')
  assert.match(textoEspera({ enlace: enlace(false), bloqueo: 'identidad_rechazada' }, ahora), /Abra el estudio para ver cómo seguir/)
  assert.match(textoEspera({ enlace: enlace(false), bloqueo: 'bloqueado_documento' }, ahora), /corríjalo si está mal o reenvíe el enlace si está bien/)
})

test('filtroDesdeUrl: los enlaces de la lista de siempre caen en el filtro de la adenda que los contiene', () => {
  assert.equal(filtroDesdeUrl(null), 'requiere_accion')
  assert.equal(filtroDesdeUrl('requiere_accion'), 'requiere_accion')
  assert.equal(filtroDesdeUrl('con_contrato'), 'con_contrato')
  assert.equal(filtroDesdeUrl('espera_autorizacion'), 'en_estudio')
  assert.equal(filtroDesdeUrl('aprobado'), 'todos')
})

const vista = (v: Partial<VistaLista> = {}): VistaLista => ({ filtro: 'requiere_accion', search: '', page: 1, limit: 20, ...v })

test('la vista va y vuelve por la dirección; lo que no sirve abre como siempre', () => {
  assert.equal(urlDeVista(vista()), '')
  for (const v of [vista({ filtro: 'todos', search: 'José Peña & Cía', page: 3, limit: 50 }), vista({ page: 2 }), vista({ filtro: 'con_contrato' })]) {
    assert.deepEqual(vistaDesdeUrl(new URLSearchParams(urlDeVista(v))), v)
  }
  assert.deepEqual(vistaDesdeUrl(new URLSearchParams()), vista())
  for (const malo of ['page=0&limit=0', 'page=-2&limit=999', 'page=1.5&limit=abc', 'page=&limit=']) {
    assert.deepEqual(vistaDesdeUrl(new URLSearchParams(malo)), vista(), malo)
  }
  // El enlace viejo (Inicio, el detalle) con su filtro de antes.
  assert.deepEqual(vistaDesdeUrl(new URLSearchParams('estudio_filtro=aprobado&search=%20Ana%20')), vista({ filtro: 'todos', search: 'Ana' }))
})

test('el enlace «Estudios» vuelve a la lista como la dejó esa cuenta', () => {
  const guardado = new Map<string, string>()
  const g = globalThis as { sessionStorage?: unknown }
  const previo = Object.getOwnPropertyDescriptor(g, 'sessionStorage')
  const poner = (value: unknown) => Object.defineProperty(g, 'sessionStorage', { value, configurable: true, writable: true })
  try {
    poner({ getItem: (k: string) => guardado.get(k) ?? null, setItem: (k: string, v: string) => void guardado.set(k, v) })
    assert.equal(rutaDeLaLista('u-1'), '/expedientes')
    recordarVista('u-1', vista({ filtro: 'todos', search: 'Ana', page: 2 }))
    assert.equal(rutaDeLaLista('u-1'), '/expedientes?estudio_filtro=todos&search=Ana&page=2')
    // Otra cuenta en el mismo navegador nunca hereda la búsqueda.
    assert.equal(rutaDeLaLista('u-2'), '/expedientes')
    assert.equal(rutaDeLaLista(undefined), '/expedientes')
    recordarVista('u-1', vista())
    assert.equal(rutaDeLaLista('u-1'), '/expedientes')
    for (const clave of guardado.keys()) guardado.set(clave, '{roto')
    assert.equal(rutaDeLaLista('u-1'), '/expedientes')
    const falla = () => {
      throw new Error('bloqueado')
    }
    poner({ getItem: falla, setItem: falla })
    recordarVista('u-1', vista({ page: 2 }))
    assert.equal(rutaDeLaLista('u-1'), '/expedientes')
  } finally {
    if (previo) Object.defineProperty(g, 'sessionStorage', previo)
    else delete g.sessionStorage
  }
})

test('una búsqueda sin resultados dice si la persona está en otro filtro', () => {
  const enAccion = { id: 'requiere_accion', texto: 'Requieren su acción' } as const
  assert.deepEqual(busquedaSinResultados('Ana', enAccion, 0), { texto: 'Ningún estudio coincide con «Ana».', enTodos: 0 })
  assert.deepEqual(busquedaSinResultados('Ana', enAccion, 1), {
    texto: 'En «Requieren su acción» ningún estudio coincide con «Ana», pero en «Todos» hay uno.',
    enTodos: 1,
  })
  assert.match(busquedaSinResultados('Ana', enAccion, 4).texto, /en «Todos» hay 4\.$/)
  assert.equal(busquedaSinResultados('Ana', { id: 'todos', texto: 'Todos' }, 0).enTodos, 0)
})

test('«sin segundo firmante» solo cuando no hay nadie', () => {
  const con = (con_segundo_firmante: boolean, segundo_firmante?: 'aprobado' | 'en_evaluacion' | 'invitado' | null) =>
    quienVa({ nombre: 'Ana', con_segundo_firmante, segundo_firmante } as Parameters<typeof quienVa>[0])
  assert.equal(con(false, 'invitado'), 'segundo firmante invitado')
  assert.equal(con(false, 'en_evaluacion'), 'segundo firmante en evaluación')
  assert.equal(con(true, 'aprobado'), 'con segundo firmante')
  assert.equal(con(false, null), 'sin segundo firmante')
  // Una API anterior no manda el campo.
  assert.equal(con(true), 'con segundo firmante')
  assert.equal(con(false), 'sin segundo firmante')
})
