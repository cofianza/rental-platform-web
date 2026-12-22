/** Módulo de inventario v1.1, numerales 3.4, 5.1, 5.7, 6.6 y 7: reglas y textos de la captura en el celular (node:test). */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  NOMBRE_ESTADO_INVENTARIO,
  SIN_LLAVES_ENTRADA,
  avisosAntesDeEmpezar,
  avisosDeCierre,
  contarDescartados,
  diferenciaCambiada,
  MOTIVO_CIERRE_RECHAZO,
  faltaParaRevisar,
  guiaDeCaptura,
  listaNombres,
  nombresDeCambios,
  pendientesDeCierre,
  textoAvance,
  textoDescartados,
  textoHoraDudosa,
  textoQuitarRechazo,
  textoRechazoCorto,
  textoSinConexion,
  type DestinosDelInventario,
  type InventarioParaCierre,
} from './inventario/reglas'
import { SIN_PERMISO_UBICACION, SIN_POSICION, SIN_UBICACION, textoUbicacionAlIniciar } from './inventario/camara'
import type { CambioGuardado } from './inventario/almacen'

const elemento = (e: Partial<InventarioParaCierre['espacios'][number]['elementos'][number]>) => ({
  id: 'el-1',
  nombre: 'Piso',
  estado: null,
  limpieza: null,
  revisado: false,
  fotos: 0,
  ...e,
})

const conElemento = (e: Parameters<typeof elemento>[0], comparativo = false): InventarioParaCierre => ({
  comparativo,
  espacios: [{ id: 'es-1', nombre: 'Sala', fotos: 3, elementos: [elemento(e)] }],
  contadores: [],
  llaves: [],
})

test('qué le falta a un elemento sin revisar: la limpieza, el estado o revisarlo', () => {
  assert.equal(faltaParaRevisar({ estado: 'bueno', limpieza: null }), 'falta la limpieza')
  assert.equal(faltaParaRevisar({ estado: null, limpieza: 'limpio' }), 'falta el estado')
  assert.equal(faltaParaRevisar({ estado: null, limpieza: null }), 'sin revisar')
  // Los dos precargados del último inventario en firme, sin confirmar (3.4).
  assert.equal(faltaParaRevisar({ estado: 'bueno', limpieza: 'limpio' }), 'sin revisar')
  // SALIDA e INSPECCION: se marca frente a la entrada, sin estado ni limpieza propios.
  assert.equal(faltaParaRevisar({ estado: 'bueno', limpieza: null }, true), 'sin revisar')
})

test('el pendiente de un elemento dice lo mismo que el elemento', () => {
  const texto = (e: Parameters<typeof elemento>[0], comparativo = false) =>
    pendientesDeCierre(conElemento(e, comparativo), 3).map((p) => p.texto)
  assert.deepEqual(texto({ estado: 'regular' }), ['Sala · Piso: falta la limpieza'])
  assert.deepEqual(texto({ limpieza: 'requiere_limpieza' }), ['Sala · Piso: falta el estado'])
  assert.deepEqual(texto({}), ['Sala · Piso: sin revisar'])
  assert.deepEqual(texto({ estado: 'bueno', limpieza: 'limpio' }), ['Sala · Piso: sin revisar'])
  assert.deepEqual(texto({}, true), ['Sala · Piso: sin revisar'])
  // Revisado y bueno/limpio: nada pendiente.
  assert.deepEqual(texto({ estado: 'bueno', limpieza: 'limpio', revisado: true }), [])
  const p = pendientesDeCierre(conElemento({ estado: 'bueno' }), 3)[0]
  assert.equal(p.tipo, 'elemento_sin_revisar')
  assert.equal(p.elemento_id, 'el-1')
})

test('un contador incompleto dice que se quite si el inmueble no lo tiene (salvo el de la entrada)', () => {
  const inv = (c: Partial<InventarioParaCierre['contadores'][number]>): InventarioParaCierre => ({
    espacios: [],
    contadores: [{ id: 'c-1', tipo: 'gas', numero_medidor: null, lectura: null, fotos: 0, ...c }],
    llaves: [],
  })
  assert.deepEqual(pendientesDeCierre(inv({}), 3), [
    {
      tipo: 'contador_incompleto',
      texto: 'Contador de gas: falta el número de medidor, la lectura y la foto. Si el inmueble no tiene este contador, quítelo.',
      contador_id: 'c-1',
    },
  ])
  assert.equal(
    pendientesDeCierre(inv({ tipo: 'energia', numero_medidor: 'M-1', lectura: 120 }), 3)[0].texto,
    'Contador de energía: falta la foto. Si el inmueble no tiene este contador, quítelo.',
  )
  // En la SALIDA y la INSPECCION el de la entrada no se quita: se registra su lectura de hoy.
  assert.equal(
    pendientesDeCierre({ ...inv({ numero_medidor: 'M-1', fotos: 1, de_la_entrada: true }), comparativo: true }, 3)[0].texto,
    'Contador de gas: falta la lectura',
  )
  assert.deepEqual(pendientesDeCierre(inv({ numero_medidor: 'M-1', lectura: 0, fotos: 1 }), 3), [])
})

test('la franja sin señal cabe en una línea, en singular o plural', () => {
  assert.equal(textoSinConexion({ cambios: 0, fotos: 0 }), 'Sin conexión')
  assert.equal(textoSinConexion({ cambios: 1, fotos: 0 }), 'Sin conexión · 1 cambio guardado en este celular')
  assert.equal(textoSinConexion({ cambios: 3, fotos: 0 }), 'Sin conexión · 3 cambios guardados en este celular')
  assert.equal(textoSinConexion({ cambios: 0, fotos: 1 }), 'Sin conexión · 1 foto guardada en este celular')
  assert.equal(textoSinConexion({ cambios: 0, fotos: 4 }), 'Sin conexión · 4 fotos guardadas en este celular')
  assert.equal(textoSinConexion({ cambios: 1, fotos: 1 }), 'Sin conexión · 1 cambio y 1 foto guardados en este celular')
  assert.equal(textoSinConexion({ cambios: 2, fotos: 5 }), 'Sin conexión · 2 cambios y 5 fotos guardados en este celular')
  assert.equal(
    textoSinConexion({ cambios: 1, fotos: 0 }, 'Cofianza no responde'),
    'Cofianza no responde · 1 cambio guardado en este celular',
  )
})

test('lo que otro celular cambió después: se cuenta y se dice en singular o plural', () => {
  const r = {
    elementos: { aplicados: 3, descartados: ['a', 'b'], no_encontrados: [] },
    contadores: { aplicados: 0, descartados: ['c'], no_encontrados: ['q'] },
    llaves: { aplicados: 1, descartados: [] },
    quitados: { contadores: 0, llaves: 0, fotos: 0 },
  }
  assert.equal(contarDescartados(r), 4)
  assert.equal(contarDescartados({}), 0)
  assert.equal(textoDescartados(1), 'Otro celular cambió o quitó 1 dato después que este: quedó lo último que se guardó.')
  assert.equal(textoDescartados(3), 'Otro celular cambió o quitó 3 datos después que este: quedó lo último que se guardó.')
})

test('textos de estado y avisos', () => {
  // 6.6: EN_OBSERVACIONES = firmado, con el plazo de observaciones corriendo.
  assert.equal(NOMBRE_ESTADO_INVENTARIO.en_observaciones, 'Firmado · plazo de observaciones')
  assert.equal(SIN_LLAVES_ENTRADA, 'Sin llaves registradas: en la salida no habrá con qué compararlas.')
})

test('envío: solo lo creado en este celular va como nuevo (lo que otro celular quitó no se revive)', async () => {
  const { armarEnvios } = await import('./inventario/sincronizar')
  const contador = { id: 'k-1', tipo: 'agua' as const, numero_medidor: null, lectura: 1, editado_en: '2026-12-14T14:00:00.000Z' }
  const llave = { id: 'l-1', tipo: 'llave' as const, descripcion: null, cantidad: 1, editado_en: '2026-12-14T14:00:00.000Z' }
  const [envio] = armarEnvios([
    { clave: 'a', inventario_id: 'inv', tipo: 'contador', datos: contador, creado_en: '2026-12-14T13:59:00.000Z' },
    { clave: 'b', inventario_id: 'inv', tipo: 'llave', datos: llave },
  ])
  assert.equal(envio.cuerpo.contadores[0].nuevo, true)
  assert.equal(envio.cuerpo.llaves[0].nuevo, false)
})

test('7.7: la corrección deja una diferencia como estaba o la quita; cambiarla por otra es agregar una nueva (igual que la API)', () => {
  assert.equal(diferenciaCambiada('dano', 'dano'), null)
  assert.equal(diferenciaCambiada('desgaste_normal', 'dano'), null)
  assert.equal(diferenciaCambiada('dano', null), null)
  assert.equal(
    diferenciaCambiada('suciedad', 'dano'),
    'la salida que corrige lo tenía como daño: márquelo otra vez «Daño», o «Igual» o «Desgaste normal»',
  )
})

const destinos: DestinosDelInventario = {
  espacios: [
    {
      nombre: 'Cocina',
      fotos: [{ id: 'fe' }],
      elementos: [{ id: 'el-puerta', nombre: 'Puerta', fotos: [{ id: 'fp' }] }],
    },
  ],
  contadores: [{ id: 'c-agua', tipo: 'agua', numero_medidor: null, fotos: [] }],
  llaves: [{ id: 'l-1', tipo: 'llave', descripcion: 'Puerta principal', fotos: [] }],
}
const editado = '2026-12-16T10:00:00.000Z'
const cambio = (c: Omit<CambioGuardado, 'clave' | 'inventario_id'>) =>
  ({ clave: `inv|${c.tipo}|${c.datos.id}`, inventario_id: 'inv', ...c }) as CambioGuardado

test('lo que Cofianza no aceptó se nombra como lo ve la persona', () => {
  const nombres = nombresDeCambios(
    [
      cambio({ tipo: 'contador', datos: { id: 'c-agua', tipo: 'agua', numero_medidor: '1', lectura: 1, editado_en: editado } }),
      cambio({
        tipo: 'elemento',
        datos: { id: 'el-puerta', estado: 'bueno', limpieza: 'limpio', cantidad: 1, observacion: null, revisado: true, editado_en: editado },
      }),
      cambio({ tipo: 'contador', datos: { id: 'c-nuevo', tipo: 'gas', numero_medidor: null, lectura: null, editado_en: editado } }),
      cambio({ tipo: 'llave', datos: { id: 'l-nueva', tipo: 'control', descripcion: null, cantidad: 0, editado_en: editado } }),
      cambio({ tipo: 'quitar_llave', datos: { id: 'l-1' } }),
      cambio({ tipo: 'quitar_foto', datos: { id: 'fp' } }),
      cambio({ tipo: 'quitar_foto', datos: { id: 'otra' } }),
    ],
    destinos,
  )
  assert.deepEqual(nombres, [
    'Contador de agua',
    'Cocina · Puerta',
    'Contador de gas (nuevo)',
    'Controles (nuevos)',
    'Quitar llaves · Puerta principal',
    'Quitar una foto de Cocina · Puerta',
    'Quitar una foto',
  ])
})

test('al quitar lo no aceptado se dice qué se quita y, solo si las hay, qué fotos se van', () => {
  assert.equal(
    textoQuitarRechazo({ cambios: 1, nombres: ['Contador de agua'], todoElEnvio: false, fotos: 0, fotosDe: [] }),
    'Se quita de este celular el cambio de «Contador de agua»; queda como lo tiene Cofianza. No se puede deshacer.',
  )
  assert.equal(
    textoQuitarRechazo({ cambios: 2, nombres: ['Contador de agua', 'Cocina · Puerta'], todoElEnvio: false, fotos: 0, fotosDe: [] }),
    'Se quitan de este celular los cambios de «Contador de agua» y «Cocina · Puerta»; quedan como los tiene Cofianza. No se puede deshacer.',
  )
  assert.equal(
    textoQuitarRechazo({
      cambios: 1,
      nombres: ['Contador de gas (nuevo)'],
      todoElEnvio: false,
      fotos: 2,
      fotosDe: ['Contador de gas (nuevo)', 'Contador de gas (nuevo)'],
    }),
    'Se quita de este celular el cambio de «Contador de gas (nuevo)»; queda como lo tiene Cofianza. Se borran también 2 fotos de «Contador de gas (nuevo)». No se puede deshacer.',
  )
  assert.equal(
    textoQuitarRechazo({ cambios: 5, nombres: ['A', 'B', 'C', 'D', 'E'], todoElEnvio: true, fotos: 0, fotosDe: [] }),
    'No se pudo saber cuál falló, así que se quitan de este celular los 5 cambios de ese envío («A», «B», «C» y 2 más); quedan como los tiene Cofianza. No se puede deshacer.',
  )
  assert.equal(listaNombres(['A', 'A', 'B']), '«A» y «B»')
})

test('avisos de la captura: rechazo, cierre y hora del celular', () => {
  assert.equal(textoRechazoCorto(1), 'Cofianza no aceptó 1 cambio: vea abajo.')
  assert.equal(textoRechazoCorto(3), 'Cofianza no aceptó 3 cambios: vea abajo.')
  assert.equal(MOTIVO_CIERRE_RECHAZO, 'Quite primero lo que Cofianza no aceptó (arriba, en rojo).')
  assert.equal(
    textoHoraDudosa(1),
    '1 foto tiene la hora del celular fuera de lo esperado: revise la fecha y la hora de su celular.',
  )
  assert.equal(
    textoHoraDudosa(4),
    '4 fotos tienen la hora del celular fuera de lo esperado: revise la fecha y la hora de su celular.',
  )
})

test('antes de empezar: qué se pide para cerrar y firmar (la inspección no se firma: nada)', () => {
  assert.match(avisosAntesDeEmpezar('salida')[0], /Usted firma la salida.+«Mi cuenta»/)
  assert.deepEqual(avisosAntesDeEmpezar('inspeccion'), [])
  const captacion = avisosAntesDeEmpezar('captacion')
  const entrada = avisosAntesDeEmpezar('entrada')
  assert.equal(captacion.length, 3)
  assert.match(captacion[0], /inventario base/)
  assert.match(captacion[1], /contrato de mandato.+propietario/)
  assert.match(entrada[1], /correo y el celular del arrendatario.+no está en la plataforma/)
  assert.equal(entrada[2], captacion[2])
})

test('la guía de la captura: comparar en la salida y la inspección, y firmar solo lo que se firma', () => {
  assert.match(guiaDeCaptura('captacion'), /marque el estado y la limpieza.+cerrarlo y enviarlo a firmar\.$/)
  assert.match(guiaDeCaptura('entrada'), /enviarlo a firmar\.$/)
  assert.match(guiaDeCaptura('salida'), /frente a la entrada.+enviarlo a firmar\.$/)
  assert.match(guiaDeCaptura('inspeccion'), /frente a la entrada.+aquí podrá cerrarlo\.$/)
})

test('el avance suma los elementos de todos los espacios', () => {
  const e = (...revisados: boolean[]) => ({ elementos: revisados.map((revisado) => ({ revisado })) })
  assert.equal(textoAvance([e(true, false), e(true)]), 'Lleva 2 de 3 elementos revisados.')
  assert.equal(textoAvance([e(false)]), 'Lleva 0 de 1 elemento revisado.')
  assert.equal(textoAvance([e()]), null)
})

test('al cerrar: la corrección dice qué versión reemplaza y la salida, que no se agregan diferencias', () => {
  assert.doesNotMatch(avisosDeCierre('entrada', null).cambio, /reemplaza|diferencias/)
  assert.match(avisosDeCierre('entrada', 1).cambio, /reemplaza la versión 1; las dos se conservan/)
  assert.match(avisosDeCierre('salida', null).cambio, /no se pueden agregar otras\.$/)
})

test('sin ubicación al empezar se dice que no se inició, no que no se pueden tomar fotos', () => {
  const textos = [SIN_PERMISO_UBICACION, SIN_POSICION, SIN_UBICACION, 'otro'].map(textoUbicacionAlIniciar)
  assert.equal(new Set(textos).size, 4)
  for (const t of textos) {
    assert.match(t, /^No se pudo iniciar el inventario: /)
    assert.doesNotMatch(t, /foto/)
  }
})
