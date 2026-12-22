/**
 * Qué es cada valor de la calibración, dicho para la Gerencia: nombre, qué
 * hace en el flujo real, un ejemplo con los valores vigentes, la sección y
 * cuándo cambia algo (según las reglas encendidas). Los textos se verificaron
 * contra el código del API; el API sigue mandando la descripción técnica y la
 * advertencia de cada parámetro.
 *
 * Los textos no llevan el valor escrito: lo que depende del valor va en
 * `ejemplo`, que se calcula con los valores vigentes.
 */

import type { IParametroCalibracion } from '@/services/calibracionService'
import { sinReferenciasInternas } from '@/lib/utils'

export type Valores = Record<string, number>

// 'criterio': 1 = el mayor, 0 = el menor (CRITERIO_SELECCION_INGRESO). Como
// 'onoff', es de dos valores. 'mes' = AAAAMM (TARIFA_COBRO_DESDE).
export type Unidad =
  | 'cop'
  | 'pct'
  | 'puntos'
  | 'horas'
  | 'dias'
  | 'dias_habiles'
  | 'meses'
  | 'anios'
  | 'mes'
  | 'onoff'
  | 'criterio'
  | 'factor'
  | 'veces'
  | 'consultas'
  | 'obligaciones'
  | 'personas'
  // Fracción del canon (0,20 = 20 %): las bandas de la razón de mora.
  | 'fraccion'
  | 'num'

export type SeccionId =
  | 'aprobacion'
  | 'ingreso'
  | 'coarrendatarios'
  | 'capacidad'
  | 'precios'
  | 'plazos'
  | 'contratos'
  | 'migracion'
  | 'otros'
  | 'inventario'
  // Adenda 5: un grupo propio en el menú.
  | 'a5d_motor'
  | 'a5d_score'
  | 'a5d_segundo'
  | 'a5d_mora'
  | 'a5d_sustituciones'
  | 'a5d_precio'
  // Adenda 7: se enciende sobre la 5 y le cambia el canon máximo y el cobro por persona.
  | 'a7'

/**
 * Cuándo el valor cambia algún resultado: siempre, solo con un paquete de
 * reglas encendido (o apagado), nunca (retirado) o en parte (`notaRige` dice
 * dónde). Con lo que no rige hoy, la sección lo pliega al final. 'a5d' = solo
 * con la Adenda 5 encendida (ADENDA5_DEF); 'a7' = solo con la Adenda 7
 * encendida (ADENDA7, que exige la 5).
 */
export type Rige = 'siempre' | 'v2' | 'sin_v2' | 'a4' | 'v2_a4' | 'a5d' | 'a7' | 'nunca' | 'parcial'

export interface MetaParametro {
  nombre: string
  seccion: SeccionId
  /** Subtema dentro de la sección. */
  sub?: string
  unidad: Unidad
  /** Resumen corto de la regla (qué pasa por debajo / por encima, o encendido / apagado). */
  queHace: string
  /**
   * Las excepciones a la regla del resumen, una por viñeta: «condición → qué
   * pasa». La tarjeta las pliega; el diálogo y la búsqueda las leen enteras.
   * Como función cuando citan valores del panel: así no quedan escritos a mano.
   */
  excepciones?: string[] | ((v: Valores) => string[])
  /** Cómo se nombran en el plegable si no son excepciones: [singular, plural]. */
  etiquetaExcepciones?: [string, string]
  ejemplo?: (v: Valores) => string | null
  rige: Rige
  notaRige?: string
  /** Algo más que conviene saber (p. ej. un orden obligado entre interruptores). */
  nota?: string
  /** El API exige escribir el motivo (queda en el historial como constancia). */
  motivo?: boolean
  /** Cambia decisiones: antes de moverlo, Tecnología valida la matriz de casos. */
  matriz?: boolean
  /** Valores admitidos cuando no es un rango (se eligen con botones). */
  opciones?: number[]
  /**
   * Rige hoy y deja de aplicar al encender la Adenda 5: qué lo
   * reemplaza. No se oculta mientras esté apagada.
   */
  saleConA5d?: string
  /** Sigue rigiendo con la Adenda 5, pero cambia lo que hace: cómo. */
  conA5d?: string
  /** Lo que cambia de este valor al encender la Adenda 7. */
  conA7?: string
}

export interface Seccion {
  id: SeccionId
  titulo: string
  ayuda: string
  /** 'a5d': va en el grupo «Adenda 5» del menú. */
  grupo?: 'a5d'
  /** Valores de otras secciones que también usa esta (se listan al final, en corto). */
  relacionados?: { titulo: string; claves: string[] }
}

/** Lo que hace el toque sobre un valor: verlo (fijo o sin permiso) o cambiarlo. Sin el parámetro, «Cambiar» (el API decide). */
export const verboParametro = (p?: Pick<IParametroCalibracion, 'editable' | 'min' | 'max'>) =>
  p && (p.editable === false || p.min === p.max) ? 'Ver' : 'Cambiar'

/**
 * La prima de hoy no es un valor del panel (la fija la política vigente). Sin
 * cifras: el repositorio es público y no están publicadas en otra parte.
 */
export const NOTA_PRIMA_HOY =
  'Hoy la prima de vinculación la define la política vigente (es menor con coarrendatario) y no se cambia desde este panel. Con la Adenda 5 pasa a ser una sola y se calibra en la sección «Precio» de la Adenda 5.'

const TAMBIEN_A5D = 'Siguen como están y también rigen con la Adenda 5 (se cambian en su sección)'

export const SECCIONES: Seccion[] = [
  {
    id: 'aprobacion',
    titulo: 'Quién se aprueba',
    ayuda: 'Los puntajes con los que un estudio se aprueba solo, va a un analista o se rechaza.',
  },
  {
    id: 'ingreso',
    titulo: 'Cómo se mide el ingreso',
    ayuda: 'Cómo se ajusta el ingreso que estima la central antes de medir el canon y las deudas.',
  },
  {
    id: 'coarrendatarios',
    titulo: 'Coarrendatarios',
    ayuda: 'Cuándo se le pide un coarrendatario al solicitante, en qué plazo y cuánto aporta.',
  },
  {
    id: 'capacidad',
    titulo: 'Capacidad de pago',
    ayuda: 'Cuando el ingreso no está comprobado con documentos: cómo se mira la forma en que la persona paga sus deudas.',
  },
  { id: 'precios', titulo: 'Precios y cobros', ayuda: 'Lo que se cobra por el estudio y por la fianza, y las reglas de los paquetes.' },
  {
    id: 'plazos',
    titulo: 'Autorización y plazos',
    ayuda: 'Cuánto duran el enlace de autorización, el estudio y el certificado, la conservación de las imágenes del cotejo y los límites del documento.',
  },
  { id: 'contratos', titulo: 'Canon y contratos', ayuda: 'Hasta qué canon se afianza, cuánto puede subir y los plazos del contrato.' },
  { id: 'migracion', titulo: 'Migración de cartera', ayuda: 'Reglas para traer contratos que ya estaban afianzados por fuera de la plataforma.' },
  {
    id: 'inventario',
    titulo: 'Inventario digital',
    ayuda:
      'Las fotos que se exigen en la captura del inventario del inmueble, cuándo una foto se marca como tomada lejos y los plazos para firmarlo y para iniciar la salida.',
  },
  { id: 'otros', titulo: 'Otros', ayuda: 'Valores sin sección asignada.' },
  {
    id: 'a5d_motor',
    grupo: 'a5d',
    titulo: 'Interruptor y motor',
    ayuda: 'El interruptor de la Adenda 5 y cómo decide sobre cada persona: aprobada, aprobada con segundo firmante o rechazada.',
    relacionados: {
      titulo: TAMBIEN_A5D,
      claves: [
        'UMBRAL_SCORE_RECHAZO',
        'DIAS_MORA_RECIENTE_RECHAZO',
        'FACTOR_AJUSTE_INGRESO_CANON',
        'FACTOR_AJUSTE_INGRESO_DTI',
        'MESES_VENTANA_COMPORTAMIENTO',
        'FACTOR_CUOTA_MINIMA_TARJETA',
        'CONSULTAS_APELACION_ASUMIDAS',
        'DIAS_CADUCIDAD_ESTUDIO',
      ],
    },
  },
  {
    id: 'a5d_score',
    grupo: 'a5d',
    titulo: 'Puntaje de la central',
    ayuda: 'Cómo el puntaje de la central (de 0 a 999) se convierte en puntos, y qué variables se dan por cumplidas mientras no se puedan verificar.',
    relacionados: { titulo: TAMBIEN_A5D, claves: ['UMBRAL_SCORE_RECHAZO'] },
  },
  {
    id: 'a5d_segundo',
    grupo: 'a5d',
    titulo: 'Segundo firmante',
    ayuda: 'Cuándo se pide un segundo firmante (coarrendatario, deudor solidario o codeudor), cuándo es válido y cuánto aporta.',
    relacionados: {
      titulo: 'Valores de «Coarrendatarios» que también rigen al segundo firmante',
      claves: [
        'PUNTAJE_MINIMO_COARRENDATARIO',
        'BONO_COARRENDATARIO_70_79',
        'BONO_COARRENDATARIO_80_89',
        'BONO_COARRENDATARIO_90_100',
        'VIGENCIA_CONDICION_COARRENDATARIO_DIAS',
        'HORAS_ESPERA_AUTORIZACION',
      ],
    },
  },
  {
    id: 'a5d_mora',
    grupo: 'a5d',
    titulo: 'Mora no financiera',
    ayuda: 'Cómo se trata la mora vigente de telefonía, televisión, internet, comercio y servicios públicos. Toda mora financiera vigente sigue rechazando.',
  },
  {
    id: 'a5d_sustituciones',
    grupo: 'a5d',
    titulo: 'Sustituciones y consulta adicional',
    ayuda: 'Cuántas veces se puede cambiar a una persona del estudio, cuánto cuesta consultar a la persona nueva y cuánto se reutiliza un reporte.',
    relacionados: { titulo: TAMBIEN_A5D, claves: ['TARIFA_IVA'] },
  },
  {
    id: 'a5d_precio',
    grupo: 'a5d',
    titulo: 'Precio',
    ayuda: 'La prima de vinculación, la tarifa mensual única de la fianza y el cashback.',
    relacionados: { titulo: TAMBIEN_A5D, claves: ['TARIFA_IVA'] },
  },
  {
    id: 'a7',
    titulo: 'Adenda 7: resultado de estudios',
    ayuda: 'El redondeo del canon máximo, cuántas personas cubre el precio del estudio y la tarifa mensual alta. Se enciende sobre la Adenda 5.',
    relacionados: {
      titulo: 'Valores de la Adenda 5 que la Adenda 7 también usa (se cambian en su sección)',
      claves: ['CANON_INGRESO_MAXIMO', 'VALOR_CONSULTA_ADICIONAL', 'MAX_SUSTITUCIONES', 'TARIFA_MENSUAL'],
    },
  },
]

/** El título con su grupo, para donde la sección se nombra sola (búsqueda, encabezado). */
export const tituloSeccion = (s: Seccion) => (s.grupo === 'a5d' ? `Adenda 5 · ${s.titulo}` : s.titulo)
export const grupoDe = (id: string) => SECCIONES.find((s) => s.id === id)?.grupo

// es-CO: coma decimal y punto de miles («1,15», «3.000.000»).
// Los negativos con el signo menos «−» (U+2212), el mismo del resto del panel. Solo para mostrar: el campo del diálogo usa String(valor).
export const fmt = (n: number, entero = false) => n.toLocaleString('es-CO', { maximumFractionDigits: entero ? 0 : 4 }).replace(/^-/, '−')
const pesos = (n: number) => `$${fmt(Math.round(n), true)}`

/** 209912 = «nunca»: es el valor con el que el cobro queda apagado. */
export const MES_APAGADO = 209912
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

const DECISION = { matriz: true } as const

// ── Adenda 5 ───────────────────────────────────────────────────
// Todos aplican solo con ADENDA5_DEF encendido (rige 'a5d'), salvo el propio
// interruptor. Mientras esté apagado, sus secciones los muestran como «aplica
// al encender la Adenda 5» y no los pliegan. Los textos siguen las
// descripciones del API (src/lib/calibracion.ts).

/** 0,20 → «0,20»: las bandas se escriben con dos decimales, como en la adenda. */
const fraccion = (n: number) => n.toLocaleString('es-CO', { minimumFractionDigits: 2, maximumFractionDigits: 4 })
/** Canon de los casos de prueba de la adenda. */
const CANON_CASO = 1_300_000
/** Ingreso ajustado del ejemplo de la Adenda 7 (§1.2): con 40 %, el canon máximo exacto es $1.126.200. */
const INGRESO_CASO_A7 = 2_815_500
/** Techo al múltiplo de REDONDEO_CANON_MAXIMO, con la tolerancia del motor (Adenda 7 §1.2). */
const redondeoA7 = (cop: number, v: Valores) =>
  v.REDONDEO_CANON_MAXIMO > 0 ? Math.ceil(cop / v.REDONDEO_CANON_MAXIMO - 1e-9) * v.REDONDEO_CANON_MAXIMO : cop
const obligaciones = (n: number) => `${n} ${n === 1 ? 'obligación financiera' : 'obligaciones financieras'}`

/** Los 7 anclajes del score: el score de la central (0 a 999) y sus puntos (de 50). */
export const N_ANCLAJES = 7
export const claveAncla = (n: number, que: 'SCORE' | 'PUNTOS') => `SCORE_ANCLA_${n}_${que}`
export const esClaveAncla = (clave: string) => /^SCORE_ANCLA_[1-7]_(SCORE|PUNTOS)$/.test(clave)
export const SUB_ANCLAJES = 'Tabla del puntaje de la central'

/** Pura: la tabla vigente, en orden; null si el API todavía no la manda. */
export function anclajes(v: Valores): { score: number; puntos: number }[] | null {
  const t = Array.from({ length: N_ANCLAJES }, (_, i) => ({ score: v[claveAncla(i + 1, 'SCORE')], puntos: v[claveAncla(i + 1, 'PUNTOS')] }))
  return t.every((a) => typeof a.score === 'number' && typeof a.puntos === 'number') ? t : null
}

/** Pura: los puntos (de 50) de un score, en línea recta entre los dos anclajes que lo rodean. */
export function puntosDeScore(t: { score: number; puntos: number }[], score: number): number {
  if (score <= t[0].score) return t[0].puntos
  const ultimo = t[t.length - 1]
  if (score >= ultimo.score) return ultimo.puntos
  const i = t.findIndex((a) => a.score >= score)
  const [a, b] = [t[i - 1], t[i]]
  return a.puntos + ((score - a.score) / (b.score - a.score)) * (b.puntos - a.puntos)
}

function metaAnclas(): Record<string, MetaParametro> {
  const m: Record<string, MetaParametro> = {}
  for (let n = 1; n <= N_ANCLAJES; n++) {
    const borde =
      n === 1
        ? ' Un puntaje de la central igual o menor recibe los puntos de este anclaje.'
        : n === N_ANCLAJES
          ? ' Un puntaje de la central igual o mayor recibe los puntos de este anclaje.'
          : ''
    m[claveAncla(n, 'SCORE')] = {
      nombre: `Puntaje de la central del anclaje ${n}`,
      seccion: 'a5d_score',
      sub: SUB_ANCLAJES,
      unidad: 'num',
      queHace: `Puntaje de la central (de 0 a 999) del anclaje ${n} de la tabla.${borde} Entre dos anclajes, los puntos se reparten en línea recta.`,
      rige: 'a5d',
      ...DECISION,
    }
    m[claveAncla(n, 'PUNTOS')] = {
      nombre: `Puntos del anclaje ${n}`,
      seccion: 'a5d_score',
      sub: SUB_ANCLAJES,
      unidad: 'puntos',
      queHace: `Puntos (de 50) que recibe un puntaje de la central igual al del anclaje ${n}. El puntaje de la central pesa 50 de los 119 puntos del puntaje de la persona.`,
      rige: 'a5d',
      ...DECISION,
    }
  }
  return m
}

const META_A5D: Record<string, MetaParametro> = {
  // ── Interruptor y motor ───────────────────────────────────────────────────
  ADENDA5_DEF: {
    nombre: 'Reglas de decisión con segundo firmante (Adenda 5)',
    seccion: 'a5d_motor',
    sub: 'Interruptor',
    unidad: 'onoff',
    queHace:
      'Encendido: rige la Adenda 5. Cada estudio sale aprobado, aprobado con segundo firmante o rechazado, y la revisión manual deja de ser una salida del motor. El analista sale del flujo normal y atiende apelaciones y excepciones de tope; las verificaciones de cumplimiento (identidad o biometría, posible homónimo en listas y la consulta de antecedentes cuando no responde) siguen como hoy. Apagado: se decide como hoy.',
    // Las cifras salen del panel: si la Gerencia mueve un valor, el texto lo sigue.
    excepciones: (v) => [
      `Los cortes de ${v.UMBRAL_ZONA_GRIS} y ${v.UMBRAL_APROBACION_AUTOMATICA} (aprobar solo, zona gris y «Está cerca») → dejan de aplicar: deciden el puntaje para aprobar, el puntaje mínimo en la central para ir sin segundo firmante y el piso para pedir segundo firmante.`,
      v.UMBRAL_SCORE_REVISION >= v.UMBRAL_SCORE_RECHAZO
        ? `Revisión manual como salida del motor → desaparece: un puntaje de la central de ${v.UMBRAL_SCORE_RECHAZO} a ${v.UMBRAL_SCORE_REVISION} ya no va a un analista, pide segundo firmante.`
        : 'Revisión manual como salida del motor → desaparece: un puntaje de la central bajo ya no va a un analista, pide segundo firmante.',
      'El puntaje → se calcula sobre 119 puntos, con el puntaje de la central convertido por la tabla de anclajes y las variables que no se pueden verificar acreditadas.',
      'Dos centrales → cuenta el puntaje mayor, no el promedio; la segunda se consulta si la primera falla o no reporta puntaje. Sin saldo por obligación, la mora no financiera vigente rechaza.',
      'Mora vigente de telefonía, comercio o servicios públicos → ya no rechaza siempre: se trata por bandas según la razón de mora. La mora financiera vigente sigue rechazando.',
      `Canon por encima de la parte del ingreso que puede ser canon → no rechaza ni va a un analista: se aprueba «hasta canon de» ese máximo. Desaparece el margen del ${fmt(v.TOLERANCIA_CANON)} %.`,
      'Coarrendatario → pasa a ser segundo firmante: nunca resta, se puede sustituir con una consulta adicional y, si vence el plazo sin uno válido, el estudio se rechaza.',
      'Las dos tarifas mensuales y la prima que baja con coarrendatario → una sola tarifa mensual y una sola prima de vinculación.',
    ],
    etiquetaExcepciones: ['cambio al encenderla', 'cambios al encenderla'],
    nota: 'Solo se puede encender con las reglas de coarrendatarios e ingreso (Adenda 3) y las de capacidad de pago (Adenda 4) encendidas; mientras esté encendida, esas dos no se pueden apagar. Y mientras esté encendida la Adenda 7, esta no se puede apagar. Además, Tecnología debe tener encendido el vencimiento automático del plazo del segundo firmante; si no, no se deja encender.',
    rige: 'siempre',
    motivo: true,
    ...DECISION,
  },
  UMBRAL_APROBADO: {
    nombre: 'Puntaje para aprobar',
    seccion: 'a5d_motor',
    sub: 'Decisión sobre cada persona',
    unidad: 'puntos',
    queHace:
      'Desde este puntaje (de 0 a 100) la persona se aprueba sin segundo firmante, si además cumple las tres condiciones. Si le falta alguna, o no llega a este puntaje pero sí al piso, queda aprobada con segundo firmante.',
    excepciones: [
      'Puntaje de la central → igual o mayor que el mínimo para ir sin segundo firmante.',
      'Historial financiero → al menos las obligaciones financieras que pide ese valor.',
      'Mora de telefonía, comercio o servicios públicos → ninguna en banda.',
    ],
    etiquetaExcepciones: ['condición', 'condiciones'],
    nota: 'Con un segundo firmante válido, el titular se aprueba si su puntaje más el bono del segundo firmante llega a este valor.',
    ejemplo: (v) => {
      const bajo = Math.max(v.PISO_SEGUNDO_FIRMANTE, v.UMBRAL_APROBADO - 3)
      return `Con ${v.UMBRAL_APROBADO}: ${Math.min(100, v.UMBRAL_APROBADO + 2)} puntos, con puntaje de la central de ${v.SCORE_MINIMO_SOLO + 20}, historial financiero y sin mora en banda, se aprueba sin segundo firmante${
        bajo < v.UMBRAL_APROBADO ? `; ${bajo} puntos queda aprobado con segundo firmante` : ''
      }.`
    },
    rige: 'a5d',
    ...DECISION,
  },
  HORAS_ESPERA_LISTAS: {
    nombre: 'Espera de las listas restrictivas',
    seccion: 'a5d_motor',
    sub: 'Decisión sobre cada persona',
    unidad: 'horas',
    queHace:
      'Si al decidir sobre el solicitante lo único que falta son sus listas restrictivas (Auco no las entregó), la decisión espera estas horas. Si llegan verificadas, el estudio se decide solo; si no, pasa a la revisión de un analista, que las verifica en Auco.',
    ejemplo: (v) => {
      const antes = Math.max(1, Math.floor(v.HORAS_ESPERA_LISTAS / 2))
      return `Con ${v.HORAS_ESPERA_LISTAS}: si las listas llegan a ${antes === 1 ? 'la hora' : `las ${antes} horas`} sin coincidencias, el estudio se decide solo; si a las ${v.HORAS_ESPERA_LISTAS} horas no han llegado, lo revisa un analista.`
    },
    rige: 'a5d',
  },
  // Adenda 6 §2 y §10 (en la Adenda: AÑOS_CONSERVACION_COTEJO_*): las imágenes de los cotejos de la autorización V3.1.
  ANIOS_CONSERVACION_COTEJO_APROBADO: {
    nombre: 'Conservación de las imágenes de un cotejo aprobado',
    seccion: 'plazos',
    unidad: 'anios',
    queHace:
      'Años que Cofianza conserva las imágenes y el resultado de un cotejo biométrico aprobado, contados desde la terminación de la fianza. Mientras la fianza esté vigente se conservan. La autorización de datos promete hasta 5 años: no se puede subir.',
    ejemplo: (v) =>
      `Con ${v.ANIOS_CONSERVACION_COTEJO_APROBADO}: si la fianza termina el 1 de marzo de 2028, las imágenes se eliminan el 1 de marzo de ${2028 + v.ANIOS_CONSERVACION_COTEJO_APROBADO}.`,
    rige: 'parcial',
    notaRige: 'Rige con la autorización de datos versión 3.1, cuando Cofianza la active.',
  },
  ANIOS_CONSERVACION_COTEJO_FALLIDO: {
    nombre: 'Conservación de las imágenes de un cotejo fallido',
    seccion: 'plazos',
    unidad: 'anios',
    queHace:
      'Años que Cofianza conserva las imágenes y el resultado de un cotejo biométrico fallido, contados desde el intento (si un administrador las vincula a una denuncia o un proceso, hasta que termine). Las de un cotejo aprobado que no llegó a fianza se conservan este mismo plazo. La autorización de datos promete 2 años: no se puede subir.',
    ejemplo: (v) =>
      `Con ${v.ANIOS_CONSERVACION_COTEJO_FALLIDO}: un cotejo fallido del 10 de enero de 2027 se elimina el 10 de enero de ${2027 + v.ANIOS_CONSERVACION_COTEJO_FALLIDO}.`,
    rige: 'parcial',
    notaRige: 'Rige con la autorización de datos versión 3.1, cuando Cofianza la active.',
  },
  // Adenda 6.1 §3 y §7 (MAX_INTENTOS_COTEJO = 3): el cotejo de identidad al firmar el contrato.
  MAX_INTENTOS_COTEJO: {
    nombre: 'Intentos del cotejo de identidad al firmar',
    seccion: 'plazos',
    unidad: 'num',
    queHace:
      'Intentos de cotejo biométrico (foto del documento y selfie) que tiene cada persona arrendataria al firmar el contrato. Si los agota sin un cotejo aprobado, el contrato se firma en notaría. Cada intento es un cotejo que se paga al proveedor.',
    ejemplo: (v) =>
      `Con ${v.MAX_INTENTOS_COTEJO}: si a la persona no le aprueban ${v.MAX_INTENTOS_COTEJO === 1 ? 'el primer intento' : `los ${v.MAX_INTENTOS_COTEJO} intentos`}, el contrato se firma en notaría.`,
    rige: 'parcial',
    notaRige: 'Rige con la Adenda 6.1 (autorización de datos versión 3.1), cuando Cofianza la active.',
  },
  // Módulo de inventario v1.1, numerales 5.5, 5.6, 5.9 y 12: parámetros operativos de la captura.
  FOTOS_MINIMAS_ESPACIO: {
    nombre: 'Fotos generales mínimas por espacio',
    seccion: 'inventario',
    unidad: 'num',
    queHace:
      'Fotos generales que necesita cada espacio (sala, cocina, cada alcoba…) para cerrar el inventario. Aparte de estas, cada elemento en estado regular, malo o que no funciona, o que requiere limpieza, necesita al menos una foto propia.',
    ejemplo: (v) =>
      `Con ${v.FOTOS_MINIMAS_ESPACIO}: un apartamento de 6 espacios necesita al menos ${6 * v.FOTOS_MINIMAS_ESPACIO} fotos generales.`,
    rige: 'siempre',
    nota: 'Cambia lo que les falta para cerrarse también a los inventarios que ya están en captura.',
  },
  FOTO_LADO_MAXIMO: {
    nombre: 'Tamaño máximo de las fotos (píxeles del lado mayor)',
    seccion: 'inventario',
    unidad: 'num',
    queHace:
      'El celular reduce cada foto a este tamaño antes de guardarla. Más grande se ve con más detalle si la cámara del celular lo da, pero ocupa más espacio en el celular y tarda más en enviarse con mala señal.',
    ejemplo: (v) => `Con ${fmt(v.FOTO_LADO_MAXIMO, true)}: una foto horizontal queda de ${fmt(v.FOTO_LADO_MAXIMO, true)} píxeles de ancho como mucho.`,
    rige: 'siempre',
    nota: 'Rige para las fotos que se tomen después del cambio. Las ya tomadas no se modifican y Cofianza las recibe aunque el valor haya bajado.',
  },
  DISTANCIA_MAXIMA_METROS: {
    nombre: 'Distancia para marcar una foto como lejana (metros)',
    seccion: 'inventario',
    unidad: 'num',
    queHace:
      'Una foto tomada a más de esta distancia del punto donde se tomaron las demás del inventario se marca para que el analista la revise. No impide guardarla ni cerrar el inventario; la marca solo la ve Cofianza.',
    ejemplo: (v) =>
      `Con ${fmt(v.DISTANCIA_MAXIMA_METROS, true)}: una foto tomada a ${fmt(v.DISTANCIA_MAXIMA_METROS * 2, true)} metros de donde se tomaron las demás queda marcada.`,
    rige: 'siempre',
    nota: 'La marca se calcula cada vez que se consulta el inventario: el cambio también se ve en los ya tomados.',
  },
  // Módulo de inventario v1.1, numerales 6.3, 7.5 y 12: plazos (los fija la Gerencia).
  PLAZO_FIRMA_OBSERVACIONES_DIAS: {
    nombre: 'Plazo para firmar el inventario y agregarle observaciones',
    seccion: 'inventario',
    unidad: 'dias',
    queHace:
      'Días calendario, contados desde el envío a firma, que tiene el arrendatario o el propietario para firmar un inventario de captación o de entrada y para agregarle observaciones y fotos. Vence al final de ese día (hora de Colombia). Si firmó, al vencer el inventario queda en firme; si no, queda sin firma.',
    ejemplo: (v) =>
      v.PLAZO_FIRMA_OBSERVACIONES_DIAS === 5
        ? 'Con 5: un inventario enviado a firma un lunes 1 vence al final del sábado 6 (hora de Colombia).'
        : `Con ${v.PLAZO_FIRMA_OBSERVACIONES_DIAS}: vence al final del día ${v.PLAZO_FIRMA_OBSERVACIONES_DIAS} después del envío a firma (hora de Colombia).`,
    rige: 'siempre',
    nota: 'Rige para los inventarios que salgan a firma desde el cambio: los ya enviados conservan el plazo que dice su documento.',
  },
  PLAZO_INVENTARIO_DIAS_HABILES: {
    nombre: 'Plazo para iniciar el inventario de salida o de entrada',
    seccion: 'inventario',
    unidad: 'dias_habiles',
    queHace:
      'Días hábiles para iniciar el inventario de salida, contados desde el día siguiente a la restitución del inmueble, y el de entrada, contados desde el día siguiente a la fecha de entrega del contrato. Fuera de ese plazo se puede hacer, pero la salida queda marcada como fuera de plazo y la entrada, como tardía para el analista. También fija hasta cuándo está en plazo cada tarea de inventario (captación, entrada y salida), contado desde su fecha.',
    ejemplo: (v) =>
      v.PLAZO_INVENTARIO_DIAS_HABILES === 2
        ? 'Con 2: si el inmueble se restituye un viernes, la salida se inicia a más tardar el martes (sin festivos de por medio); iniciada el miércoles, queda fuera de plazo. Igual la entrada de un contrato con entrega el viernes (si el contrato no registra la entrega aparte, cuenta su fecha de inicio).'
        : `Con ${v.PLAZO_INVENTARIO_DIAS_HABILES}: la salida se inicia a más tardar ${v.PLAZO_INVENTARIO_DIAS_HABILES} días hábiles después de la restitución, y la entrada, ${v.PLAZO_INVENTARIO_DIAS_HABILES} días hábiles después de la entrega del contrato.`,
    rige: 'siempre',
    nota: 'Rige para las salidas que se inicien y las entradas que se cierren desde el cambio: las ya iniciadas o cerradas conservan su marca, y las tareas ya creadas conservan su vencimiento.',
  },
  // Módulo de inventario v1.1, numerales 9.4 y 10.3.
  DIAS_ALERTA_SALIDA: {
    nombre: 'Aviso de la salida antes del fin del período',
    seccion: 'inventario',
    unidad: 'dias',
    queHace:
      'Días calendario antes del fin del período del contrato en que aparece la tarea de inventario de salida para la inmobiliaria. Si el contrato se prorroga, la tarea se cierra sola («No aplica») y vuelve a aparecer antes del fin del período siguiente. Si se registra la terminación del contrato, la tarea toma esa fecha.',
    ejemplo: (v) => {
      const aparece = new Date(Date.UTC(2026, 5, 30 - Math.round(v.DIAS_ALERTA_SALIDA)))
      return `Con ${fmt(v.DIAS_ALERTA_SALIDA, true)}: para un período que termina el 30 de junio, la tarea de salida aparece el ${aparece.getUTCDate()} de ${MESES[aparece.getUTCMonth()]}.`
    },
    rige: 'siempre',
    nota: 'Rige desde el siguiente ciclo (cada 15 minutos): las tareas ya creadas siguen abiertas.',
  },
  MINIMO_SALIDAS_INDICADOR: {
    nombre: 'Salidas mínimas para comparar el indicador de daños',
    seccion: 'inventario',
    unidad: 'num',
    queHace:
      'Mínimo de inventarios de salida cerrados que necesita una inmobiliaria para que su indicador de daños se compare contra el promedio de todas. Con menos, el indicador se muestra marcado como muestra insuficiente. Solo lo ve Cofianza.',
    ejemplo: (v) =>
      `Con ${fmt(v.MINIMO_SALIDAS_INDICADOR, true)}: una inmobiliaria con menos de ${fmt(v.MINIMO_SALIDAS_INDICADOR, true)} salidas cerradas aparece con «muestra insuficiente».`,
    rige: 'siempre',
    nota: 'Se aplica cada vez que se consulta el indicador: el cambio también se ve en lo ya calculado.',
  },
  // Módulo de inventario v1.1, numerales 11.2, 11.3 y 12: precios del inventario (los fija la Gerencia).
  PRECIO_INVENTARIO_SUELTO: {
    nombre: 'Precio del inventario suelto',
    seccion: 'inventario',
    unidad: 'cop',
    queHace:
      'Lo que paga la inmobiliaria, más IVA, por un inventario comprado suelto (la compra de uno). Incluye la firma electrónica del inventario. Cada inventario que se inicia descuenta uno del saldo de la inmobiliaria.',
    ejemplo: (v) => `Con IVA del ${fmt(v.TARIFA_IVA)} %, un inventario suelto cuesta ${pesos(v.PRECIO_INVENTARIO_SUELTO * (1 + v.TARIFA_IVA / 100))}.`,
    rige: 'siempre',
    nota: 'Rige para las compras que se abran desde el cambio: un pago ya abierto conserva su valor, y los inventarios ya comprados no cambian.',
  },
  PRECIO_INVENTARIO_PAQUETE: {
    nombre: 'Precio de cada inventario en paquete',
    seccion: 'inventario',
    unidad: 'cop',
    queHace:
      'Lo que paga la inmobiliaria, más IVA, por cada inventario del paquete. No puede superar al precio del inventario suelto.',
    ejemplo: (v) =>
      `Con IVA del ${fmt(v.TARIFA_IVA)} %, un paquete de ${fmt(v.TAMANO_MINIMO_PAQUETE, true)} cuesta ${pesos(v.PRECIO_INVENTARIO_PAQUETE * v.TAMANO_MINIMO_PAQUETE * (1 + v.TARIFA_IVA / 100))}.`,
    rige: 'siempre',
    nota: 'Rige para las compras que se abran desde el cambio: un pago ya abierto conserva su valor.',
  },
  TAMANO_MINIMO_PAQUETE: {
    nombre: 'Inventarios mínimos para el precio de paquete',
    seccion: 'inventario',
    unidad: 'num',
    queHace:
      'Cuántos inventarios trae el paquete. Al comprar, a la inmobiliaria se le ofrecen dos opciones: un inventario suelto o este paquete.',
    ejemplo: (v) => `Con ${fmt(v.TAMANO_MINIMO_PAQUETE, true)}: se ofrece un inventario suelto o un paquete de ${fmt(v.TAMANO_MINIMO_PAQUETE, true)}.`,
    rige: 'siempre',
  },
  SCORE_MINIMO_SOLO: {
    nombre: 'Puntaje mínimo en la central para ir sin segundo firmante',
    seccion: 'a5d_motor',
    sub: 'Decisión sobre cada persona',
    unidad: 'num',
    queHace:
      'Desde este puntaje de la central (de 0 a 999) la persona puede aprobarse sin segundo firmante. Por debajo, aunque alcance el puntaje para aprobar, se le pide uno. Si se consultan dos centrales, cuenta el puntaje mayor.',
    nota: 'Un puntaje de la central entre el mínimo en la central y este valor ya no va a un analista: pide segundo firmante.',
    ejemplo: (v) =>
      `Con ${v.SCORE_MINIMO_SOLO}: con ${Math.min(100, v.UMBRAL_APROBADO + 5)} puntos, un puntaje de la central de ${v.SCORE_MINIMO_SOLO - 20} queda aprobado con segundo firmante; uno de ${v.SCORE_MINIMO_SOLO + 10}, con lo demás en regla, se aprueba sin segundo firmante.`,
    rige: 'a5d',
    ...DECISION,
  },
  HISTORIAL_FINANCIERO_MINIMO_SOLO: {
    nombre: 'Historial financiero para ir sin segundo firmante',
    seccion: 'a5d_motor',
    sub: 'Decisión sobre cada persona',
    unidad: 'obligaciones',
    queHace:
      'Obligaciones financieras (con un banco, una cooperativa, un fondo de empleados o quien preste dinero o emita tarjetas, incluida la libranza), vigentes o ya cerradas, como titular o codeudora, que debe tener la persona para aprobarse sin segundo firmante. Sin ellas se le pide uno. En 0 no se exige.',
    ejemplo: (v) =>
      v.HISTORIAL_FINANCIERO_MINIMO_SOLO > 0
        ? `Con ${v.HISTORIAL_FINANCIERO_MINIMO_SOLO}: quien solo tiene obligaciones de telefonía o de comercio queda aprobado con segundo firmante, aunque alcance el puntaje para aprobar y el mínimo en la central.`
        : 'Con 0: no se exige historial financiero para ir sin segundo firmante.',
    rige: 'a5d',
    ...DECISION,
  },
  MESES_VENTANA_MORA_FINANCIERA: {
    nombre: 'Meses en que una mora financiera rechaza',
    seccion: 'a5d_motor',
    sub: 'Reglas de rechazo',
    unidad: 'meses',
    queHace:
      'Una mora en una obligación financiera dentro de estos meses, contados desde la consulta, rechaza el estudio, esté pagada o no, desde los días que fija «Mora de los últimos 6 meses que rechaza: desde cuántos días». Las moras de telefonía, comercio o servicios públicos no cuentan en esta regla.',
    nota: 'Además, toda mora vigente en una obligación financiera rechaza, por cualquier monto.',
    ejemplo: (v) =>
      `Con ${v.MESES_VENTANA_MORA_FINANCIERA}: una mora de ${Math.max(60, v.DIAS_MORA_RECIENTE_RECHAZO)} días en una tarjeta de crédito dentro de ${v.MESES_VENTANA_MORA_FINANCIERA === 1 ? 'el último mes' : `los últimos ${v.MESES_VENTANA_MORA_FINANCIERA} meses`}, aunque ya esté pagada, rechaza el estudio.`,
    rige: 'a5d',
    motivo: true,
    ...DECISION,
  },
  DTI_MAXIMO: {
    nombre: 'Endeudamiento máximo',
    seccion: 'a5d_motor',
    sub: 'Endeudamiento y canon máximo',
    unidad: 'pct',
    queHace:
      'Parte máxima del ingreso ajustado que pueden llevarse las cuotas de la persona, con la de la fianza. Por encima, con ingreso verificado, el estudio se rechaza; sin ingreso verificado no rechaza: el endeudamiento se puntúa por cómo paga la persona.',
    ejemplo: (v) => `Con ${fmt(v.DTI_MAXIMO)} % y un ingreso verificado de $3.000.000: cuotas por más de ${pesos(30_000 * v.DTI_MAXIMO)} al mes rechazan.`,
    rige: 'a5d',
    motivo: true,
    ...DECISION,
  },
  CANON_INGRESO_MAXIMO: {
    nombre: 'Parte del ingreso que puede ser canon',
    seccion: 'a5d_motor',
    sub: 'Endeudamiento y canon máximo',
    unidad: 'pct',
    queHace:
      'Fija el canon máximo: este porcentaje del ingreso ajustado para canon del titular. Si el canon pedido lo supera, el estudio no se rechaza ni va a un analista: se aprueba «hasta canon de» ese valor. Sin la Adenda 7, el ingreso del segundo firmante no lo aumenta.',
    conA7: 'el canon máximo se redondea hacia arriba y, con un segundo firmante aprobado, se calcula sobre la suma de los ingresos ajustados de los dos',
    ejemplo: (v) => `Con ${fmt(v.CANON_INGRESO_MAXIMO)} % y un ingreso ajustado de $2.500.000: se aprueba hasta un canon de ${pesos(a7Encendida(v) ? redondeoA7(25_000 * v.CANON_INGRESO_MAXIMO, v) : 25_000 * v.CANON_INGRESO_MAXIMO)}.`,
    rige: 'a5d',
    ...DECISION,
  },

  // ── Score ─────────────────────────────────────────────────────────────────
  ...metaAnclas(),
  ACREDITAR_VARIABLES_NO_EVALUABLES: {
    nombre: 'Acreditar las variables que no se pueden verificar',
    seccion: 'a5d_score',
    sub: 'Variables que no se pueden verificar',
    unidad: 'onoff',
    queHace:
      'Encendido: la seguridad social, la estabilidad laboral y el historial de arrendamiento, que hoy no se pueden verificar, reciben su puntaje completo y el estudio deja constancia de que fueron acreditadas, no verificadas. Apagado: esas variables no suman puntos.',
    nota: 'Cuando una de esas variables se pueda verificar, se evalúa con su valor real aunque esto siga encendido.',
    rige: 'a5d',
    motivo: true,
    ...DECISION,
  },

  // ── Segundo firmante ──────────────────────────────────────────────────────
  PISO_SEGUNDO_FIRMANTE: {
    nombre: 'Piso para pedir segundo firmante',
    seccion: 'a5d_segundo',
    sub: 'Cuándo se pide',
    unidad: 'puntos',
    queHace:
      'Por debajo de este puntaje (de 0 a 100) la persona queda rechazada, por cualquier causa: ningún segundo firmante la compensa. Si es la única persona del estudio, o la otra también queda rechazada, el estudio se rechaza. Desde este puntaje, quien no alcanza a aprobarse sin segundo firmante queda aprobado con segundo firmante.',
    nota: 'Reemplaza el puntaje mínimo para exigir coarrendatario, que solo aplicaba a algunas causas.',
    ejemplo: (v) =>
      `Con ${v.PISO_SEGUNDO_FIRMANTE}: una persona con ${Math.min(v.PISO_SEGUNDO_FIRMANTE + 3, v.UMBRAL_APROBADO - 1)} puntos queda aprobada con segundo firmante; con ${Math.max(0, v.PISO_SEGUNDO_FIRMANTE - 1)}, rechazada. Si la otra persona del estudio se aprueba sola, el estudio sale aprobado con ella.`,
    rige: 'a5d',
    motivo: true,
    ...DECISION,
  },

  // ── Mora no financiera ────────────────────────────────────────────────────
  BANDA_TELCO_TOLERADA: {
    nombre: 'Telefonía: hasta dónde se tolera la mora',
    seccion: 'a5d_mora',
    sub: 'Solo telefonía, televisión o internet',
    unidad: 'fraccion',
    queHace:
      'Cuando todas las moras vigentes no financieras son de telefonía, televisión o internet: si su suma, frente al canon, queda por debajo de este valor, se toleran. No impiden ir sin segundo firmante y dejan el comportamiento en 0 puntos. Desde este valor hasta el de rechazo, la mora queda en banda.',
    ejemplo: (v) =>
      `Con ${fraccion(v.BANDA_TELCO_TOLERADA)} y canon de $1.300.000: menos de ${pesos(CANON_CASO * v.BANDA_TELCO_TOLERADA)} en mora se tolera; desde ahí queda en banda.`,
    rige: 'a5d',
    ...DECISION,
  },
  BANDA_TELCO_RECHAZO: {
    nombre: 'Telefonía: desde dónde rechaza la mora',
    seccion: 'a5d_mora',
    sub: 'Solo telefonía, televisión o internet',
    unidad: 'fraccion',
    queHace:
      'Si la suma de esas moras, frente al canon, pasa de este valor, el estudio se rechaza. Hasta este valor inclusive, la mora queda en banda: resta 15 puntos de comportamiento y la persona queda, como máximo, aprobada con segundo firmante.',
    ejemplo: (v) => `Con ${fraccion(v.BANDA_TELCO_RECHAZO)} y canon de $1.300.000: más de ${pesos(CANON_CASO * v.BANDA_TELCO_RECHAZO)} en mora rechaza.`,
    rige: 'a5d',
    motivo: true,
    ...DECISION,
  },
  BANDA_REAL_TOLERADA: {
    nombre: 'Comercio y otros: hasta dónde se tolera la mora',
    seccion: 'a5d_mora',
    sub: 'Con comercio, servicios públicos u otro sector',
    unidad: 'fraccion',
    queHace:
      'Cuando al menos una mora vigente no financiera es de comercio, servicios públicos u otro sector que no sea telefonía: si la suma de todas, frente al canon, queda por debajo de este valor, se toleran. No impiden ir sin segundo firmante y restan en comportamiento los puntos fijados abajo. Desde este valor hasta el de rechazo, la mora queda en banda.',
    ejemplo: (v) =>
      `Con ${fraccion(v.BANDA_REAL_TOLERADA)} y canon de $1.300.000: menos de ${pesos(CANON_CASO * v.BANDA_REAL_TOLERADA)} en mora se tolera; desde ahí queda en banda.`,
    rige: 'a5d',
    ...DECISION,
  },
  BANDA_REAL_RECHAZO: {
    nombre: 'Comercio y otros: desde dónde rechaza la mora',
    seccion: 'a5d_mora',
    sub: 'Con comercio, servicios públicos u otro sector',
    unidad: 'fraccion',
    queHace:
      'Si la suma de esas moras, frente al canon, pasa de este valor, el estudio se rechaza. Hasta este valor inclusive, la mora queda en banda: resta 15 puntos de comportamiento y la persona queda, como máximo, aprobada con segundo firmante.',
    ejemplo: (v) => `Con ${fraccion(v.BANDA_REAL_RECHAZO)} y canon de $1.300.000: más de ${pesos(CANON_CASO * v.BANDA_REAL_RECHAZO)} en mora rechaza.`,
    rige: 'a5d',
    motivo: true,
    ...DECISION,
  },
  PENAL_REAL_TOLERADA: {
    nombre: 'Comportamiento con mora tolerada de comercio',
    seccion: 'a5d_mora',
    sub: 'Con comercio, servicios públicos u otro sector',
    unidad: 'puntos',
    queHace:
      'Puntos de comportamiento (de 10) de quien tiene una mora tolerada de comercio u otro sector. Es un número negativo: resta. Como referencia: sin mora son 10, con mora de telefonía tolerada 0 y con mora en banda menos 15.',
    ejemplo: (v) => `Con ${fmt(v.PENAL_REAL_TOLERADA, true)}: el comportamiento pasa de 10 puntos a ${fmt(v.PENAL_REAL_TOLERADA, true)}.`,
    rige: 'a5d',
    ...DECISION,
  },
  MIN_OBLIGACIONES_FINANCIERAS_AL_DIA: {
    nombre: 'Respaldo de una mora no financiera',
    seccion: 'a5d_mora',
    sub: 'Respaldo',
    unidad: 'obligaciones',
    queHace:
      'Quien tiene una mora vigente no financiera debe tener al menos estas obligaciones financieras vigentes y al día, como deudor principal. Si no, el estudio se rechaza por falta de respaldo, aunque la mora esté por debajo de la banda, salvo en la vía rápida cuando toda la mora es de telefonía, televisión o internet: esa mora se descarta.',
    nota: 'Una mora no financiera ya pagada no es mora vigente y no exige respaldo.',
    ejemplo: (v) =>
      `Con ${v.MIN_OBLIGACIONES_FINANCIERAS_AL_DIA}: una mora de $150.000 en un almacén, con ${obligaciones(Math.max(0, v.MIN_OBLIGACIONES_FINANCIERAS_AL_DIA - 1))} al día, rechaza el estudio.`,
    rige: 'a5d',
    motivo: true,
    ...DECISION,
  },
  VIA_RAPIDA_SCORE: {
    nombre: 'Vía rápida: puntaje mínimo en la central',
    seccion: 'a5d_mora',
    sub: 'Vía rápida',
    unidad: 'num',
    queHace:
      'Desde este puntaje de la central, con las obligaciones financieras al día que pide el valor siguiente, las moras de telefonía, televisión e internet se descartan por completo: no cuentan en la razón de mora, no restan en comportamiento y no exigen respaldo. No cambia nada para las moras financieras, las castigadas ni las de comercio.',
    ejemplo: (v) =>
      `Con ${v.VIA_RAPIDA_SCORE}: con puntaje de la central de ${v.VIA_RAPIDA_SCORE + 30} y ${obligaciones(v.VIA_RAPIDA_MIN_OBLIG_FIN)} al día, una mora de celular de $400.000 no cuenta.`,
    rige: 'a5d',
    ...DECISION,
  },
  VIA_RAPIDA_MIN_OBLIG_FIN: {
    nombre: 'Vía rápida: obligaciones financieras al día',
    seccion: 'a5d_mora',
    sub: 'Vía rápida',
    unidad: 'obligaciones',
    queHace: 'Obligaciones financieras vigentes y al día, como deudor principal, que necesita la persona, además del puntaje de la central, para entrar a la vía rápida.',
    rige: 'a5d',
    ...DECISION,
  },

  // ── Sustituciones y consulta adicional ────────────────────────────────────
  MAX_SUSTITUCIONES: {
    nombre: 'Sustituciones por estudio',
    seccion: 'a5d_sustituciones',
    sub: 'Sustituciones',
    unidad: 'veces',
    queHace:
      'Veces que la inmobiliaria puede cambiar a una persona del estudio que no pasa o no completa las condiciones, en total sobre el mismo estudio. Agotadas, el estudio no admite más cambios. Retirar a una persona por coincidencia en listas no cuenta y no se cobra.',
    ejemplo: (v) =>
      v.MAX_SUSTITUCIONES > 0
        ? `Con ${v.MAX_SUSTITUCIONES}: después de ${v.MAX_SUSTITUCIONES === 1 ? 'un cambio' : `${v.MAX_SUSTITUCIONES} cambios`}, el estudio no admite otro.`
        : 'Con 0: no se puede cambiar a ninguna persona del estudio.',
    rige: 'a5d',
    ...DECISION,
  },
  VALOR_CONSULTA_ADICIONAL: {
    nombre: 'Consulta adicional (sin IVA)',
    seccion: 'a5d_sustituciones',
    sub: 'Consulta adicional',
    unidad: 'cop',
    queHace:
      'Se cobra, más IVA, por la consulta de cada persona nueva que entra por sustitución, y por consultar de nuevo a quien ya pasó cuando su reporte venció. Se paga antes de la consulta, aparte del paquete prepagado, y el valor se avisa antes de cargar a la persona.',
    nota: 'Sin la Adenda 7, agregar el segundo firmante que pide el estudio no se cobra: no es una sustitución.',
    conA7:
      'el precio del estudio cubre la consulta de las «personas incluidas en el precio del estudio», en cualquier rol y contando a las que ya salieron; desde la siguiente, se cobra esta consulta por cada persona nueva a quien gestiona o pagó el estudio, también si entra como primer segundo firmante',
    ejemplo: (v) => `Con IVA del ${fmt(v.TARIFA_IVA)} %, cada consulta adicional cuesta ${pesos(v.VALOR_CONSULTA_ADICIONAL * (1 + v.TARIFA_IVA / 100))}.`,
    rige: 'a5d',
  },
  DIAS_VIGENCIA_REPORTE: {
    nombre: 'Días que se reutiliza el reporte de la central',
    seccion: 'a5d_sustituciones',
    sub: 'Consulta adicional',
    unidad: 'dias',
    queHace:
      'Días desde la consulta a la central en que su resultado se reutiliza sin consultar de nuevo: se conserva a la persona que ya pasó cuando se sustituye a la otra. Vencidos, la nueva consulta se cobra como consulta adicional. También fija hasta cuándo sirve el reporte para decidir una apelación. Un inmueble de canon mayor se reevalúa sin cobro mientras el resultado del estudio esté vigente (en los resultados anteriores a «Vigencia del resultado», mientras lo esté el reporte).',
    ejemplo: (v) =>
      `Con ${v.DIAS_VIGENCIA_REPORTE}: si a los ${v.DIAS_VIGENCIA_REPORTE + 5} días de la consulta se cambia a la otra persona, quien ya pasó se consulta de nuevo y se cobra.`,
    rige: 'a5d',
  },

  // ── Precio ────────────────────────────────────────────────────────────────
  PRIMA_VINCULACION: {
    nombre: 'Prima de vinculación',
    seccion: 'a5d_precio',
    sub: 'Al firmar el contrato',
    unidad: 'pct',
    queHace:
      'Porcentaje del canon mensual, más IVA, que se cobra una sola vez al firmar el contrato inicial, vaya la persona sola o con segundo firmante. La prórroga o la renovación no la cobran de nuevo.',
    ejemplo: (v) => {
      const base = (2_000_000 * v.PRIMA_VINCULACION) / 100
      return `Con canon de $2.000.000: ${pesos(base)} más IVA (${pesos(base * (1 + v.TARIFA_IVA / 100))}), una sola vez.`
    },
    rige: 'a5d',
  },
  TARIFA_MENSUAL: {
    nombre: 'Tarifa mensual única',
    seccion: 'a5d_precio',
    sub: 'Cada mes',
    unidad: 'pct',
    queHace:
      'Porcentaje del canon, más IVA, que se cobra cada mes por la fianza, igual para todos los contratos sin importar cómo se aprobó el estudio. Se cobra sobre el canon vigente hasta que termine el contrato.',
    conA7:
      'deja de ser igual para todos: en los estudios en los que se elige ir solo con la tarifa mensual alta se cobra esa, con el valor que tenía al elegirla',
    nota: 'Reemplaza las dos tarifas de hoy (aprobación automática y no automática).',
    ejemplo: (v) => tarifaEjemplo(v.TARIFA_MENSUAL, v.TARIFA_IVA),
    rige: 'a5d',
  },
  PORCENTAJE_CASHBACK: {
    nombre: 'Cashback',
    seccion: 'a5d_precio',
    sub: 'Cada mes',
    unidad: 'pct',
    queHace: 'Porcentaje de la tarifa mensual efectivamente pagada, sin IVA, que se reconoce como cashback, en las condiciones ya definidas para causarlo.',
    nota: 'El contrato de vivienda trae escrito este porcentaje: queda fijo en ese valor hoy y con la Adenda 5; cambiarlo exige una versión nueva del contrato.',
    ejemplo: (v) =>
      `Con tarifa del ${fmt(v.TARIFA_MENSUAL)} % y canon de $2.000.000: ${pesos((20_000 * v.TARIFA_MENSUAL * v.PORCENTAJE_CASHBACK) / 100)} al mes.`,
    rige: 'a5d',
  },
}

// ── Adenda 7 (resultado de estudios) ──────────────────────────────────────
// Los textos siguen las descripciones del API. El precio de la persona adicional y el máximo de cambios que nombra la
// adenda son los valores que ya existen (VALOR_CONSULTA_ADICIONAL y MAX_SUSTITUCIONES): no se duplican.
const META_A7: Record<string, MetaParametro> = {
  ADENDA7: {
    nombre: 'Resultado de estudios (Adenda 7)',
    seccion: 'a7',
    sub: 'Interruptor',
    unidad: 'onoff',
    queHace: 'Encendido: rige la Adenda 7, que cambia el canon máximo y desde cuándo se cobra la consulta de una persona nueva, y permite ir solo con una tarifa mensual más alta. Apagado: rige la Adenda 5 como hasta ahora.',
    excepciones: (v) => [
      `Canon máximo → se redondea hacia arriba al múltiplo de ${pesos(v.REDONDEO_CANON_MAXIMO)}.`,
      'Segundo firmante aprobado → el canon máximo se calcula sobre la suma de los ingresos ajustados de los dos.',
      `Precio del estudio → cubre la consulta de ${conUnidad(v.PERSONAS_INCLUIDAS, { clave: 'PERSONAS_INCLUIDAS', entero: true })}; las demás se pagan aparte, con el valor de «Consulta adicional».`,
      // Con un API anterior a la tarifa alta estos valores no llegan; con tolerancia 0 la opción no se ofrece.
      ...(typeof v.TARIFA_MENSUAL_ALTA === 'number' && v.TOLERANCIA_TARIFA_ALTA > 0
        ? [
            `Canon pedido hasta ${fmt(v.TOLERANCIA_TARIFA_ALTA)} % por encima del canon máximo → sin segundo firmante y si la persona cumple las condiciones para ir sola, la inmobiliaria puede elegir una tarifa mensual del ${fmt(v.TARIFA_MENSUAL_ALTA)} %: el estudio queda aprobado por el canon pedido.`,
          ]
        : []),
    ],
    etiquetaExcepciones: ['cambio al encenderla', 'cambios al encenderla'],
    nota: 'Solo se puede encender con la Adenda 5 encendida; mientras esté encendida, la Adenda 5 no se puede apagar.',
    rige: 'siempre',
    motivo: true,
    ...DECISION,
  },
  REDONDEO_CANON_MAXIMO: {
    nombre: 'Redondeo del canon máximo',
    seccion: 'a7',
    sub: 'Canon máximo',
    unidad: 'cop',
    queHace: 'El canon máximo se redondea hacia arriba al múltiplo más cercano de este valor.',
    ejemplo: (v) => {
      const exacto = (INGRESO_CASO_A7 * v.CANON_INGRESO_MAXIMO) / 100
      const r = v.REDONDEO_CANON_MAXIMO
      return r > 0 && Number.isFinite(exacto) ? `Con ${pesos(r)}: un canon máximo de ${pesos(exacto)} queda en ${pesos(redondeoA7(exacto, v))}.` : null
    },
    rige: 'a7',
    motivo: true,
  },
  PERSONAS_INCLUIDAS: {
    nombre: 'Personas incluidas en el precio del estudio',
    seccion: 'a7',
    sub: 'Cobro por persona',
    unidad: 'personas',
    queHace:
      'Personas consultadas que cubre el precio del estudio, en cualquier rol y en cualquier momento, contando a las que ya salieron. Desde la siguiente, la consulta de cada una se cobra aparte con el valor de «Consulta adicional», y el valor se avisa antes de invitarla.',
    ejemplo: (v) =>
      `Con ${v.PERSONAS_INCLUIDAS}: desde la persona ${v.PERSONAS_INCLUIDAS + 1}, la consulta de cada una cuesta ${pesos(v.VALOR_CONSULTA_ADICIONAL * (1 + v.TARIFA_IVA / 100))} con IVA.`,
    rige: 'a7',
    motivo: true,
  },
  TOLERANCIA_TARIFA_ALTA: {
    nombre: 'Tolerancia para la tarifa mensual alta',
    seccion: 'a7',
    sub: 'Ir solo con tarifa mensual alta',
    unidad: 'pct',
    queHace:
      'Cuánto puede pasar el canon pedido del canon máximo para ofrecer «ir solo con tarifa mensual alta». Solo se ofrece sin segundo firmante, si la persona cumple las condiciones para ir sola y en arriendos administrados por una inmobiliaria.',
    nota: 'También se ofrece en los estudios ya aprobados que sigan vigentes y sin contrato.',
    ejemplo: (v) =>
      v.TOLERANCIA_TARIFA_ALTA > 0
        ? `Con ${fmt(v.TOLERANCIA_TARIFA_ALTA)} %: si el canon máximo es ${pesos(CANON_CASO)}, se ofrece para un canon pedido de hasta ${pesos(Math.floor((CANON_CASO * (100 + v.TOLERANCIA_TARIFA_ALTA)) / 100 + 1e-6))}.`
        : 'Con 0 %: la opción no se ofrece.',
    rige: 'a7',
    motivo: true,
  },
  TARIFA_MENSUAL_ALTA: {
    nombre: 'Tarifa mensual alta',
    seccion: 'a7',
    sub: 'Ir solo con tarifa mensual alta',
    unidad: 'pct',
    queHace:
      'Porcentaje del canon, más IVA, que se cobra cada mes cuando se elige «ir solo con tarifa mensual alta». Rige durante todo el contrato; los porcentajes de la prima de vinculación y del cashback no cambian.',
    ejemplo: (v) => tarifaEjemplo(v.TARIFA_MENSUAL_ALTA, v.TARIFA_IVA),
    rige: 'a7',
    motivo: true,
  },
}

export const META: Record<string, MetaParametro> = {
  // ── Quién se aprueba ──────────────────────────────────────────────────────
  UMBRAL_APROBACION_AUTOMATICA: {
    saleConA5d: 'lo reemplaza el «puntaje para aprobar», junto con el puntaje mínimo en la central, el historial financiero y la ausencia de mora en banda',
    nombre: 'Puntaje para aprobar solo',
    seccion: 'aprobacion',
    sub: 'Puntaje del solicitante',
    unidad: 'puntos',
    queHace: 'Desde este puntaje (de 0 a 100) el estudio se aprueba sin un analista, si el ingreso alcanza y no hay alertas que lo manden a revisión.',
    ejemplo: (v) => `Con ${v.UMBRAL_APROBACION_AUTOMATICA}: un solicitante con ${v.UMBRAL_APROBACION_AUTOMATICA + 2} puntos se aprueba solo; con ${v.UMBRAL_APROBACION_AUTOMATICA - 1}, no.`,
    rige: 'siempre',
    ...DECISION,
  },
  UMBRAL_ZONA_GRIS: {
    saleConA5d: 'en lugar de la zona gris y de «Está cerca», deciden el «puntaje para aprobar» y el «piso para pedir segundo firmante»',
    nombre: 'Inicio de la zona gris (mínimo para no rechazar)',
    seccion: 'aprobacion',
    sub: 'Puntaje del solicitante',
    unidad: 'puntos',
    queHace: 'Por debajo de este puntaje el estudio se rechaza, salvo las excepciones. De aquí hasta el de aprobar solo, se pide coarrendatario («Está cerca»).',
    excepciones: [
      'La central exige un analista → no se rechaza: decide un analista.',
      'Con la Adenda 4, lo baja solo el canon sin ingreso comprobado → decide un analista, que pide soporte de ingreso.',
      'Con la Adenda 4, en estudios de inmobiliaria y desde el piso, lo baja solo el endeudamiento, o el endeudamiento y el canon, sin ingreso comprobado → se exige coarrendatario.',
    ],
    ejemplo: (v) =>
      `Con ${v.UMBRAL_ZONA_GRIS}: ${Math.min(v.UMBRAL_ZONA_GRIS + 5, v.UMBRAL_APROBACION_AUTOMATICA - 1)} puntos queda pendiente de un coarrendatario (sin inmobiliaria, decide un analista); ${v.UMBRAL_ZONA_GRIS - 5} se rechaza.`,
    rige: 'siempre',
    motivo: true,
    ...DECISION,
  },
  UMBRAL_CASCADA_RECHAZO: {
    saleConA5d: 'con dos centrales cuenta el puntaje mayor, y la segunda se consulta si la primera falla o no reporta puntaje; sin saldo por obligación, la mora no financiera vigente rechaza',
    nombre: 'Puntaje para rechazar sin consultar la segunda central',
    seccion: 'aprobacion',
    sub: 'Segunda central',
    unidad: 'puntos',
    queHace: 'Para ahorrar consultas: si con la primera central (casi siempre DataCrédito) el puntaje del solicitante (0 a 100) sale por debajo de este valor, el caso ya es claramente malo y se rechaza sin pagar la segunda consulta, salvo las excepciones.',
    excepciones: [
      'El puntaje que reporta la central cae en la franja que exige un analista → se consulta la segunda central.',
      'Con la Adenda 4, solo lo baja el canon frente a un ingreso no comprobado → se consulta la segunda central.',
    ],
    ejemplo: (v) =>
      `Con ${v.UMBRAL_CASCADA_RECHAZO}: ${Math.max(0, v.UMBRAL_CASCADA_RECHAZO - 5)} puntos se rechaza solo con la primera central; ${v.UMBRAL_CASCADA_RECHAZO + 15} puntos consulta también la segunda.`,
    rige: 'siempre',
    motivo: true,
    ...DECISION,
  },
  UMBRAL_CASCADA_APROBACION: {
    saleConA5d: 'con dos centrales cuenta el puntaje mayor, y la segunda se consulta si la primera falla o no reporta puntaje; sin saldo por obligación, la mora no financiera vigente rechaza',
    nombre: 'Puntaje para aprobar sin consultar la segunda central',
    seccion: 'aprobacion',
    sub: 'Segunda central',
    unidad: 'puntos',
    queHace: 'Para ahorrar consultas: si con la primera central el puntaje del solicitante (0 a 100) llega a este valor, el caso ya es claramente bueno y no se paga la segunda consulta. Se aprueba si el ingreso alcanza y nada pide revisión. Entre este valor y el de rechazo se consultan las dos centrales.',
    ejemplo: (v) =>
      `Con ${v.UMBRAL_CASCADA_APROBACION}: ${Math.min(100, v.UMBRAL_CASCADA_APROBACION + 2)} puntos se decide solo con la primera central; ${v.UMBRAL_CASCADA_APROBACION - 2} consulta también la segunda.`,
    rige: 'siempre',
    ...DECISION,
  },
  UMBRAL_SCORE_RECHAZO: {
    conA5d: 'sigue rechazando a cualquier persona del estudio por debajo de este valor; si se consultan las dos centrales, cuenta el puntaje mayor y no el promedio',
    nombre: 'Puntaje mínimo en la central',
    seccion: 'aprobacion',
    sub: 'Puntaje que reporta la central',
    unidad: 'num',
    queHace: 'Si el puntaje que reporta la central (o el promedio de las dos, cuando se consultan ambas) es menor que este valor, el estudio se rechaza sin importar el resto, y un coarrendatario así no cuenta.',
    ejemplo: (v) => {
      const r = v.UMBRAL_SCORE_RECHAZO
      const s = v.UMBRAL_SCORE_REVISION
      return r + 10 <= s
        ? `Con ${r}: ${r - 20} en DataCrédito rechaza el estudio; ${r + 10} no rechaza: se consulta TransUnion y, si el promedio de las dos queda entre ${r} y ${s}, lo decide un analista; por debajo de ${r}, se rechaza.`
        : `Con ${r}: ${r - 20} en DataCrédito rechaza el estudio; ${r + 10} no rechaza: se consulta TransUnion y decide el promedio de las dos.`
    },
    rige: 'siempre',
    motivo: true,
    ...DECISION,
  },
  UMBRAL_SCORE_REVISION: {
    saleConA5d: 'por debajo del «puntaje mínimo en la central para ir sin segundo firmante» se pide segundo firmante, sin pasar por un analista',
    nombre: 'Puntaje en la central que exige un analista',
    seccion: 'aprobacion',
    sub: 'Puntaje que reporta la central',
    unidad: 'num',
    queHace: 'Si el puntaje que reporta la central (o el promedio de las dos) queda entre el mínimo y este valor, el estudio no se aprueba ni se rechaza por puntaje: lo decide un analista.',
    ejemplo: (v) => {
      const r = v.UMBRAL_SCORE_RECHAZO
      const s = v.UMBRAL_SCORE_REVISION
      return s < r
        ? `Con ${s}: queda por debajo del puntaje mínimo (${r}), así que esta regla no manda ningún caso a un analista.`
        : `Con ${s}: un puntaje (o promedio) de ${Math.round((r + s) / 2)} lo decide un analista; desde ${s + 1} sigue el cálculo normal.`
    },
    rige: 'siempre',
    ...DECISION,
  },
  DIAS_MORA_RECIENTE_RECHAZO: {
    conA5d:
      'solo cuentan las moras financieras, dentro de los «meses en que una mora financiera rechaza» y no de los últimos 6; las de telefonía, comercio o servicios públicos se tratan por bandas',
    nombre: 'Mora de los últimos 6 meses que rechaza: desde cuántos días',
    seccion: 'aprobacion',
    sub: 'Moras que rechazan',
    unidad: 'dias',
    queHace:
      'Si en los últimos 6 meses la persona tuvo una mora de al menos estos días, el estudio se rechaza sin importar el puntaje. La central reporta la mora por tramos (30, 60, 90 o 120 días); en 30, cualquier mora reportada rechaza.',
    ejemplo: (v) =>
      v.DIAS_MORA_RECIENTE_RECHAZO === 30
        ? 'Con 30: una mora de 30 días hace 4 meses rechaza el estudio.'
        : `Con ${v.DIAS_MORA_RECIENTE_RECHAZO}: una mora de 30 días hace 4 meses no rechaza (sigue restando puntos); una de ${v.DIAS_MORA_RECIENTE_RECHAZO} días sí.`,
    rige: 'siempre',
    opciones: [30, 60, 90, 120],
    nota: 'Esta regla solo aplica con DataCrédito: TransUnion no informa la mora mes a mes. Moverlo exige autorización escrita de la Dirección de Riesgo.',
    motivo: true,
    ...DECISION,
  },
  UMBRAL_DIFERENCIA_INGRESO: {
    conA5d: 'ya no manda el estudio a un analista; queda solo como señal para el equipo de Cofianza',
    nombre: 'Diferencia de ingreso que pide revisión',
    seccion: 'aprobacion',
    sub: 'Otras alertas',
    unidad: 'pct',
    queHace: 'Si el ingreso que declara el solicitante se aleja más de este porcentaje del que estima la central, el estudio no se aprueba solo: lo revisa un analista. Nunca rechaza.',
    ejemplo: (v) => {
      const d = v.UMBRAL_DIFERENCIA_INGRESO / 100
      return `Con ${fmt(v.UMBRAL_DIFERENCIA_INGRESO)} %: si la central estima $2.000.000 y el solicitante declara más de ${pesos(2_000_000 * (1 + d))}${d < 1 ? ` o menos de ${pesos(2_000_000 * (1 - d))}` : ''}, va a un analista.`
    },
    rige: 'siempre',
    ...DECISION,
  },
  UMBRAL_SIMILITUD_BIOMETRICA: {
    nombre: 'Parecido mínimo entre la selfie y la cédula',
    seccion: 'aprobacion',
    sub: 'Otras alertas',
    unidad: 'pct',
    queHace: 'En la autorización y en la firma, si la selfie se parece a la cédula menos que este porcentaje, un analista confirma la identidad por otro medio. Nunca rechaza.',
    ejemplo: (v) => `Con ${fmt(v.UMBRAL_SIMILITUD_BIOMETRICA)} %: un parecido de ${fmt(v.UMBRAL_SIMILITUD_BIOMETRICA - 4)} % pasa a un analista.`,
    rige: 'siempre',
    ...DECISION,
  },

  // ── Cómo se mide el ingreso ───────────────────────────────────────────────
  ADENDA3_V2: {
    nombre: 'Reglas de coarrendatarios e ingreso (Adenda 3)',
    seccion: 'ingreso',
    sub: 'Paquete de reglas',
    unidad: 'onoff',
    queHace: 'Encendido: el ingreso estimado se ajusta aparte para el canon y para las deudas, el coarrendatario suma puntos e ingreso, y a quien casi aprueba se le ofrece presentar uno («Está cerca»). Apagado: se decide como antes.',
    nota: 'No se puede apagar mientras estén encendidas las reglas de capacidad de pago (Adenda 4) o la Adenda 5.',
    rige: 'siempre',
    motivo: true,
    ...DECISION,
  },
  FACTOR_AJUSTE_INGRESO_CANON: {
    conA5d: 'el tope pasa a ser la «parte del ingreso que puede ser canon»',
    nombre: 'Ajuste del ingreso para medir el canon',
    seccion: 'ingreso',
    sub: 'Ajustes del ingreso',
    unidad: 'factor',
    queHace: 'Las centrales suelen estimar un ingreso más bajo que el real. Por eso, para medir cuánto pesa el canon, el ingreso estimado se multiplica por este número (1,50 = se toma un 50 % más). Afecta el puntaje, el tope del 40 % y el canon máximo del certificado. No se aplica a un ingreso comprobado con documentos.',
    ejemplo: (v) => {
      const f = v.FACTOR_AJUSTE_INGRESO_CANON
      return `Con ×${fmt(f)}: si la central estima $2.000.000, el canon se mide contra ${pesos(2_000_000 * f)}; el tope del 40 % deja un canon de hasta ${pesos(800_000 * f)}.`
    },
    rige: 'v2',
    ...DECISION,
  },
  FACTOR_AJUSTE_INGRESO_DTI: {
    conA5d: 'el tope pasa a ser el «endeudamiento máximo»',
    nombre: 'Ajuste del ingreso para medir el endeudamiento',
    seccion: 'ingreso',
    sub: 'Ajustes del ingreso',
    unidad: 'factor',
    queHace: 'Igual que el anterior, pero para medir qué parte del ingreso se le va en cuotas de deudas: el ingreso estimado se multiplica por este número (1,15 = se toma un 15 % más). Afecta el puntaje y el tope del 65 %. No se aplica a un ingreso comprobado con documentos.',
    ejemplo: (v) => {
      const f = v.FACTOR_AJUSTE_INGRESO_DTI
      return `Con ×${fmt(f)}: si la central estima $2.000.000, el endeudamiento se mide contra ${pesos(2_000_000 * f)}; el tope del 65 % deja hasta ${pesos(1_300_000 * f)} al mes en cuotas.`
    },
    rige: 'v2',
    ...DECISION,
  },
  USAR_PISOS_FACTUALES: {
    nombre: 'Usar el ingreso mínimo que muestran sus deudas',
    seccion: 'ingreso',
    sub: 'Ajustes del ingreso',
    unidad: 'onoff',
    queHace: 'Si la persona ya paga cuotas altas cada mes, es porque gana al menos lo suficiente para pagarlas. Encendido: si ese ingreso mínimo que muestran sus deudas es mayor que el estimado, el canon se mide contra ese ingreso. Apagado: solo se calcula y se anota en el estudio.',
    nota: 'Solo actúa si la central estimó un ingreso y no hay uno comprobado, y solo cambia la medida del canon, no la de las deudas.',
    rige: 'v2',
    ...DECISION,
  },
  CRITERIO_SELECCION_INGRESO: {
    nombre: 'Ingreso a usar si las dos centrales lo estiman',
    seccion: 'ingreso',
    sub: 'Ajustes del ingreso',
    unidad: 'criterio',
    queHace: 'Cuando DataCrédito y TransUnion estiman ingresos distintos, se elige cuál usar: el mayor (más favorable al solicitante) o el menor (más prudente). Un ingreso comprobado con documentos siempre manda sobre los dos.',
    rige: 'parcial',
    notaRige: 'hoy solo DataCrédito entrega un ingreso estimado, así que no hay dos para elegir',
    ...DECISION,
  },
  FACTOR_AJUSTE_INGRESO: {
    nombre: 'Ajuste único del ingreso (reglas anteriores)',
    seccion: 'ingreso',
    sub: 'Ajustes del ingreso',
    unidad: 'factor',
    queHace: 'Con las reglas de coarrendatarios e ingreso apagadas, el ingreso estimado se multiplicaba por este factor para medir el canon y las deudas.',
    rige: 'sin_v2',
    notaRige: 'solo cuenta con las reglas de coarrendatarios e ingreso apagadas',
    ...DECISION,
  },
  ADENDA3_INGRESO: {
    nombre: 'Interruptor antiguo del ingreso (retirado)',
    seccion: 'ingreso',
    unidad: 'onoff',
    queHace: 'No hace nada: lo reemplazaron las reglas de coarrendatarios e ingreso. Queda fijo en apagado.',
    rige: 'nunca',
  },

  // ── Coarrendatarios ───────────────────────────────────────────────────────
  PUNTAJE_MINIMO_TITULAR_PARA_COARRENDATARIO: {
    saleConA5d: 'el segundo firmante se pide desde el «piso para pedir segundo firmante»',
    nombre: 'Puntaje mínimo para ofrecer coarrendatario',
    seccion: 'coarrendatarios',
    sub: 'Cuándo se pide',
    unidad: 'puntos',
    queHace: 'Desde este puntaje, el solicitante de una inmobiliaria que no alcanza a aprobarse solo recibe «Está cerca» y puede presentar un coarrendatario. Por debajo, ningún coarrendatario cuenta.',
    excepciones: [
      'Solicitante sin historial en las centrales → no aplica.',
      'Quedó por debajo solo por el endeudamiento, o por el endeudamiento y el canon → manda el puntaje mínimo para exigir coarrendatario.',
    ],
    ejemplo: (v) =>
      `Con ${v.PUNTAJE_MINIMO_TITULAR_PARA_COARRENDATARIO}: ${Math.min(v.PUNTAJE_MINIMO_TITULAR_PARA_COARRENDATARIO + 8, v.UMBRAL_APROBACION_AUTOMATICA - 1)} puntos recibe «Está cerca»; ${v.PUNTAJE_MINIMO_TITULAR_PARA_COARRENDATARIO - 2} no.`,
    rige: 'v2',
    ...DECISION,
  },
  PUNTAJE_PISO_COARRENDATARIO: {
    saleConA5d: 'lo reemplaza el «piso para pedir segundo firmante», que vale para cualquier causa',
    nombre: 'Puntaje mínimo para exigir coarrendatario',
    seccion: 'coarrendatarios',
    sub: 'Cuándo se pide',
    unidad: 'puntos',
    queHace: 'En estudios de una inmobiliaria: si el solicitante queda por debajo de la zona gris solo por el endeudamiento, o por el endeudamiento y el canon, sin ingreso comprobado, desde este puntaje se le exige un coarrendatario y decide un analista. Por debajo, o sin inmobiliaria, se rechaza, salvo la excepción.',
    excepciones: ['Lo baja solo el canon sin ingreso comprobado → no se rechaza: decide un analista, que pide soporte de ingreso.'],
    ejemplo: (v) =>
      v.PUNTAJE_PISO_COARRENDATARIO > 0
        ? `Con ${v.PUNTAJE_PISO_COARRENDATARIO}: ${Math.min(v.PUNTAJE_PISO_COARRENDATARIO + 4, v.UMBRAL_ZONA_GRIS - 1)} puntos por esas causas debe presentar coarrendatario; ${v.PUNTAJE_PISO_COARRENDATARIO - 1} se rechaza.`
        : 'Con 0: todo solicitante que quede por debajo de la zona gris solo por esas causas debe presentar coarrendatario.',
    rige: 'v2_a4',
    motivo: true,
    ...DECISION,
  },
  VIGENCIA_CONDICION_COARRENDATARIO_DIAS: {
    conA5d: 'es el plazo para presentar el segundo firmante; vencido sin uno válido, el estudio se rechaza',
    nombre: 'Plazo para presentar el coarrendatario',
    seccion: 'coarrendatarios',
    sub: 'Cuándo se pide',
    unidad: 'dias',
    queHace: 'Días para presentar el coarrendatario después de «Está cerca». Al vencer sin uno que resuelva la condición, decide un analista, salvo las excepciones.',
    excepciones: [
      'El coarrendatario era obligatorio → se rechaza.',
      'El ingreso comprobado del solicitante no alcanzaba → se rechaza.',
    ],
    rige: 'v2',
    ...DECISION,
  },
  HORAS_ESPERA_AUTORIZACION: {
    conA5d: 'la espera sigue igual y vale para las dos personas del estudio',
    nombre: 'Espera a que autorice el coarrendatario',
    seccion: 'coarrendatarios',
    sub: 'Cuándo se pide',
    unidad: 'horas',
    queHace:
      'Si un coarrendatario invitado no ha autorizado, la decisión sobre el solicitante (ya consultado) espera estas horas; luego se decide con quienes autorizaron.',
    rige: 'a4',
    notaRige: 'solo en la primera decisión; no espera si el solicitante incumple algo que el coarrendatario no compensa o si la primera central sola ya lo aprueba',
    ...DECISION,
  },
  PUNTAJE_MINIMO_COARRENDATARIO: {
    conA5d: 'es el puntaje mínimo del segundo firmante, que además no puede tener ninguna causa de rechazo; no se le exigen el puntaje mínimo en la central para ir sin segundo firmante ni historial financiero',
    nombre: 'Puntaje mínimo para que un coarrendatario cuente',
    seccion: 'coarrendatarios',
    sub: 'Cuánto aporta',
    unidad: 'puntos',
    queHace: 'Un coarrendatario con menos de este puntaje no suma puntos ni ingreso y se informa como no válido; el estudio del solicitante sigue su curso.',
    rige: 'v2',
    ...DECISION,
  },
  BONO_COARRENDATARIO_70_79: {
    conA5d: 'se suman al puntaje del titular; el estudio se aprueba si con ellos llega al «puntaje para aprobar»',
    nombre: 'Puntos que suma un coarrendatario de 70 a 79',
    seccion: 'coarrendatarios',
    sub: 'Cuánto aporta',
    unidad: 'puntos',
    queHace: 'Se suman al puntaje del solicitante si su mejor coarrendatario válido tiene de 70 a 79. Los de varios coarrendatarios no se suman entre sí.',
    ejemplo: (v) =>
      `Solicitante con 80 y coarrendatario con 75: ${80 + v.BONO_COARRENDATARIO_70_79} puntos${80 + v.BONO_COARRENDATARIO_70_79 >= v.UMBRAL_APROBACION_AUTOMATICA ? ': se aprueba solo si el ingreso alcanza y no hay alertas' : ''}.`,
    rige: 'v2',
    ...DECISION,
  },
  BONO_COARRENDATARIO_80_89: {
    conA5d: 'se suman al puntaje del titular; el estudio se aprueba si con ellos llega al «puntaje para aprobar»',
    nombre: 'Puntos que suma un coarrendatario de 80 a 89',
    seccion: 'coarrendatarios',
    sub: 'Cuánto aporta',
    unidad: 'puntos',
    queHace: 'Se suman al puntaje del solicitante si su mejor coarrendatario válido tiene de 80 a 89.',
    ejemplo: (v) =>
      `Solicitante con 76 y coarrendatario con 82: ${76 + v.BONO_COARRENDATARIO_80_89} puntos${76 + v.BONO_COARRENDATARIO_80_89 >= v.UMBRAL_APROBACION_AUTOMATICA ? ': se aprueba solo si el ingreso alcanza y no hay alertas' : ''}.`,
    rige: 'v2',
    ...DECISION,
  },
  BONO_COARRENDATARIO_90_100: {
    conA5d: 'se suman al puntaje del titular; el estudio se aprueba si con ellos llega al «puntaje para aprobar»',
    nombre: 'Puntos que suma un coarrendatario de 90 a 100',
    seccion: 'coarrendatarios',
    sub: 'Cuánto aporta',
    unidad: 'puntos',
    queHace: 'Se suman al puntaje del solicitante si su mejor coarrendatario válido tiene de 90 a 100.',
    ejemplo: (v) =>
      `Solicitante con 72 y coarrendatario con 92: ${72 + v.BONO_COARRENDATARIO_90_100} puntos${72 + v.BONO_COARRENDATARIO_90_100 >= v.UMBRAL_APROBACION_AUTOMATICA ? ': se aprueba solo si el ingreso alcanza y no hay alertas' : ''}.`,
    rige: 'v2',
    ...DECISION,
  },
  INGRESO_COARRENDATARIO_COMPUTABLE: {
    saleConA5d: 'el ingreso del segundo firmante cuenta completo, solo para el endeudamiento y solo si lo mejora; no aumenta el canon máximo',
    conA7: 'el ingreso ajustado del segundo firmante aprobado se suma completo también para el canon máximo',
    nombre: 'Parte del ingreso del coarrendatario que se suma',
    seccion: 'coarrendatarios',
    sub: 'Cuánto aporta',
    unidad: 'pct',
    queHace: 'Parte del ingreso de cada coarrendatario válido que se suma al del solicitante para medir el canon y las deudas. Sus cuotas cuentan completas.',
    ejemplo: (v) => `Con ${fmt(v.INGRESO_COARRENDATARIO_COMPUTABLE)} %: un coarrendatario con ingreso de $2.000.000 suma ${pesos(20_000 * v.INGRESO_COARRENDATARIO_COMPUTABLE)}.`,
    rige: 'v2',
    ...DECISION,
  },
  UMBRAL_COARRENDATARIO: {
    saleConA5d: 'un solicitante sin historial sigue las mismas reglas que los demás, y el segundo firmante se mide con el puntaje mínimo para que un coarrendatario cuente',
    nombre: 'Puntaje del coarrendatario para un solicitante sin historial',
    seccion: 'coarrendatarios',
    sub: 'Solicitantes sin historial',
    unidad: 'puntos',
    queHace: 'Si el solicitante no tiene historial en ninguna central, un analista solo puede aprobarlo con un coarrendatario válido de este puntaje o más.',
    rige: 'parcial',
    notaRige: 'hoy solo pesa cuando un analista aprueba a un solicitante sin historial, y en estudios decididos antes de las reglas nuevas de coarrendatarios',
    ...DECISION,
  },
  CUARTO_DESENLACE: {
    nombre: 'Interruptor antiguo de «Está cerca» (retirado)',
    seccion: 'coarrendatarios',
    unidad: 'onoff',
    queHace: 'No hace nada: lo reemplazaron las reglas de coarrendatarios e ingreso. Queda fijo en apagado.',
    rige: 'nunca',
  },

  // ── Capacidad de pago ─────────────────────────────────────────────────────
  ADENDA4: {
    conA5d: 'sus reglas siguen puntuando el endeudamiento por cómo paga la persona, pero el estudio ya no pasa por un analista: decide el puntaje',
    nombre: 'Reglas de capacidad de pago (Adenda 4)',
    seccion: 'capacidad',
    sub: 'Paquete de reglas',
    unidad: 'onoff',
    queHace: 'Encendido: sin ingreso comprobado con documentos, un endeudamiento alto o un canon alto frente al ingreso ya no rechazan solos (van a un analista o piden coarrendatario) y el endeudamiento se puntúa por cómo paga la persona. Apagado: se decide como antes.',
    nota: 'Solo se puede encender con las reglas de coarrendatarios e ingreso (Adenda 3) encendidas. No se puede apagar mientras esté encendida la Adenda 5.',
    rige: 'siempre',
    motivo: true,
    ...DECISION,
  },
  MIN_CREDITOS_VIGENTES_COHERENCIA: {
    nombre: 'Créditos activos mínimos para ser «buen pagador»',
    seccion: 'capacidad',
    sub: 'Quién es buen pagador',
    unidad: 'num',
    queHace: 'Para contar como buen pagador, la persona debe tener al menos estos créditos activos, todos al día.',
    ejemplo: (v) => `Con ${v.MIN_CREDITOS_VIGENTES_COHERENCIA}: quien tiene ${v.MIN_CREDITOS_VIGENTES_COHERENCIA - 1} créditos activos no cuenta como buen pagador, aunque esté al día.`,
    rige: 'a4',
    ...DECISION,
  },
  MESES_VENTANA_COMPORTAMIENTO: {
    nombre: 'Meses sin moras para ser «buen pagador»',
    seccion: 'capacidad',
    sub: 'Quién es buen pagador',
    unidad: 'meses',
    queHace: 'Meses hacia atrás sin ninguna mora de más de 30 días que se exigen para contar como buen pagador. Solo 6 o 12.',
    rige: 'a4',
    opciones: [6, 12],
    ...DECISION,
  },
  RATIO_COBERTURA_ALTA: {
    nombre: 'Cuotas frente al canon para el puntaje alto',
    seccion: 'capacidad',
    sub: 'Puntos de endeudamiento del buen pagador',
    unidad: 'veces',
    queHace: 'Para quien paga al día pero aparece muy endeudado (más del 65 %) y no comprobó su ingreso: si lo que paga en cuotas cada mes es al menos estas veces el canon, demuestra que puede pagar y recibe los puntos del nivel alto en vez de 0. Ejemplo: con 3, quien paga $4.500.000 al mes en cuotas y busca un canon de $1.500.000.',
    ejemplo: (v) =>
      `Con canon de $1.500.000: quien paga ${pesos(1_500_000 * v.RATIO_COBERTURA_ALTA)} o más al mes en cuotas recibe ${v.PUNTOS_DTI_COMPORTAMIENTO_ALTO} de 15 puntos.`,
    rige: 'a4',
    ...DECISION,
  },
  PUNTOS_DTI_COMPORTAMIENTO_ALTO: {
    conA5d: 'siguen dando estos puntos, pero el estudio ya no pasa por un analista: decide el puntaje',
    nombre: 'Puntos del nivel alto',
    seccion: 'capacidad',
    sub: 'Puntos de endeudamiento del buen pagador',
    unidad: 'puntos',
    queHace: 'Puntos de endeudamiento (de 15), en vez de 0, para el buen pagador sin ingreso comprobado y con más del 65 % de endeudamiento, con cuotas en el nivel alto. Ese estudio no se aprueba sin un analista.',
    rige: 'a4',
    ...DECISION,
  },
  RATIO_COBERTURA_MEDIA: {
    nombre: 'Cuotas frente al canon para el puntaje medio',
    seccion: 'capacidad',
    sub: 'Puntos de endeudamiento del buen pagador',
    unidad: 'veces',
    queHace: 'Si paga en cuotas al mes al menos estas veces el canon, sin llegar al nivel alto, recibe los puntos del nivel medio; por debajo, 0. Mismo caso: buen pagador, sin ingreso comprobado y con más del 65 % de endeudamiento.',
    ejemplo: (v) =>
      `Con canon de $1.500.000: cuotas desde ${pesos(1_500_000 * v.RATIO_COBERTURA_MEDIA)} y por debajo de ${pesos(1_500_000 * v.RATIO_COBERTURA_ALTA)} al mes dan ${v.PUNTOS_DTI_COMPORTAMIENTO_MEDIO} de 15 puntos.`,
    rige: 'a4',
    ...DECISION,
  },
  PUNTOS_DTI_COMPORTAMIENTO_MEDIO: {
    conA5d: 'siguen dando estos puntos, pero el estudio ya no pasa por un analista: decide el puntaje',
    nombre: 'Puntos del nivel medio',
    seccion: 'capacidad',
    sub: 'Puntos de endeudamiento del buen pagador',
    unidad: 'puntos',
    queHace: 'Puntos de endeudamiento (de 15), en vez de 0, para el mismo caso con cuotas en el nivel medio. Ese estudio no se aprueba sin un analista.',
    rige: 'a4',
    ...DECISION,
  },
  FACTOR_CUOTA_MINIMA_TARJETA: {
    nombre: 'Cuota real de una tarjeta de crédito',
    seccion: 'capacidad',
    sub: 'Tarjetas de crédito',
    unidad: 'num',
    queHace: 'Algunas centrales reportan como «cuota» de una tarjeta de crédito todo lo que se debe en ella, como si se pagara completo cada mes. En ese caso se cuenta solo esta parte del saldo (0,05 = 5 %), que es lo que se paga en realidad. Así la persona no parece más endeudada de lo que está.',
    ejemplo: (v) => `Con ${fmt(v.FACTOR_CUOTA_MINIMA_TARJETA)}: una tarjeta con saldo de $2.000.000 reportada con cuota de $2.000.000 cuenta ${pesos(2_000_000 * v.FACTOR_CUOTA_MINIMA_TARJETA)} al mes.`,
    rige: 'a4',
    ...DECISION,
  },
  DIAS_VIGENCIA_INGRESO_VERIFICADO: {
    nombre: 'Días que vale un ingreso comprobado',
    seccion: 'capacidad',
    sub: 'Ingreso comprobado con documentos',
    unidad: 'dias',
    queHace: 'Días que vale el ingreso que un analista comprueba con documentos, contados desde la fecha del documento. Vencido, el estudio se trata como sin ingreso comprobado.',
    rige: 'a4',
    ...DECISION,
  },
  DIAS_VIGENCIA_CERTIFICACION_LABORAL: {
    nombre: 'Antigüedad máxima de la certificación laboral',
    seccion: 'capacidad',
    sub: 'Ingreso comprobado con documentos',
    unidad: 'dias',
    queHace: 'Una certificación laboral más vieja que estos días no se acepta para comprobar el ingreso de un empleado.',
    rige: 'a4',
    ...DECISION,
  },
  CONSULTAS_APELACION_ASUMIDAS: {
    nombre: 'Consultas que Cofianza paga en una apelación',
    seccion: 'capacidad',
    sub: 'Apelaciones',
    unidad: 'consultas',
    queHace: 'Si Cofianza repite a su costo la consulta a la central (1) o no (0) cuando, al responder la primera apelación de un estudio, el reporte ya venció (30 días). Una apelación posterior nunca la tiene. En 0, esa apelación se cierra.',
    rige: 'siempre',
    opciones: [0, 1],
    conA5d: 'el reporte vence a los «Días que se reutiliza el reporte de la central», no a los 30 días',
  },

  // ── Precios y cobros ──────────────────────────────────────────────────────
  PRECIO_ESTUDIO_INDIVIDUAL: {
    nombre: 'Precio del estudio (sin IVA)',
    seccion: 'precios',
    sub: 'Estudio',
    unidad: 'cop',
    queHace: 'Lo que se cobra por un estudio que no sale de un paquete prepagado. El IVA se suma encima. Un enlace de pago ya enviado conserva su valor.',
    ejemplo: (v) => `Con IVA del ${fmt(v.TARIFA_IVA)} %, el solicitante paga ${pesos(v.PRECIO_ESTUDIO_INDIVIDUAL * (1 + v.TARIFA_IVA / 100))}.`,
    rige: 'siempre',
  },
  TARIFA_IVA: {
    nombre: 'IVA',
    seccion: 'precios',
    sub: 'Estudio',
    unidad: 'pct',
    queHace:
      'Se suma al estudio, a los paquetes, a la prima de vinculación, a la tarifa mensual de la fianza y a las compras de inventarios, y con él se facturan esos cobros.',
    rige: 'siempre',
  },
  TARIFA_VIA_AUTOMATICA: {
    saleConA5d: 'la reemplaza la «tarifa mensual única»',
    nombre: 'Tarifa mensual: aprobación automática',
    seccion: 'precios',
    sub: 'Tarifa mensual de la fianza',
    unidad: 'pct',
    queHace: 'Porcentaje del canon, más IVA, que se cobra cada mes por la fianza si el estudio se aprueba solo (también con coarrendatario) y en otro caso.',
    excepciones: [
      'Un analista lo aprueba sin condiciones y solo lo frenaron las reglas de capacidad de pago o que la persona prefirió que un analista verificara su identidad → también se cobra esta tarifa.',
    ],
    etiquetaExcepciones: ['otro caso', 'otros casos'],
    ejemplo: (v) => tarifaEjemplo(v.TARIFA_VIA_AUTOMATICA, v.TARIFA_IVA),
    rige: 'siempre',
  },
  TARIFA_VIA_NO_AUTOMATICA: {
    saleConA5d: 'la reemplaza la «tarifa mensual única»',
    nombre: 'Tarifa mensual: aprobación no automática',
    seccion: 'precios',
    sub: 'Tarifa mensual de la fianza',
    unidad: 'pct',
    queHace: 'Porcentaje del canon, más IVA, que se cobra cada mes por la fianza en las demás aprobaciones: de un analista por otros motivos, con una condición adicional o de la Gerencia General sobre el tope.',
    ejemplo: (v) => tarifaEjemplo(v.TARIFA_VIA_NO_AUTOMATICA, v.TARIFA_IVA),
    rige: 'siempre',
  },
  TARIFA_COBRO_DESDE: {
    nombre: 'Mes desde el que la plataforma cobra la tarifa mensual',
    seccion: 'precios',
    sub: 'Tarifa mensual de la fianza',
    unidad: 'mes',
    queHace: 'Primer mes cuya tarifa mensual liquida y factura la plataforma. Los meses anteriores se cobran por fuera. «Sin activar» = la plataforma no cobra ningún mes.',
    notaRige: 'además Tecnología debe tener encendido el cobro automático de la tarifa; si está apagado, no se liquida ningún mes aunque aquí haya uno elegido',
    rige: 'siempre',
  },
  VIGENCIA_PAQUETE_MESES: {
    nombre: 'Duración de un paquete de estudios',
    seccion: 'precios',
    sub: 'Paquetes de estudios',
    unidad: 'meses',
    queHace: 'Meses que duran los cupos de un paquete prepagado, desde que se aprueba el pago. Al vencer, los cupos sin usar se pierden. Los paquetes ya comprados conservan su fecha.',
    rige: 'siempre',
  },
  ALERTA_SALDO_MINIMO_CUPOS: {
    nombre: 'Aviso de cupos por agotarse',
    seccion: 'precios',
    sub: 'Paquetes de estudios',
    unidad: 'num',
    queHace: 'Cuando los cupos disponibles de una inmobiliaria bajan de este número, sus titulares reciben un aviso en la plataforma y por correo. No bloquea nada.',
    rige: 'siempre',
  },
  PORCENTAJE_BENEFICIO_TRADICIONAL: {
    nombre: 'Beneficio de la inmobiliaria en modalidad Tradicional',
    seccion: 'precios',
    sub: 'Modalidad Tradicional',
    unidad: 'pct',
    queHace: 'Al firmarse un contrato Tradicional, se le reconoce a la inmobiliaria este porcentaje de lo pagado por el estudio sin IVA. Queda acumulado, sin pagarse.',
    ejemplo: (v) =>
      `Con ${fmt(v.PORCENTAJE_BENEFICIO_TRADICIONAL)} % y un estudio pagado a ${pesos(v.PRECIO_ESTUDIO_INDIVIDUAL)} sin IVA, se acumulan ${pesos((v.PRECIO_ESTUDIO_INDIVIDUAL * v.PORCENTAJE_BENEFICIO_TRADICIONAL) / 100)}.`,
    rige: 'siempre',
  },
  ALERTA_MEZCLA_TRADICIONAL_PAQUETE_25: {
    nombre: 'Aviso por muchos contratos Tradicional (paquete de 25)',
    seccion: 'precios',
    sub: 'Modalidad Tradicional',
    unidad: 'pct',
    queHace:
      'Si una inmobiliaria con paquete de 25 vigente supera este porcentaje de contratos Tradicional en 6 meses (mínimo 5 contratos), se avisa a la Gerencia General. No bloquea nada.',
    rige: 'siempre',
  },

  // ── Autorización y plazos ─────────────────────────────────────────────────
  DIAS_EXPIRACION_ESTUDIO: {
    nombre: 'Días que funciona el enlace de autorización',
    seccion: 'plazos',
    sub: 'Plazos',
    unidad: 'dias',
    queHace: 'Cada enlace de autorización funciona estos días desde que se envía. Si vence, el estudio sigue abierto y el enlace se puede reenviar, salvo que antes se cumpla el plazo para que el estudio se cierre sin la autorización del titular: ahí el enlace vence con el estudio.',
    rige: 'siempre',
  },
  DIAS_CADUCIDAD_ESTUDIO: {
    nombre: 'Días para que el estudio se cierre sin autorización',
    seccion: 'plazos',
    sub: 'Plazos',
    unidad: 'dias',
    queHace: 'Si el solicitante no autoriza en estos días desde que se creó el estudio, el estudio se cierra para siempre (hay que crear otro). Lo pagado se devuelve si nadie llegó a consultarse en la central.',
    notaRige: 'además Tecnología debe tener encendido el cierre automático (hoy lo está)',
    nota: 'Acortarlo aplica también a los estudios ya creados: los que ya pasen el plazo nuevo sin la autorización del solicitante se cierran en la siguiente revisión automática (cada hora). Alargarlo no reabre los cerrados.',
    rige: 'a4',
  },
  DIAS_VIGENCIA_RESULTADO: {
    nombre: 'Vigencia del resultado',
    seccion: 'plazos',
    sub: 'Plazos',
    unidad: 'dias',
    queHace:
      'Días que vale el resultado de un estudio desde la evaluación. Vencido, no se puede crear el contrato ni se renueva: hace falta un estudio nuevo, con su propio cobro. Dentro de la vigencia, evaluar de nuevo por un canon mayor no tiene costo.',
    nota: 'Cada resultado conserva los días con que se emitió: cambiar este valor solo afecta a los que se emitan después.',
    ejemplo: (v) =>
      `Con ${v.DIAS_VIGENCIA_RESULTADO}: un resultado de hoy permite generar el contrato y enviarlo a firma hasta unos 3 días antes de cumplir los ${v.DIAS_VIGENCIA_RESULTADO} días; después ya no alcanza el tiempo para firmar.`,
    rige: 'a5d',
  },
  VIGENCIA_CRC_DIAS: {
    nombre: 'Vigencia de los resultados anteriores',
    seccion: 'plazos',
    sub: 'Plazos',
    unidad: 'dias',
    queHace:
      'Los resultados emitidos antes de que existiera «Vigencia del resultado» valen estos días desde la evaluación; los posteriores conservan la suya. Sin la Adenda 5, todos los resultados valen estos días. Vencidos, no se firma contrato con ellos y hace falta un estudio nuevo.',
    // Revisión de lógica de la Adenda 6 §7: los resultados que miden con este valor no lo congelaron (se lee al vuelo).
    nota: 'Cambiarlo afecta de inmediato a todos los resultados ya emitidos que lo usan (los anteriores a «Vigencia del resultado» y, sin la Adenda 5, todos): en ellos no quedó congelado. Acortarlo puede dejar vencidos estudios que hoy están vigentes.',
    rige: 'siempre',
  },
  MAX_INTENTOS_DOCUMENTO: {
    nombre: 'Intentos para escribir el documento',
    seccion: 'plazos',
    sub: 'Documento y enlace',
    unidad: 'num',
    queHace: 'Veces que se puede escribir mal el número de documento en un mismo enlace. Agotadas, el enlace se bloquea y se avisa al asesor para corregir y reenviar.',
    rige: 'siempre',
  },
  MAX_CORRECCIONES_DOCUMENTO: {
    nombre: 'Correcciones del documento por estudio',
    seccion: 'plazos',
    sub: 'Documento y enlace',
    unidad: 'num',
    queHace: 'Veces que se puede corregir el documento del solicitante en un estudio. Una corrección más cierra el estudio, avisa a la Gerencia General y obliga a crear uno nuevo.',
    rige: 'siempre',
  },
  MAX_REENVIOS_ENLACE: {
    nombre: 'Reenvíos del enlace de autorización',
    seccion: 'plazos',
    sub: 'Documento y enlace',
    unidad: 'num',
    queHace: 'Veces que la inmobiliaria o el propietario pueden reenviar el enlace en un mismo estudio. Después, solo Cofianza puede reenviarlo.',
    rige: 'siempre',
  },
  ALERTA_BLOQUEO_WHATSAPP: {
    nombre: 'Aviso por WhatsApp de enlace bloqueado',
    seccion: 'plazos',
    sub: 'Documento y enlace',
    unidad: 'onoff',
    queHace: 'Encendido: cuando un enlace se bloquea por intentos fallidos con el documento, además del aviso en la plataforma se escribe por WhatsApp al asesor.',
    nota: 'Enciéndalo solo cuando Meta haya aprobado la plantilla de WhatsApp de este aviso: antes, el mensaje no llega.',
    rige: 'siempre',
  },

  // ── Canon y contratos ─────────────────────────────────────────────────────
  CANON_MAX_TRANSITORIO: {
    nombre: 'Canon máximo que se afianza (vivienda)',
    seccion: 'contratos',
    sub: 'Topes de canon',
    unidad: 'cop',
    queHace: 'Si el canon (sin IVA) supera este valor, el estudio no se aprueba solo: solo la Gerencia General puede aprobarlo y autorizar el contrato. En la migración de cartera, ese contrato se rechaza.',
    ejemplo: (v) =>
      `Con ${pesos(v.CANON_MAX_TRANSITORIO)}: un estudio con canon de ${pesos(v.CANON_MAX_TRANSITORIO + 200_000)} que saldría aprobado queda en revisión hasta que la Gerencia General lo autorice.`,
    rige: 'siempre',
    motivo: true,
    ...DECISION,
  },
  TOPE_CANON_COMERCIAL: {
    nombre: 'Canon máximo que se afianza (comercial)',
    seccion: 'contratos',
    sub: 'Topes de canon',
    unidad: 'cop',
    queHace: 'Un contrato comercial con canon sin IVA por encima de este valor se rechaza en la migración de cartera.',
    rige: 'parcial',
    notaRige: 'hoy solo actúa en la migración de cartera; los estudios comerciales todavía no están habilitados',
    ...DECISION,
  },
  TOLERANCIA_CANON: {
    saleConA5d: 'en lugar del margen, un canon igual o menor al aprobado no se reevalúa y uno mayor se reevalúa sin cobro mientras el resultado del estudio esté vigente',
    nombre: 'Cuánto puede subir el canon sin nueva evaluación',
    seccion: 'contratos',
    sub: 'Topes de canon',
    unidad: 'pct',
    queHace: 'Cuánto puede subir el canon sobre el evaluado, en el contrato o al cambiar o vincular el inmueble, sin pedir una nueva evaluación. También limita el canon máximo del certificado del estudio.',
    ejemplo: (v) => `Evaluado con $2.000.000 y ${fmt(v.TOLERANCIA_CANON)} %: el contrato puede ir hasta ${pesos(2_000_000 * (1 + v.TOLERANCIA_CANON / 100))}.`,
    rige: 'siempre',
    ...DECISION,
  },
  TOPE_CANON_INGRESO_RECALCULO: {
    saleConA5d: 'el canon máximo lo fija la «parte del ingreso que puede ser canon»',
    nombre: 'Peso máximo del canon sobre el ingreso al subirlo',
    seccion: 'contratos',
    sub: 'Topes de canon',
    unidad: 'pct',
    queHace: 'Si el canon sube sobre el evaluado, no puede pesar más de este porcentaje del ingreso tomado en el estudio; si lo pasa, se exige nueva evaluación. Sin ingreso conocido no frena.',
    ejemplo: (v) => `Con un ingreso de $5.000.000 en el estudio y ${fmt(v.TOPE_CANON_INGRESO_RECALCULO)} %: el canon no puede pasar de ${pesos(50_000 * v.TOPE_CANON_INGRESO_RECALCULO)}.`,
    rige: 'siempre',
    ...DECISION,
  },
  VIGENCIA_MESES_DEFECTO: {
    nombre: 'Duración sugerida del contrato',
    seccion: 'contratos',
    sub: 'Contrato',
    unidad: 'meses',
    queHace: 'Duración con la que se precarga el contrato cuando el estudio no trae una. Quien elabora el contrato puede cambiarla.',
    rige: 'siempre',
  },
  MAX_CLAUSULAS_ADICIONALES: {
    nombre: 'Cláusulas adicionales sin revisión',
    seccion: 'contratos',
    sub: 'Contrato',
    unidad: 'num',
    queHace: 'Un contrato con más cláusulas adicionales que este número no se genera ni se envía a firma hasta que la Gerencia General autorice ese conjunto exacto.',
    rige: 'siempre',
  },
  DIAS_EXPIRACION_FIRMA: {
    nombre: 'Días para firmar el contrato',
    seccion: 'contratos',
    sub: 'Contrato',
    unidad: 'dias',
    queHace:
      'Días calendario para firmar desde el envío, con una sola prórroga igual y sin pasar la vigencia del certificado. Si vence sin todas las firmas, la fianza no opera y hay que reenviarlo.',
    rige: 'siempre',
  },
  DIAS_RESERVA_INMUEBLE: {
    nombre: 'Días que el inmueble queda apartado',
    seccion: 'contratos',
    sub: 'Contrato',
    unidad: 'dias_habiles',
    queHace: 'Días hábiles que el inmueble queda apartado al iniciar el contrato. Si en ese plazo no se envía a firma, el borrador se cancela solo y el inmueble se libera.',
    rige: 'siempre',
  },
  IPC_ANUAL: {
    nombre: 'IPC para reajustar el canon',
    seccion: 'contratos',
    sub: 'Contrato',
    unidad: 'pct',
    queHace: 'Cerca del aniversario de cada contrato se le sugiere a la inmobiliaria el canon reajustado con este porcentaje; ella lo confirma o lo corrige.',
    ejemplo: (v) => `Con ${fmt(v.IPC_ANUAL)} %: a un canon de $2.000.000 se le sugiere ${pesos(2_000_000 * (1 + v.IPC_ANUAL / 100))}.`,
    rige: 'siempre',
  },

  // ── Migración de cartera ──────────────────────────────────────────────────
  MESES_SIN_MORA_REQUERIDOS: {
    nombre: 'Meses sin mora que se declaran',
    seccion: 'migracion',
    sub: 'Condiciones',
    unidad: 'meses',
    queHace: 'La inmobiliaria declara que cada contrato que migra lleva estos meses sin mora. Queda en el acta y fija los meses de soportes que se piden en una auditoría.',
    rige: 'siempre',
  },
  TARIFA_MIGRACION_REPORTABLE: {
    nombre: 'Tarifa mensual de un contrato migrado',
    seccion: 'migracion',
    sub: 'Condiciones',
    unidad: 'pct',
    queHace: 'Porcentaje del canon, más IVA, que la inmobiliaria paga cada mes por un contrato migrado que autoriza el reporte a centrales. Queda en el acta; los lotes ya procesados no cambian.',
    ejemplo: (v) => `Con ${fmt(v.TARIFA_MIGRACION_REPORTABLE)} % y un canon de $2.000.000, la inmobiliaria paga ${pesos(20_000 * v.TARIFA_MIGRACION_REPORTABLE)} al mes más IVA.`,
    rige: 'siempre',
  },
  TARIFA_MIGRACION_NO_REPORTABLE: {
    nombre: 'Tarifa mensual de un contrato migrado que no autoriza reporte',
    seccion: 'migracion',
    sub: 'Condiciones',
    unidad: 'pct',
    queHace:
      'Porcentaje del canon, más IVA, que la inmobiliaria paga cada mes por un contrato migrado que no autoriza el reporte a centrales. Si después lo autoriza, pasa a la tarifa del contrato que sí lo autoriza desde el mes siguiente. Queda en el acta; los lotes ya procesados no cambian.',
    ejemplo: (v) =>
      `Con ${fmt(v.TARIFA_MIGRACION_NO_REPORTABLE)} % y un canon de $2.000.000, la inmobiliaria paga ${pesos(20_000 * v.TARIFA_MIGRACION_NO_REPORTABLE)} al mes más IVA.`,
    rige: 'siempre',
  },
  // Lo reemplazó la tarifa anterior: la API ya no lo lista; queda para nombrarlo en el historial de cambios.
  RECARGO_NO_REPORTABLE: {
    nombre: 'Recargo si el contrato migrado no autoriza reporte',
    seccion: 'migracion',
    sub: 'Condiciones',
    unidad: 'pct',
    queHace: 'Puntos que se suman a la tarifa de un contrato migrado que no autoriza el reporte a centrales. Si después lo autoriza, el recargo se quita desde el mes siguiente.',
    ejemplo: (v) =>
      `${fmt(v.TARIFA_MIGRACION_REPORTABLE)} % + ${fmt(v.RECARGO_NO_REPORTABLE)} = ${fmt(v.TARIFA_MIGRACION_REPORTABLE + v.RECARGO_NO_REPORTABLE)} % del canon al mes.`,
    rige: 'siempre',
  },
  MAX_FILAS_POR_CARGA: {
    nombre: 'Máximo de contratos por archivo',
    seccion: 'migracion',
    sub: 'Carga y plazos',
    unidad: 'num',
    queHace: 'Un archivo con más contratos que este número se rechaza completo; la cartera se carga en varios archivos.',
    rige: 'siempre',
  },
  UMBRAL_ALERTA_EXPOSICION_LOTE: {
    nombre: 'Monto de un lote que avisa a la Gerencia',
    seccion: 'migracion',
    sub: 'Carga y plazos',
    unidad: 'cop',
    queHace: 'Si los contratos de un lote suman este monto o más (18 cánones por contrato), se avisa a la Gerencia General. La carga no se frena.',
    rige: 'siempre',
  },
  DIAS_RESPUESTA_AUDITORIA: {
    nombre: 'Días para entregar soportes en una auditoría',
    seccion: 'migracion',
    sub: 'Carga y plazos',
    unidad: 'dias_habiles',
    queHace: 'Días hábiles para que la inmobiliaria entregue los soportes de pago de un contrato migrado en auditoría. Si no cumple, se avisa al equipo de Cofianza, que puede excluirlo. Cada lote conserva el plazo de su acta.',
    rige: 'siempre',
  },
  DIAS_VIGENCIA_LOTE_SIN_FIRMA: {
    nombre: 'Días para firmar el acta de migración',
    seccion: 'migracion',
    sub: 'Carga y plazos',
    unidad: 'dias',
    queHace: 'Días para firmar el acta de un lote o de una corrección. Sin firma a tiempo, el lote expira sin activar nada, o la corrección no se aplica.',
    rige: 'siempre',
  },
  DIAS_ENTREGA_DOCUMENTO_PENDIENTE: {
    nombre: 'Días para entregar el documento de un arrendatario sin identificar',
    seccion: 'migracion',
    sub: 'Carga y plazos',
    unidad: 'dias_habiles',
    queHace: 'Si el archivo no trae el documento de un arrendatario, el contrato entra al acta como pendiente de identificación y sin cobertura. La inmobiliaria tiene estos días hábiles, desde la firma del acta, para entregarlo; la fianza se activa el día en que Cofianza lo registra. Si no lo entrega a tiempo, el contrato no se migra. Cada lote conserva el plazo de su acta.',
    rige: 'siempre',
  },
  DIAS_ENTREGA_EXPEDIENTE_TRAS_MORA: {
    nombre: 'Días para entregar los datos de un contrato migrado con mora',
    seccion: 'migracion',
    sub: 'Carga y plazos',
    unidad: 'dias_habiles',
    queHace: 'Al reportarse una mora sobre un contrato migrado, se le piden a la inmobiliaria los datos que no se exigieron al migrar: celular y correo del arrendatario, coarrendatarios, copia del contrato firmado e historial de pagos. Tiene estos días hábiles para entregarlos. Cada lote conserva el plazo de su acta.',
    rige: 'siempre',
  },

  // Las Adendas 5 y 7 van al final: cierran el menú.
  ...META_A5D,
  ...META_A7,
}

function tarifaEjemplo(pct: number, iva: number): string {
  const base = (2_000_000 * pct) / 100
  return `Con canon de $2.000.000: ${pesos(base)} más IVA (${pesos(base * (1 + iva / 100))}) al mes.`
}

/**
 * Valores de reglas reemplazadas que ya no deciden nada. Si un API anterior
 * los sigue listando, la pantalla no los muestra (ni siquiera en «Otros»,
 * donde saldrían con su clave y editables): la escalera de mora vigente y el
 * paz y salvo de la Adenda 5 anterior, que reemplazó la Adenda 5.
 * MIN_OBLIGACIONES_FINANCIERAS_AL_DIA no está: la definitiva lo reutiliza.
 */
const RETIRADOS = new Set(['ADENDA5', 'FACTOR_MORA_TOLERADA', 'FACTOR_MORA_RECHAZO', 'DIAS_PLAZO_PAZ_Y_SALVO'])
export const seMuestra = (p: { clave: string }) => !RETIRADOS.has(p.clave)

export const metaDe = (clave: string): MetaParametro =>
  META[clave] ?? { nombre: clave, seccion: 'otros', unidad: 'num', queHace: '', rige: 'siempre' }
export const nombreDe = (clave: string) => metaDe(clave).nombre

/** Las excepciones con los valores vigentes (las que los citan se calculan). */
export const excepcionesDe = (m: Pick<MetaParametro, 'excepciones'>, v: Valores): string[] =>
  typeof m.excepciones === 'function' ? m.excepciones(v) : (m.excepciones ?? [])

/** El resumen con sus excepciones en un solo texto (diálogo de edición y búsqueda). */
export function textoCompleto(m: MetaParametro, v: Valores): string {
  const e = excepcionesDe(m, v)
  return e.length ? `${m.queHace} ${e.join(' ')}` : m.queHace
}

// El orden de META es el de la pantalla (subtemas incluidos), no el del API.
const ORDEN = Object.keys(META)
const posicion = (clave: string) => (ORDEN.includes(clave) ? ORDEN.indexOf(clave) : ORDEN.length)
export const porOrden = (a: { clave: string }, b: { clave: string }) => posicion(a.clave) - posicion(b.clave)

/** ¿Está encendida la Adenda 5? */
export const a5dEncendida = (v: Valores) => v.ADENDA5_DEF === 1
/** ¿El API ya trae la Adenda 5? Uno anterior no la lista: entonces sus notas no se muestran. */
export const a5dDisponible = (v: Valores) => typeof v.ADENDA5_DEF === 'number'
/** ¿Rige la Adenda 7? Va sobre la 5: sin ella no cambia nada (como a7Vigente del API). */
export const a7Encendida = (v: Valores) => a5dEncendida(v) && v.ADENDA7 === 1
/** ¿El API ya trae la Adenda 7? */
export const a7Disponible = (v: Valores) => typeof v.ADENDA7 === 'number'

/** La adenda que hay que encender para que el valor cambie algo; null si ya está encendida o el valor no depende de ninguna. */
export function adendaPendiente(m: Pick<MetaParametro, 'rige'>, v: Valores): 'Adenda 5' | 'Adenda 7' | null {
  if (m.rige === 'a5d' && !a5dEncendida(v)) return 'Adenda 5'
  if (m.rige === 'a7' && !a7Encendida(v)) return 'Adenda 7'
  return null
}

/**
 * ¿Cambia algo hoy, con los paquetes de reglas como están? Lo que la Adenda 5
 * definitiva retira deja de aplicar al encenderla.
 */
export function rigeHoy(m: Pick<MetaParametro, 'rige' | 'saleConA5d'>, v: Valores): boolean {
  if (m.saleConA5d && a5dEncendida(v)) return false
  switch (m.rige) {
    case 'v2':
      return v.ADENDA3_V2 === 1
    case 'sin_v2':
      return v.ADENDA3_V2 !== 1
    case 'a4':
      return v.ADENDA4 === 1
    case 'v2_a4':
      return v.ADENDA3_V2 === 1 && v.ADENDA4 === 1
    case 'a5d':
      return a5dEncendida(v)
    case 'a7':
      return a7Encendida(v)
    case 'nunca':
      return false
    default:
      return true
  }
}

/** Hasta que la plataforma tenga completa la adenda, el API manda su interruptor fijo en apagado: por qué no se puede encender. */
export function interruptorSinCompletar(p: Pick<IParametroCalibracion, 'clave' | 'valor' | 'min' | 'max'>): string | null {
  if (p.min !== p.max || p.valor === 1) return null
  if (p.clave === 'ADENDA5_DEF') return 'Todavía no se puede encender: falta completar el motor nuevo de la Adenda 5.'
  if (p.clave === 'ADENDA7') return 'Todavía no se puede encender: falta completar la Adenda 7 en la plataforma.'
  return null
}

/** El valor con su unidad, como lo diría una persona: «$80.000», «19 %», «15 días». */
export function conUnidad(n: number, p: Pick<IParametroCalibracion, 'clave' | 'entero'>): string {
  const u = metaDe(p.clave).unidad
  const v = fmt(n, p.entero)
  switch (u) {
    case 'cop':
      return `$${v}`
    case 'pct':
      return `${v} %`
    case 'puntos':
      return `${v} pts`
    case 'horas':
      return `${v} ${n === 1 ? 'hora' : 'horas'}`
    case 'dias':
      return `${v} ${n === 1 ? 'día' : 'días'}`
    case 'dias_habiles':
      return `${v} ${n === 1 ? 'día hábil' : 'días hábiles'}`
    case 'meses':
      return `${v} ${n === 1 ? 'mes' : 'meses'}`
    case 'anios':
      return `${v} ${n === 1 ? 'año' : 'años'}`
    case 'veces':
      return `${v} ${n === 1 ? 'vez' : 'veces'}`
    case 'consultas':
      return `${v} ${n === 1 ? 'consulta' : 'consultas'}`
    case 'obligaciones':
      return `${v} ${n === 1 ? 'obligación' : 'obligaciones'}`
    case 'personas':
      return `${v} ${n === 1 ? 'persona' : 'personas'}`
    case 'fraccion':
      return `${fraccion(n)} (${fmt(n * 100)} %)`
    case 'factor':
      return `×${v}`
    case 'onoff':
      return n === 1 ? 'Encendido' : 'Apagado'
    case 'criterio':
      return n === 1 ? 'El mayor' : 'El menor'
    case 'mes': {
      if (n >= MES_APAGADO) return 'Sin activar'
      const anio = Math.floor(n / 100)
      const mes = n % 100
      return mes >= 1 && mes <= 12 ? `${MESES[mes - 1]} ${anio}` : String(n)
    }
    default:
      return v
  }
}

/** Las advertencias del API citan otros parámetros por su clave («más TARIFA_IVA»): se dicen por su nombre. */
// El mes de cobro se elige con un selector de mes: el formato AAAAMM y el
// 209912 («nunca») no se le muestran a la persona.
// «Solo rige con la Adenda 5 (o 7) encendida.» no se repite: la tarjeta ya lo dice con su aviso.
export const humanizar = (texto: string) =>
  sinReferenciasInternas(texto)
    // «Aplica de inmediato» detrás de esa frase se refiere a con la adenda encendida: sola, decía lo contrario del aviso.
    .replace(/Solo rige con la Adenda 7 encendida\. Aplica de inmediato/g, 'Con la Adenda 7 encendida, aplica de inmediato')
    .replace(/\s*Solo rige con la Adenda [57] encendida\./g, '')
    .trim()
    .replace(/\b[A-Z][A-Z0-9]+(?:_[A-Z0-9]+)+\b/g, (c) => (META[c] ? `«${META[c].nombre.toLowerCase()}»` : c))
    .replace(/\s*\(AAAAMM[^)]*\)/g, '')
    .replace(new RegExp(`\\b${MES_APAGADO}\\b`, 'g'), '«Sin activar»')

const capital = (t: string) => t.replace(/^(«?)(\p{L})/u, (_m, a: string, b: string) => a + b.toUpperCase())

/** Adenda 6 §7: días enteros que cubren lo que necesita el proceso de firma (3 días y una hora; DIAS_MARGEN_FIRMA del API). */
const DIAS_MARGEN_FIRMA = 4

/**
 * Las reglas de coherencia del API para las Adendas 5 y 7 (y las parejas de hoy de
 * la revisión del 11-nov), antes de enviar: así el error sale al escribir y no
 * después de guardar. El API las vuelve a validar (src/lib/calibracion.ts, validarCoherencia). Devuelve el
 * motivo, o null si el valor nuevo cuadra con los demás.
 */
export function coherenciaA5d(clave: string, nuevo: number, v: Valores): string | null {
  const c: Valores = { ...v, [clave]: nuevo }
  if (esClaveAncla(clave)) {
    const t = anclajes(c)
    if (!t) return null
    for (let i = 1; i < t.length; i++) {
      if (t[i].score <= t[i - 1].score)
        return `Los anclajes deben crecer: el puntaje de la central del anclaje ${i + 1} (${fmt(t[i].score, true)}) debe quedar por encima del puntaje del anclaje ${i} (${fmt(t[i - 1].score, true)}). Para correr la tabla hacia arriba, mueva primero los anclajes altos; hacia abajo, primero los bajos.`
      if (t[i].puntos <= t[i - 1].puntos)
        return `Los anclajes deben crecer: los puntos del anclaje ${i + 1} (${fmt(t[i].puntos)}) deben quedar por encima de los del anclaje ${i} (${fmt(t[i - 1].puntos)}).`
    }
    return null
  }
  const parejas: [bajo: string, alto: string][] = [
    ['BANDA_TELCO_TOLERADA', 'BANDA_TELCO_RECHAZO'],
    ['BANDA_REAL_TOLERADA', 'BANDA_REAL_RECHAZO'],
    ['PISO_SEGUNDO_FIRMANTE', 'UMBRAL_APROBADO'],
  ]
  for (const [bajo, alto] of parejas) {
    if ((clave === bajo || clave === alto) && typeof c[bajo] === 'number' && typeof c[alto] === 'number' && c[bajo] >= c[alto]) {
      // Las bandas, solo como fracción («0,40»): con el porcentaje entre paréntesis el mensaje quedaba con paréntesis dobles.
      const d = (k: string) => (META[k].unidad === 'fraccion' ? fraccion(c[k]) : conUnidad(c[k], { clave: k, entero: true }))
      return `«${META[bajo].nombre}» (${d(bajo)}) debe quedar por debajo de «${META[alto].nombre.toLowerCase()}» (${d(alto)}).`
    }
  }
  // Revisión 11-nov: parejas de hoy que el API también exige (validarCoherencia).
  const hay = (...ks: string[]) => ks.every((k) => typeof c[k] === 'number')
  const nom = (k: string) => `«${META[k].nombre.toLowerCase()}» (${conUnidad(c[k], { clave: k, entero: META[k].unidad !== 'pct' })})`
  const toca = (...ks: string[]) => ks.includes(clave)
  const T = 'PUNTAJE_MINIMO_TITULAR_PARA_COARRENDATARIO'
  if (
    toca(T, 'UMBRAL_ZONA_GRIS', 'UMBRAL_APROBACION_AUTOMATICA') &&
    hay(T, 'UMBRAL_ZONA_GRIS', 'UMBRAL_APROBACION_AUTOMATICA') &&
    (c[T] < c.UMBRAL_ZONA_GRIS || c[T] >= c.UMBRAL_APROBACION_AUTOMATICA)
  )
    return `${capital(nom(T))} debe quedar desde ${nom('UMBRAL_ZONA_GRIS')} y por debajo de ${nom('UMBRAL_APROBACION_AUTOMATICA')}.`
  if (toca('PUNTAJE_PISO_COARRENDATARIO', 'UMBRAL_ZONA_GRIS') && hay('PUNTAJE_PISO_COARRENDATARIO', 'UMBRAL_ZONA_GRIS') && c.PUNTAJE_PISO_COARRENDATARIO >= c.UMBRAL_ZONA_GRIS)
    return `${capital(nom('PUNTAJE_PISO_COARRENDATARIO'))} debe quedar por debajo de ${nom('UMBRAL_ZONA_GRIS')}.`
  const CASCADA = ['UMBRAL_CASCADA_RECHAZO', 'UMBRAL_CASCADA_APROBACION', 'UMBRAL_ZONA_GRIS', 'UMBRAL_APROBACION_AUTOMATICA']
  if (toca(...CASCADA) && hay(...CASCADA)) {
    const tope = 2 * c.UMBRAL_ZONA_GRIS - 100
    if (c.UMBRAL_CASCADA_RECHAZO > tope)
      return `${capital(nom('UMBRAL_CASCADA_RECHAZO'))} no puede pasar de ${tope} con ${nom('UMBRAL_ZONA_GRIS')}: por encima, aun con 100 en la segunda central el promedio no llega a la zona gris.`
    if (c.UMBRAL_CASCADA_APROBACION < c.UMBRAL_APROBACION_AUTOMATICA)
      return `${capital(nom('UMBRAL_CASCADA_APROBACION'))} no puede quedar por debajo de ${nom('UMBRAL_APROBACION_AUTOMATICA')}.`
  }
  // Adenda 6 §7: la vigencia del resultado no pasa de los días que se reutiliza el reporte (el API también lo exige).
  if (toca('DIAS_VIGENCIA_RESULTADO', 'DIAS_VIGENCIA_REPORTE') && hay('DIAS_VIGENCIA_RESULTADO', 'DIAS_VIGENCIA_REPORTE') && c.DIAS_VIGENCIA_RESULTADO > c.DIAS_VIGENCIA_REPORTE)
    return `${capital(nom('DIAS_VIGENCIA_RESULTADO'))} no puede pasar de ${nom('DIAS_VIGENCIA_REPORTE')}: dentro de la vigencia, evaluar de nuevo por un canon mayor no tiene costo y usa ese reporte.`
  // Adenda 6 §7 (segunda revisión): el proceso de firma necesita más de 3 días de vigencia. Con menos de 4, todo
  // resultado nacería sin tiempo para firmar; y el plazo del segundo firmante termina al menos 4 días antes (el API
  // también lo exige).
  if (clave === 'DIAS_VIGENCIA_RESULTADO' && hay('DIAS_VIGENCIA_RESULTADO') && c.DIAS_VIGENCIA_RESULTADO < DIAS_MARGEN_FIRMA)
    return `${capital(nom('DIAS_VIGENCIA_RESULTADO'))} no puede quedar por debajo de ${DIAS_MARGEN_FIRMA} días: el proceso de firma necesita más de 3 días de vigencia, así que todo resultado nacería sin tiempo para firmar el contrato.`
  if (
    toca('VIGENCIA_CONDICION_COARRENDATARIO_DIAS', 'DIAS_VIGENCIA_RESULTADO') &&
    hay('VIGENCIA_CONDICION_COARRENDATARIO_DIAS', 'DIAS_VIGENCIA_RESULTADO') &&
    c.VIGENCIA_CONDICION_COARRENDATARIO_DIAS > c.DIAS_VIGENCIA_RESULTADO - DIAS_MARGEN_FIRMA
  )
    return `${capital(nom('VIGENCIA_CONDICION_COARRENDATARIO_DIAS'))} no puede pasar de ${c.DIAS_VIGENCIA_RESULTADO - DIAS_MARGEN_FIRMA} días con ${nom('DIAS_VIGENCIA_RESULTADO')}: tiene que terminar al menos ${DIAS_MARGEN_FIRMA} días antes de que venza el resultado, que es lo que necesita el proceso de firma del contrato.`
  if (toca('TARIFA_VIA_AUTOMATICA', 'TARIFA_VIA_NO_AUTOMATICA') && hay('TARIFA_VIA_AUTOMATICA', 'TARIFA_VIA_NO_AUTOMATICA') && c.TARIFA_VIA_AUTOMATICA > c.TARIFA_VIA_NO_AUTOMATICA)
    return `${capital(nom('TARIFA_VIA_AUTOMATICA'))} no puede superar a ${nom('TARIFA_VIA_NO_AUTOMATICA')}.`
  if (toca('PRECIO_INVENTARIO_PAQUETE', 'PRECIO_INVENTARIO_SUELTO') && hay('PRECIO_INVENTARIO_PAQUETE', 'PRECIO_INVENTARIO_SUELTO') && c.PRECIO_INVENTARIO_PAQUETE > c.PRECIO_INVENTARIO_SUELTO)
    return `${capital(nom('PRECIO_INVENTARIO_PAQUETE'))} no puede superar al ${nom('PRECIO_INVENTARIO_SUELTO')}.`
  if (clave === 'ADENDA5_DEF' && nuevo === 1 && (c.ADENDA3_V2 !== 1 || c.ADENDA4 !== 1))
    return 'La Adenda 5 se enciende sobre las reglas de coarrendatarios e ingreso (Adenda 3) y las de capacidad de pago (Adenda 4): encienda primero esas.'
  if ((clave === 'ADENDA3_V2' || clave === 'ADENDA4') && nuevo !== 1 && c.ADENDA5_DEF === 1)
    return 'No se puede apagar mientras esté encendida la Adenda 5: apague primero esa.'
  if (clave === 'ADENDA7' && nuevo === 1 && c.ADENDA5_DEF !== 1) return 'La Adenda 7 se enciende sobre la Adenda 5: encienda primero esa.'
  if (clave === 'ADENDA5_DEF' && nuevo !== 1 && c.ADENDA7 === 1) return 'No se puede apagar mientras esté encendida la Adenda 7: apague primero esa.'
  // Adenda 7 §3.3: la tarifa alta no baja de la única. Mover la única solo lo mira con la Adenda 7 encendida (como el API).
  if (
    (clave === 'TARIFA_MENSUAL_ALTA' || (toca('TARIFA_MENSUAL', 'ADENDA7') && c.ADENDA7 === 1)) &&
    hay('TARIFA_MENSUAL_ALTA', 'TARIFA_MENSUAL') &&
    c.TARIFA_MENSUAL_ALTA < c.TARIFA_MENSUAL
  )
    return `${capital(nom('TARIFA_MENSUAL_ALTA'))} no puede quedar por debajo de ${nom('TARIFA_MENSUAL')}.${clave === 'TARIFA_MENSUAL_ALTA' ? '' : ' Suba primero la tarifa mensual alta.'}`
  return null
}
