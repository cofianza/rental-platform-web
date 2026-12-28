/**
 * Pruebas de las reglas de coherencia que el panel de calibración revisa antes
 * de enviar (components/calibracion/parametros.ts, coherenciaA5d). El API las
 * vuelve a validar (validarCoherencia). Correr con:
 * npx tsx --test lib/calibracionCoherencia.test.ts
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  aCampo,
  adendaPendiente,
  alEncender,
  coincide,
  coherenciaA5d,
  conUnidad,
  deCampo,
  esClaveAncla,
  excepcionesDe,
  humanizar,
  interruptorSinCompletar,
  META,
  metaDe,
  nombreDe,
  rigeHoy,
  seccionDe,
  SECCIONES,
  textoBuscable,
  verboParametro,
} from '../components/calibracion/parametros'

// Valores vigentes en producción (los que importan a estas reglas).
const HOY = {
  ADENDA3_V2: 1,
  ADENDA4: 1,
  ADENDA5_DEF: 0,
  UMBRAL_APROBACION_AUTOMATICA: 85,
  UMBRAL_ZONA_GRIS: 70,
  UMBRAL_CASCADA_APROBACION: 90,
  UMBRAL_CASCADA_RECHAZO: 40,
  PUNTAJE_MINIMO_TITULAR_PARA_COARRENDATARIO: 70,
  PUNTAJE_PISO_COARRENDATARIO: 60,
  TARIFA_VIA_AUTOMATICA: 2,
  TARIFA_VIA_NO_AUTOMATICA: 2.3,
}

test('los valores de hoy pasan todas las reglas', () => {
  for (const [clave, valor] of Object.entries(HOY)) assert.equal(coherenciaA5d(clave, valor, HOY), null, clave)
})

test('zona gris: el mínimo para ofrecer coarrendatario no queda por debajo al subirla', () => {
  assert.match(coherenciaA5d('UMBRAL_ZONA_GRIS', 72, HOY) ?? '', /^«Puntaje mínimo para ofrecer coarrendatario» \(70 pts\) debe quedar desde «inicio de la zona gris/)
  assert.equal(coherenciaA5d('UMBRAL_ZONA_GRIS', 72, { ...HOY, PUNTAJE_MINIMO_TITULAR_PARA_COARRENDATARIO: 72 }), null)
})

test('el piso para exigir coarrendatario queda por debajo de la zona gris', () => {
  assert.match(coherenciaA5d('PUNTAJE_PISO_COARRENDATARIO', 69, { ...HOY, UMBRAL_ZONA_GRIS: 69 }) ?? '', /debe quedar por debajo/)
})

test('segunda central: rechazo ≤ 2 × zona gris − 100 y aprobación ≥ aprobación automática', () => {
  assert.match(coherenciaA5d('UMBRAL_CASCADA_RECHAZO', 41, HOY) ?? '', /no puede pasar de 40/)
  assert.match(coherenciaA5d('UMBRAL_CASCADA_APROBACION', 84, HOY) ?? '', /no puede quedar por debajo/)
  assert.match(coherenciaA5d('UMBRAL_APROBACION_AUTOMATICA', 91, HOY) ?? '', /no puede quedar por debajo/)
  assert.equal(coherenciaA5d('UMBRAL_CASCADA_RECHAZO', 30, HOY), null)
})

test('tarifas: la automática no supera a la no automática (iguales sí)', () => {
  assert.match(coherenciaA5d('TARIFA_VIA_AUTOMATICA', 2.4, HOY) ?? '', /no puede superar/)
  assert.equal(coherenciaA5d('TARIFA_VIA_AUTOMATICA', 2.3, HOY), null)
})

test('humanizar no repite «Solo rige con la Adenda 5 encendida.» (la tarjeta ya lo dice)', () => {
  assert.equal(humanizar('Solo rige con la Adenda 5 encendida.'), '')
  assert.equal(humanizar('Debe quedar por encima del piso. Solo rige con la Adenda 5 encendida.'), 'Debe quedar por encima del piso.')
})

// Adenda 7: se enciende sobre la 5 (los mismos dos mensajes de validarCoherencia del API).
test('Adenda 7: no se enciende sin la 5, y la 5 no se apaga con la 7 encendida', () => {
  const con5 = { ...HOY, ADENDA5_DEF: 1, ADENDA7: 0 }
  assert.equal(coherenciaA5d('ADENDA7', 1, { ...HOY, ADENDA7: 0 }), 'La Adenda 7 se enciende sobre la Adenda 5: encienda primero esa.')
  assert.equal(coherenciaA5d('ADENDA7', 1, con5), null)
  assert.equal(coherenciaA5d('ADENDA5_DEF', 0, con5), null)
  assert.match(coherenciaA5d('ADENDA5_DEF', 0, { ...con5, ADENDA7: 1 }) ?? '', /Adenda 7: apague primero esa/)
  assert.equal(coherenciaA5d('ADENDA7', 0, { ...con5, ADENDA7: 1 }), null)
  // Un API sin la Adenda 7 no la exige.
  assert.equal(coherenciaA5d('ADENDA5_DEF', 0, { ...HOY, ADENDA5_DEF: 1 }), null)
})

test('Adenda 7: sus valores aplican con la 5 y la 7 encendidas', () => {
  const m = metaDe('PERSONAS_INCLUIDAS')
  assert.equal(rigeHoy(m, { ...HOY, ADENDA5_DEF: 1, ADENDA7: 1 }), true)
  assert.equal(adendaPendiente(m, { ...HOY, ADENDA5_DEF: 1, ADENDA7: 1 }), null)
  for (const v of [{ ...HOY, ADENDA5_DEF: 1, ADENDA7: 0 }, { ...HOY, ADENDA5_DEF: 0, ADENDA7: 1 }]) {
    assert.equal(rigeHoy(m, v), false)
    assert.equal(adendaPendiente(m, v), 'Adenda 7')
  }
  assert.equal(conUnidad(1, { clave: 'PERSONAS_INCLUIDAS', entero: true }), '1 persona')
})

test('Adenda 7: los ejemplos del panel son los de la adenda (1.126.200 → 1.130.000; tercera persona)', () => {
  const v = { ...HOY, ADENDA7: 0, CANON_INGRESO_MAXIMO: 40, REDONDEO_CANON_MAXIMO: 10_000, PERSONAS_INCLUIDAS: 2, VALOR_CONSULTA_ADICIONAL: 18_000, TARIFA_IVA: 19 }
  assert.equal(metaDe('REDONDEO_CANON_MAXIMO').ejemplo?.(v), 'Con $10.000: un canon máximo de $1.126.200 queda en $1.130.000.')
  assert.equal(metaDe('PERSONAS_INCLUIDAS').ejemplo?.(v), 'Con 2: desde la persona 3, la consulta de cada una cuesta $21.420 con IVA.')
})

// Valores ficticios: el repositorio es público y las tarifas no se escriben aquí.
test('Adenda 7: la tarifa alta no queda por debajo de la única; mover la única solo lo mira con la 7 encendida', () => {
  const v = { ...HOY, ADENDA5_DEF: 1, ADENDA7: 0, TARIFA_MENSUAL: 6, TARIFA_MENSUAL_ALTA: 8 }
  assert.match(coherenciaA5d('TARIFA_MENSUAL_ALTA', 5.5, v) ?? '', /^«Tarifa mensual alta» \(5,5 %\) no puede quedar por debajo de «tarifa mensual única» \(6 %\)\.$/)
  assert.equal(coherenciaA5d('TARIFA_MENSUAL_ALTA', 6, v), null)
  assert.equal(coherenciaA5d('TARIFA_MENSUAL', 9, v), null)
  assert.match(coherenciaA5d('TARIFA_MENSUAL', 9, { ...v, ADENDA7: 1 }) ?? '', /no puede quedar por debajo.*Suba primero la tarifa mensual alta\.$/)
  assert.match(coherenciaA5d('ADENDA7', 1, { ...v, TARIFA_MENSUAL: 9 }) ?? '', /no puede quedar por debajo/)
  // Sin la Adenda 5, primero se dice lo que falta para encenderla (el orden del API).
  assert.match(coherenciaA5d('ADENDA7', 1, { ...v, ADENDA5_DEF: 0, TARIFA_MENSUAL: 9 }) ?? '', /^La Adenda 7 se enciende sobre la Adenda 5/)
  // Un API sin la tarifa alta no la exige.
  assert.equal(coherenciaA5d('TARIFA_MENSUAL', 9, { ...HOY, ADENDA5_DEF: 1, ADENDA7: 1, TARIFA_MENSUAL: 6 }), null)
})

test('Adenda 7: los ejemplos de la tarifa alta y sus avisos en otras tarjetas', () => {
  const v = { ...HOY, ADENDA5_DEF: 1, ADENDA7: 1, TARIFA_IVA: 19, TARIFA_MENSUAL: 6, TARIFA_MENSUAL_ALTA: 8, TOLERANCIA_TARIFA_ALTA: 20, REDONDEO_CANON_MAXIMO: 10_000, PERSONAS_INCLUIDAS: 2 }
  const tolerancia = metaDe('TOLERANCIA_TARIFA_ALTA')
  assert.equal(tolerancia.ejemplo?.(v), 'Con 20 %: si el canon máximo es $1.300.000, se ofrece para un canon pedido de hasta $1.560.000.')
  assert.equal(tolerancia.ejemplo?.({ ...v, TOLERANCIA_TARIFA_ALTA: 0 }), 'Con 0 %: la opción no se ofrece.')
  assert.equal(metaDe('TARIFA_MENSUAL_ALTA').ejemplo?.(v), 'Con canon de $2.000.000: $160.000 más IVA ($190.400) al mes.')
  assert.match(metaDe('TARIFA_MENSUAL', v).queHace, /tarifa mensual alta/)
  assert.equal(excepcionesDe(metaDe('ADENDA7'), v).length, 4)
  assert.equal(excepcionesDe(metaDe('ADENDA7'), { ...v, TOLERANCIA_TARIFA_ALTA: 0 }).length, 3)
  // Con un API anterior a la tarifa alta, la tarjeta del interruptor sigue pintándose.
  const anterior = Object.fromEntries(Object.entries(v).filter(([k]) => !k.endsWith('_ALTA')))
  assert.equal(excepcionesDe(metaDe('ADENDA7'), anterior).length, 3)
})

test('humanizar tampoco repite «Solo rige con la Adenda 7 encendida.», sin prometer que aplica ya', () => {
  assert.equal(humanizar('Solo rige con la Adenda 7 encendida.'), '')
  assert.equal(humanizar('Solo rige con la Adenda 7 encendida. Aplica de inmediato a las personas.'), 'Con la Adenda 7 encendida, aplica de inmediato a las personas.')
})

test('El interruptor fijo en apagado dice por qué no se puede encender', () => {
  assert.match(interruptorSinCompletar({ clave: 'ADENDA7', valor: 0, min: 0, max: 0 }) ?? '', /^Todavía no se puede encender/)
  assert.equal(interruptorSinCompletar({ clave: 'ADENDA7', valor: 0, min: 0, max: 1 }), null)
  assert.equal(interruptorSinCompletar({ clave: 'PERSONAS_INCLUIDAS', valor: 2, min: 2, max: 2 }), null)
})

test('Ver o Cambiar según el permiso', () => {
  assert.equal(verboParametro({ editable: false, min: 0, max: 100 }), 'Ver')
  assert.equal(verboParametro({ editable: true, min: 30, max: 30 }), 'Ver')
  assert.equal(verboParametro({ editable: true, min: 0, max: 100 }), 'Cambiar')
  assert.equal(verboParametro(undefined), 'Cambiar')
})

// Revisión de lógica de la Adenda 6 §7 (punto 8): la vigencia del resultado no pasa de los días que se reutiliza el
// reporte (el API también lo exige en validarCoherencia).
test('Adenda 6 §7: la vigencia del resultado no pasa de los días que se reutiliza el reporte, se mueva cualquiera', () => {
  const v = { ...HOY, DIAS_VIGENCIA_RESULTADO: 30, DIAS_VIGENCIA_REPORTE: 30 }
  assert.equal(coherenciaA5d('DIAS_VIGENCIA_RESULTADO', 30, v), null)
  assert.equal(coherenciaA5d('DIAS_VIGENCIA_RESULTADO', 20, v), null)
  assert.match(coherenciaA5d('DIAS_VIGENCIA_REPORTE', 20, v) ?? '', /^«?Vigencia del resultado»? \(30 días\) no puede pasar de «días que se reutiliza el reporte de la central» \(20 días\)/)
  assert.match(coherenciaA5d('DIAS_VIGENCIA_RESULTADO', 25, { ...v, DIAS_VIGENCIA_REPORTE: 20 }) ?? '', /no puede pasar de/)
  // Otra clave no la mira.
  assert.equal(coherenciaA5d('VIGENCIA_CRC_DIAS', 60, { ...v, DIAS_VIGENCIA_REPORTE: 20 }), null)
})

// Segunda revisión de la Adenda 6 §7 (punto 6): con menos de 4 días todo resultado nace sin tiempo para firmar (el
// proceso de firma necesita más de 3 días de vigencia), y el plazo del segundo firmante termina al menos 4 días antes
// del resultado (el API también lo exige en validarCoherencia).
test('Adenda 6 §7: vigencia del resultado ≥ 4 y plazo del coarrendatario ≤ vigencia − 4, se mueva cualquiera', () => {
  // Los valores por defecto (30 y 15) pasan.
  const v = { ...HOY, DIAS_VIGENCIA_RESULTADO: 30, DIAS_VIGENCIA_REPORTE: 30, VIGENCIA_CONDICION_COARRENDATARIO_DIAS: 15 }
  assert.equal(coherenciaA5d('DIAS_VIGENCIA_RESULTADO', 30, v), null)
  assert.equal(coherenciaA5d('VIGENCIA_CONDICION_COARRENDATARIO_DIAS', 15, v), null)
  // La vigencia no baja de 4 días.
  assert.match(
    coherenciaA5d('DIAS_VIGENCIA_RESULTADO', 3, { ...v, VIGENCIA_CONDICION_COARRENDATARIO_DIAS: 1 }) ?? '',
    /^«?Vigencia del resultado»? \(3 días\) no puede quedar por debajo de 4 días/,
  )
  // El plazo: 26 con 30 sí, 27 no; y bajar la vigencia también lo mira.
  assert.equal(coherenciaA5d('VIGENCIA_CONDICION_COARRENDATARIO_DIAS', 26, v), null)
  assert.match(
    coherenciaA5d('VIGENCIA_CONDICION_COARRENDATARIO_DIAS', 27, v) ?? '',
    /^«Plazo para presentar el coarrendatario» \(27 días\) no puede pasar de 26 días con «vigencia del resultado» \(30 días\)/,
  )
  assert.match(coherenciaA5d('DIAS_VIGENCIA_RESULTADO', 18, v) ?? '', /no puede pasar de 14 días/)
  assert.equal(coherenciaA5d('DIAS_VIGENCIA_RESULTADO', 19, v), null)
  // Otra clave no la mira.
  assert.equal(coherenciaA5d('VIGENCIA_CRC_DIAS', 60, { ...v, DIAS_VIGENCIA_RESULTADO: 3 }), null)
})

// ── La pantalla: orden por tema, línea corta y textos de las reglas encendidas ──

const CON_TODO = { ...HOY, ADENDA5_DEF: 1, ADENDA7: 1 }

test('cada valor está en una sola sección, y toda clave de las secciones tiene sus textos', () => {
  const claves = SECCIONES.flatMap((s) => s.subtemas.flatMap((t) => t.claves))
  assert.equal(new Set(claves).size, claves.length, 'hay una clave repetida')
  for (const clave of claves) if (!esClaveAncla(clave)) assert.ok(META[clave], `${clave} no tiene textos`)
  for (const clave of Object.keys(META)) assert.notEqual(seccionDe(clave), 'otros', `${clave} no está en ninguna sección`)
  // Lo que el API mande y la pantalla no conozca no se pierde.
  assert.equal(seccionDe('VALOR_NUEVO_DEL_API'), 'otros')
})

test('la línea de la lista existe, cabe y es una sola frase, con cualquiera de las reglas', () => {
  for (const v of [HOY, { ...HOY, ADENDA5_DEF: 1 }, CON_TODO])
    for (const clave of Object.keys(META)) {
      const { corto, nombre } = metaDe(clave, v)
      assert.ok(corto.length > 0 && corto.length <= 100, `${clave}: ${corto.length} caracteres`)
      assert.ok(nombre.length > 0 && nombre.length <= 60, `${clave}: nombre de ${nombre.length}`)
      assert.match(corto, /[.?»]$/, clave)
    }
})

test('con la Adenda 5 encendida, lo que aplica hoy no habla de las reglas que reemplazó', () => {
  for (const clave of Object.keys(META)) {
    const m = metaDe(clave, CON_TODO)
    // Los interruptores explican también lo que pasa apagados; un contrato migrado sí puede traer coarrendatarios.
    if (!rigeHoy(m, CON_TODO) || seccionDe(clave) === 'reglas' || seccionDe(clave) === 'migracion') continue
    assert.doesNotMatch(`${m.nombre} ${m.corto} ${m.queHace}`, /zona gris|decide un analista|«Está cerca»|coarrendatario/i, clave)
  }
})

test('un valor que cambia con la Adenda 5 dice lo de hoy, avisa lo que hará y se encuentra por sus dos nombres', () => {
  assert.notEqual(nombreDe('PUNTAJE_MINIMO_COARRENDATARIO', HOY), nombreDe('PUNTAJE_MINIMO_COARRENDATARIO', CON_TODO))
  assert.equal(alEncender('PUNTAJE_MINIMO_COARRENDATARIO', { ...HOY })?.adenda, 'Adenda 5')
  assert.equal(alEncender('PUNTAJE_MINIMO_COARRENDATARIO', CON_TODO), null)
  const buscable = textoBuscable({ clave: 'PUNTAJE_MINIMO_COARRENDATARIO', descripcion: '' }, CON_TODO)
  assert.match(buscable, /coarrendatario/)
  assert.match(buscable, /segundo firmante/)
})

test('las fracciones se leen y se escriben en porcentaje, sin perder decimales al volver', () => {
  for (const n of [0, 0.05, 0.07, 0.2, 0.29, 0.57, 1, 1.1]) assert.equal(deCampo(aCampo(n, 'fraccion'), 'fraccion'), n)
  assert.equal(aCampo(0.07, 'fraccion_saldo'), 7)
  // La base guarda cuatro decimales de la fracción: la pantalla confirma lo mismo que queda guardado.
  assert.equal(deCampo(12.345, 'fraccion'), 0.1235)
  assert.equal(deCampo(2.50001, 'pct'), 2.5)
  assert.equal(deCampo(3500000, 'cop'), 3500000)
  assert.equal(aCampo(0.07, 'pct'), 0.07)
  assert.equal(conUnidad(0.2, { clave: 'BANDA_TELCO_TOLERADA', entero: false }), '20 % del canon')
  assert.equal(conUnidad(1, { clave: 'ADENDA7', entero: true }), 'Encendida')
  assert.equal(conUnidad(0, { clave: 'USAR_PISOS_FACTUALES', entero: true }), 'Apagado')
})

test('Adenda 5: un segundo firmante no cuenta con menos puntaje que el que rechaza', () => {
  const v = { ...CON_TODO, PISO_SEGUNDO_FIRMANTE: 60, UMBRAL_APROBADO: 70, PUNTAJE_MINIMO_COARRENDATARIO: 70 }
  assert.match(coherenciaA5d('PUNTAJE_MINIMO_COARRENDATARIO', 59, v) ?? '', /no puede quedar por debajo de/)
  assert.equal(coherenciaA5d('PUNTAJE_MINIMO_COARRENDATARIO', 60, v), null)
  assert.equal(coherenciaA5d('PUNTAJE_MINIMO_COARRENDATARIO', 59, { ...v, ADENDA5_DEF: 0, ADENDA7: 0 }), null)
})

test('humanizar usa las palabras de la pantalla: «fila» y «Adenda 3»', () => {
  assert.equal(humanizar('Los puntos deben crecer de un anclaje al siguiente. Solo rige con la Adenda 5 encendida.'), 'Los puntos deben crecer de una fila a la siguiente.')
  assert.equal(
    humanizar('Los anclajes deben crecer. Para correr la tabla hacia arriba, mueva primero los anclajes altos; hacia abajo, primero los bajos.'),
    'Las filas deben crecer. Para correr la tabla hacia arriba, mueva primero las filas altas; hacia abajo, primero las bajas.',
  )
  const adenda3 = 'Debe ser mayor que cero. Solo rige con las reglas nuevas de coarrendatarios e ingreso encendidas.'
  assert.equal(humanizar(adenda3), 'Debe ser mayor que cero. Solo rige con la Adenda 3 encendida.')
  // Si ya está encendida, no se repite.
  assert.equal(humanizar(adenda3, { ADENDA3_V2: 1 }), 'Debe ser mayor que cero.')
})

test('la búsqueda no exige tildes, mayúsculas ni el orden de las palabras', () => {
  const p = { clave: 'DIAS_CADUCIDAD_ESTUDIO', descripcion: 'Días sin autorización' }
  assert.ok(coincide(p, 'dias autorizacion', CON_TODO))
  assert.ok(coincide(p, 'AUTORIZACIÓN  días', CON_TODO))
  assert.ok(!coincide(p, 'dias zzz', CON_TODO))
})

test('con la Adenda 5 apagada, el diálogo avisa lo que dejará de aplicar al encenderla', () => {
  assert.match(alEncender('UMBRAL_ZONA_GRIS', HOY)?.texto ?? '', /^deja de aplicar: .*[^.]\.$/)
  assert.equal(alEncender('UMBRAL_ZONA_GRIS', CON_TODO), null)
})

test('los ejemplos no se salen de la escala en los bordes del rango', () => {
  const v = { ...CON_TODO, UMBRAL_APROBADO: 70, UMBRAL_SCORE_RECHAZO: 400, SCORE_MINIMO_SOLO: 999, PISO_SEGUNDO_FIRMANTE: 0 }
  assert.doesNotMatch(metaDe('SCORE_MINIMO_SOLO', v).ejemplo?.(v) ?? '', /1\.?00\d/)
  assert.doesNotMatch(metaDe('UMBRAL_APROBADO', v).ejemplo?.(v) ?? '', /1\.?0[01]\d/)
  // Quien queda por debajo del que rechaza no se aprueba.
  const cruzado = { ...v, UMBRAL_SCORE_RECHAZO: 700, SCORE_MINIMO_SOLO: 680 }
  assert.match(metaDe('SCORE_MINIMO_SOLO', cruzado).ejemplo?.(cruzado) ?? '', /central de 700, con lo demás/)
  // Con el mínimo igual al que rechaza no hay franja intermedia que mostrar.
  const igual = { ...v, SCORE_MINIMO_SOLO: 400 }
  assert.doesNotMatch(metaDe('SCORE_MINIMO_SOLO', igual).ejemplo?.(igual) ?? '', /segundo firmante; uno/)
  assert.doesNotMatch(metaDe('PISO_SEGUNDO_FIRMANTE', v).ejemplo?.(v) ?? '', /-1/)
})
