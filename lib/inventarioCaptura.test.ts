/** Módulo de inventario v1.1, numerales 3.4, 5.1, 5.7, 6.6 y 7: reglas y textos de la captura en el celular (node:test). */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  NOMBRE_ESTADO_INVENTARIO,
  SIN_LLAVES_ENTRADA,
  contarDescartados,
  diferenciaCambiada,
  faltaParaRevisar,
  pendientesDeCierre,
  textoDescartados,
  textoSinConexion,
  type InventarioParaCierre,
} from './inventario/reglas'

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
