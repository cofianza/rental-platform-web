/**
 * Módulo de inventario v1.1, 2.2: el envío de lo guardado en el celular (errores de la API, cambios rechazados, cuándo
 * se pide la copia, miniaturas que se guardan), la caché para abrir sin señal y el espacio del celular (node:test).
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ApiClientError } from './api'
import { INVENTARIOS_NO_DISPONIBLES } from './inventario/acceso'
import { fotosDeCerrados, type CambioGuardado } from './inventario/almacen'
import { MAX_FOTOS_POR_INVENTARIO, leerLectura, pendientesDeCierre, textoFotosBorradasPorEspacio } from './inventario/reglas'
import { estaticosNombrados, quedaPocoEspacio, sobrantesDeLaCache } from './inventario/sinConexion'
import {
  armarEnvios,
  clasificar,
  culpablesDelRechazo,
  desenlaceFoto,
  destinosSinCrear,
  fotosPorSubir,
  fotosQueSobran,
  hayQuePedirCopia,
  separarRechazados,
} from './inventario/sincronizar'
import { limiteFotoMs } from '../services/inventariosService'
import type { IInventarioDetalle } from '@/types/inventario'

const error = (status: number, code?: string, details?: unknown) =>
  new ApiClientError('Mensaje de la API.', status, code, details as ApiClientError['details'])

test('el 404 de una foto cuyo elemento, contador o llave ya no existe no da el inventario por cerrado', () => {
  const sinDestino = error(404, 'DESTINO_NO_ENCONTRADO')
  assert.equal(clasificar(sinDestino), null)
  // La foto se borra (y se avisa); el envío sigue con las demás.
  assert.deepEqual(desenlaceFoto(sinDestino), { tipo: 'sin_destino' })
  // El inventario que ya no existe (o un 404 sin código) sí se da por cerrado.
  assert.equal(clasificar(error(404, 'INVENTARIO_NO_ENCONTRADO'))?.tipo, 'cerrado')
  assert.equal(clasificar(error(404))?.tipo, 'cerrado')
  assert.equal(desenlaceFoto(error(404, 'INVENTARIO_NO_ENCONTRADO')).tipo, 'parar')
})

test('el 404 de una inmobiliaria sin el módulo (piloto) dice que los inventarios no están disponibles', () => {
  assert.deepEqual(clasificar(error(404, 'INVENTARIO_NO_HABILITADO')), {
    tipo: 'cerrado',
    mensaje: INVENTARIOS_NO_DISPONIBLES,
    pausado: true,
  })
  assert.equal(desenlaceFoto(error(404, 'INVENTARIO_NO_HABILITADO')).tipo, 'parar')
})

test('una foto rechazada por una regla queda con el motivo; sin red o vencida, se para y se reintenta', () => {
  assert.deepEqual(desenlaceFoto(error(409, 'INVENTARIO_DEMASIADAS_FOTOS')), { tipo: 'rechazada', motivo: 'Mensaje de la API.' })
  assert.deepEqual(desenlaceFoto(error(0, 'NETWORK_ERROR')), { tipo: 'parar', fin: { tipo: 'sin_red' } })
  assert.deepEqual(desenlaceFoto(error(0, 'TIEMPO_AGOTADO')), { tipo: 'parar', fin: { tipo: 'sin_red', tiempo_agotado: true } })
})

test('sin los datos personales, el error lleva a Mi cuenta', () => {
  const fin = clasificar(error(403, 'PERFIL_PERSONAL_INCOMPLETO'))
  assert.equal(fin?.tipo, 'error')
  assert.equal(fin?.tipo === 'error' ? fin.accion : null, 'mi_cuenta')
})

const elemento = (id: string, datos: Partial<Extract<CambioGuardado, { tipo: 'elemento' }>['datos']> = {}): CambioGuardado => ({
  clave: `inv|elemento|${id}`,
  inventario_id: 'inv',
  tipo: 'elemento',
  datos: {
    id,
    estado: 'bueno',
    limpieza: 'limpio',
    cantidad: 1,
    observacion: null,
    revisado: true,
    editado_en: '2026-12-16T10:00:00.000Z',
    ...datos,
  },
})
const llave = (id: string, cantidad: number | null, nueva: boolean): CambioGuardado => ({
  clave: `inv|llave|${id}`,
  inventario_id: 'inv',
  tipo: 'llave',
  datos: { id, tipo: 'llave', descripcion: null, cantidad, editado_en: '2026-12-16T10:00:00.000Z' },
  ...(nueva ? { creado_en: '2026-12-16T09:00:00.000Z' } : {}),
})

test('un envío rechazado: se identifica el cambio culpable por los campos del error de validación', () => {
  const [envio] = armarEnvios([elemento('a'), elemento('b'), llave('k1', 2, true)])
  const r = culpablesDelRechazo(error(400, 'VALIDATION_ERROR', [{ field: 'elementos.1.observacion', message: 'Muy larga' }]), envio)
  assert.equal(r.todo_el_envio, false)
  assert.deepEqual(
    r.cambios.map((c) => c.clave),
    ['inv|elemento|b'],
  )
  // Un campo que no se puede ubicar: es todo el envío.
  const todo = culpablesDelRechazo(error(400, 'VALIDATION_ERROR', [{ field: 'body', message: 'x' }]), envio)
  assert.equal(todo.todo_el_envio, true)
  assert.equal(todo.cambios.length, 3)
})

test('un envío rechazado: por el código, con la misma regla de la API', () => {
  const [envio] = armarEnvios([elemento('a'), elemento('b', { comparacion: null }), llave('k1', 0, true), llave('k2', 0, false)])
  // Marcado revisado sin su marca frente a la entrada (SALIDA o INSPECCION).
  assert.deepEqual(
    culpablesDelRechazo(error(400, 'MARCA_REQUERIDA'), envio).cambios.map((c) => c.clave),
    ['inv|elemento|a', 'inv|elemento|b'],
  )
  // Una llave nueva sin cantidad (la de la entrada sí puede quedar en 0).
  assert.deepEqual(
    culpablesDelRechazo(error(400, 'LLAVE_SIN_CANTIDAD'), envio).cambios.map((c) => c.clave),
    ['inv|llave|k1'],
  )
  // Demasiados contadores o llaves: los nuevos.
  assert.deepEqual(
    culpablesDelRechazo(error(409, 'INVENTARIO_DEMASIADOS'), envio).cambios.map((c) => c.clave),
    ['inv|llave|k1'],
  )
  // Un código sin regla: todo el envío, y se dice.
  const otro = culpablesDelRechazo(error(409, 'OTRO_CODIGO'), envio)
  assert.equal(otro.todo_el_envio, true)
  assert.equal(otro.cambios.length, 4)
})

test('la copia al día se pide una vez al final; con solo fotos y una copia reciente, no', () => {
  const ahora = Date.parse('2026-12-16T10:00:30.000Z')
  const base = { forzar: false, cambiosEnviados: 0, fotosSubidas: 3, guardadaEn: '2026-12-16T10:00:00.000Z', ahora }
  assert.equal(hayQuePedirCopia(base), false)
  assert.equal(hayQuePedirCopia({ ...base, guardadaEn: '2026-12-16T09:59:00.000Z' }), true)
  assert.equal(hayQuePedirCopia({ ...base, cambiosEnviados: 1 }), true)
  assert.equal(hayQuePedirCopia({ ...base, forzar: true }), true)
  // Sin nada subido es la revisión con Cofianza (al abrir, al volver a la página).
  assert.equal(hayQuePedirCopia({ ...base, fotosSubidas: 0 }), true)
  assert.equal(hayQuePedirCopia({ ...base, guardadaEn: null }), true)
  // La hora del celular se movió hacia atrás: se pide.
  assert.equal(hayQuePedirCopia({ ...base, guardadaEn: '2026-12-16T11:00:00.000Z' }), true)
})

const copiaCon = (estado: IInventarioDetalle['estado'], fotos: string[]) =>
  ({
    estado,
    espacios: [{ fotos: fotos.map((id) => ({ id })), elementos: [] }],
    contadores: [],
    llaves: [],
  }) as unknown as IInventarioDetalle

test('las miniaturas de las fotos enviadas se quedan mientras siga en captura', () => {
  const locales = [
    { id: 'f1', estado: 'enviada' as const },
    { id: 'f2', estado: 'enviada' as const },
    { id: 'f3', estado: 'pendiente' as const },
  ]
  // f2 ya no está en Cofianza (se quitó desde otro equipo): sobra. La pendiente nunca.
  assert.deepEqual(fotosQueSobran(locales, copiaCon('borrador', ['f1'])), ['f2'])
  // Cerrado: ya no hacen falta.
  assert.deepEqual(fotosQueSobran(locales, copiaCon('en_firma', ['f1', 'f2'])), ['f1', 'f2'])
})

test('el límite de tiempo de una foto crece con lo que pesa, con tope', () => {
  assert.equal(limiteFotoMs(0), 30_000)
  assert.equal(limiteFotoMs(20 * 1024), 31_000)
  assert.equal(limiteFotoMs(500 * 1024), 55_000)
  assert.equal(limiteFotoMs(50 * 1024 * 1024), 180_000)
})

test('la lectura acepta coma decimal o un punto con 1 o 2 decimales, y rechaza los puntos de miles', () => {
  assert.equal(leerLectura(''), null)
  assert.equal(leerLectura('12430'), 12430)
  assert.equal(leerLectura('12430,5'), 12430.5)
  assert.equal(leerLectura('12430.5'), 12430.5)
  assert.equal(leerLectura('12430,123'), 12430.123)
  assert.equal(leerLectura('12430.12'), 12430.12)
  // Caso 13: «12.430» es doce mil cuatrocientos treinta; no se adivina.
  assert.equal(leerLectura('12.430'), undefined)
  assert.equal(leerLectura('12430.123'), undefined)
  assert.equal(leerLectura(' 12 430 '), 12430)
  assert.equal(leerLectura('12.345.6'), undefined)
  assert.equal(leerLectura('1.234,5'), undefined)
  assert.equal(leerLectura('1,234.5'), undefined)
  assert.equal(leerLectura('12.3456'), undefined)
  assert.equal(leerLectura('-3'), undefined)
  assert.equal(leerLectura('1e3'), undefined)
})

test('las llaves de la salida sin contar piden contar las devueltas', () => {
  const inv = (salida: boolean) => ({
    comparativo: true,
    salida,
    espacios: [],
    contadores: [],
    llaves: [{ id: 'l1', tipo: 'llave' as const, descripcion: null, fotos: 0, cantidad: null, entregada: 2 }],
  })
  assert.deepEqual(
    pendientesDeCierre(inv(true), 0).map((p) => p.texto),
    ['Llaves: falta contar las devueltas'],
  )
  assert.deepEqual(
    pendientesDeCierre(inv(false), 0).map((p) => p.texto),
    ['Llaves: falta contar cuántas hay hoy'],
  )
})

test('el tope de fotos del inventario es el de la API', () => {
  assert.equal(MAX_FOTOS_POR_INVENTARIO, 400)
})

test('poco espacio: menos de 200 MB libres o menos del 10 %', () => {
  const MB = 1024 * 1024
  assert.equal(quedaPocoEspacio({ usage: 100 * MB, quota: 10_000 * MB }), false)
  assert.equal(quedaPocoEspacio({ usage: 9_850 * MB, quota: 10_000 * MB }), true)
  assert.equal(quedaPocoEspacio({ usage: 1_900 * MB, quota: 2_100 * MB }), true)
  // Sin datos del navegador no se avisa.
  assert.equal(quedaPocoEspacio({}), false)
})

test('la caché para abrir sin señal suelta páginas sin copia y archivos que nadie nombra', () => {
  const o = 'https://ejemplo.test'
  const html = `<script src="/_next/static/chunks/a.js?dpl=x"></script>self.__next_f.push("static/chunks/b.js")`
  assert.deepEqual([...estaticosNombrados(html, o)].sort(), [`${o}/_next/static/chunks/a.js?dpl=x`, `${o}/_next/static/chunks/b.js`])
  // El código de la propia página vive en «app/(captura)/…»: el paréntesis es parte del nombre; el que cierra un «url(…)», no.
  const deLaPagina = '/_next/static/chunks/app/(captura)/captura-inventario/%5Bid%5D/page-1.js'
  assert.deepEqual(
    [...estaticosNombrados(`<script src="${deLaPagina}"></script><style>a{src:url(/_next/static/media/f.woff2)}</style>["static/chunks/app/(captura)/layout-2.js"]`, o)].sort(),
    [`${o}/_next/static/chunks/app/(captura)/captura-inventario/%5Bid%5D/page-1.js`, `${o}/_next/static/chunks/app/(captura)/layout-2.js`, `${o}/_next/static/media/f.woff2`],
  )
  const claves = [
    `${o}/captura-inventario/abierto`,
    `${o}/captura-inventario/guardado`,
    `${o}/captura-inventario/olvidado`,
    `${o}/_next/static/chunks/a.js?dpl=x`,
    `${o}/_next/static/chunks/b.js`,
    `${o}/_next/static/chunks/viejo.js`,
    `${o}/_next/static/css/viejo.css`,
    `${o}/_next/static/chunks/cargado.js`,
    `${o}/_next/static/media/fuente.woff2`,
    `${o}/icon.svg`,
  ]
  const sobran = sobrantesDeLaCache({
    claves,
    origen: o,
    rutaActual: '/captura-inventario/abierto',
    idsGuardados: new Set(['guardado']),
    usados: (paginas) => {
      assert.deepEqual(paginas, [`${o}/captura-inventario/abierto`, `${o}/captura-inventario/guardado`])
      return new Set([...estaticosNombrados(html, o), `${o}/_next/static/chunks/cargado.js`])
    },
  })
  assert.deepEqual(sobran, [
    `${o}/captura-inventario/olvidado`,
    `${o}/_next/static/chunks/viejo.js`,
    `${o}/_next/static/css/viejo.css`,
  ])
})

const foto = (id: string, destino_id: string, estado: 'pendiente' | 'rechazada' | 'enviada', capturada_en: string) => ({
  id,
  destino_id,
  estado,
  capturada_en,
})

test('con un rechazo, lo no aceptado no cuenta como por enviar; lo que se volvió a editar, sí', () => {
  const k1 = llave('k1', 0, true)
  const a = elemento('a')
  const b = elemento('b')
  const fotos = [foto('f1', 'k1', 'pendiente', '2026-12-16T10:00:00.000Z'), foto('f2', 'a', 'pendiente', '2026-12-16T10:01:00.000Z')]
  const r = separarRechazados([k1, a, b], fotos, { cambios: [k1, a] })
  assert.deepEqual(
    r.cambios.map((c) => c.clave),
    ['inv|elemento|b'],
  )
  assert.deepEqual(
    r.rechazados.map((c) => c.clave),
    ['inv|llave|k1', 'inv|elemento|a'],
  )
  // Las fotos de la llave nueva no aceptada esperan (allá no existe); las del elemento, no.
  assert.deepEqual(
    r.retenidas.map((f) => f.id),
    ['f1'],
  )
  assert.deepEqual(
    r.fotos.map((f) => f.id),
    ['f2'],
  )
  // El elemento se volvió a editar después del rechazo: se envía de nuevo, ya no es lo rechazado.
  const aEditado = elemento('a', { editado_en: '2026-12-16T10:05:00.000Z' })
  const r2 = separarRechazados([k1, aEditado, b], fotos, { cambios: [k1, a] })
  assert.deepEqual(
    r2.cambios.map((c) => c.clave),
    ['inv|elemento|a', 'inv|elemento|b'],
  )
  assert.equal(r2.rechazados.length, 1)
  // Sin rechazo, todo sigue por enviar.
  const r3 = separarRechazados([k1, a, b], fotos, null)
  assert.equal(r3.cambios.length, 3)
  assert.equal(r3.rechazados.length, 0)
  assert.equal(r3.fotos.length, 2)
})

test('no se suben las fotos de un contador o llave nuevo que Cofianza no aceptó', () => {
  // Solo lo creado en este celular: una llave que ya está en Cofianza recibe sus fotos aunque su cambio no se aceptara.
  const sinCrear = destinosSinCrear([llave('k1', 0, true), llave('k2', 0, false), elemento('a')])
  assert.deepEqual([...sinCrear], ['k1'])
  const fotos = [
    foto('f3', 'k2', 'pendiente', '2026-12-16T10:03:00.000Z'),
    foto('f1', 'k1', 'pendiente', '2026-12-16T10:00:00.000Z'),
    foto('f2', 'a', 'pendiente', '2026-12-16T10:01:00.000Z'),
    foto('f4', 'a', 'enviada', '2026-12-16T09:00:00.000Z'),
    foto('f5', 'a', 'rechazada', '2026-12-16T09:30:00.000Z'),
  ]
  // De la más vieja a la más nueva, solo las pendientes, sin las de la llave nueva no aceptada.
  assert.deepEqual(
    fotosPorSubir(fotos, sinCrear).map((f) => f.id),
    ['f2', 'f3'],
  )
  // Resuelto el rechazo (se corrigió o se quitó), salen todas.
  assert.deepEqual(
    fotosPorSubir(fotos, new Set()).map((f) => f.id),
    ['f1', 'f2', 'f3'],
  )
})

test('para liberar espacio se cuentan las fotos de inventarios cerrados que no alcanzaron a enviarse', () => {
  const fotos = [
    { inventario: 'cerrado', id: 'f1' },
    { inventario: 'cerrado', id: 'f2' },
    { inventario: 'cerrado', id: 'f3' },
    { inventario: 'abierto', id: 'f4' },
  ]
  // f1 y f2 tienen sus bytes (no llegaron); de f3 solo queda la miniatura (llegó). Se borran las tres; se avisan dos.
  const r = fotosDeCerrados(fotos, new Set(['cerrado']), new Set(['f1', 'f2', 'f4']))
  assert.deepEqual(r.ids, ['f1', 'f2', 'f3'])
  assert.equal(r.sinEnviar, 2)
  assert.deepEqual(fotosDeCerrados(fotos, new Set(), new Set(['f1'])), { ids: [], sinEnviar: 0 })
  assert.equal(
    textoFotosBorradasPorEspacio(2),
    'Para liberar espacio se borraron 2 fotos de inventarios ya cerrados que no alcanzaron a enviarse.',
  )
  assert.equal(
    textoFotosBorradasPorEspacio(1),
    'Para liberar espacio se borró 1 foto de un inventario ya cerrado que no alcanzó a enviarse.',
  )
})
