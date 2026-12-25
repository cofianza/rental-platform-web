/**
 * Pruebas de lib/integracionNuby (node:test). Correr con: npx tsx --test lib/integracionNuby.test.ts
 * Datos ficticios: la dirección de ejemplo es mi-inmobiliaria.nuby.app.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  NUBY_ORG_CERRADA,
  accionPilotoNuby,
  avisoPilotoNuby,
  baseIntegracionNuby,
  cifrasDeResumen,
  cuantosMas,
  desenlaceDeCopia,
  dialogoPilotoNuby,
  estadoDesconectado,
  estadoPilotoNuby,
  etiquetaCampoDiferencia,
  etiquetaEstadoCandidato,
  etiquetaEstadoNuby,
  idClienteOculto,
  instanciaNubyValida,
  leerErrorNuby,
  limpiarInstanciaNuby,
  marcarSincronizando,
  normalizarEstadoNuby,
  prepararCredencialesNuby,
  sigueSincronizando,
  textoMotivoNoTraido,
  textoYMas,
  listaDeCodigosNuby,
  FOTOS_POR_INMUEBLE_NUBY,
  HORAS_PARA_RETIRAR_NUBY,
  MENSAJE_NUBY_OCUPADO,
  textoHorasNuby,
  validarCredencialesNuby,
  valorDiferencia,
} from './integracionNuby'
import { ERROR_MESSAGES } from './constants'
import type { EstadoIntegracionNuby } from '@/types/integracionNuby'

const estadoConectado = (sincronizando = false): EstadoIntegracionNuby => ({
  habilitada: true,
  sincronizacion_automatica: true,
  fotos_por_inmueble: 10,
  horas_para_retirar: 12,
  conectada: true,
  integracion: {
    instancia: 'mi-inmobiliaria.nuby.app',
    client_id_final: 'a1b2',
    estado: 'activa',
    conectada_en: '2026-01-15T15:00:00.000Z',
    conectada_por_nombre: null,
    // `ultimo_intento_en` es cuándo EMPEZÓ el intento; `ultima_sincronizacion_en`, cuándo TERMINÓ bien.
    ultima_sincronizacion_en: '2026-01-16T15:00:00.000Z',
    ultima_revision_completa_en: null,
    ultimo_intento_en: '2026-01-16T14:58:30.000Z',
    ultimo_error: null,
    sincronizando,
    resumen: {
      modo: 'incremental',
      terminado_en: '2026-01-16T15:00:00.000Z',
      leidos: 40,
      en_arriendo: 12,
      creados: 3,
      actualizados: 2,
      vinculados: 1,
      sin_cambios: 5,
      protegidos: 1,
      no_activas: 4,
      codigo_repetido: 1,
      no_traidos: 0,
      fotos_copiadas: 18,
      ausentes: 0,
      estados_en_duda: 0,
      codigos_en_duda: [],
      retirados_de_vitrina: 0,
      fotos_sin_espacio: false,
    },
  },
  totales: { vinculados: 11, codigo_repetido: 1, no_traidos: 2, con_diferencias: 1, ausentes: 0 },
  pendientes: {
    codigo_repetido: [{ codigo: 'A-01', titulo: null, direccion: null, motivo: null, candidatos: [] }],
    no_traidos: [{ codigo: 'A-02', titulo: null, motivo: 'sin_canon', detalle: null }],
    con_diferencias: [],
  },
})

test('la ruta base depende de quién opera', () => {
  assert.equal(baseIntegracionNuby({ tipo: 'titular' }), '/inmobiliaria/integraciones/nuby')
  assert.equal(
    baseIntegracionNuby({ tipo: 'admin', orgId: '00000000-0000-4000-8000-000000000001' }),
    '/admin/inmobiliarias/00000000-0000-4000-8000-000000000001/integraciones/nuby',
  )
})

test('la dirección pegada queda en el dominio solo', () => {
  const casos: Array<[string, string]> = [
    ['mi-inmobiliaria.nuby.app', 'mi-inmobiliaria.nuby.app'],
    ['https://mi-inmobiliaria.nuby.app/', 'mi-inmobiliaria.nuby.app'],
    ['  HTTPS://Mi-Inmobiliaria.Nuby.App/login?next=/inicio#arriba  ', 'mi-inmobiliaria.nuby.app'],
    ['http://mi-inmobiliaria.arrendasoft.co:443/admin/', 'mi-inmobiliaria.arrendasoft.co'],
    ['mi-inmobiliaria.nuby.app:443', 'mi-inmobiliaria.nuby.app'],
    ['//mi-inmobiliaria.nuby.app///', 'mi-inmobiliaria.nuby.app'],
    ['\tmi-inmobiliaria.nuby.app\n', 'mi-inmobiliaria.nuby.app'],
    ['mi-inmobiliaria.nuby.app /login', 'mi-inmobiliaria.nuby.app'],
    ['mi-inmobiliaria.nuby.app.', 'mi-inmobiliaria.nuby.app'],
    ['https://usuario@mi-inmobiliaria.nuby.app', 'mi-inmobiliaria.nuby.app'],
    ['', ''],
    ['   ', ''],
    ['https://', ''],
  ]
  for (const [entrada, esperado] of casos) assert.equal(limpiarInstanciaNuby(entrada), esperado, JSON.stringify(entrada))
})

test('los espacios invisibles del copiar y pegar se quitan', () => {
  // U+200B (ancho cero), U+200C, U+200D, U+2060 y U+FEFF (BOM), pegados en cualquier parte.
  assert.equal(limpiarInstanciaNuby('\u200Bmi-inmobiliaria.nuby.app\u200B'), 'mi-inmobiliaria.nuby.app')
  assert.equal(limpiarInstanciaNuby('\uFEFFhttps://mi-inmo\u200Cbiliaria.nuby\u200D.app\u2060/'), 'mi-inmobiliaria.nuby.app')
  assert.equal(instanciaNubyValida(limpiarInstanciaNuby('mi-inmobiliaria.nuby.app\u200B')), true)
})

test('un espacio en medio no se une en silencio: queda y la validación lo señala', () => {
  assert.equal(limpiarInstanciaNuby(' mi inmobiliaria.nuby.app '), 'mi inmobiliaria.nuby.app')
  assert.equal(limpiarInstanciaNuby('mi-inmobiliaria .nuby.app\n'), 'mi-inmobiliaria .nuby.app')
  assert.equal(instanciaNubyValida('mi inmobiliaria.nuby.app'), false)
})

test('limpiar una dirección ya limpia no la cambia', () => {
  const limpia = limpiarInstanciaNuby('https://mi-inmobiliaria.nuby.app/')
  assert.equal(limpiarInstanciaNuby(limpia), limpia)
})

test('solo valen subdominios de nuby.app y arrendasoft.co', () => {
  for (const ok of ['mi-inmobiliaria.nuby.app', 'mi-inmobiliaria.arrendasoft.co', 'sede2.mi-inmobiliaria.nuby.app', 'a.nuby.app']) {
    assert.equal(instanciaNubyValida(ok), true, ok)
  }
  for (const mal of [
    '',
    'nuby.app',
    '.nuby.app',
    'mi-inmobiliaria',
    'mi-inmobiliaria.com',
    'mi-inmobiliaria-nuby.app',
    'mi-inmobiliaria.nuby.app.ejemplo.com',
    'mi_inmobiliaria.nuby.app',
    '-mi.nuby.app',
    'https://mi-inmobiliaria.nuby.app',
    'mi-inmobiliaria.nuby.app/login',
    'mi inmobiliaria.nuby.app',
    'mi-inmobiliaria.nuby.app\u200B',
    'compañia.nuby.app',
    'mi-.nuby.app',
    'mi..nuby.app',
  ]) {
    assert.equal(instanciaNubyValida(mal), false, mal)
  }
})

test('la dirección sigue la regla de la API: etiquetas de hasta 63 caracteres y 200 en total', () => {
  const etiqueta = (n: number) => 'a'.repeat(n)
  assert.equal(instanciaNubyValida(`${etiqueta(63)}.nuby.app`), true)
  assert.equal(instanciaNubyValida(`${etiqueta(64)}.nuby.app`), false)

  const de200 = `${etiqueta(63)}.${etiqueta(63)}.${etiqueta(63)}.nuby.app`
  const de201 = `${etiqueta(63)}.${etiqueta(63)}.${etiqueta(62)}.a.nuby.app`
  assert.equal(de200.length, 200)
  assert.equal(de201.length, 201)
  assert.equal(instanciaNubyValida(de200), true)
  // Cada etiqueta es válida: lo único que sobra es el largo total.
  assert.equal(instanciaNubyValida(de201), false)
})

test('las credenciales se envían limpias', () => {
  assert.deepEqual(
    prepararCredencialesNuby({ instancia: ' https://Mi-Inmobiliaria.nuby.app/ ', client_id: ' cliente-de-prueba \n', client_secret: '\tclave-de-prueba ' }),
    { instancia: 'mi-inmobiliaria.nuby.app', client_id: 'cliente-de-prueba', client_secret: 'clave-de-prueba' },
  )
})

test('el formulario pide los tres datos y una dirección de nuby', () => {
  assert.deepEqual(validarCredencialesNuby({ instancia: 'https://mi-inmobiliaria.nuby.app/', client_id: 'cliente', client_secret: 'clave' }), {})

  const vacio = validarCredencialesNuby({ instancia: ' ', client_id: '', client_secret: '  ' })
  assert.deepEqual(Object.keys(vacio).sort(), ['client_id', 'client_secret', 'instancia'])

  const otraDireccion = validarCredencialesNuby({ instancia: 'mi-inmobiliaria.com', client_id: 'cliente', client_secret: 'clave' })
  assert.deepEqual(Object.keys(otraDireccion), ['instancia'])
  assert.match(otraDireccion.instancia ?? '', /\.nuby\.app/)
  assert.match(otraDireccion.instancia ?? '', /\.arrendasoft\.co/)
})

test('el error de la dirección dice qué corregir', () => {
  const error = (instancia: string) => validarCredencialesNuby({ instancia, client_id: 'cliente', client_secret: 'clave' }).instancia
  const dominio = 'La dirección debe terminar en .nuby.app o .arrendasoft.co (por ejemplo, mi-inmobiliaria.nuby.app).'
  const caracteres = 'La dirección solo puede llevar letras, números, guiones y puntos.'
  const forma = 'La dirección no es válida. Revise que esté completa, como mi-inmobiliaria.nuby.app.'

  assert.equal(error('mi-inmobiliaria.com'), dominio)
  assert.equal(error('nuby.app'), dominio)
  // Termina en el dominio pero lleva algo que no admite: espacio en medio, «ñ», «_».
  assert.equal(error('mi inmobiliaria.nuby.app'), caracteres)
  assert.equal(error('compañia.nuby.app'), caracteres)
  assert.equal(error('mi_inmobiliaria.nuby.app'), caracteres)
  // Solo caracteres válidos, pero mal formada o demasiado larga.
  assert.equal(error(`${'a'.repeat(64)}.nuby.app`), forma)
  assert.equal(error(`${'a'.repeat(63)}.${'a'.repeat(63)}.${'a'.repeat(62)}.a.nuby.app`), forma)
  assert.equal(error('-mi.nuby.app'), forma)
  // Un espacio invisible pegado no es un error: se quita al limpiar.
  assert.equal(error('mi-inmobiliaria.nuby.app\u200B'), undefined)
})

test('el ID de cliente se muestra oculto salvo el final', () => {
  assert.equal(idClienteOculto('a1b2'), '••••a1b2')
  assert.equal(idClienteOculto(null), '••••')
})

test('etiquetas del estado de la conexión', () => {
  assert.equal(etiquetaEstadoNuby('activa'), 'Activa')
  assert.equal(etiquetaEstadoNuby('error'), 'Con error')
  assert.equal(etiquetaEstadoNuby('pausada'), 'Pausada')
  assert.equal(etiquetaEstadoNuby('otro'), 'otro')
})

test('un estado completo pasa igual por la normalización', () => {
  const completo = estadoConectado(true)
  assert.deepEqual(normalizarEstadoNuby(completo), completo)
})

test('si la API omite totales o listas, la pantalla recibe vacíos', () => {
  const incompleto = { habilitada: true, sincronizacion_automatica: false, conectada: false } as unknown as EstadoIntegracionNuby
  assert.deepEqual(normalizarEstadoNuby(incompleto), {
    habilitada: true,
    sincronizacion_automatica: false,
    conectada: false,
    fotos_por_inmueble: 10,
    horas_para_retirar: 12,
    integracion: null,
    totales: { vinculados: 0, codigo_repetido: 0, no_traidos: 0, con_diferencias: 0, ausentes: 0 },
    pendientes: { codigo_repetido: [], no_traidos: [], con_diferencias: [] },
  })

  const sinCandidatos = {
    ...estadoConectado(),
    pendientes: {
      codigo_repetido: [{ codigo: 'A-01', titulo: null, direccion: null }],
      con_diferencias: [{ codigo: 'A-03', inmueble_id: '00000000-0000-4000-8000-000000000002', direccion: null }],
    },
  } as unknown as EstadoIntegracionNuby
  const n = normalizarEstadoNuby(sinCandidatos)
  assert.deepEqual(n.pendientes.codigo_repetido[0].candidatos, [])
  assert.deepEqual(n.pendientes.con_diferencias[0].diferencias, [])
  assert.deepEqual(n.pendientes.no_traidos, [])
})

test('el motivo de un código por confirmar queda en null si no viene y se conserva si viene', () => {
  const conPendientes = (codigo_repetido: unknown[]) =>
    ({ ...estadoConectado(), pendientes: { codigo_repetido, no_traidos: [], con_diferencias: [] } }) as unknown as EstadoIntegracionNuby
  const candidato = { inmueble_id: '00000000-0000-4000-8000-000000000004', codigo: 'A-07', direccion: 'Calle 9 # 8-7', ciudad: 'Bogotá', estado: 'disponible' }

  // Una API anterior no manda el campo.
  const sinMotivo = normalizarEstadoNuby(conPendientes([{ codigo: 'A-01', titulo: null, direccion: null, candidatos: [] }]))
  assert.equal(sinMotivo.pendientes.codigo_repetido[0].motivo, null)

  // Mismo código, otra dirección: un solo candidato que la copia no vinculó sola.
  const conMotivo = normalizarEstadoNuby(
    conPendientes([{ codigo: 'A-07', titulo: null, direccion: 'Carrera 1 # 2-3', motivo: 'direccion_distinta', candidatos: [candidato] }]),
  )
  assert.equal(conMotivo.pendientes.codigo_repetido[0].motivo, 'direccion_distinta')
  assert.deepEqual(conMotivo.pendientes.codigo_repetido[0].candidatos, [candidato])
})

test('si el resumen llega sin las cifras nuevas, cuentan como 0', () => {
  const completo = estadoConectado()
  const resumenViejo: Record<string, unknown> = { ...completo.integracion!.resumen }
  delete resumenViejo.no_activas
  delete resumenViejo.codigo_repetido
  const viejo = { ...completo, integracion: { ...completo.integracion, resumen: resumenViejo } } as unknown as EstadoIntegracionNuby
  const resumen = normalizarEstadoNuby(viejo).integracion!.resumen!
  assert.equal(resumen.no_activas, 0)
  assert.equal(resumen.codigo_repetido, 0)
  assert.equal(resumen.leidos, 40)
  assert.equal(resumen.modo, 'incremental')
})

test('los estados en duda quedan en 0 si no vienen y se conservan si vienen', () => {
  const completo = estadoConectado()
  const conResumen = (resumen: Record<string, unknown>) =>
    ({ ...completo, integracion: { ...completo.integracion, resumen } }) as unknown as EstadoIntegracionNuby

  // Una API anterior no manda el campo.
  const sinCampo: Record<string, unknown> = { ...completo.integracion!.resumen }
  delete sinCampo.estados_en_duda
  assert.equal(normalizarEstadoNuby(conResumen(sinCampo)).integracion!.resumen!.estados_en_duda, 0)
  assert.equal(normalizarEstadoNuby(conResumen({ ...sinCampo, estados_en_duda: null })).integracion!.resumen!.estados_en_duda, 0)

  // Si viene, se conserva.
  const conDuda = normalizarEstadoNuby(conResumen({ ...sinCampo, estados_en_duda: 14 })).integracion!.resumen!
  assert.equal(conDuda.estados_en_duda, 14)
  // Y no entra a la tabla de cifras: tiene su propio aviso.
  assert.equal(cifrasDeResumen(conDuda).some((c) => (c.clave as string) === 'estados_en_duda'), false)
  assert.equal(cifrasDeResumen(conDuda).some((c) => (c.clave as string) === 'codigos_en_duda' || (c.clave as string) === 'fotos_sin_espacio'), false)
  assert.equal(cifrasDeResumen(conDuda).length, 13)
})

test('sigue sincronizando solo si está conectada y la API lo dice', () => {
  assert.equal(sigueSincronizando(null), false)
  assert.equal(sigueSincronizando(estadoConectado(false)), false)
  assert.equal(sigueSincronizando(estadoConectado(true)), true)
  assert.equal(sigueSincronizando({ ...estadoConectado(true), conectada: false }), false)
  assert.equal(sigueSincronizando({ ...estadoConectado(), integracion: null }), false)
})

test('al lanzar la copia se marca en curso sin tocar el estado original', () => {
  const antes = estadoConectado(false)
  const despues = marcarSincronizando(antes)
  assert.equal(despues?.integracion?.sincronizando, true)
  assert.equal(antes.integracion?.sincronizando, false)
  assert.equal(marcarSincronizando(null), null)
  const sinConexion = { ...estadoConectado(), conectada: false, integracion: null }
  assert.equal(marcarSincronizando(sinConexion), sinConexion)
})

// Lo que había al empezar a seguir la copia y lo que hay ahora (`ultimo_intento_en` cambió: hubo una copia nueva).
const seguida = (cambios: Partial<Parameters<typeof desenlaceDeCopia>[0]>) =>
  desenlaceDeCopia({
    ultimaCopiaAlEmpezar: '2026-01-16T15:00:00.000Z',
    ultimaCopiaAhora: '2026-01-16T15:00:00.000Z',
    ultimoIntentoAlEmpezar: '2026-01-16T15:00:00.000Z',
    ultimoIntentoAhora: '2026-01-16T18:00:00.000Z',
    ultimoErrorAlEmpezar: null,
    ultimoError: null,
    ...cambios,
  })

test('la copia terminó bien si cambió la fecha de la última copia', () => {
  const despues = '2026-01-16T18:02:10.000Z'
  assert.equal(seguida({ ultimaCopiaAhora: despues }), 'bien')
  // La primera copia de la conexión: antes no había ninguna.
  assert.equal(seguida({ ultimaCopiaAlEmpezar: null, ultimaCopiaAhora: despues }), 'bien')
  // Terminó bien aunque quede un error viejo sin limpiar: manda la fecha.
  assert.equal(seguida({ ultimaCopiaAhora: despues, ultimoError: 'nuby no respondió.' }), 'bien')
})

test('si la fecha no cambió y hay error, la copia falló', () => {
  assert.equal(seguida({ ultimoError: 'nuby no respondió.' }), 'error')
  assert.equal(seguida({ ultimaCopiaAlEmpezar: null, ultimaCopiaAhora: null, ultimoError: 'nuby no respondió.' }), 'error')
  // Una copia que ya corría al empezar a seguirla (mismo intento) y deja un error nuevo.
  assert.equal(seguida({ ultimoIntentoAhora: '2026-01-16T15:00:00.000Z', ultimoError: 'nuby no respondió.' }), 'error')
})

test('si la fecha no cambió y no hay error, la copia se interrumpió (no se dice que terminó)', () => {
  // Un despliegue de la API cortó la copia: `sincronizando` vuelve a false sin error ni fecha nueva.
  assert.equal(seguida({}), 'interrumpida')
  assert.equal(seguida({ ultimaCopiaAlEmpezar: null, ultimaCopiaAhora: null }), 'interrumpida')
  assert.equal(seguida({ ultimaCopiaAhora: null, ultimoError: '' }), 'interrumpida')
})

test('si no cambió nada (ni el intento ni el error), no era una copia: un vínculo o un cambio de credenciales en otra pestaña; no se avisa nada', () => {
  const mismoIntento = { ultimoIntentoAhora: '2026-01-16T15:00:00.000Z' }
  assert.equal(seguida(mismoIntento), 'sin_cambios')
  // Un error viejo que sigue ahí no se presenta como si fuera de ahora.
  assert.equal(seguida({ ...mismoIntento, ultimoErrorAlEmpezar: 'nuby no respondió.', ultimoError: 'nuby no respondió.' }), 'sin_cambios')
  assert.equal(seguida({ ...mismoIntento, ultimoErrorAlEmpezar: '', ultimoError: null }), 'sin_cambios')
  assert.equal(seguida({ ultimoIntentoAlEmpezar: null, ultimoIntentoAhora: null }), 'sin_cambios')
})

test('al desconectar no quedan conexión ni pendientes, y se conserva lo de la plataforma', () => {
  const d = estadoDesconectado({ ...estadoConectado(true), sincronizacion_automatica: false })
  assert.equal(d.conectada, false)
  assert.equal(d.integracion, null)
  assert.equal(d.habilitada, true)
  assert.equal(d.sincronizacion_automatica, false)
  assert.deepEqual(d.totales, { vinculados: 0, codigo_repetido: 0, no_traidos: 0, con_diferencias: 0, ausentes: 0 })
  assert.deepEqual(d.pendientes, { codigo_repetido: [], no_traidos: [], con_diferencias: [] })
  assert.equal(sigueSincronizando(d), false)
})

test('el resumen de la copia sale completo, en orden y con cifras', () => {
  const resumen = estadoConectado().integracion!.resumen!
  const cifras = cifrasDeResumen(resumen)
  assert.deepEqual(
    cifras.map((c) => c.clave),
    [
      'leidos',
      'en_arriendo',
      'creados',
      'actualizados',
      'vinculados',
      'sin_cambios',
      'protegidos',
      'retirados_de_vitrina',
      'no_activas',
      'codigo_repetido',
      'no_traidos',
      'ausentes',
      'fotos_copiadas',
    ],
  )
  assert.equal(cifras.find((c) => c.clave === 'fotos_copiadas')?.valor, 18)
  assert.deepEqual(cifras.find((c) => c.clave === 'no_activas'), {
    clave: 'no_activas',
    etiqueta: 'No se crearon (no están «Activa» en nuby)',
    valor: 4,
  })
  assert.deepEqual(cifras.find((c) => c.clave === 'codigo_repetido'), { clave: 'codigo_repetido', etiqueta: 'Con código repetido', valor: 1 })
  assert.ok(cifras.every((c) => c.etiqueta.length > 0 && Number.isFinite(c.valor)))
  // Una cifra que no llegó cuenta como 0, no como «NaN».
  const incompleto = { ...resumen, creados: undefined as unknown as number }
  assert.equal(cifrasDeResumen(incompleto).find((c) => c.clave === 'creados')?.valor, 0)
})

test('cada motivo de «no se trajo» tiene su texto', () => {
  assert.equal(textoMotivoNoTraido('sin_canon'), 'No tiene canon de arriendo.')
  assert.equal(textoMotivoNoTraido('sin_direccion', null), 'No tiene dirección.')
  assert.equal(textoMotivoNoTraido('sin_municipio'), 'No tiene municipio.')
  // La regla completa del código (empieza por letra o número; letras sin tilde, números, espacios, - y _; hasta 30).
  assert.match(textoMotivoNoTraido('codigo_invalido'), /empezar por una letra o un número/)
  assert.match(textoMotivoNoTraido('codigo_invalido'), /guiones bajos \(_\)/)
  assert.match(textoMotivoNoTraido('codigo_invalido'), /hasta 30 caracteres/)
  assert.match(textoMotivoNoTraido('texto_con_enlaces'), /dirección o la ciudad de este inmueble.*un espacio después del punto en nuby/)
  assert.equal(textoMotivoNoTraido('datos_no_validos'), 'Cofianza no pudo guardar este inmueble con los datos que tiene en nuby.')
  assert.equal(textoMotivoNoTraido('datos_no_validos', '  '), 'Cofianza no pudo guardar este inmueble con los datos que tiene en nuby.')
  // Si la API explica cuál dato, se muestra su explicación.
  assert.equal(textoMotivoNoTraido('datos_no_validos', 'El área del inmueble no es un número.'), 'El área del inmueble no es un número.')
})

test('el tipo sin equivalente nombra el tipo de nuby y dice por dónde escribirle a Cofianza; los demás motivos no usan el detalle', () => {
  assert.equal(
    textoMotivoNoTraido('clase_sin_equivalente', 'Parqueadero'),
    'Su tipo de inmueble en nuby («Parqueadero») no tiene equivalente en Cofianza. Escríbale a Cofianza por WhatsApp al +57 301 916 3997 o a hola@cofianza.co para agregarlo.',
  )
  assert.equal(
    textoMotivoNoTraido('clase_sin_equivalente', '  '),
    'Su tipo de inmueble en nuby no tiene equivalente en Cofianza. Escríbale a Cofianza por WhatsApp al +57 301 916 3997 o a hola@cofianza.co para agregarlo.',
  )
  // Al administrador de Cofianza no se le pide escribirle a Cofianza.
  assert.equal(
    textoMotivoNoTraido('clase_sin_equivalente', 'Amoblado', true),
    'Su tipo de inmueble en nuby («Amoblado») no tiene equivalente en Cofianza. Para traerlo, el equipo técnico debe agregar ese tipo a la integración.',
  )
  assert.equal(textoMotivoNoTraido('sin_canon', 'dato interno'), 'No tiene canon de arriendo.')
})

test('un motivo que la web no conoce no rompe la lista', () => {
  assert.equal(textoMotivoNoTraido('motivo_nuevo', 'Explicación de la API'), 'Explicación de la API')
  assert.equal(textoMotivoNoTraido('motivo_nuevo', null), 'No se pudo traer.')
})

test('el estado de un candidato se dice como en el resto de la integración', () => {
  assert.equal(etiquetaEstadoCandidato('disponible'), 'Disponible')
  assert.equal(etiquetaEstadoCandidato('en_estudio'), 'En estudio')
  assert.equal(etiquetaEstadoCandidato('ocupado'), 'Arrendada o reservada')
  assert.equal(etiquetaEstadoCandidato('inactivo'), 'Inactiva')
  // Un estado que la web no conoce: sin etiqueta propia (se muestra el valor que llega).
  assert.equal(etiquetaEstadoCandidato('otro'), undefined)
})

test('«y N más» sale solo cuando la lista llegó recortada', () => {
  assert.equal(cuantosMas(25, 20), 5)
  assert.equal(cuantosMas(20, 20), 0)
  assert.equal(cuantosMas(3, 20), 0)
  assert.equal(cuantosMas(undefined, 2), 0)
  assert.equal(cuantosMas(null, 0), 0)
  assert.equal(textoYMas(5), 'y 5 más')
})

test('las diferencias se muestran con etiqueta y valor legibles', () => {
  assert.equal(etiquetaCampoDiferencia('canon'), 'Canon')
  assert.equal(etiquetaCampoDiferencia('estado'), 'Estado')
  assert.equal(etiquetaCampoDiferencia('otro'), 'otro')

  assert.equal(valorDiferencia('canon', '1500000'), '$1.500.000')
  assert.equal(valorDiferencia('canon', '1500000.00'), '$1.500.000')
  // Si la API ya lo manda con formato, no se toca.
  assert.equal(valorDiferencia('canon', '$1.500.000'), '$1.500.000')
  // El estado llega de la API ya con su etiqueta: se muestra tal cual.
  assert.equal(valorDiferencia('estado', 'Arrendada o reservada'), 'Arrendada o reservada')
  assert.equal(valorDiferencia('estado', 'Ya no está en arriendo'), 'Ya no está en arriendo')
  assert.equal(valorDiferencia('estado', ''), '—')
  assert.equal(valorDiferencia('canon', null), '—')
})

test('se muestra el mensaje de la API y se conserva el código', () => {
  const e = leerErrorNuby(
    { message: 'nuby rechazó el ID de cliente o la clave secreta.', code: 'NUBY_CREDENCIALES_RECHAZADAS', statusCode: 422 },
    'No pudimos conectar.',
  )
  assert.deepEqual(e, { mensaje: 'nuby rechazó el ID de cliente o la clave secreta.', code: 'NUBY_CREDENCIALES_RECHAZADAS', statusCode: 422 })
})

test('sin mensaje de la API se usa el texto por defecto', () => {
  assert.equal(leerErrorNuby({ message: '  ', statusCode: 502 }, 'No pudimos conectar.').mensaje, 'No pudimos conectar.')
  assert.equal(leerErrorNuby(null, 'No pudimos conectar.').mensaje, 'No pudimos conectar.')
})

test('el error de red de apiClient (statusCode 0) conserva su mensaje', () => {
  const e = leerErrorNuby({ message: 'Error de conexión.', code: 'NETWORK_ERROR', statusCode: 0 }, 'No pudimos conectar.')
  assert.deepEqual(e, { mensaje: 'Error de conexión.', code: 'NETWORK_ERROR', statusCode: 0 })
})

test('un error que no viene de la API no se muestra tal cual', () => {
  const e = leerErrorNuby(new TypeError("Cannot read properties of undefined (reading 'totales')"), 'No pudimos cargar la conexión con nuby.')
  assert.equal(e.mensaje, 'No pudimos cargar la conexión con nuby.')
})

test('en el 429 se muestra el mensaje de la API, que dice cuánto esperar', () => {
  const e = leerErrorNuby(
    { message: 'Acaba de correr una copia. Espere un minuto antes de lanzar otra.', code: 'NUBY_ESPERE', statusCode: 429 },
    'No pudimos iniciar la copia.',
  )
  assert.deepEqual(e, { mensaje: 'Acaba de correr una copia. Espere un minuto antes de lanzar otra.', code: 'NUBY_ESPERE', statusCode: 429 })
})

test('un 429 sin mensaje propio lleva el texto de respaldo, no el genérico del servidor', () => {
  const respaldo = 'Hizo muchos intentos seguidos. Espere unos minutos y vuelva a intentarlo.'
  // Sin cuerpo, apiClient deja su mensaje genérico de error en el servidor.
  assert.equal(leerErrorNuby({ message: ERROR_MESSAGES.SERVER_ERROR, code: 'UNKNOWN_ERROR', statusCode: 429 }, 'No pudimos iniciar la copia.').mensaje, respaldo)
  assert.equal(leerErrorNuby({ message: '  ', statusCode: 429 }, 'No pudimos iniciar la copia.').mensaje, respaldo)
  assert.equal(leerErrorNuby({ statusCode: 429 }, 'No pudimos iniciar la copia.').statusCode, 429)
})

test('un motivo vacío no se convierte en «sin canon»', () => {
  assert.equal(textoMotivoNoTraido(null), 'No se pudo traer.')
  assert.equal(textoMotivoNoTraido(null, 'Lo que explique la API'), 'Lo que explique la API')
})

test('la lista de códigos del freno: «A, B y C» o «A, B y N más»', () => {
  assert.equal(listaDeCodigosNuby([], 0), '')
  assert.equal(listaDeCodigosNuby(['A'], 1), 'A')
  assert.equal(listaDeCodigosNuby(['A', 'B', 'C'], 3), 'A, B y C')
  assert.equal(listaDeCodigosNuby(['A', 'B'], 30), 'A, B y 28 más')
})

test('cuántas fotos trae la copia: lo que diga la API; si no llega, la cifra de la API', () => {
  const sinCampo = { ...estadoConectado() } as Record<string, unknown>
  delete sinCampo.fotos_por_inmueble
  assert.equal(normalizarEstadoNuby(sinCampo as unknown as EstadoIntegracionNuby).fotos_por_inmueble, FOTOS_POR_INMUEBLE_NUBY)
  assert.equal(normalizarEstadoNuby({ ...estadoConectado(), fotos_por_inmueble: 8 }).fotos_por_inmueble, 8)
  assert.equal(FOTOS_POR_INMUEBLE_NUBY, 10)
})

test('tras cuántas horas sin aparecer en nuby se retira de la vitrina: lo que diga la API; si no llega, la cifra de la API', () => {
  const sinCampo = { ...estadoConectado() } as Record<string, unknown>
  delete sinCampo.horas_para_retirar
  assert.equal(normalizarEstadoNuby(sinCampo as unknown as EstadoIntegracionNuby).horas_para_retirar, HORAS_PARA_RETIRAR_NUBY)
  assert.equal(normalizarEstadoNuby({ ...estadoConectado(), horas_para_retirar: 0 }).horas_para_retirar, HORAS_PARA_RETIRAR_NUBY)
  assert.equal(normalizarEstadoNuby({ ...estadoConectado(), horas_para_retirar: 24 }).horas_para_retirar, 24)
  assert.equal(HORAS_PARA_RETIRAR_NUBY, 12)
  assert.equal(textoHorasNuby(12), '12 horas')
  assert.equal(textoHorasNuby(1), '1 hora')
})

test('sin titular activo: dice qué pasó y que entra en una copia siguiente; al titular le da el contacto de Cofianza, al administrador no', () => {
  const titular = textoMotivoNoTraido('titular_no_activo')
  assert.match(titular, /titular de la inmobiliaria cambió o dejó de estar activa/)
  assert.match(titular, /Entrará en una copia siguiente/)
  assert.match(titular, /escríbale a Cofianza por WhatsApp/)
  const admin = textoMotivoNoTraido('titular_no_activo', null, true)
  assert.match(admin, /«Titular» de la organización en «Miembros de inmobiliarias»/)
  assert.doesNotMatch(admin, /escríbale a Cofianza/)
})

test('con una copia u otro cambio en curso (409), un aviso claro en usted, no un error', () => {
  assert.match(MENSAJE_NUBY_OCUPADO, /^Ya hay una copia u otro cambio en curso en la conexión con nuby/)
  assert.match(MENSAJE_NUBY_OCUPADO, /Intente de nuevo en unos minutos\.$/)
})

test('el resumen de una API anterior llega sin códigos ni falta de espacio', () => {
  const r: Record<string, unknown> = { ...estadoConectado().integracion!.resumen! }
  delete r.codigos_en_duda
  delete r.fotos_sin_espacio
  delete r.retirados_de_vitrina
  const e = estadoConectado()
  const n = normalizarEstadoNuby({ ...e, integracion: { ...e.integracion!, resumen: r as never } }).integracion!.resumen!
  assert.deepEqual(n.codigos_en_duda, [])
  assert.equal(n.fotos_sin_espacio, false)
  assert.equal(n.retirados_de_vitrina, 0)
})

test('interruptor por inmobiliaria: encendida con fecha y quién, apagada, y sin leer no dice «Apagada»', () => {
  const fecha = (iso: string) => `[${iso.slice(0, 10)}]`
  assert.equal(
    estadoPilotoNuby(
      { nuby_habilitado: true, nuby_habilitado_en: '2026-12-22T15:00:00Z', nuby_habilitado_por: 'Persona de Prueba' },
      fecha,
    ),
    'Encendida el [2026-12-22] por Persona de Prueba',
  )
  assert.equal(estadoPilotoNuby({ nuby_habilitado: false }, fecha), 'Apagada')
  // Una API anterior, sin el dato.
  assert.equal(estadoPilotoNuby({}, fecha), 'Apagada')
  const sinLeer = estadoPilotoNuby({ nuby_habilitado: false, nuby_habilitado_no_leido: true }, fecha)
  assert.doesNotMatch(sinLeer, /Apagada/)
  assert.match(sinLeer, /No se pudo leer/)
})

test('interruptor por inmobiliaria: no encender a una cerrada (sí apagarla), y nada sin poder leerlo', () => {
  assert.equal(accionPilotoNuby({ estado: 'activa', nuby_habilitado: false }), 'encender')
  assert.equal(accionPilotoNuby({ estado: 'activa', nuby_habilitado: true }), 'apagar')
  assert.equal(accionPilotoNuby({ estado: 'cerrada', nuby_habilitado: false }), null)
  assert.equal(accionPilotoNuby({ estado: 'cerrada', nuby_habilitado: true }), 'apagar')
  assert.equal(accionPilotoNuby({ estado: 'activa', nuby_habilitado_no_leido: true }), null)
  assert.match(NUBY_ORG_CERRADA, /cerrada/)
})

test('interruptor por inmobiliaria: el diálogo dice qué pasa con lo copiado y el aviso nombra a la inmobiliaria', () => {
  const encender = dialogoPilotoNuby('Inmobiliaria Ejemplo', true)
  assert.equal(encender.titulo, '¿Encender la conexión con nuby para Inmobiliaria Ejemplo?')
  assert.match(encender.mensaje, /Mientras no se conecte, no se copia nada.*reemplazar con lo que diga nuby/)
  const apagar = dialogoPilotoNuby('Inmobiliaria Ejemplo', false)
  assert.equal(apagar.titulo, '¿Apagar la conexión con nuby para Inmobiliaria Ejemplo?')
  for (const parte of [/No se borra nada/, /dejan de actualizarse/, /los inmuebles ya copiados siguen/, /se detiene en unos minutos/]) assert.match(apagar.mensaje, parte)
  assert.match(apagar.mensaje, /guardada para cuando la encienda de nuevo/)
  const cerrada = dialogoPilotoNuby('Inmobiliaria Ejemplo', false, true).mensaje
  assert.match(cerrada, /después no podrá encenderla de nuevo/)
  assert.doesNotMatch(cerrada, /guardada para cuando/)
  assert.equal(avisoPilotoNuby('Inmobiliaria Ejemplo', true), 'Conexión con nuby encendida para Inmobiliaria Ejemplo.')
  assert.equal(avisoPilotoNuby('Inmobiliaria Ejemplo', false), 'Conexión con nuby apagada para Inmobiliaria Ejemplo.')
})
