/**
 * Qué es cada valor de la calibración, dicho para la Gerencia: su nombre, una
 * línea corta para la lista, la explicación completa con un ejemplo y cuándo
 * cambia algo (según las reglas encendidas). Los textos se verificaron contra
 * el código del API; el API sigue mandando la descripción técnica y la
 * advertencia de cada parámetro.
 *
 * El orden de la pantalla (grupos, secciones y subtemas) está en `SECCIONES`,
 * por tema y no por Adenda: las Adendas son interruptores y van en «Reglas
 * encendidas». Cuando una cambia lo que hace un valor, su texto se reemplaza
 * (`conA5d`, `conA7`): la persona lee solo la regla que rige hoy.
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
  // El API la guarda como fracción (0,20); en pantalla se lee y se escribe en
  // porcentaje (20 %): del canon (las bandas de mora) o del saldo (la tarjeta).
  | 'fraccion'
  | 'fraccion_saldo'
  | 'num'

export type SeccionId =
  | 'aprobacion'
  | 'puntaje'
  | 'ingreso'
  | 'deudas'
  | 'moras'
  | 'segundo'
  | 'verificaciones'
  | 'estudio'
  | 'fianza'
  | 'plazos'
  | 'contratos'
  | 'migracion'
  | 'inventario'
  | 'otros'
  | 'reglas'

export type GrupoId = 'decision' | 'cobros' | 'plazos' | 'modulos' | 'control'

/**
 * Cuándo el valor cambia algún resultado: siempre, solo con un paquete de
 * reglas encendido (o apagado), nunca (retirado) o en parte (`notaRige` dice
 * dónde). Con lo que no rige hoy, la sección lo pliega al final. 'a5d' = solo
 * con la Adenda 5 encendida (ADENDA5_DEF); 'a7' = solo con la Adenda 7
 * encendida (ADENDA7, que exige la 5).
 */
export type Rige = 'siempre' | 'v2' | 'sin_v2' | 'a4' | 'v2_a4' | 'a5d' | 'a7' | 'nunca' | 'parcial'

/** Lo que se lee de un valor. */
interface Textos {
  nombre: string
  /** Una sola línea para la lista (hasta 100 caracteres): qué pasa si se cruza, o para qué sirve. */
  corto: string
  /** La regla completa (qué pasa por debajo / por encima, o encendido / apagado): va en el diálogo. */
  queHace: string
  /**
   * Las excepciones a la regla, una por viñeta: «condición → qué pasa».
   * Como función cuando citan valores del panel: así no quedan escritos a mano.
   */
  excepciones?: string[] | ((v: Valores) => string[])
  /** El título de esa lista, si no son excepciones. */
  tituloExcepciones?: string
  ejemplo?: (v: Valores) => string | null
  notaRige?: string
  /** Algo más que conviene saber (p. ej. un orden obligado entre interruptores). */
  nota?: string
  /** Rige hoy y deja de aplicar al encender la Adenda 5: qué lo reemplaza. */
  saleConA5d?: string
}

export interface MetaParametro extends Textos {
  unidad: Unidad
  rige: Rige
  /** El API exige escribir el motivo (queda en el historial como constancia). */
  motivo?: boolean
  /** Cambia decisiones: antes de moverlo, Tecnología valida la matriz de casos. */
  matriz?: boolean
  /** El cambio alcanza también a lo que ya está en curso: lo dice el pie del diálogo, y la nota va en «Antes de guardar». */
  enCurso?: boolean
  /** Valores admitidos cuando no es un rango (se eligen con botones). */
  opciones?: number[]
  /** Lo que se lee distinto con la Adenda 5 encendida: reemplaza al texto de siempre, no se le suma. */
  conA5d?: Partial<Textos>
  /** Lo mismo con la Adenda 7 encendida (se aplica después de la 5). */
  conA7?: Partial<Textos>
}

export interface Seccion {
  id: SeccionId
  grupo: GrupoId
  titulo: string
  ayuda: string
  /** Los valores en el orden de la pantalla, por subtema. */
  subtemas: { titulo?: string; claves: string[] }[]
}

/** Lo que hace el toque sobre un valor: verlo (fijo o sin permiso) o cambiarlo. Sin el parámetro, «Cambiar» (el API decide). */
export const verboParametro = (p?: Pick<IParametroCalibracion, 'editable' | 'min' | 'max'>) =>
  p && (p.editable === false || p.min === p.max) ? 'Ver' : 'Cambiar'

/**
 * La prima de hoy no es un valor del panel (la fija la política vigente). Sin
 * cifras: el repositorio es público y no están publicadas en otra parte.
 */
export const NOTA_PRIMA_HOY =
  'Hoy la prima de vinculación la define la política vigente (es menor con coarrendatario) y no se cambia desde este panel. Con la Adenda 5 pasa a ser una sola y se cambia aquí.'

/** Los 7 puntos de la tabla del puntaje de la central: el puntaje (0 a 999) y sus puntos (de 50). */
export const N_ANCLAJES = 7
export const claveAncla = (n: number, que: 'SCORE' | 'PUNTOS') => `SCORE_ANCLA_${n}_${que}`
export const esClaveAncla = (clave: string) => /^SCORE_ANCLA_[1-7]_(SCORE|PUNTOS)$/.test(clave)
const CLAVES_ANCLA = Array.from({ length: N_ANCLAJES }, (_, i) => [claveAncla(i + 1, 'SCORE'), claveAncla(i + 1, 'PUNTOS')]).flat()

/** Los cuatro paquetes de reglas, en el orden en que se encienden. */
export const REGLAS = ['ADENDA3_V2', 'ADENDA4', 'ADENDA5_DEF', 'ADENDA7']

export const GRUPOS: { id: GrupoId; titulo: string }[] = [
  { id: 'decision', titulo: 'La decisión' },
  { id: 'cobros', titulo: 'Los cobros' },
  { id: 'plazos', titulo: 'Plazos y contrato' },
  { id: 'modulos', titulo: 'Otros módulos' },
  { id: 'control', titulo: 'Control' },
]

export const SECCIONES: Seccion[] = [
  {
    id: 'aprobacion',
    grupo: 'decision',
    titulo: 'Quién se aprueba',
    ayuda: 'Los cortes que separan a quien se aprueba, a quien necesita un segundo firmante y a quien se rechaza.',
    subtemas: [
      {
        titulo: 'Cortes del puntaje de la persona',
        claves: ['UMBRAL_APROBADO', 'PISO_SEGUNDO_FIRMANTE', 'UMBRAL_APROBACION_AUTOMATICA', 'UMBRAL_ZONA_GRIS'],
      },
      { titulo: 'Cortes del puntaje de la central', claves: ['UMBRAL_SCORE_RECHAZO', 'SCORE_MINIMO_SOLO', 'UMBRAL_SCORE_REVISION'] },
      { titulo: 'Historial financiero', claves: ['HISTORIAL_FINANCIERO_MINIMO_SOLO'] },
      { titulo: 'Segunda central', claves: ['UMBRAL_CASCADA_RECHAZO', 'UMBRAL_CASCADA_APROBACION'] },
    ],
  },
  {
    id: 'puntaje',
    grupo: 'decision',
    titulo: 'Puntaje de la persona',
    ayuda: 'De dónde sale el puntaje de 0 a 100 con el que se decide.',
    subtemas: [
      { titulo: 'Puntos que da el puntaje de la central', claves: CLAVES_ANCLA },
      { titulo: 'Lo que hoy no se puede verificar', claves: ['ACREDITAR_VARIABLES_NO_EVALUABLES'] },
    ],
  },
  {
    id: 'ingreso',
    grupo: 'decision',
    titulo: 'Ingreso y canon máximo',
    ayuda: 'Qué ingreso se toma de la persona y hasta qué canon se le puede aprobar.',
    subtemas: [
      { titulo: 'Canon máximo', claves: ['CANON_INGRESO_MAXIMO', 'REDONDEO_CANON_MAXIMO'] },
      {
        titulo: 'Ingreso que estima la central',
        claves: ['FACTOR_AJUSTE_INGRESO_CANON', 'FACTOR_AJUSTE_INGRESO_DTI', 'USAR_PISOS_FACTUALES', 'CRITERIO_SELECCION_INGRESO'],
      },
      { titulo: 'Ingreso verificado con documentos', claves: ['DIAS_VIGENCIA_INGRESO_VERIFICADO', 'DIAS_VIGENCIA_CERTIFICACION_LABORAL'] },
      { titulo: 'Si el canon sube después', claves: ['TOLERANCIA_CANON', 'TOPE_CANON_INGRESO_RECALCULO'] },
      { titulo: 'Reglas anteriores', claves: ['FACTOR_AJUSTE_INGRESO', 'ADENDA3_INGRESO'] },
    ],
  },
  {
    id: 'deudas',
    grupo: 'decision',
    titulo: 'Deudas',
    ayuda: 'Cuánto de su ingreso puede tener la persona comprometido en cuotas, y cómo se reconoce a quien paga bien.',
    subtemas: [
      { titulo: 'Endeudamiento', claves: ['DTI_MAXIMO', 'FACTOR_CUOTA_MINIMA_TARJETA'] },
      { titulo: 'Quién cuenta como buen pagador', claves: ['MIN_CREDITOS_VIGENTES_COHERENCIA', 'MESES_VENTANA_COMPORTAMIENTO'] },
      {
        titulo: 'Buen pagador muy endeudado, sin ingreso verificado',
        claves: ['RATIO_COBERTURA_ALTA', 'PUNTOS_DTI_COMPORTAMIENTO_ALTO', 'RATIO_COBERTURA_MEDIA', 'PUNTOS_DTI_COMPORTAMIENTO_MEDIO'],
      },
    ],
  },
  {
    id: 'moras',
    grupo: 'decision',
    titulo: 'Moras',
    ayuda: 'Qué moras rechazan, cuáles piden segundo firmante y cuáles se toleran.',
    subtemas: [
      { titulo: 'Moras con bancos y financieras', claves: ['MESES_VENTANA_MORA_FINANCIERA', 'DIAS_MORA_RECIENTE_RECHAZO'] },
      { titulo: 'Moras solo de telefonía, televisión o internet', claves: ['BANDA_TELCO_TOLERADA', 'BANDA_TELCO_RECHAZO'] },
      { titulo: 'Moras de comercio, servicios públicos u otro sector', claves: ['BANDA_REAL_TOLERADA', 'BANDA_REAL_RECHAZO', 'PENAL_REAL_TOLERADA'] },
      { titulo: 'Respaldo que se exige', claves: ['MIN_OBLIGACIONES_FINANCIERAS_AL_DIA'] },
      { titulo: 'Vía rápida: cuándo no cuenta la telefonía', claves: ['VIA_RAPIDA_SCORE', 'VIA_RAPIDA_MIN_OBLIG_FIN'] },
    ],
  },
  {
    id: 'segundo',
    grupo: 'decision',
    titulo: 'Segundo firmante',
    ayuda: 'La otra persona (coarrendatario, deudor solidario o codeudor) que respalda a quien no se aprueba por su cuenta.',
    subtemas: [
      { titulo: 'Cuándo se pide', claves: ['PUNTAJE_MINIMO_TITULAR_PARA_COARRENDATARIO', 'PUNTAJE_PISO_COARRENDATARIO'] },
      { titulo: 'Cuándo cuenta', claves: ['PUNTAJE_MINIMO_COARRENDATARIO', 'UMBRAL_COARRENDATARIO'] },
      {
        titulo: 'Cuánto suma',
        claves: ['BONO_COARRENDATARIO_70_79', 'BONO_COARRENDATARIO_80_89', 'BONO_COARRENDATARIO_90_100', 'INGRESO_COARRENDATARIO_COMPUTABLE'],
      },
      { titulo: 'Plazos y cambios', claves: ['VIGENCIA_CONDICION_COARRENDATARIO_DIAS', 'HORAS_ESPERA_AUTORIZACION', 'MAX_SUSTITUCIONES'] },
      { titulo: 'Reglas anteriores', claves: ['CUARTO_DESENLACE'] },
    ],
  },
  {
    id: 'verificaciones',
    grupo: 'decision',
    titulo: 'Verificaciones y apelaciones',
    ayuda: 'La identidad, las listas restrictivas, el ingreso que declara la persona y las apelaciones.',
    subtemas: [
      { titulo: 'Identidad', claves: ['UMBRAL_SIMILITUD_BIOMETRICA', 'MAX_INTENTOS_COTEJO', 'ANIOS_CONSERVACION_COTEJO_APROBADO', 'ANIOS_CONSERVACION_COTEJO_FALLIDO'] },
      { titulo: 'Listas restrictivas e ingreso declarado', claves: ['HORAS_ESPERA_LISTAS', 'UMBRAL_DIFERENCIA_INGRESO'] },
      { titulo: 'Apelaciones', claves: ['CONSULTAS_APELACION_ASUMIDAS'] },
    ],
  },
  {
    id: 'estudio',
    grupo: 'cobros',
    titulo: 'Precio del estudio',
    ayuda: 'Lo que se cobra por estudiar a las personas, y las reglas de los paquetes prepagados.',
    subtemas: [
      { titulo: 'Estudio', claves: ['PRECIO_ESTUDIO_INDIVIDUAL', 'TARIFA_IVA'] },
      { titulo: 'Personas adicionales', claves: ['PERSONAS_INCLUIDAS', 'VALOR_CONSULTA_ADICIONAL'] },
      { titulo: 'Paquetes de estudios', claves: ['VIGENCIA_PAQUETE_MESES', 'ALERTA_SALDO_MINIMO_CUPOS'] },
      { titulo: 'Modalidad Tradicional', claves: ['PORCENTAJE_BENEFICIO_TRADICIONAL', 'ALERTA_MEZCLA_TRADICIONAL_PAQUETE_25'] },
    ],
  },
  {
    id: 'fianza',
    grupo: 'cobros',
    titulo: 'Precio de la fianza',
    ayuda: 'La prima, la tarifa mensual y el cashback. A la prima y a la tarifa se les suma el IVA, que se cambia en «Precio del estudio».',
    subtemas: [
      { titulo: 'Al firmar el contrato', claves: ['PRIMA_VINCULACION'] },
      { titulo: 'Cada mes', claves: ['TARIFA_MENSUAL', 'TARIFA_VIA_AUTOMATICA', 'TARIFA_VIA_NO_AUTOMATICA', 'TARIFA_COBRO_DESDE'] },
      { titulo: 'Ir solo con tarifa mensual alta', claves: ['TOLERANCIA_TARIFA_ALTA', 'TARIFA_MENSUAL_ALTA'] },
      { titulo: 'Al terminar el contrato', claves: ['PORCENTAJE_CASHBACK'] },
    ],
  },
  {
    id: 'plazos',
    grupo: 'plazos',
    titulo: 'Autorización y vigencias',
    ayuda: 'Cuánto dura el enlace que recibe la persona y cuánto vale el resultado de un estudio.',
    subtemas: [
      {
        titulo: 'Enlace de autorización',
        claves: ['DIAS_EXPIRACION_ESTUDIO', 'MAX_REENVIOS_ENLACE', 'MAX_INTENTOS_DOCUMENTO', 'MAX_CORRECCIONES_DOCUMENTO', 'ALERTA_BLOQUEO_WHATSAPP'],
      },
      { titulo: 'Vigencias', claves: ['DIAS_CADUCIDAD_ESTUDIO', 'DIAS_VIGENCIA_RESULTADO', 'DIAS_VIGENCIA_REPORTE', 'VIGENCIA_CRC_DIAS'] },
    ],
  },
  {
    id: 'contratos',
    grupo: 'plazos',
    titulo: 'Contrato y topes de canon',
    ayuda: 'Hasta qué canon se afianza y los plazos del contrato.',
    subtemas: [
      { titulo: 'Topes de canon', claves: ['CANON_MAX_TRANSITORIO', 'TOPE_CANON_COMERCIAL'] },
      { titulo: 'Contrato', claves: ['VIGENCIA_MESES_DEFECTO', 'MAX_CLAUSULAS_ADICIONALES', 'DIAS_EXPIRACION_FIRMA', 'DIAS_RESERVA_INMUEBLE', 'IPC_ANUAL'] },
    ],
  },
  {
    id: 'migracion',
    grupo: 'modulos',
    titulo: 'Migración de cartera',
    ayuda: 'Las reglas para traer contratos que ya estaban afianzados por fuera de la plataforma.',
    subtemas: [
      // El recargo ya no lo lista el API: queda para nombrarlo en el historial de cambios.
      { titulo: 'Condiciones', claves: ['MESES_SIN_MORA_REQUERIDOS', 'TARIFA_MIGRACION_REPORTABLE', 'TARIFA_MIGRACION_NO_REPORTABLE', 'RECARGO_NO_REPORTABLE'] },
      {
        titulo: 'Carga y plazos',
        claves: [
          'MAX_FILAS_POR_CARGA',
          'UMBRAL_ALERTA_EXPOSICION_LOTE',
          'DIAS_VIGENCIA_LOTE_SIN_FIRMA',
          'DIAS_ENTREGA_DOCUMENTO_PENDIENTE',
          'DIAS_ENTREGA_EXPEDIENTE_TRAS_MORA',
          'DIAS_RESPUESTA_AUDITORIA',
        ],
      },
    ],
  },
  {
    id: 'inventario',
    grupo: 'modulos',
    titulo: 'Inventario digital',
    ayuda: 'Las fotos que se exigen, los plazos para firmar y para iniciar la salida, y lo que paga la inmobiliaria.',
    subtemas: [
      { titulo: 'Fotos', claves: ['FOTOS_MINIMAS_ESPACIO', 'FOTO_LADO_MAXIMO', 'DISTANCIA_MAXIMA_METROS'] },
      { titulo: 'Plazos', claves: ['PLAZO_FIRMA_OBSERVACIONES_DIAS', 'PLAZO_INVENTARIO_DIAS_HABILES', 'DIAS_ALERTA_SALIDA'] },
      { titulo: 'Precios', claves: ['PRECIO_INVENTARIO_SUELTO', 'PRECIO_INVENTARIO_PAQUETE', 'TAMANO_MINIMO_PAQUETE'] },
      { titulo: 'Indicador de daños', claves: ['MINIMO_SALIDAS_INDICADOR'] },
    ],
  },
  // Solo aparece si el API manda un valor que esta pantalla todavía no conoce.
  { id: 'otros', grupo: 'modulos', titulo: 'Otros', ayuda: 'Valores sin sección asignada.', subtemas: [] },
  {
    id: 'reglas',
    grupo: 'control',
    titulo: 'Reglas encendidas',
    ayuda:
      'Cada Adenda es un paquete de reglas que se enciende o se apaga completo. Van una sobre otra: la 4 necesita la 3; la 5, la 3 y la 4; y la 7, la 5.',
    subtemas: [{ claves: REGLAS }],
  },
]

/** Dónde está cada valor: su sección, su subtema y su lugar. Sale de SECCIONES. */
const LUGAR = new Map(SECCIONES.flatMap((s) => s.subtemas.flatMap((t) => t.claves.map((clave) => ({ clave, seccion: s.id, sub: t.titulo ?? '' })))).map((x, i) => [x.clave, { ...x, i }]))
export const seccionDe = (clave: string): SeccionId => LUGAR.get(clave)?.seccion ?? 'otros'
export const subtemaDe = (clave: string): string => LUGAR.get(clave)?.sub ?? ''

// es-CO: coma decimal y punto de miles («1,15», «3.000.000»).
// Los negativos con el signo menos «−» (U+2212), el mismo del resto del panel. Solo para mostrar: el campo del diálogo usa String(valor).
export const fmt = (n: number, entero = false) => n.toLocaleString('es-CO', { maximumFractionDigits: entero ? 0 : 4 }).replace(/^-/, '−')
const pesos = (n: number) => `$${fmt(Math.round(n), true)}`

/** 209912 = «nunca»: es el valor con el que el cobro queda apagado. */
export const MES_APAGADO = 209912
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

const DECISION = { matriz: true } as const

/** El comienzo del ejemplo de UMBRAL_DIFERENCIA_INGRESO: desde qué ingreso declarado se pasa la diferencia. */
function diferenciaIngreso(v: Valores): string {
  const d = v.UMBRAL_DIFERENCIA_INGRESO / 100
  return `Con ${fmt(v.UMBRAL_DIFERENCIA_INGRESO)} %: si la central estima $2.000.000 y la persona declara más de ${pesos(2_000_000 * (1 + d))}${d < 1 ? ` o menos de ${pesos(2_000_000 * (1 - d))}` : ''}`
}

/** Un titular que no llega solo y que, si el bono alcanza, se aprueba con el segundo firmante. */
function bonoEjemplo(v: Valores, bono: number, segundo: number): string {
  const titular = Math.max(v.PISO_SEGUNDO_FIRMANTE, Math.min(v.UMBRAL_APROBADO - 1, v.UMBRAL_APROBADO - bono))
  const total = titular + bono
  return `Titular con ${titular} y segundo firmante con ${segundo}: ${total} puntos, ${
    total >= v.UMBRAL_APROBADO ? 'el estudio se aprueba' : `no llega a ${v.UMBRAL_APROBADO} y sigue pendiente`
  }.`
}

// ── Adenda 5 ───────────────────────────────────────────────────
// Todos aplican solo con ADENDA5_DEF encendido (rige 'a5d'), salvo el propio
// interruptor. Los textos siguen las descripciones del API (src/lib/calibracion.ts).

/** Canon de los casos de prueba de la adenda. */
const CANON_CASO = 1_300_000
const NOTA_CANON_MORA = 'Se usa el canon pedido o, si es menor, el canon máximo de la persona.'
/** Ingreso ajustado del ejemplo de la Adenda 7 (§1.2): con 40 %, el canon máximo exacto es $1.126.200. */
const INGRESO_CASO_A7 = 2_815_500
/** Techo al múltiplo de REDONDEO_CANON_MAXIMO, con la tolerancia del motor (Adenda 7 §1.2). */
const redondeoA7 = (cop: number, v: Valores) =>
  v.REDONDEO_CANON_MAXIMO > 0 ? Math.ceil(cop / v.REDONDEO_CANON_MAXIMO - 1e-9) * v.REDONDEO_CANON_MAXIMO : cop
const diasHabiles = (n: number) => `${n} ${n === 1 ? 'día hábil' : 'días hábiles'}`
const obligaciones = (n: number) => `${n} ${n === 1 ? 'obligación financiera' : 'obligaciones financieras'}`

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
        ? ' Un puntaje de la central igual o menor recibe los puntos de esta fila.'
        : n === N_ANCLAJES
          ? ' Un puntaje de la central igual o mayor recibe los puntos de esta fila.'
          : ''
    m[claveAncla(n, 'SCORE')] = {
      nombre: `Tabla de la central, fila ${n}: puntaje`,
      corto: `Puntaje de la central (de 0 a 999) de la fila ${n} de la tabla.`,
      unidad: 'num',
      queHace: `Puntaje de la central (de 0 a 999) de la fila ${n} de la tabla.${borde} Entre dos filas, los puntos se reparten en línea recta.`,
      rige: 'a5d',
      ...DECISION,
    }
    m[claveAncla(n, 'PUNTOS')] = {
      nombre: `Tabla de la central, fila ${n}: puntos`,
      corto: `Puntos (de 50) de la fila ${n} de la tabla.`,
      unidad: 'puntos',
      queHace: `Puntos (de 50) que recibe un puntaje de la central igual al de la fila ${n}. El puntaje de la central pesa 50 de los 119 puntos del puntaje de la persona.`,
      rige: 'a5d',
      ...DECISION,
    }
  }
  return m
}

const META_A5D: Record<string, MetaParametro> = {
  // ── Interruptor y motor ───────────────────────────────────────────────────
  ADENDA5_DEF: {
    nombre: 'Adenda 5 (decisión con segundo firmante)',
    corto: 'Cada estudio sale aprobado, aprobado con segundo firmante o rechazado.',
    unidad: 'onoff',
    queHace:
      'Encendida: cada estudio sale aprobado, aprobado con segundo firmante o rechazado, y la revisión manual deja de ser una salida del puntaje. Un analista atiende las apelaciones, los cánones por encima del tope y las verificaciones de cumplimiento (identidad o biometría, posible homónimo en listas y la consulta de antecedentes cuando no responde). Apagada: deciden las reglas anteriores, con zona gris y analista.',
    // Las cifras salen del panel: si la Gerencia mueve un valor, el texto lo sigue.
    excepciones: (v) => [
      `Los cortes de ${v.UMBRAL_ZONA_GRIS} y ${v.UMBRAL_APROBACION_AUTOMATICA} (aprobar solo, zona gris y «Está cerca») → dejan de aplicar: deciden el puntaje para aprobar, el puntaje mínimo en la central para ir sin segundo firmante y el puntaje mínimo de la persona.`,
      v.UMBRAL_SCORE_REVISION >= v.UMBRAL_SCORE_RECHAZO
        ? `Un puntaje de la central de ${v.UMBRAL_SCORE_RECHAZO} a ${v.UMBRAL_SCORE_REVISION} → ya no va a un analista: pide segundo firmante.`
        : 'Un puntaje de la central bajo → ya no va a un analista: pide segundo firmante.',
      'El puntaje → se calcula sobre 119 puntos, con el puntaje de la central convertido por una tabla y las variables que no se pueden verificar acreditadas.',
      'Dos centrales → cuenta el puntaje mayor, no el promedio; la segunda se consulta si la primera falla, no reporta puntaje o no informa cuánto debe la persona en una mora de telefonía, comercio o servicios públicos. Si ninguna lo informa, esa mora rechaza.',
      'Mora vigente de telefonía, comercio o servicios públicos → ya no rechaza siempre: depende de cuánto pesa frente al canon. La mora financiera vigente sigue rechazando.',
      `Canon por encima de la parte del ingreso que puede ser canon → no rechaza ni va a un analista: se aprueba «hasta canon de» ese máximo. Desaparece el margen del ${fmt(v.TOLERANCIA_CANON)} %.`,
      'Coarrendatario → pasa a ser segundo firmante: nunca resta, se puede sustituir con una consulta adicional y, si vence el plazo sin uno válido, el estudio se rechaza.',
      'Las dos tarifas mensuales y la prima que baja con coarrendatario → una sola tarifa mensual y una sola prima de vinculación.',
    ],
    tituloExcepciones: 'Qué cambia al encenderla',
    nota: 'Necesita encendidas la Adenda 3 y la Adenda 4; mientras esté encendida, esas dos no se pueden apagar. Y mientras esté encendida la Adenda 7, esta no se puede apagar. Además, Tecnología debe tener encendido el vencimiento automático del plazo del segundo firmante; si no, no se deja encender.',
    rige: 'siempre',
    motivo: true,
    ...DECISION,
  },
  UMBRAL_APROBADO: {
    nombre: 'Puntaje para aprobar',
    corto: 'Desde aquí puede aprobarse sin segundo firmante, si cumple las demás condiciones.',
    unidad: 'puntos',
    queHace:
      'Desde este puntaje (de 0 a 100) la persona se aprueba sin segundo firmante, si además cumple las tres condiciones. Si le falta alguna, o no llega a este puntaje pero sí al mínimo, queda aprobada con segundo firmante: se aprueba cuando su puntaje más los puntos que suma el segundo firmante llegan a este valor.',
    excepciones: (v) => [
      `Puntaje de la central → ${v.SCORE_MINIMO_SOLO} o más.`,
      v.HISTORIAL_FINANCIERO_MINIMO_SOLO > 0
        ? `Historial financiero → al menos ${obligaciones(v.HISTORIAL_FINANCIERO_MINIMO_SOLO)}, abiertas o cerradas.`
        : 'Historial financiero → hoy no se exige.',
      'Mora de telefonía, comercio o servicios públicos → ninguna que pida segundo firmante.',
    ],
    tituloExcepciones: 'Las tres condiciones',
    ejemplo: (v) => {
      const bajo = Math.max(v.PISO_SEGUNDO_FIRMANTE, v.UMBRAL_APROBADO - 3)
      return `Con ${v.UMBRAL_APROBADO}: ${Math.min(100, v.UMBRAL_APROBADO + 2)} puntos, con puntaje de la central de ${Math.min(999, v.SCORE_MINIMO_SOLO + 20)}, historial financiero y sin mora, se aprueba sin segundo firmante${
        bajo < v.UMBRAL_APROBADO ? `; ${bajo} puntos queda aprobado con segundo firmante` : ''
      }.`
    },
    rige: 'a5d',
    ...DECISION,
  },
  HORAS_ESPERA_LISTAS: {
    nombre: 'Espera de las listas restrictivas',
    corto: 'Si es lo único que falta, la decisión espera este tiempo antes de pasar a un analista.',
    unidad: 'horas',
    queHace:
      'Si al decidir sobre el solicitante lo único que falta son sus listas restrictivas (Auco no las entregó), la decisión espera estas horas. Si llegan verificadas, el estudio se decide solo; si no, pasa a la revisión de un analista, que las verifica en Auco.',
    ejemplo: (v) => {
      const antes = Math.max(1, Math.floor(v.HORAS_ESPERA_LISTAS / 2))
      if (v.HORAS_ESPERA_LISTAS === 1) return 'Con 1: si las listas no llegan en una hora, el estudio lo revisa un analista.'
      return `Con ${v.HORAS_ESPERA_LISTAS}: si las listas llegan a ${antes === 1 ? 'la hora' : `las ${antes} horas`} sin coincidencias, el estudio se decide solo; si a las ${v.HORAS_ESPERA_LISTAS} horas no han llegado, lo revisa un analista.`
    },
    rige: 'a5d',
  },
  // Adenda 6 §2 y §10 (en la Adenda: AÑOS_CONSERVACION_COTEJO_*): las imágenes de los cotejos de la autorización V3.1.
  ANIOS_CONSERVACION_COTEJO_APROBADO: {
    nombre: 'Conservación de las imágenes de un cotejo aprobado',
    corto: 'Se cuentan desde que termina la fianza.',
    unidad: 'anios',
    queHace:
      'Años que Cofianza conserva las imágenes y el resultado de un cotejo biométrico aprobado, contados desde la terminación de la fianza. Mientras la fianza esté vigente se conservan. La autorización de datos promete hasta 5 años: no se puede subir.',
    ejemplo: (v) =>
      `Con ${v.ANIOS_CONSERVACION_COTEJO_APROBADO}: si la fianza termina el 1 de marzo de 2028, las imágenes se eliminan el 1 de marzo de ${2028 + v.ANIOS_CONSERVACION_COTEJO_APROBADO}.`,
    rige: 'parcial',
    notaRige: 'a quienes autorizaron con la versión 3.1 de la autorización de datos',
  },
  ANIOS_CONSERVACION_COTEJO_FALLIDO: {
    nombre: 'Conservación de las imágenes de un cotejo fallido',
    corto: 'Se cuentan desde el intento.',
    unidad: 'anios',
    queHace:
      'Años que Cofianza conserva las imágenes y el resultado de un cotejo biométrico fallido, contados desde el intento (si un administrador las vincula a una denuncia o un proceso, hasta que termine). Las de un cotejo aprobado que no llegó a fianza se conservan este mismo plazo. La autorización de datos promete 2 años: no se puede subir.',
    ejemplo: (v) =>
      `Con ${v.ANIOS_CONSERVACION_COTEJO_FALLIDO}: un cotejo fallido del 10 de enero de 2027 se elimina el 10 de enero de ${2027 + v.ANIOS_CONSERVACION_COTEJO_FALLIDO}.`,
    rige: 'parcial',
    notaRige: 'a quienes autorizaron con la versión 3.1 de la autorización de datos',
  },
  // Adenda 6.1 §3 y §7 (MAX_INTENTOS_COTEJO = 3): el cotejo de identidad al firmar el contrato.
  MAX_INTENTOS_COTEJO: {
    nombre: 'Intentos del cotejo de identidad al firmar',
    corto: 'Agotados sin aprobar, el contrato se firma en notaría.',
    unidad: 'num',
    queHace:
      'Intentos de cotejo biométrico (foto del documento y selfie) que tiene cada persona arrendataria al firmar el contrato. Si los agota sin un cotejo aprobado, el contrato se firma en notaría. Cada intento es un cotejo que se paga al proveedor.',
    ejemplo: (v) =>
      `Con ${v.MAX_INTENTOS_COTEJO}: si a la persona no le aprueban ${v.MAX_INTENTOS_COTEJO === 1 ? 'el primer intento' : `los ${v.MAX_INTENTOS_COTEJO} intentos`}, el contrato se firma en notaría.`,
    rige: 'parcial',
    notaRige: 'a quienes autorizaron con la versión 3.1 de la autorización de datos',
  },
  // Módulo de inventario v1.1, numerales 5.5, 5.6, 5.9 y 12: parámetros operativos de la captura.
  FOTOS_MINIMAS_ESPACIO: {
    enCurso: true,
    nombre: 'Fotos generales mínimas por espacio',
    corto: 'Las que necesita cada espacio para poder cerrar el inventario.',
    unidad: 'num',
    queHace:
      'Fotos generales que necesita cada espacio (sala, cocina, cada alcoba…) para cerrar el inventario. Aparte de estas, cada elemento en estado regular, malo o que no funciona, o que requiere limpieza, necesita al menos una foto propia.',
    ejemplo: (v) =>
      `Con ${v.FOTOS_MINIMAS_ESPACIO}: un apartamento de 6 espacios necesita al menos ${6 * v.FOTOS_MINIMAS_ESPACIO} fotos generales.`,
    rige: 'siempre',
  },
  FOTO_LADO_MAXIMO: {
    nombre: 'Tamaño máximo de las fotos (píxeles del lado mayor)',
    corto: 'El celular reduce cada foto a este tamaño antes de guardarla.',
    unidad: 'num',
    queHace:
      'El celular reduce cada foto a este tamaño antes de guardarla. Más grande se ve con más detalle si la cámara del celular lo da, pero ocupa más espacio en el celular y tarda más en enviarse con mala señal.',
    ejemplo: (v) => `Con ${fmt(v.FOTO_LADO_MAXIMO, true)}: una foto horizontal queda de ${fmt(v.FOTO_LADO_MAXIMO, true)} píxeles de ancho como mucho.`,
    rige: 'siempre',
    nota: 'Rige para las fotos que se tomen después del cambio. Las ya tomadas no se modifican y Cofianza las recibe aunque el valor haya bajado.',
  },
  DISTANCIA_MAXIMA_METROS: {
    enCurso: true,
    nombre: 'Distancia para marcar una foto como lejana (metros)',
    corto: 'Una foto tomada más lejos que las demás se marca para que la revise un analista.',
    unidad: 'num',
    queHace:
      'Una foto tomada a más de esta distancia del punto donde se tomaron las demás del inventario se marca para que el analista la revise. No impide guardarla ni cerrar el inventario; la marca solo la ve Cofianza.',
    ejemplo: (v) =>
      `Con ${fmt(v.DISTANCIA_MAXIMA_METROS, true)}: una foto tomada a ${fmt(v.DISTANCIA_MAXIMA_METROS * 2, true)} metros de donde se tomaron las demás queda marcada.`,
    rige: 'siempre',
  },
  // Módulo de inventario v1.1, numerales 6.3, 7.5 y 12: plazos (los fija la Gerencia).
  PLAZO_FIRMA_OBSERVACIONES_DIAS: {
    nombre: 'Plazo para firmar el inventario y agregarle observaciones',
    corto: 'Para el arrendatario o el propietario, desde que se le envía a firma.',
    unidad: 'dias',
    queHace:
      'Días calendario, contados desde el envío a firma, que tiene el arrendatario o el propietario para firmar un inventario de captación o de entrada y para agregarle observaciones y fotos. Vence al final de ese día (hora de Colombia). Si firmó, al vencer el inventario queda en firme; si no, queda sin firma.',
    ejemplo: (v) =>
      v.PLAZO_FIRMA_OBSERVACIONES_DIAS === 5
        ? 'Con 5: un inventario enviado a firma un lunes 1 vence al final del sábado 6 (hora de Colombia).'
        : `Con ${v.PLAZO_FIRMA_OBSERVACIONES_DIAS}: vence al final del día ${v.PLAZO_FIRMA_OBSERVACIONES_DIAS} después del envío a firma (hora de Colombia).`,
    rige: 'siempre',
  },
  PLAZO_INVENTARIO_DIAS_HABILES: {
    nombre: 'Plazo para iniciar el inventario de salida o de entrada',
    corto: 'Después de este plazo, la salida queda fuera de plazo y la entrada, tardía.',
    unidad: 'dias_habiles',
    queHace:
      'Días hábiles para iniciar el inventario de salida, contados desde el día siguiente a la restitución del inmueble, y el de entrada, contados desde el día siguiente a la fecha de entrega del contrato. Fuera de ese plazo se puede hacer, pero la salida queda marcada como fuera de plazo y la entrada, como tardía para el analista. También fija hasta cuándo está en plazo cada tarea de inventario (captación, entrada y salida), contado desde su fecha.',
    ejemplo: (v) =>
      v.PLAZO_INVENTARIO_DIAS_HABILES === 2
        ? 'Con 2: si el inmueble se restituye un viernes, la salida se inicia a más tardar el martes (sin festivos de por medio); iniciada el miércoles, queda fuera de plazo. Igual la entrada de un contrato con entrega el viernes (si el contrato no registra la entrega aparte, cuenta su fecha de inicio).'
        : `Con ${v.PLAZO_INVENTARIO_DIAS_HABILES}: la salida se inicia a más tardar ${diasHabiles(v.PLAZO_INVENTARIO_DIAS_HABILES)} después de la restitución, y la entrada, ${diasHabiles(v.PLAZO_INVENTARIO_DIAS_HABILES)} después de la entrega del contrato.`,
    rige: 'siempre',
  },
  // Módulo de inventario v1.1, numerales 9.4 y 10.3.
  DIAS_ALERTA_SALIDA: {
    nombre: 'Aviso de la salida antes del fin del período',
    corto: 'Con esta anticipación aparece la tarea del inventario de salida.',
    unidad: 'dias',
    queHace:
      'Días calendario antes del fin del período del contrato en que aparece la tarea de inventario de salida para la inmobiliaria. Si el contrato se prorroga, la tarea se cierra sola («No aplica») y vuelve a aparecer antes del fin del período siguiente. Si se registra la terminación del contrato, la tarea toma esa fecha.',
    ejemplo: (v) => {
      const aparece = new Date(Date.UTC(2026, 5, 30 - Math.round(v.DIAS_ALERTA_SALIDA)))
      return `Con ${fmt(v.DIAS_ALERTA_SALIDA, true)}: para un período que termina el 30 de junio, la tarea de salida aparece el ${aparece.getUTCDate()} de ${MESES[aparece.getUTCMonth()]}.`
    },
    rige: 'siempre',
  },
  MINIMO_SALIDAS_INDICADOR: {
    enCurso: true,
    nombre: 'Salidas mínimas para comparar el indicador de daños',
    corto: 'Con menos salidas cerradas, el indicador sale como muestra insuficiente.',
    unidad: 'num',
    queHace:
      'Mínimo de inventarios de salida cerrados que necesita una inmobiliaria para que su indicador de daños se compare contra el promedio de todas. Con menos, el indicador se muestra marcado como muestra insuficiente. Solo lo ve Cofianza.',
    ejemplo: (v) =>
      `Con ${fmt(v.MINIMO_SALIDAS_INDICADOR, true)}: una inmobiliaria con menos de ${fmt(v.MINIMO_SALIDAS_INDICADOR, true)} salidas cerradas aparece con «muestra insuficiente».`,
    rige: 'siempre',
  },
  // Módulo de inventario v1.1, numerales 11.2, 11.3 y 12: precios del inventario (los fija la Gerencia).
  PRECIO_INVENTARIO_SUELTO: {
    nombre: 'Precio del inventario suelto',
    corto: 'Lo que paga la inmobiliaria por un solo inventario, más IVA.',
    unidad: 'cop',
    queHace:
      'Lo que paga la inmobiliaria, más IVA, por un inventario comprado suelto (la compra de uno). Incluye la firma electrónica del inventario. Cada inventario que se inicia descuenta uno del saldo de la inmobiliaria.',
    ejemplo: (v) => `Con IVA del ${fmt(v.TARIFA_IVA)} %, un inventario suelto cuesta ${pesos(v.PRECIO_INVENTARIO_SUELTO * (1 + v.TARIFA_IVA / 100))}.`,
    rige: 'siempre',
  },
  PRECIO_INVENTARIO_PAQUETE: {
    nombre: 'Precio de cada inventario en paquete',
    corto: 'Lo que paga la inmobiliaria por cada inventario del paquete, más IVA.',
    unidad: 'cop',
    queHace:
      'Lo que paga la inmobiliaria, más IVA, por cada inventario del paquete. No puede superar al precio del inventario suelto.',
    ejemplo: (v) =>
      `Con IVA del ${fmt(v.TARIFA_IVA)} %, un paquete de ${fmt(v.TAMANO_MINIMO_PAQUETE, true)} cuesta ${pesos(v.PRECIO_INVENTARIO_PAQUETE * v.TAMANO_MINIMO_PAQUETE * (1 + v.TARIFA_IVA / 100))}.`,
    rige: 'siempre',
  },
  TAMANO_MINIMO_PAQUETE: {
    nombre: 'Inventarios mínimos para el precio de paquete',
    corto: 'Cuántos inventarios trae el paquete.',
    unidad: 'num',
    queHace:
      'Cuántos inventarios trae el paquete. Al comprar, a la inmobiliaria se le ofrecen dos opciones: un inventario suelto o este paquete.',
    ejemplo: (v) => `Con ${fmt(v.TAMANO_MINIMO_PAQUETE, true)}: se ofrece un inventario suelto o un paquete de ${fmt(v.TAMANO_MINIMO_PAQUETE, true)}.`,
    rige: 'siempre',
  },
  SCORE_MINIMO_SOLO: {
    nombre: 'Puntaje mínimo en la central para ir sin segundo firmante',
    corto: 'Por debajo se pide segundo firmante, aunque alcance el puntaje para aprobar.',
    unidad: 'num',
    queHace:
      'Desde este puntaje de la central (de 0 a 999) la persona puede aprobarse sin segundo firmante. Por debajo, aunque alcance el puntaje para aprobar, se le pide uno. Si se consultan dos centrales, cuenta el puntaje mayor.',
    ejemplo: (v) => {
      const persona = `Con ${v.SCORE_MINIMO_SOLO}: con ${Math.min(100, v.UMBRAL_APROBADO + 5)} puntos`
      const solo = `${Math.min(999, Math.max(v.SCORE_MINIMO_SOLO + 10, v.UMBRAL_SCORE_RECHAZO))}, con lo demás en regla, se aprueba sin segundo firmante`
      // Por debajo del mínimo de la central no pide segundo firmante: rechaza.
      const bajo = Math.max(v.UMBRAL_SCORE_RECHAZO, v.SCORE_MINIMO_SOLO - 20)
      return bajo < v.SCORE_MINIMO_SOLO
        ? `${persona}, un puntaje de la central de ${bajo} queda aprobado con segundo firmante; uno de ${solo}.`
        : `${persona}, un puntaje de la central de ${solo}.`
    },
    rige: 'a5d',
    ...DECISION,
  },
  HISTORIAL_FINANCIERO_MINIMO_SOLO: {
    nombre: 'Historial financiero para ir sin segundo firmante',
    corto: 'Obligaciones con bancos o financieras que debe tener. Sin ellas se pide segundo firmante.',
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
    corto: 'Una mora con un banco o una financiera en este tiempo rechaza, aunque ya esté pagada.',
    unidad: 'meses',
    queHace:
      'Una mora en una obligación financiera dentro de estos meses, contados desde la consulta, rechaza el estudio, esté pagada o no, desde los días que fija «Días de mora financiera que rechazan». Las moras de telefonía, comercio o servicios públicos no cuentan en esta regla.',
    nota: 'Además, toda mora vigente en una obligación financiera rechaza, por cualquier monto.',
    ejemplo: (v) =>
      `Con ${v.MESES_VENTANA_MORA_FINANCIERA}: una mora de ${Math.max(60, v.DIAS_MORA_RECIENTE_RECHAZO)} días en una tarjeta de crédito dentro de ${v.MESES_VENTANA_MORA_FINANCIERA === 1 ? 'el último mes' : `los últimos ${v.MESES_VENTANA_MORA_FINANCIERA} meses`}, aunque ya esté pagada, rechaza el estudio.`,
    rige: 'a5d',
    motivo: true,
    ...DECISION,
  },
  DTI_MAXIMO: {
    nombre: 'Endeudamiento máximo',
    corto: 'Parte del ingreso que pueden llevarse las cuotas. Por encima, con ingreso verificado, se rechaza.',
    unidad: 'pct',
    queHace:
      'Parte máxima del ingreso que pueden llevarse las cuotas de la persona, con la de la fianza. El ingreso es el que estima la central, ya ajustado, o el que un analista verificó con documentos. Por encima, con ingreso verificado, el estudio se rechaza; sin ingreso verificado no rechaza: el endeudamiento se puntúa por cómo paga la persona.',
    ejemplo: (v) => `Con ${fmt(v.DTI_MAXIMO)} % y un ingreso verificado de $3.000.000: cuotas por más de ${pesos(30_000 * v.DTI_MAXIMO)} al mes rechazan.`,
    rige: 'a5d',
    motivo: true,
    ...DECISION,
  },
  CANON_INGRESO_MAXIMO: {
    nombre: 'Parte del ingreso que puede ser canon',
    corto: 'Fija el canon máximo: qué parte del ingreso ajustado puede irse en canon.',
    unidad: 'pct',
    queHace:
      'Fija el canon máximo: este porcentaje del ingreso ajustado para canon del titular. Si el canon pedido lo supera, el estudio no se rechaza ni va a un analista: se aprueba «hasta canon de» ese valor. El ingreso del segundo firmante no lo aumenta.',
    nota: 'Si no se pudo estimar el ingreso de la persona, no hay canon máximo: se aprueba por el canon pedido.',
    ejemplo: (v) => `Con ${fmt(v.CANON_INGRESO_MAXIMO)} % y un ingreso ajustado de $2.500.000: se aprueba hasta un canon de ${pesos(a7Encendida(v) ? redondeoA7(25_000 * v.CANON_INGRESO_MAXIMO, v) : 25_000 * v.CANON_INGRESO_MAXIMO)}.`,
    rige: 'a5d',
    ...DECISION,
    conA7: {
      queHace:
        'Fija el canon máximo: este porcentaje del ingreso ajustado para canon del titular, redondeado hacia arriba. Con un segundo firmante aprobado, se calcula sobre la suma de los ingresos ajustados de los dos. Si el canon pedido lo supera, el estudio no se rechaza ni va a un analista: se aprueba «hasta canon de» ese valor.',
    },
  },

  // ── Score ─────────────────────────────────────────────────────────────────
  ...metaAnclas(),
  ACREDITAR_VARIABLES_NO_EVALUABLES: {
    nombre: 'Acreditar las variables que no se pueden verificar',
    corto: 'Da sus puntos a la seguridad social, la estabilidad laboral y los arriendos anteriores.',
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
    nombre: 'Puntaje mínimo de la persona (piso)',
    corto: 'Por debajo se rechaza. Desde aquí puede aprobarse con un segundo firmante.',
    unidad: 'puntos',
    queHace:
      'Por debajo de este puntaje (de 0 a 100) la persona queda rechazada, por cualquier causa: ningún segundo firmante la compensa. Si es la única persona del estudio, o la otra también queda rechazada, el estudio se rechaza. Desde este puntaje, quien no alcanza a aprobarse sin segundo firmante queda aprobado con segundo firmante.',
    ejemplo: (v) =>
      `Con ${v.PISO_SEGUNDO_FIRMANTE}: una persona con ${Math.min(v.PISO_SEGUNDO_FIRMANTE + 3, v.UMBRAL_APROBADO - 1)} puntos queda aprobada con segundo firmante${v.PISO_SEGUNDO_FIRMANTE > 0 ? `; con ${v.PISO_SEGUNDO_FIRMANTE - 1}, rechazada` : ''}. Si la otra persona del estudio se aprueba sola, el estudio sale aprobado con ella.`,
    rige: 'a5d',
    motivo: true,
    ...DECISION,
  },

  // ── Mora no financiera ────────────────────────────────────────────────────
  BANDA_TELCO_TOLERADA: {
    nombre: 'Telefonía: hasta dónde se tolera la mora',
    corto: 'Si la mora suma menos que esta parte del canon, se tolera.',
    unidad: 'fraccion',
    queHace:
      'Cuando todas las moras vigentes no financieras son de telefonía, televisión o internet: si su suma, frente al canon, queda por debajo de este valor, se toleran. No impiden ir sin segundo firmante y dejan el comportamiento de pago en 0 puntos. Desde este valor hasta el de rechazo, pide segundo firmante.',
    ejemplo: (v) =>
      `Con ${fmt(v.BANDA_TELCO_TOLERADA * 100)} % y canon de $1.300.000: menos de ${pesos(CANON_CASO * v.BANDA_TELCO_TOLERADA)} en mora se tolera; desde ahí pide segundo firmante.`,
    nota: NOTA_CANON_MORA,
    rige: 'a5d',
    ...DECISION,
  },
  BANDA_TELCO_RECHAZO: {
    nombre: 'Telefonía: desde dónde rechaza la mora',
    corto: 'Si suma más que esta parte del canon, se rechaza. Entre los dos valores, pide segundo firmante.',
    unidad: 'fraccion',
    queHace:
      'Si la suma de las moras vigentes de telefonía, televisión o internet, frente al canon, pasa de este valor, el estudio se rechaza. Hasta este valor inclusive, la mora queda en la franja intermedia: resta puntos de comportamiento de pago y la persona queda, como máximo, aprobada con segundo firmante.',
    ejemplo: (v) => `Con ${fmt(v.BANDA_TELCO_RECHAZO * 100)} % y canon de $1.300.000: más de ${pesos(CANON_CASO * v.BANDA_TELCO_RECHAZO)} en mora rechaza.`,
    nota: NOTA_CANON_MORA,
    rige: 'a5d',
    motivo: true,
    ...DECISION,
  },
  BANDA_REAL_TOLERADA: {
    nombre: 'Comercio y otros: hasta dónde se tolera la mora',
    corto: 'Si la mora suma menos que esta parte del canon, se tolera.',
    unidad: 'fraccion',
    queHace:
      'Cuando al menos una mora vigente no financiera es de comercio, servicios públicos u otro sector que no sea telefonía: si la suma de todas, frente al canon, queda por debajo de este valor, se toleran. No impiden ir sin segundo firmante y restan en comportamiento de pago los puntos de «mora tolerada de comercio: puntos que resta». Desde este valor hasta el de rechazo, pide segundo firmante.',
    ejemplo: (v) =>
      `Con ${fmt(v.BANDA_REAL_TOLERADA * 100)} % y canon de $1.300.000: menos de ${pesos(CANON_CASO * v.BANDA_REAL_TOLERADA)} en mora se tolera; desde ahí pide segundo firmante.`,
    nota: NOTA_CANON_MORA,
    rige: 'a5d',
    ...DECISION,
  },
  BANDA_REAL_RECHAZO: {
    nombre: 'Comercio y otros: desde dónde rechaza la mora',
    corto: 'Si suma más que esta parte del canon, se rechaza. Entre los dos valores, pide segundo firmante.',
    unidad: 'fraccion',
    queHace:
      'Si la suma de las moras vigentes no financieras, con al menos una de comercio, servicios públicos u otro sector, pasa, frente al canon, de este valor, el estudio se rechaza. Hasta este valor inclusive, la mora queda en la franja intermedia: resta puntos de comportamiento de pago y la persona queda, como máximo, aprobada con segundo firmante.',
    ejemplo: (v) => `Con ${fmt(v.BANDA_REAL_RECHAZO * 100)} % y canon de $1.300.000: más de ${pesos(CANON_CASO * v.BANDA_REAL_RECHAZO)} en mora rechaza.`,
    nota: NOTA_CANON_MORA,
    rige: 'a5d',
    motivo: true,
    ...DECISION,
  },
  PENAL_REAL_TOLERADA: {
    nombre: 'Mora tolerada de comercio: puntos que resta',
    corto: 'Puntos de comportamiento de pago (de 10) si la mora se tolera. Es un número negativo: resta.',
    unidad: 'puntos',
    queHace:
      'Puntos de comportamiento de pago (de 10) de quien tiene una mora tolerada de comercio u otro sector. Es un número negativo: resta. Como referencia: sin mora son 10, con mora de telefonía tolerada 0 y con la que pide segundo firmante, menos 15.',
    ejemplo: (v) => `Con ${fmt(v.PENAL_REAL_TOLERADA, true)}: el comportamiento de pago pasa de 10 puntos a ${fmt(v.PENAL_REAL_TOLERADA, true)}.`,
    rige: 'a5d',
    ...DECISION,
  },
  MIN_OBLIGACIONES_FINANCIERAS_AL_DIA: {
    nombre: 'Respaldo de una mora no financiera',
    corto: 'Obligaciones financieras al día que se exigen a quien tiene una mora no financiera.',
    unidad: 'obligaciones',
    queHace:
      'Quien tiene una mora vigente no financiera debe tener al menos estas obligaciones financieras vigentes y al día, como deudor principal. Si no, el estudio se rechaza por falta de respaldo, aunque la mora sea pequeña, salvo en la vía rápida cuando toda la mora es de telefonía, televisión o internet: esa mora se descarta.',
    nota: 'Una mora no financiera ya pagada no es mora vigente y no exige respaldo.',
    ejemplo: (v) =>
      `Con ${v.MIN_OBLIGACIONES_FINANCIERAS_AL_DIA}: una mora de $150.000 en un almacén, con ${obligaciones(Math.max(0, v.MIN_OBLIGACIONES_FINANCIERAS_AL_DIA - 1))} al día, rechaza el estudio.`,
    rige: 'a5d',
    motivo: true,
    ...DECISION,
  },
  VIA_RAPIDA_SCORE: {
    nombre: 'Vía rápida: puntaje mínimo en la central',
    corto: 'Desde aquí, las moras de telefonía, televisión e internet dejan de contar.',
    unidad: 'num',
    queHace:
      'Desde este puntaje de la central, si la persona tiene al día las obligaciones financieras que pide la vía rápida, las moras de telefonía, televisión e internet se descartan por completo: no se suman con las demás moras, no restan puntos y no exigen respaldo. No cambia nada para las moras financieras, las castigadas ni las de comercio.',
    ejemplo: (v) =>
      `Con ${v.VIA_RAPIDA_SCORE}: con puntaje de la central de ${Math.min(999, v.VIA_RAPIDA_SCORE + 30)} y ${obligaciones(v.VIA_RAPIDA_MIN_OBLIG_FIN)} al día, una mora de celular de $400.000 no cuenta.`,
    rige: 'a5d',
    ...DECISION,
  },
  VIA_RAPIDA_MIN_OBLIG_FIN: {
    nombre: 'Vía rápida: obligaciones financieras al día',
    corto: 'Las que necesita, además del puntaje, para entrar a la vía rápida.',
    unidad: 'obligaciones',
    queHace: 'Obligaciones financieras vigentes y al día, como deudor principal, que necesita la persona, además del puntaje de la central, para entrar a la vía rápida.',
    rige: 'a5d',
    ...DECISION,
  },

  // ── Sustituciones y consulta adicional ────────────────────────────────────
  MAX_SUSTITUCIONES: {
    nombre: 'Sustituciones por estudio',
    corto: 'Cuántas veces la inmobiliaria puede cambiar a una persona del estudio.',
    unidad: 'veces',
    queHace:
      'Veces que la inmobiliaria puede cambiar a una persona del estudio que no pasa o no completa las condiciones, en total sobre el mismo estudio. Agotadas, el estudio no admite más cambios.',
    tituloExcepciones: 'No cuentan',
    excepciones: ['Cambiar a quien todavía no se había consultado en las centrales.', 'Retirar a una persona por coincidencia en listas restrictivas, que tampoco se cobra.'],
    ejemplo: (v) =>
      v.MAX_SUSTITUCIONES > 0
        ? `Con ${v.MAX_SUSTITUCIONES}: después de ${v.MAX_SUSTITUCIONES === 1 ? 'un cambio' : `${v.MAX_SUSTITUCIONES} cambios`}, el estudio no admite otro.`
        : 'Con 0: no se puede cambiar a ninguna persona del estudio.',
    rige: 'a5d',
    ...DECISION,
  },
  VALOR_CONSULTA_ADICIONAL: {
    nombre: 'Consulta adicional (sin IVA)',
    corto: 'Lo que se cobra por consultar a una persona nueva que entra por sustitución.',
    unidad: 'cop',
    queHace:
      'Se cobra, más IVA, por la consulta de cada persona nueva que entra por sustitución, y por consultar de nuevo a quien ya pasó cuando su reporte venció. Se paga antes de la consulta, aparte del paquete prepagado, y el valor se avisa antes de cargar a la persona. Agregar el segundo firmante que pide el estudio no se cobra: no es una sustitución.',
    conA7: {
      corto: 'Lo que se cobra por consultar a cada persona que no cubre el precio del estudio.',
      queHace:
        'Se cobra, más IVA, por la consulta de cada persona nueva que ya no cubre el precio del estudio, en cualquier rol y también si entra como primer segundo firmante, y por consultar de nuevo a quien ya pasó cuando su reporte venció. La paga quien gestiona o pagó el estudio, antes de la consulta y aparte del paquete prepagado, y el valor se avisa antes de cargar a la persona.',
    },
    ejemplo: (v) => `Con IVA del ${fmt(v.TARIFA_IVA)} %, cada consulta adicional cuesta ${pesos(v.VALOR_CONSULTA_ADICIONAL * (1 + v.TARIFA_IVA / 100))}.`,
    rige: 'a5d',
  },
  DIAS_VIGENCIA_REPORTE: {
    nombre: 'Días que se reutiliza el reporte de la central',
    corto: 'En este plazo, a quien ya pasó no se le consulta ni se le cobra de nuevo.',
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
    corto: 'Parte del canon que se cobra una sola vez, al firmar el contrato.',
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
    corto: 'Parte del canon que se cobra cada mes por la fianza.',
    unidad: 'pct',
    queHace:
      'Porcentaje del canon, más IVA, que se cobra cada mes por la fianza, igual para todos los contratos sin importar cómo se aprobó el estudio. Se cobra sobre el canon vigente hasta que termine el contrato.',
    conA7: {
      queHace:
        'Porcentaje del canon, más IVA, que se cobra cada mes por la fianza. Es igual para todos los contratos, salvo los de los estudios en los que se eligió ir solo con la tarifa mensual alta: esos pagan la tarifa mensual alta que regía al elegirla. Se cobra sobre el canon vigente hasta que termine el contrato.',
    },
    ejemplo: (v) => tarifaEjemplo(v.TARIFA_MENSUAL, v.TARIFA_IVA),
    rige: 'a5d',
  },
  PORCENTAJE_CASHBACK: {
    nombre: 'Cashback',
    corto: 'Parte de las tarifas mensuales pagadas que se le reconoce a quien las pagó.',
    unidad: 'pct',
    queHace: 'Porcentaje de las tarifas mensuales efectivamente pagadas, sin IVA, que se le reconoce a quien las pagó, al terminar el contrato y en las condiciones ya definidas para causarlo.',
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
    nombre: 'Adenda 7 (resultado de estudios)',
    corto: 'Redondea el canon máximo, cobra por persona y permite ir solo con una tarifa más alta.',
    unidad: 'onoff',
    queHace: 'Encendida: cambia el canon máximo y desde cuándo se cobra la consulta de una persona nueva, y permite ir solo con una tarifa mensual más alta. Apagada: rige la Adenda 5 sin estos cambios.',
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
    tituloExcepciones: 'Qué cambia al encenderla',
    nota: 'Solo se puede encender con la Adenda 5 encendida; mientras esté encendida, la Adenda 5 no se puede apagar.',
    rige: 'siempre',
    motivo: true,
    ...DECISION,
  },
  REDONDEO_CANON_MAXIMO: {
    nombre: 'Redondeo del canon máximo',
    corto: 'El canon máximo se sube al múltiplo siguiente de este valor.',
    unidad: 'cop',
    queHace: 'El canon máximo se redondea siempre hacia arriba, hasta el múltiplo siguiente de este valor.',
    ejemplo: (v) => {
      const exacto = (INGRESO_CASO_A7 * v.CANON_INGRESO_MAXIMO) / 100
      const r = v.REDONDEO_CANON_MAXIMO
      return r > 0 && Number.isFinite(exacto) ? `Con ${pesos(r)}: un canon máximo de ${pesos(exacto)} queda en ${pesos(redondeoA7(exacto, v))}.` : null
    },
    rige: 'a7',
    motivo: true,
  },
  PERSONAS_INCLUIDAS: {
    enCurso: true,
    nombre: 'Personas incluidas en el precio del estudio',
    corto: 'Personas consultadas que cubre el precio. Desde la siguiente se cobra aparte.',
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
    corto: 'Cuánto puede pasar el canon pedido del canon máximo para ofrecer esta opción.',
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
    corto: 'Lo que se cobra cada mes, en lugar de la tarifa única, si se elige esta opción.',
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
    nombre: 'Puntaje para aprobar solo',
    corto: 'Desde este puntaje el estudio se aprueba sin un analista.',
    saleConA5d: 'lo reemplaza el «puntaje para aprobar», junto con el puntaje en la central, el historial financiero y no tener una mora que pida segundo firmante',
    unidad: 'puntos',
    queHace: 'Desde este puntaje (de 0 a 100) el estudio se aprueba sin un analista, si el ingreso alcanza y no hay alertas que lo manden a revisión.',
    ejemplo: (v) => `Con ${v.UMBRAL_APROBACION_AUTOMATICA}: un solicitante con ${v.UMBRAL_APROBACION_AUTOMATICA + 2} puntos se aprueba solo; con ${v.UMBRAL_APROBACION_AUTOMATICA - 1}, no.`,
    rige: 'siempre',
    ...DECISION,
  },
  UMBRAL_ZONA_GRIS: {
    nombre: 'Inicio de la zona gris (mínimo para no rechazar)',
    corto: 'Por debajo se rechaza; desde aquí se pide un coarrendatario.',
    saleConA5d: 'en lugar de la zona gris y de «Está cerca», deciden el «puntaje para aprobar» y el «puntaje mínimo de la persona»',
    unidad: 'puntos',
    queHace: 'Por debajo de este puntaje el estudio se rechaza, salvo las excepciones. De aquí hasta el de aprobar solo, se pide coarrendatario («Está cerca»).',
    excepciones: [
      'La central exige un analista → no se rechaza: decide un analista.',
      'Con la Adenda 4, lo baja solo el canon sin ingreso verificado → decide un analista, que pide soporte de ingreso.',
      'Con la Adenda 4, en estudios de inmobiliaria y desde el piso, lo baja solo el endeudamiento, o el endeudamiento y el canon, sin ingreso verificado → se exige coarrendatario.',
    ],
    ejemplo: (v) =>
      `Con ${v.UMBRAL_ZONA_GRIS}: ${Math.min(v.UMBRAL_ZONA_GRIS + 5, v.UMBRAL_APROBACION_AUTOMATICA - 1)} puntos queda pendiente de un coarrendatario (sin inmobiliaria, decide un analista); ${v.UMBRAL_ZONA_GRIS - 5} se rechaza.`,
    rige: 'siempre',
    motivo: true,
    ...DECISION,
  },
  UMBRAL_CASCADA_RECHAZO: {
    nombre: 'Puntaje para rechazar sin consultar la segunda central',
    corto: 'Por debajo se rechaza con una sola central, para ahorrar la segunda consulta.',
    saleConA5d: 'con dos centrales cuenta el puntaje mayor, y la segunda se consulta si la primera falla, no reporta puntaje o no informa cuánto debe la persona en una mora de telefonía, comercio o servicios públicos',
    unidad: 'puntos',
    queHace: 'Para ahorrar consultas: si con la primera central (casi siempre DataCrédito) el puntaje del solicitante (0 a 100) sale por debajo de este valor, el caso ya es claramente malo y se rechaza sin pagar la segunda consulta, salvo las excepciones.',
    excepciones: [
      'El puntaje que reporta la central cae en la franja que exige un analista → se consulta la segunda central.',
      'Con la Adenda 4, solo lo baja el canon frente a un ingreso no verificado → se consulta la segunda central.',
    ],
    ejemplo: (v) =>
      `Con ${v.UMBRAL_CASCADA_RECHAZO}: ${Math.max(0, v.UMBRAL_CASCADA_RECHAZO - 5)} puntos se rechaza solo con la primera central; ${v.UMBRAL_CASCADA_RECHAZO + 15} puntos consulta también la segunda.`,
    rige: 'siempre',
    motivo: true,
    ...DECISION,
  },
  UMBRAL_CASCADA_APROBACION: {
    nombre: 'Puntaje para aprobar sin consultar la segunda central',
    corto: 'Desde aquí se decide con una sola central, para ahorrar la segunda consulta.',
    saleConA5d: 'con dos centrales cuenta el puntaje mayor, y la segunda se consulta si la primera falla, no reporta puntaje o no informa cuánto debe la persona en una mora de telefonía, comercio o servicios públicos',
    unidad: 'puntos',
    queHace: 'Para ahorrar consultas: si con la primera central el puntaje del solicitante (0 a 100) llega a este valor, el caso ya es claramente bueno y no se paga la segunda consulta. Se aprueba si el ingreso alcanza y nada pide revisión. Entre este valor y el de rechazo se consultan las dos centrales.',
    ejemplo: (v) =>
      `Con ${v.UMBRAL_CASCADA_APROBACION}: ${Math.min(100, v.UMBRAL_CASCADA_APROBACION + 2)} puntos se decide solo con la primera central; ${v.UMBRAL_CASCADA_APROBACION - 2} consulta también la segunda.`,
    rige: 'siempre',
    ...DECISION,
  },
  UMBRAL_SCORE_RECHAZO: {
    nombre: 'Puntaje mínimo en la central',
    corto: 'Por debajo se rechaza, sin importar lo demás.',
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
    conA5d: {
      queHace: 'Si el puntaje que reporta la central (de 0 a 999) es menor que este valor, la persona se rechaza sin importar lo demás, sea el titular o el segundo firmante. Si se consultan las dos centrales, cuenta el puntaje mayor.',
      ejemplo: (v) => `Con ${v.UMBRAL_SCORE_RECHAZO}: un puntaje de ${v.UMBRAL_SCORE_RECHAZO - 20} en la central se rechaza; con ${v.UMBRAL_SCORE_RECHAZO + 10}, la evaluación sigue.`,
    },
  },
  UMBRAL_SCORE_REVISION: {
    nombre: 'Puntaje en la central que exige un analista',
    corto: 'Entre el mínimo y este puntaje, el estudio lo decide un analista.',
    saleConA5d: 'por debajo del «puntaje mínimo en la central para ir sin segundo firmante» se pide segundo firmante, sin pasar por un analista',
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
    nombre: 'Mora de los últimos 6 meses que rechaza: desde cuántos días',
    corto: 'Una mora de estos días o más en los últimos 6 meses rechaza.',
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
    conA5d: {
      nombre: 'Días de mora financiera que rechazan',
      corto: 'De estos días o más, una mora reciente con un banco o una financiera rechaza.',
      queHace:
        'Una mora de al menos estos días con un banco o una financiera, dentro de los «meses en que una mora financiera rechaza», rechaza a la persona, esté pagada o no. La central reporta la mora por tramos (30, 60, 90 o 120 días); en 30, cualquier mora reportada rechaza. Las de telefonía, comercio o servicios públicos no cuentan en esta regla.',
      ejemplo: (v) =>
        v.DIAS_MORA_RECIENTE_RECHAZO === 30
          ? 'Con 30: una mora de 30 días en una tarjeta de crédito, dentro de los meses que se miran, rechaza.'
          : `Con ${v.DIAS_MORA_RECIENTE_RECHAZO}: una mora de 30 días en una tarjeta de crédito no rechaza; una de ${v.DIAS_MORA_RECIENTE_RECHAZO} días sí.`,
    },
  },
  UMBRAL_DIFERENCIA_INGRESO: {
    nombre: 'Diferencia de ingreso que pide revisión',
    corto: 'Por encima, el estudio lo revisa un analista. Nunca rechaza.',
    unidad: 'pct',
    queHace: 'Si el ingreso que declara el solicitante se aleja más de este porcentaje del que estima la central, el estudio no se aprueba solo: lo revisa un analista. Nunca rechaza.',
    ejemplo: (v) => `${diferenciaIngreso(v)}, va a un analista.`,
    rige: 'siempre',
    ...DECISION,
    conA5d: {
      nombre: 'Diferencia de ingreso que se señala',
      corto: 'Si lo declarado se aleja más que esto de lo que estima la central, queda una señal. No decide.',
      queHace: 'Si el ingreso que declara la persona se aleja más de este porcentaje del que estima la central, queda una señal para el equipo de Cofianza. No cambia la decisión del estudio.',
      ejemplo: (v) => `${diferenciaIngreso(v)}, queda la señal.`,
    },
  },
  UMBRAL_SIMILITUD_BIOMETRICA: {
    nombre: 'Parecido mínimo entre la selfie y la cédula',
    corto: 'Con menos parecido, un analista confirma la identidad. Nunca rechaza.',
    unidad: 'pct',
    queHace: 'En la autorización y en la firma, si la selfie se parece a la cédula menos que este porcentaje, un analista confirma la identidad por otro medio. Nunca rechaza.',
    ejemplo: (v) => `Con ${fmt(v.UMBRAL_SIMILITUD_BIOMETRICA)} %: un parecido de ${fmt(v.UMBRAL_SIMILITUD_BIOMETRICA - 4)} % pasa a un analista.`,
    rige: 'siempre',
    ...DECISION,
  },

  // ── Cómo se mide el ingreso ───────────────────────────────────────────────
  ADENDA3_V2: {
    nombre: 'Adenda 3 (coarrendatarios e ingreso)',
    corto: 'Ajusta el ingreso estimado y deja que un coarrendatario sume puntos e ingreso.',
    unidad: 'onoff',
    queHace: 'Encendida: el ingreso estimado se ajusta aparte para el canon y para las deudas, el coarrendatario suma puntos e ingreso, y a quien casi aprueba se le ofrece presentar uno («Está cerca»). Apagada: se decide como antes de esa Adenda.',
    nota: 'No se puede apagar mientras estén encendidas la Adenda 4 o la Adenda 5.',
    rige: 'siempre',
    motivo: true,
    ...DECISION,
    conA5d: {
      corto: 'Ajusta el ingreso que estima la central, aparte para el canon y para las deudas.',
      queHace: 'Encendida: el ingreso que estima la central se ajusta aparte para el canon y para las deudas, y otra persona del estudio puede sumar puntos. Lo del coarrendatario y «Está cerca» lo reemplazó la Adenda 5.',
    },
  },
  FACTOR_AJUSTE_INGRESO_CANON: {
    nombre: 'Ajuste del ingreso para medir el canon',
    corto: 'Para el canon, el ingreso que estima la central se multiplica por este número.',
    unidad: 'factor',
    queHace: 'Las centrales suelen estimar un ingreso más bajo que el real. Por eso, para medir cuánto pesa el canon, el ingreso estimado se multiplica por este número (1,50 = se toma un 50 % más). Afecta el puntaje, el tope del 40 % y el canon máximo del certificado. No se aplica a un ingreso verificado con documentos.',
    ejemplo: (v) => {
      const f = v.FACTOR_AJUSTE_INGRESO_CANON
      return `Con ×${fmt(f)}: si la central estima $2.000.000, el canon se mide contra ${pesos(2_000_000 * f)}; el tope del 40 % deja un canon de hasta ${pesos(800_000 * f)}.`
    },
    rige: 'v2',
    ...DECISION,
    conA5d: {
      queHace: 'Las centrales suelen estimar un ingreso más bajo que el real. Por eso, para calcular el canon máximo, el ingreso estimado se multiplica por este número (1,50 = se toma un 50 % más). No se aplica a un ingreso verificado con documentos.',
      ejemplo: (v) => {
        const ingreso = 2_000_000 * v.FACTOR_AJUSTE_INGRESO_CANON
        const exacto = (ingreso * v.CANON_INGRESO_MAXIMO) / 100
        return `Con ×${fmt(v.FACTOR_AJUSTE_INGRESO_CANON)}: si la central estima $2.000.000, se toman ${pesos(ingreso)}; con el ${fmt(v.CANON_INGRESO_MAXIMO)} % para canon, el canon máximo es ${pesos(a7Encendida(v) ? redondeoA7(exacto, v) : exacto)}.`
      },
    },
  },
  FACTOR_AJUSTE_INGRESO_DTI: {
    nombre: 'Ajuste del ingreso para medir las deudas',
    corto: 'Para medir las deudas, el ingreso que estima la central se multiplica por este número.',
    unidad: 'factor',
    queHace: 'Para medir qué parte del ingreso se va en cuotas de deudas, el ingreso que estima la central se multiplica por este número (1,15 = se toma un 15 % más). Afecta el puntaje y el tope del 65 %. No se aplica a un ingreso verificado con documentos.',
    ejemplo: (v) => {
      const f = v.FACTOR_AJUSTE_INGRESO_DTI
      return `Con ×${fmt(f)}: si la central estima $2.000.000, el endeudamiento se mide contra ${pesos(2_000_000 * f)}; el tope del 65 % deja hasta ${pesos(1_300_000 * f)} al mes en cuotas.`
    },
    rige: 'v2',
    ...DECISION,
    conA5d: {
      queHace: 'Para medir qué parte del ingreso se va en cuotas de deudas, el ingreso que estima la central se multiplica por este número (1,15 = se toma un 15 % más). Cambia los puntos que recibe la persona por sus deudas. No se aplica a un ingreso verificado con documentos.',
      ejemplo: (v) => `Con ×${fmt(v.FACTOR_AJUSTE_INGRESO_DTI)}: si la central estima $2.000.000, las cuotas se miden contra ${pesos(2_000_000 * v.FACTOR_AJUSTE_INGRESO_DTI)}.`,
    },
  },
  USAR_PISOS_FACTUALES: {
    nombre: 'Usar el ingreso mínimo que muestran sus deudas',
    corto: 'Si sus cuotas muestran un ingreso mayor que el estimado, el canon se mide con ese.',
    unidad: 'onoff',
    queHace: 'Si la persona ya paga cuotas altas cada mes, es porque gana al menos lo suficiente para pagarlas. Encendido: si ese ingreso mínimo que muestran sus deudas es mayor que el estimado, el canon se mide contra ese ingreso. Apagado: solo se calcula y se anota en el estudio.',
    nota: 'Solo actúa si la central estimó un ingreso y no hay uno verificado, y solo cambia la medida del canon, no la de las deudas.',
    rige: 'v2',
    ...DECISION,
  },
  CRITERIO_SELECCION_INGRESO: {
    nombre: 'Ingreso a usar si las dos centrales lo estiman',
    corto: 'Cuál se toma cuando DataCrédito y TransUnion estiman ingresos distintos.',
    unidad: 'criterio',
    queHace: 'Cuando DataCrédito y TransUnion estiman ingresos distintos, se elige cuál usar: el mayor (más favorable al solicitante) o el menor (más prudente). Un ingreso verificado con documentos siempre manda sobre los dos.',
    rige: 'parcial',
    notaRige: 'hoy solo DataCrédito entrega un ingreso estimado, así que no hay dos para elegir',
    ...DECISION,
  },
  FACTOR_AJUSTE_INGRESO: {
    nombre: 'Ajuste único del ingreso (reglas anteriores)',
    corto: 'Lo usaban las reglas anteriores a la Adenda 3, para el canon y para las deudas.',
    unidad: 'factor',
    queHace: 'Con la Adenda 3 apagada, el ingreso estimado se multiplicaba por este factor para medir el canon y las deudas.',
    rige: 'sin_v2',
    notaRige: 'solo cuenta con la Adenda 3 apagada',
    ...DECISION,
  },
  ADENDA3_INGRESO: {
    nombre: 'Interruptor antiguo del ingreso (retirado)',
    corto: 'Ya no hace nada: lo reemplazó la Adenda 3.',
    unidad: 'onoff',
    queHace: 'No hace nada: lo reemplazó la Adenda 3. Queda fijo en apagado.',
    rige: 'nunca',
  },

  // ── Coarrendatarios ───────────────────────────────────────────────────────
  PUNTAJE_MINIMO_TITULAR_PARA_COARRENDATARIO: {
    nombre: 'Puntaje mínimo para ofrecer coarrendatario',
    corto: 'Desde aquí se le ofrece presentar un coarrendatario («Está cerca»).',
    saleConA5d: 'el segundo firmante se pide desde el «puntaje mínimo de la persona»',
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
    nombre: 'Puntaje mínimo para exigir coarrendatario',
    corto: 'Desde aquí se le exige a quien no alcanza solo por sus deudas, o por sus deudas y el canon.',
    saleConA5d: 'lo reemplaza el «puntaje mínimo de la persona», que vale para cualquier causa',
    unidad: 'puntos',
    queHace: 'En estudios de una inmobiliaria: si el solicitante queda por debajo de la zona gris solo por el endeudamiento, o por el endeudamiento y el canon, sin ingreso verificado, desde este puntaje se le exige un coarrendatario y decide un analista. Por debajo, o sin inmobiliaria, se rechaza, salvo la excepción.',
    excepciones: ['Lo baja solo el canon sin ingreso verificado → no se rechaza: decide un analista, que pide soporte de ingreso.'],
    ejemplo: (v) =>
      v.PUNTAJE_PISO_COARRENDATARIO > 0
        ? `Con ${v.PUNTAJE_PISO_COARRENDATARIO}: ${Math.min(v.PUNTAJE_PISO_COARRENDATARIO + 4, v.UMBRAL_ZONA_GRIS - 1)} puntos por esas causas debe presentar coarrendatario; ${v.PUNTAJE_PISO_COARRENDATARIO - 1} se rechaza.`
        : 'Con 0: todo solicitante que quede por debajo de la zona gris solo por esas causas debe presentar coarrendatario.',
    rige: 'v2_a4',
    motivo: true,
    ...DECISION,
  },
  VIGENCIA_CONDICION_COARRENDATARIO_DIAS: {
    nombre: 'Plazo para presentar el coarrendatario',
    corto: 'Tiempo para presentarlo después de «Está cerca».',
    unidad: 'dias',
    queHace: 'Días para presentar el coarrendatario después de «Está cerca». Al vencer sin uno que resuelva la condición, decide un analista, salvo las excepciones.',
    excepciones: [
      'El coarrendatario era obligatorio → se rechaza.',
      'El ingreso verificado del solicitante no alcanzaba → se rechaza.',
    ],
    rige: 'v2',
    ...DECISION,
    conA5d: {
      nombre: 'Plazo para presentar el segundo firmante',
      corto: 'Vencido sin uno válido, el estudio se rechaza.',
      queHace: 'Días para presentar un segundo firmante válido, desde que el estudio queda aprobado con segundo firmante. Vencido el plazo sin uno válido, el estudio se rechaza.',
      excepciones: [],
    },
  },
  HORAS_ESPERA_AUTORIZACION: {
    nombre: 'Espera a que autorice el coarrendatario',
    corto: 'La decisión espera este tiempo a que la persona invitada autorice.',
    unidad: 'horas',
    queHace:
      'Si un coarrendatario invitado no ha autorizado, la decisión sobre el solicitante (ya consultado) espera estas horas; luego se decide con quienes autorizaron.',
    rige: 'a4',
    notaRige: 'solo en la primera decisión; no espera si el solicitante incumple algo que el coarrendatario no compensa o si la primera central sola ya lo aprueba',
    ...DECISION,
    conA5d: {
      nombre: 'Espera a que autorice el segundo firmante',
      queHace: 'Si la otra persona del estudio ya fue invitada y no ha autorizado, la decisión espera estas horas; luego se decide con quienes autorizaron.',
      notaRige: 'solo en la primera decisión; no espera si el solicitante ya se aprueba sin segundo firmante',
    },
  },
  PUNTAJE_MINIMO_COARRENDATARIO: {
    nombre: 'Puntaje mínimo para que un coarrendatario cuente',
    corto: 'Con menos puntaje no suma puntos ni ingreso.',
    unidad: 'puntos',
    queHace: 'Un coarrendatario con menos de este puntaje no suma puntos ni ingreso y se informa como no válido; el estudio del solicitante sigue su curso.',
    rige: 'v2',
    ...DECISION,
    conA5d: {
      nombre: 'Puntaje mínimo para que un segundo firmante cuente',
      corto: 'Con menos puntaje, o con alguna causa de rechazo, no cuenta.',
      queHace: 'El segundo firmante cuenta si llega a este puntaje (de 0 a 100) y no tiene ninguna causa de rechazo. Si no, no suma puntos y el titular sigue necesitando uno válido. No se le exigen historial financiero ni el puntaje de la central para ir sin segundo firmante.',
      nota: 'Los puntos que suma empiezan en 70: si baja este valor, quien tenga menos de 70 cuenta, pero no suma puntos.',
      ejemplo: (v) => `Con ${v.PUNTAJE_MINIMO_COARRENDATARIO}: ${Math.min(100, v.PUNTAJE_MINIMO_COARRENDATARIO + 2)} puntos sin causas de rechazo cuenta; ${v.PUNTAJE_MINIMO_COARRENDATARIO - 1}, no.`,
    },
  },
  BONO_COARRENDATARIO_70_79: {
    nombre: 'Puntos que suma un coarrendatario de 70 a 79',
    corto: 'Se suman al puntaje del solicitante.',
    unidad: 'puntos',
    queHace: 'Se suman al puntaje del solicitante si su mejor coarrendatario válido tiene de 70 a 79. Los de varios coarrendatarios no se suman entre sí.',
    ejemplo: (v) =>
      `Solicitante con 80 y coarrendatario con 75: ${80 + v.BONO_COARRENDATARIO_70_79} puntos${80 + v.BONO_COARRENDATARIO_70_79 >= v.UMBRAL_APROBACION_AUTOMATICA ? ': se aprueba solo si el ingreso alcanza y no hay alertas' : ''}.`,
    rige: 'v2',
    ...DECISION,
    conA5d: {
      nombre: 'Puntos que suma un segundo firmante de 70 a 79',
      corto: 'Se suman al puntaje del titular para llegar al puntaje para aprobar.',
      queHace: 'Si el segundo firmante válido tiene de 70 a 79 puntos, estos se suman al puntaje del titular. El estudio se aprueba si con ellos llega al «puntaje para aprobar».',
      ejemplo: (v) => bonoEjemplo(v, v.BONO_COARRENDATARIO_70_79, 75),
    },
  },
  BONO_COARRENDATARIO_80_89: {
    nombre: 'Puntos que suma un coarrendatario de 80 a 89',
    corto: 'Se suman al puntaje del solicitante.',
    unidad: 'puntos',
    queHace: 'Se suman al puntaje del solicitante si su mejor coarrendatario válido tiene de 80 a 89.',
    ejemplo: (v) =>
      `Solicitante con 76 y coarrendatario con 82: ${76 + v.BONO_COARRENDATARIO_80_89} puntos${76 + v.BONO_COARRENDATARIO_80_89 >= v.UMBRAL_APROBACION_AUTOMATICA ? ': se aprueba solo si el ingreso alcanza y no hay alertas' : ''}.`,
    rige: 'v2',
    ...DECISION,
    conA5d: {
      nombre: 'Puntos que suma un segundo firmante de 80 a 89',
      corto: 'Se suman al puntaje del titular para llegar al puntaje para aprobar.',
      queHace: 'Si el segundo firmante válido tiene de 80 a 89 puntos, estos se suman al puntaje del titular. El estudio se aprueba si con ellos llega al «puntaje para aprobar».',
      ejemplo: (v) => bonoEjemplo(v, v.BONO_COARRENDATARIO_80_89, 82),
    },
  },
  BONO_COARRENDATARIO_90_100: {
    nombre: 'Puntos que suma un coarrendatario de 90 a 100',
    corto: 'Se suman al puntaje del solicitante.',
    unidad: 'puntos',
    queHace: 'Se suman al puntaje del solicitante si su mejor coarrendatario válido tiene de 90 a 100.',
    ejemplo: (v) =>
      `Solicitante con 72 y coarrendatario con 92: ${72 + v.BONO_COARRENDATARIO_90_100} puntos${72 + v.BONO_COARRENDATARIO_90_100 >= v.UMBRAL_APROBACION_AUTOMATICA ? ': se aprueba solo si el ingreso alcanza y no hay alertas' : ''}.`,
    rige: 'v2',
    ...DECISION,
    conA5d: {
      nombre: 'Puntos que suma un segundo firmante de 90 a 100',
      corto: 'Se suman al puntaje del titular para llegar al puntaje para aprobar.',
      queHace: 'Si el segundo firmante válido tiene de 90 a 100 puntos, estos se suman al puntaje del titular. El estudio se aprueba si con ellos llega al «puntaje para aprobar».',
      ejemplo: (v) => bonoEjemplo(v, v.BONO_COARRENDATARIO_90_100, 92),
    },
  },
  INGRESO_COARRENDATARIO_COMPUTABLE: {
    nombre: 'Parte del ingreso del coarrendatario que se suma',
    corto: 'Qué parte del ingreso de cada coarrendatario válido se suma al del solicitante.',
    saleConA5d: 'el ingreso del segundo firmante cuenta completo, solo para el endeudamiento y solo si lo mejora; no aumenta el canon máximo',
    conA7: { saleConA5d: 'el ingreso del segundo firmante aprobado cuenta completo: para el canon máximo y, si lo mejora, para el endeudamiento' },
    unidad: 'pct',
    queHace: 'Parte del ingreso de cada coarrendatario válido que se suma al del solicitante para medir el canon y las deudas. Sus cuotas cuentan completas.',
    ejemplo: (v) => `Con ${fmt(v.INGRESO_COARRENDATARIO_COMPUTABLE)} %: un coarrendatario con ingreso de $2.000.000 suma ${pesos(20_000 * v.INGRESO_COARRENDATARIO_COMPUTABLE)}.`,
    rige: 'v2',
    ...DECISION,
  },
  UMBRAL_COARRENDATARIO: {
    nombre: 'Puntaje del coarrendatario para un solicitante sin historial',
    corto: 'El que necesita el coarrendatario de quien no tiene historial en las centrales.',
    saleConA5d: 'un solicitante sin historial sigue las mismas reglas que los demás, y el segundo firmante se mide con el «puntaje mínimo para que un segundo firmante cuente»',
    unidad: 'puntos',
    queHace: 'Si el solicitante no tiene historial en ninguna central, un analista solo puede aprobarlo con un coarrendatario válido de este puntaje o más.',
    rige: 'parcial',
    notaRige: 'hoy solo pesa cuando un analista aprueba a un solicitante sin historial, y en estudios decididos antes de la Adenda 3',
    ...DECISION,
  },
  CUARTO_DESENLACE: {
    nombre: 'Interruptor antiguo de «Está cerca» (retirado)',
    corto: 'Ya no hace nada: lo reemplazó la Adenda 3.',
    unidad: 'onoff',
    queHace: 'No hace nada: lo reemplazó la Adenda 3. Queda fijo en apagado.',
    rige: 'nunca',
  },

  // ── Capacidad de pago ─────────────────────────────────────────────────────
  ADENDA4: {
    nombre: 'Adenda 4 (capacidad de pago)',
    corto: 'Sin ingreso verificado, un endeudamiento o un canon alto ya no rechazan solos.',
    unidad: 'onoff',
    queHace: 'Encendida: sin ingreso verificado con documentos, un endeudamiento alto o un canon alto frente al ingreso ya no rechazan solos (van a un analista o piden coarrendatario) y el endeudamiento se puntúa por cómo paga la persona. Apagada: se decide como antes de esa Adenda.',
    nota: 'Necesita encendida la Adenda 3. No se puede apagar mientras esté encendida la Adenda 5.',
    rige: 'siempre',
    motivo: true,
    ...DECISION,
    conA5d: {
      corto: 'Sin ingreso verificado, el endeudamiento alto no rechaza: se mira cómo paga la persona.',
      queHace: 'Encendida: sin ingreso verificado con documentos, un endeudamiento alto no rechaza por sí solo: se puntúa por cómo paga la persona, y decide el puntaje.',
    },
  },
  MIN_CREDITOS_VIGENTES_COHERENCIA: {
    nombre: 'Créditos activos mínimos para ser «buen pagador»',
    corto: 'Con menos créditos activos y al día no cuenta como buen pagador.',
    unidad: 'num',
    queHace: 'Para contar como buen pagador, la persona debe tener al menos estos créditos activos, todos al día.',
    ejemplo: (v) => `Con ${v.MIN_CREDITOS_VIGENTES_COHERENCIA}: quien tiene ${v.MIN_CREDITOS_VIGENTES_COHERENCIA - 1} créditos activos no cuenta como buen pagador, aunque esté al día.`,
    rige: 'a4',
    ...DECISION,
    conA5d: {
      nota: 'Una mora de telefonía, comercio o servicios públicos que se tolera no le quita esa condición.',
    },
  },
  MESES_VENTANA_COMPORTAMIENTO: {
    nombre: 'Meses sin moras para ser «buen pagador»',
    corto: 'Tiempo sin moras de más de 30 días que se le exige.',
    unidad: 'meses',
    queHace: 'Meses hacia atrás sin ninguna mora de más de 30 días que se exigen para contar como buen pagador. Solo 6 o 12.',
    rige: 'a4',
    opciones: [6, 12],
    ...DECISION,
    conA5d: {
      nombre: 'Meses en que una mora ya pagada quita puntos',
      corto: 'Una mora en este tiempo deja en 0 los puntos de comportamiento de pago.',
      queHace:
        'Meses hacia atrás que se miran para dos cosas: los puntos de comportamiento de pago (una mora en ese tiempo los deja en 0, aunque ya esté pagada) y para contar como buen pagador. Solo 6 o 12.',
    },
  },
  RATIO_COBERTURA_ALTA: {
    nombre: 'Buen pagador muy endeudado: cuotas del nivel alto',
    corto: 'Si lo que ya paga en cuotas es al menos estas veces el canon, llega al nivel alto.',
    unidad: 'veces',
    queHace: 'Para quien paga al día pero aparece muy endeudado (más del máximo) y no tiene ingreso verificado: si lo que paga en cuotas cada mes es al menos estas veces el canon, demuestra que puede pagar y recibe los puntos del nivel alto en vez de 0.',
    ejemplo: (v) =>
      `Con canon de $1.500.000: quien paga ${pesos(1_500_000 * v.RATIO_COBERTURA_ALTA)} o más al mes en cuotas recibe ${v.PUNTOS_DTI_COMPORTAMIENTO_ALTO} de 15 puntos.`,
    rige: 'a4',
    ...DECISION,
  },
  PUNTOS_DTI_COMPORTAMIENTO_ALTO: {
    nombre: 'Buen pagador muy endeudado: puntos del nivel alto',
    corto: 'Los que recibe en «deudas frente al ingreso» (de 15), en lugar de 0.',
    unidad: 'puntos',
    queHace: 'Puntos de «deudas frente al ingreso» (de 15), en vez de 0, para el buen pagador muy endeudado que no tiene ingreso verificado, con cuotas en el nivel alto. Ese estudio no se aprueba sin un analista.',
    rige: 'a4',
    ...DECISION,
    conA5d: {
      queHace: 'Puntos de «deudas frente al ingreso» (de 15), en vez de 0, para el buen pagador muy endeudado que no tiene ingreso verificado, con cuotas en el nivel alto.',
    },
  },
  RATIO_COBERTURA_MEDIA: {
    nombre: 'Buen pagador muy endeudado: cuotas del nivel medio',
    corto: 'Si paga en cuotas al menos estas veces el canon, sin llegar al nivel alto, queda en el medio.',
    unidad: 'veces',
    queHace: 'Si paga en cuotas al mes al menos estas veces el canon, sin llegar al nivel alto, recibe los puntos del nivel medio; por debajo, 0. Es el mismo caso: buen pagador, muy endeudado y sin ingreso verificado.',
    ejemplo: (v) =>
      `Con canon de $1.500.000: cuotas desde ${pesos(1_500_000 * v.RATIO_COBERTURA_MEDIA)} y por debajo de ${pesos(1_500_000 * v.RATIO_COBERTURA_ALTA)} al mes dan ${v.PUNTOS_DTI_COMPORTAMIENTO_MEDIO} de 15 puntos.`,
    rige: 'a4',
    ...DECISION,
  },
  PUNTOS_DTI_COMPORTAMIENTO_MEDIO: {
    nombre: 'Buen pagador muy endeudado: puntos del nivel medio',
    corto: 'Los que recibe en «deudas frente al ingreso» (de 15), en lugar de 0.',
    unidad: 'puntos',
    queHace: 'Puntos de «deudas frente al ingreso» (de 15), en vez de 0, para el mismo caso con cuotas en el nivel medio. Ese estudio no se aprueba sin un analista.',
    rige: 'a4',
    ...DECISION,
    conA5d: {
      queHace: 'Puntos de «deudas frente al ingreso» (de 15), en vez de 0, para el mismo caso (buen pagador, muy endeudado y sin ingreso verificado) con cuotas en el nivel medio.',
    },
  },
  FACTOR_CUOTA_MINIMA_TARJETA: {
    nombre: 'Cuota real de una tarjeta de crédito',
    corto: 'Qué parte del saldo cuenta como cuota si la central reporta toda la deuda de la tarjeta.',
    unidad: 'fraccion_saldo',
    queHace: 'Algunas centrales reportan como «cuota» de una tarjeta de crédito todo lo que se debe en ella, como si se pagara completo cada mes. En ese caso se cuenta solo esta parte del saldo, que es lo que se paga en realidad. Así la persona no parece más endeudada de lo que está.',
    ejemplo: (v) => `Con ${fmt(v.FACTOR_CUOTA_MINIMA_TARJETA * 100)} %: una tarjeta con saldo de $2.000.000 reportada con cuota de $2.000.000 cuenta ${pesos(2_000_000 * v.FACTOR_CUOTA_MINIMA_TARJETA)} al mes.`,
    rige: 'a4',
    ...DECISION,
  },
  DIAS_VIGENCIA_INGRESO_VERIFICADO: {
    nombre: 'Días que vale un ingreso verificado',
    corto: 'Vencido, el estudio se trata como si el ingreso no estuviera verificado.',
    unidad: 'dias',
    queHace: 'Días que vale el ingreso que un analista verifica con documentos, contados desde la fecha del documento. Vencido, el estudio se trata como sin ingreso verificado.',
    rige: 'a4',
    ...DECISION,
  },
  DIAS_VIGENCIA_CERTIFICACION_LABORAL: {
    nombre: 'Antigüedad máxima de la certificación laboral',
    corto: 'Una más vieja no sirve para verificar el ingreso.',
    unidad: 'dias',
    queHace: 'Una certificación laboral más vieja que estos días no se acepta para verificar el ingreso de un empleado.',
    rige: 'a4',
    ...DECISION,
  },
  CONSULTAS_APELACION_ASUMIDAS: {
    nombre: 'Consultas que Cofianza paga en una apelación',
    corto: 'Al apelar con el reporte vencido: con 1, Cofianza paga otra consulta; con 0, no.',
    unidad: 'consultas',
    queHace: 'Si Cofianza repite a su costo la consulta a la central (1) o no (0) cuando, al responder la primera apelación de un estudio, el reporte ya venció (30 días). Una apelación posterior nunca la tiene. En 0, esa apelación se cierra.',
    rige: 'siempre',
    opciones: [0, 1],
    conA5d: {
      queHace: 'Si Cofianza repite a su costo la consulta a la central (1) o no (0) cuando, al responder la primera apelación de un estudio, el reporte ya venció (a los «Días que se reutiliza el reporte de la central»). Una apelación posterior nunca la tiene. En 0, esa apelación se cierra.',
    },
  },

  // ── Precios y cobros ──────────────────────────────────────────────────────
  PRECIO_ESTUDIO_INDIVIDUAL: {
    nombre: 'Precio del estudio (sin IVA)',
    corto: 'Lo que se cobra por un estudio que no sale de un paquete prepagado.',
    unidad: 'cop',
    queHace: 'Lo que se cobra por un estudio que no sale de un paquete prepagado. El IVA se suma encima. Un enlace de pago ya enviado conserva su valor.',
    ejemplo: (v) => `Con IVA del ${fmt(v.TARIFA_IVA)} %, el solicitante paga ${pesos(v.PRECIO_ESTUDIO_INDIVIDUAL * (1 + v.TARIFA_IVA / 100))}.`,
    rige: 'siempre',
  },
  TARIFA_IVA: {
    nombre: 'IVA',
    corto: 'Se suma a los estudios, los paquetes, la prima, la tarifa mensual y los inventarios.',
    unidad: 'pct',
    queHace:
      'Se suma al estudio, a los paquetes, a la prima de vinculación, a la tarifa mensual de la fianza y a las compras de inventarios, y con él se facturan esos cobros.',
    rige: 'siempre',
  },
  TARIFA_VIA_AUTOMATICA: {
    nombre: 'Tarifa mensual: aprobación automática',
    corto: 'Parte del canon que se cobra cada mes si el estudio se aprobó solo.',
    saleConA5d: 'la reemplaza la «tarifa mensual única»',
    unidad: 'pct',
    queHace: 'Porcentaje del canon, más IVA, que se cobra cada mes por la fianza si el estudio se aprueba solo (también con coarrendatario) y en otro caso.',
    excepciones: [
      'Un analista lo aprueba sin condiciones y solo lo frenaron las reglas de capacidad de pago o que la persona prefirió que un analista verificara su identidad → también se cobra esta tarifa.',
    ],
    tituloExcepciones: 'También en otro caso',
    ejemplo: (v) => tarifaEjemplo(v.TARIFA_VIA_AUTOMATICA, v.TARIFA_IVA),
    rige: 'siempre',
  },
  TARIFA_VIA_NO_AUTOMATICA: {
    nombre: 'Tarifa mensual: aprobación no automática',
    corto: 'Parte del canon que se cobra cada mes en las demás aprobaciones.',
    saleConA5d: 'la reemplaza la «tarifa mensual única»',
    unidad: 'pct',
    queHace: 'Porcentaje del canon, más IVA, que se cobra cada mes por la fianza en las demás aprobaciones: de un analista por otros motivos, con una condición adicional o de la Gerencia General sobre el tope.',
    ejemplo: (v) => tarifaEjemplo(v.TARIFA_VIA_NO_AUTOMATICA, v.TARIFA_IVA),
    rige: 'siempre',
  },
  TARIFA_COBRO_DESDE: {
    nombre: 'Mes desde el que la plataforma cobra la tarifa mensual',
    corto: 'Los meses anteriores se cobran por fuera de la plataforma.',
    unidad: 'mes',
    queHace: 'Primer mes cuya tarifa mensual liquida y factura la plataforma. Los meses anteriores se cobran por fuera. «Sin activar» = la plataforma no cobra ningún mes.',
    notaRige: 'solo si Tecnología tiene encendido el cobro automático de la tarifa; si está apagado, no se liquida ningún mes aunque aquí haya uno elegido',
    rige: 'siempre',
  },
  VIGENCIA_PAQUETE_MESES: {
    nombre: 'Duración de un paquete de estudios',
    corto: 'Al vencer, los cupos sin usar se pierden.',
    unidad: 'meses',
    queHace: 'Meses que duran los cupos de un paquete prepagado, desde que se aprueba el pago. Al vencer, los cupos sin usar se pierden. Los paquetes ya comprados conservan su fecha.',
    rige: 'siempre',
  },
  ALERTA_SALDO_MINIMO_CUPOS: {
    nombre: 'Aviso de cupos por agotarse',
    corto: 'Con menos cupos que este número, los titulares de la inmobiliaria reciben un aviso.',
    unidad: 'num',
    queHace: 'Cuando los cupos disponibles de una inmobiliaria bajan de este número, sus titulares reciben un aviso en la plataforma y por correo. No bloquea nada.',
    rige: 'siempre',
  },
  PORCENTAJE_BENEFICIO_TRADICIONAL: {
    nombre: 'Beneficio de la inmobiliaria en modalidad Tradicional',
    corto: 'Parte de lo pagado por el estudio que se le reconoce al firmarse el contrato.',
    unidad: 'pct',
    queHace: 'Al firmarse un contrato Tradicional, se le reconoce a la inmobiliaria este porcentaje de lo pagado por el estudio sin IVA. Queda acumulado, sin pagarse.',
    ejemplo: (v) =>
      `Con ${fmt(v.PORCENTAJE_BENEFICIO_TRADICIONAL)} % y un estudio pagado a ${pesos(v.PRECIO_ESTUDIO_INDIVIDUAL)} sin IVA, se acumulan ${pesos((v.PRECIO_ESTUDIO_INDIVIDUAL * v.PORCENTAJE_BENEFICIO_TRADICIONAL) / 100)}.`,
    rige: 'siempre',
  },
  ALERTA_MEZCLA_TRADICIONAL_PAQUETE_25: {
    nombre: 'Aviso por muchos contratos Tradicional (paquete de 25)',
    corto: 'Con más contratos Tradicional que este porcentaje en 6 meses, se avisa a la Gerencia General.',
    unidad: 'pct',
    queHace:
      'Si una inmobiliaria con paquete de 25 vigente supera este porcentaje de contratos Tradicional en 6 meses (mínimo 5 contratos), se avisa a la Gerencia General. No bloquea nada.',
    rige: 'siempre',
  },

  // ── Autorización y plazos ─────────────────────────────────────────────────
  DIAS_EXPIRACION_ESTUDIO: {
    nombre: 'Días que funciona el enlace de autorización',
    corto: 'Vencido, el enlace se puede reenviar: el estudio sigue abierto.',
    unidad: 'dias',
    queHace: 'Cada enlace de autorización funciona estos días desde que se envía. Si vence, el estudio sigue abierto y el enlace se puede reenviar, salvo que antes se cumpla el plazo para que el estudio se cierre sin la autorización del titular: ahí el enlace vence con el estudio.',
    rige: 'siempre',
  },
  DIAS_CADUCIDAD_ESTUDIO: {
    enCurso: true,
    nombre: 'Días para que el estudio se cierre sin autorización',
    corto: 'Si el solicitante no autoriza en este plazo, el estudio se cierra para siempre.',
    unidad: 'dias',
    queHace: 'Si el solicitante no autoriza en estos días desde que se creó el estudio, el estudio se cierra para siempre (hay que crear otro). Si nadie llegó a consultarse en la central, lo pagado no se pierde: vuelve el cupo, se devuelve o queda como saldo a favor.',
    notaRige: 'solo si Tecnología tiene encendido el cierre automático (hoy lo está)',
    nota: 'Acortarlo aplica también a los estudios ya creados: los que ya pasen el plazo nuevo sin la autorización del solicitante se cierran en la siguiente revisión automática (cada hora). Alargarlo no reabre los cerrados.',
    rige: 'a4',
  },
  DIAS_VIGENCIA_RESULTADO: {
    nombre: 'Vigencia del resultado',
    corto: 'Vencido, no se puede crear el contrato: hace falta un estudio nuevo.',
    unidad: 'dias',
    queHace:
      'Días que vale el resultado de un estudio desde la evaluación. Vencido, no se puede crear el contrato ni se renueva: hace falta un estudio nuevo, con su propio cobro. Dentro de la vigencia, evaluar de nuevo por un canon mayor no tiene costo.',
    nota: 'Cada resultado conserva los días con que se emitió: cambiar este valor solo afecta a los que se emitan después.',
    ejemplo: (v) =>
      `Con ${v.DIAS_VIGENCIA_RESULTADO}: un resultado de hoy permite generar el contrato y enviarlo a firma hasta unos 3 días antes de cumplir los ${v.DIAS_VIGENCIA_RESULTADO} días; después ya no alcanza el tiempo para firmar.`,
    rige: 'a5d',
  },
  VIGENCIA_CRC_DIAS: {
    enCurso: true,
    nombre: 'Vigencia de los resultados anteriores',
    corto: 'Lo que valen los resultados emitidos antes de que existiera «Vigencia del resultado».',
    unidad: 'dias',
    queHace:
      'Los resultados emitidos antes de que existiera «Vigencia del resultado» valen estos días desde la evaluación; los posteriores conservan la suya. Sin la Adenda 5, todos los resultados valen estos días. Vencidos, no se firma contrato con ellos y hace falta un estudio nuevo.',
    // Revisión de lógica de la Adenda 6 §7: los resultados que miden con este valor no lo congelaron (se lee al vuelo).
    nota: 'Cambiarlo afecta de inmediato a todos los resultados ya emitidos que lo usan (los anteriores a «Vigencia del resultado» y, sin la Adenda 5, todos): en ellos no quedó congelado. Acortarlo puede dejar vencidos estudios que hoy están vigentes.',
    rige: 'siempre',
    conA5d: {
      queHace:
        'Los resultados emitidos antes de que existiera «Vigencia del resultado» valen estos días desde la evaluación; los posteriores conservan la suya. Vencidos, no se firma contrato con ellos y hace falta un estudio nuevo.',
      nota: 'Cambiarlo afecta de inmediato a todos los resultados anteriores: en ellos no quedó congelado. Acortarlo puede dejar vencidos estudios que hoy están vigentes.',
    },
  },
  MAX_INTENTOS_DOCUMENTO: {
    nombre: 'Intentos para escribir el documento',
    corto: 'Agotados, el enlace se bloquea y se avisa al asesor.',
    unidad: 'num',
    queHace: 'Veces que se puede escribir mal el número de documento en un mismo enlace. Agotadas, el enlace se bloquea y se avisa al asesor para corregir y reenviar.',
    rige: 'siempre',
  },
  MAX_CORRECCIONES_DOCUMENTO: {
    nombre: 'Correcciones del documento por estudio',
    corto: 'Una corrección más cierra el estudio y obliga a crear otro.',
    unidad: 'num',
    queHace: 'Veces que se puede corregir el documento del solicitante en un estudio. Una corrección más cierra el estudio, avisa a la Gerencia General y obliga a crear uno nuevo.',
    rige: 'siempre',
  },
  MAX_REENVIOS_ENLACE: {
    nombre: 'Reenvíos del enlace de autorización',
    corto: 'Agotados, solo Cofianza puede reenviarlo.',
    unidad: 'num',
    queHace: 'Veces que la inmobiliaria o el propietario pueden reenviar el enlace en un mismo estudio. Después, solo Cofianza puede reenviarlo.',
    rige: 'siempre',
  },
  ALERTA_BLOQUEO_WHATSAPP: {
    nombre: 'Aviso por WhatsApp de enlace bloqueado',
    corto: 'Además del aviso en la plataforma, se le escribe al asesor por WhatsApp.',
    unidad: 'onoff',
    queHace: 'Encendido: cuando un enlace se bloquea por intentos fallidos con el documento, además del aviso en la plataforma se escribe por WhatsApp al asesor.',
    nota: 'Enciéndalo solo cuando Meta haya aprobado la plantilla de WhatsApp de este aviso: antes, el mensaje no llega.',
    rige: 'siempre',
  },

  // ── Canon y contratos ─────────────────────────────────────────────────────
  CANON_MAX_TRANSITORIO: {
    nombre: 'Canon máximo que se afianza (vivienda)',
    corto: 'Por encima, solo la Gerencia General puede aprobar el estudio.',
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
    corto: 'Por encima, un contrato comercial se rechaza en la migración de cartera.',
    unidad: 'cop',
    queHace: 'Un contrato comercial con canon sin IVA por encima de este valor se rechaza en la migración de cartera.',
    rige: 'parcial',
    notaRige: 'hoy solo actúa en la migración de cartera; los estudios comerciales todavía no están habilitados',
    ...DECISION,
  },
  TOLERANCIA_CANON: {
    nombre: 'Cuánto puede subir el canon sin nueva evaluación',
    corto: 'Cuánto puede subir el canon sobre el evaluado sin pedir otra evaluación.',
    saleConA5d: 'en lugar del margen, un canon igual o menor al aprobado no se reevalúa y uno mayor se reevalúa sin cobro mientras el resultado del estudio esté vigente',
    unidad: 'pct',
    queHace: 'Cuánto puede subir el canon sobre el evaluado, en el contrato o al cambiar o vincular el inmueble, sin pedir una nueva evaluación. También limita el canon máximo del certificado del estudio.',
    ejemplo: (v) => `Evaluado con $2.000.000 y ${fmt(v.TOLERANCIA_CANON)} %: el contrato puede ir hasta ${pesos(2_000_000 * (1 + v.TOLERANCIA_CANON / 100))}.`,
    rige: 'siempre',
    ...DECISION,
  },
  TOPE_CANON_INGRESO_RECALCULO: {
    nombre: 'Peso máximo del canon sobre el ingreso al subirlo',
    corto: 'Si el canon sube, qué parte del ingreso puede pesar sin pedir otra evaluación.',
    saleConA5d: 'el canon máximo lo fija la «parte del ingreso que puede ser canon»',
    unidad: 'pct',
    queHace: 'Si el canon sube sobre el evaluado, no puede pesar más de este porcentaje del ingreso tomado en el estudio; si lo pasa, se exige nueva evaluación. Sin ingreso conocido no frena.',
    ejemplo: (v) => `Con un ingreso de $5.000.000 en el estudio y ${fmt(v.TOPE_CANON_INGRESO_RECALCULO)} %: el canon no puede pasar de ${pesos(50_000 * v.TOPE_CANON_INGRESO_RECALCULO)}.`,
    rige: 'siempre',
    ...DECISION,
  },
  VIGENCIA_MESES_DEFECTO: {
    nombre: 'Duración sugerida del contrato',
    corto: 'La que trae el contrato cuando el estudio no dice otra. Se puede cambiar.',
    unidad: 'meses',
    queHace: 'Duración con la que se precarga el contrato cuando el estudio no trae una. Quien elabora el contrato puede cambiarla.',
    rige: 'siempre',
  },
  MAX_CLAUSULAS_ADICIONALES: {
    nombre: 'Cláusulas adicionales sin revisión',
    corto: 'Con más cláusulas, la Gerencia General debe autorizar el contrato.',
    unidad: 'num',
    queHace: 'Un contrato con más cláusulas adicionales que este número no se genera ni se envía a firma hasta que la Gerencia General autorice ese conjunto exacto.',
    rige: 'siempre',
  },
  DIAS_EXPIRACION_FIRMA: {
    nombre: 'Días para firmar el contrato',
    corto: 'Desde el envío, con una sola prórroga igual.',
    unidad: 'dias',
    queHace:
      'Días calendario para firmar desde el envío, con una sola prórroga igual y sin pasar la vigencia del certificado. Si vence sin todas las firmas, la fianza no opera y hay que reenviarlo.',
    rige: 'siempre',
  },
  DIAS_RESERVA_INMUEBLE: {
    enCurso: true,
    nombre: 'Días que el inmueble queda apartado',
    corto: 'Si en este plazo no se envía a firma, el borrador se cancela y el inmueble se libera.',
    unidad: 'dias_habiles',
    queHace: 'Días hábiles que el inmueble queda apartado al iniciar el contrato. Si en ese plazo no se envía a firma, el borrador se cancela solo y el inmueble se libera.',
    rige: 'siempre',
  },
  IPC_ANUAL: {
    nombre: 'IPC para reajustar el canon',
    corto: 'Con él se sugiere el canon nuevo cerca del aniversario de cada contrato.',
    unidad: 'pct',
    queHace: 'Cerca del aniversario de cada contrato se le sugiere a la inmobiliaria el canon reajustado con este porcentaje; ella lo confirma o lo corrige.',
    ejemplo: (v) => `Con ${fmt(v.IPC_ANUAL)} %: a un canon de $2.000.000 se le sugiere ${pesos(2_000_000 * (1 + v.IPC_ANUAL / 100))}.`,
    rige: 'siempre',
  },

  // ── Migración de cartera ──────────────────────────────────────────────────
  MESES_SIN_MORA_REQUERIDOS: {
    nombre: 'Meses sin mora que se declaran',
    corto: 'Los que la inmobiliaria declara, por cada contrato, al migrar su cartera.',
    unidad: 'meses',
    queHace: 'La inmobiliaria declara que cada contrato que migra lleva estos meses sin mora. Queda en el acta y fija los meses de soportes que se piden en una auditoría.',
    rige: 'siempre',
  },
  TARIFA_MIGRACION_REPORTABLE: {
    nombre: 'Tarifa mensual de un contrato migrado',
    corto: 'Parte del canon que se paga cada mes si el contrato autoriza el reporte a centrales.',
    unidad: 'pct',
    queHace: 'Porcentaje del canon, más IVA, que la inmobiliaria paga cada mes por un contrato migrado que autoriza el reporte a centrales. Queda en el acta; los lotes ya procesados no cambian.',
    ejemplo: (v) => `Con ${fmt(v.TARIFA_MIGRACION_REPORTABLE)} % y un canon de $2.000.000, la inmobiliaria paga ${pesos(20_000 * v.TARIFA_MIGRACION_REPORTABLE)} al mes más IVA.`,
    rige: 'siempre',
  },
  TARIFA_MIGRACION_NO_REPORTABLE: {
    nombre: 'Tarifa de un contrato migrado que no autoriza el reporte',
    corto: 'Parte del canon que se paga cada mes si no autoriza el reporte a centrales.',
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
    corto: 'Se sumaba a la tarifa del contrato que no autoriza el reporte.',
    unidad: 'pct',
    queHace: 'Puntos que se suman a la tarifa de un contrato migrado que no autoriza el reporte a centrales. Si después lo autoriza, el recargo se quita desde el mes siguiente.',
    ejemplo: (v) =>
      `${fmt(v.TARIFA_MIGRACION_REPORTABLE)} % + ${fmt(v.RECARGO_NO_REPORTABLE)} = ${fmt(v.TARIFA_MIGRACION_REPORTABLE + v.RECARGO_NO_REPORTABLE)} % del canon al mes.`,
    rige: 'siempre',
  },
  MAX_FILAS_POR_CARGA: {
    nombre: 'Máximo de contratos por archivo',
    corto: 'Un archivo con más contratos se rechaza completo.',
    unidad: 'num',
    queHace: 'Un archivo con más contratos que este número se rechaza completo; la cartera se carga en varios archivos.',
    rige: 'siempre',
  },
  UMBRAL_ALERTA_EXPOSICION_LOTE: {
    nombre: 'Monto de un lote que avisa a la Gerencia',
    corto: 'Un lote de este monto o más avisa a la Gerencia General. No frena la carga.',
    unidad: 'cop',
    queHace: 'Si los contratos de un lote suman este monto o más (18 cánones por contrato), se avisa a la Gerencia General. La carga no se frena.',
    rige: 'siempre',
  },
  DIAS_RESPUESTA_AUDITORIA: {
    nombre: 'Días para entregar soportes en una auditoría',
    corto: 'Si la inmobiliaria no cumple, Cofianza puede excluir el contrato.',
    unidad: 'dias_habiles',
    queHace: 'Días hábiles para que la inmobiliaria entregue los soportes de pago de un contrato migrado en auditoría. Si no cumple, se avisa al equipo de Cofianza, que puede excluirlo. Cada lote conserva el plazo de su acta.',
    rige: 'siempre',
  },
  DIAS_VIGENCIA_LOTE_SIN_FIRMA: {
    nombre: 'Días para firmar el acta de migración',
    corto: 'Sin firma a tiempo, el lote expira sin activar nada.',
    unidad: 'dias',
    queHace: 'Días para firmar el acta de un lote o de una corrección. Sin firma a tiempo, el lote expira sin activar nada, o la corrección no se aplica.',
    rige: 'siempre',
  },
  DIAS_ENTREGA_DOCUMENTO_PENDIENTE: {
    nombre: 'Días para entregar el documento de identidad que falta',
    corto: 'Si no se entrega a tiempo, el contrato no se migra.',
    unidad: 'dias_habiles',
    queHace: 'Si el archivo no trae el documento de un arrendatario, el contrato entra al acta como pendiente de identificación y sin cobertura. La inmobiliaria tiene estos días hábiles, desde la firma del acta, para entregarlo; la fianza se activa el día en que Cofianza lo registra. Si no lo entrega a tiempo, el contrato no se migra. Cada lote conserva el plazo de su acta.',
    rige: 'siempre',
  },
  DIAS_ENTREGA_EXPEDIENTE_TRAS_MORA: {
    nombre: 'Días para entregar los datos de un contrato migrado con mora',
    corto: 'Contacto del arrendatario, coarrendatarios, contrato firmado e historial de pagos.',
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

/**
 * Lo que dice la pantalla de un valor. Con `v` (los valores vigentes), los
 * textos son los de las reglas encendidas; sin ellos, los de siempre.
 */
export function metaDe(clave: string, v?: Valores): MetaParametro {
  const m = META[clave] ?? { nombre: clave, corto: '', unidad: 'num', queHace: '', rige: 'siempre' }
  if (!v || !a5dEncendida(v) || (!m.conA5d && !m.conA7)) return m
  return { ...m, ...m.conA5d, ...(a7Encendida(v) ? m.conA7 : undefined) }
}
export const nombreDe = (clave: string, v?: Valores) => metaDe(clave, v).nombre

/**
 * Lo que hará un valor al encender la adenda que todavía no rige (y que el API
 * ya trae), si cambia: null si no hay nada que avisar.
 */
export function alEncender(clave: string, v: Valores): { adenda: 'Adenda 5' | 'Adenda 7'; texto: string } | null {
  const m = META[clave]
  const de = (t?: Partial<Textos>) => t?.queHace ?? t?.corto
  if (a5dDisponible(v) && !a5dEncendida(v)) {
    const texto = m?.saleConA5d ? `deja de aplicar: ${m.saleConA5d}.` : de(m?.conA5d)
    return texto ? { adenda: 'Adenda 5', texto } : null
  }
  if (a7Disponible(v) && a5dEncendida(v) && !a7Encendida(v)) {
    const texto = de(m?.conA7)
    return texto ? { adenda: 'Adenda 7', texto } : null
  }
  return null
}

/** Las excepciones con los valores vigentes (las que los citan se calculan). */
export const excepcionesDe = (m: Pick<MetaParametro, 'excepciones'>, v: Valores): string[] =>
  typeof m.excepciones === 'function' ? m.excepciones(v) : (m.excepciones ?? [])

/** Todo lo que se puede buscar de un valor: también su nombre sin la Adenda 5 («coarrendatario»). */
export function textoBuscable(p: Pick<IParametroCalibracion, 'clave' | 'descripcion'>, v: Valores): string {
  const m = metaDe(p.clave, v)
  return sinTildes([m.nombre, nombreDe(p.clave), m.corto, m.queHace, ...excepcionesDe(m, v), m.saleConA5d ?? '', p.descripcion, p.clave].join(' '))
}
const sinTildes = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/** ¿El valor tiene todas las palabras buscadas? Sin tildes ni mayúsculas, en cualquier orden. */
export function coincide(p: Pick<IParametroCalibracion, 'clave' | 'descripcion'>, busqueda: string, v: Valores): boolean {
  const texto = textoBuscable(p, v)
  return sinTildes(busqueda)
    .split(/\s+/)
    .every((palabra) => texto.includes(palabra))
}

// El orden es el de SECCIONES, no el del API; lo desconocido, al final.
const posicion = (clave: string) => LUGAR.get(clave)?.i ?? LUGAR.size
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

/**
 * El API guarda algunas partes como fracción (0,20) y en pantalla se leen y se
 * escriben en porcentaje (20): de ida y de vuelta sin decimales de la coma flotante.
 */
const enPorcentaje = (u: Unidad) => u === 'fraccion' || u === 'fraccion_saldo'
export const aCampo = (n: number, u: Unidad) => (enPorcentaje(u) ? Math.round(n * 1e6) / 1e4 : n)
/** La base guarda cuatro decimales (en una fracción, dos del porcentaje). Así la pantalla confirma lo mismo que queda guardado. */
export const deCampo = (n: number, u: Unidad) => Math.round(n * (enPorcentaje(u) ? 100 : 1e4)) / 1e4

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
      return `${fmt(aCampo(n, u))} % del canon`
    case 'fraccion_saldo':
      return `${fmt(aCampo(n, u))} % del saldo`
    case 'factor':
      return `×${v}`
    case 'onoff':
      // «Adenda 5: encendida»; los demás interruptores, en masculino.
      return REGLAS.includes(p.clave) ? (n === 1 ? 'Encendida' : 'Apagada') : n === 1 ? 'Encendido' : 'Apagado'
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
// «Solo rige con la Adenda 5 (o 7) encendida.» no se repite: la lista ya lo dice con su etiqueta. Tampoco «Hoy el motor
// usa un N % fijo: este valor solo rige con…», que con la adenda encendida ya no es cierto.
export const humanizar = (texto: string, v?: Valores) =>
  sinReferenciasInternas(texto)
    // «Aplica de inmediato» detrás de esa frase se refiere a con la adenda encendida: sola, decía lo contrario del aviso.
    .replace(/Solo rige con la Adenda 7 encendida\. Aplica de inmediato/g, v && a7Encendida(v) ? 'Aplica de inmediato' : 'Con la Adenda 7 encendida, aplica de inmediato')
    .replace(/Hoy el motor usa un [\d,]+ % fijo: este valor solo rige con la Adenda [57] encendida\.\s*/g, '')
    .replace(/\s*Solo rige con la Adenda [57] encendida\./g, '')
    // Las mismas palabras de la pantalla: «Adenda 3» y «fila» de la tabla.
    .replace(/las reglas(?: nuevas)? de coarrendatarios e ingreso( encendidas)?/g, (_m, e?: string) => `la Adenda 3${e ? ' encendida' : ''}`)
    .replace(/las de capacidad de pago/g, 'la Adenda 4')
    .replace(/\s*Solo rige con la Adenda 3 encendida\./g, (m) => (v?.ADENDA3_V2 === 1 ? '' : m))
    .replace(/los anclajes altos; hacia abajo, primero los bajos/g, 'las filas altas; hacia abajo, primero las bajas')
    .replace(/de un anclaje al siguiente/g, 'de una fila a la siguiente')
    .replace(/\bLos anclajes\b/g, 'Las filas')
    .trim()
    .replace(/\b[A-Z][A-Z0-9]+(?:_[A-Z0-9]+)+\b/g, (c) => (META[c] ? `«${nombreDe(c, v).toLowerCase()}»` : c))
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
        return `La tabla debe ir subiendo: el puntaje de la central de la fila ${i + 1} (${fmt(t[i].score, true)}) debe quedar por encima del de la fila ${i} (${fmt(t[i - 1].score, true)}). Para correr la tabla hacia arriba, mueva primero las filas altas; hacia abajo, primero las bajas.`
      if (t[i].puntos <= t[i - 1].puntos)
        return `La tabla debe ir subiendo: los puntos de la fila ${i + 1} (${fmt(t[i].puntos)}) deben quedar por encima de los de la fila ${i} (${fmt(t[i - 1].puntos)}).`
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
      const d = (k: string) => conUnidad(c[k], { clave: k, entero: true })
      return `«${META[bajo].nombre}» (${d(bajo)}) debe quedar por debajo de «${META[alto].nombre.toLowerCase()}» (${d(alto)}).`
    }
  }
  // Revisión 11-nov: parejas de hoy que el API también exige (validarCoherencia).
  const hay = (...ks: string[]) => ks.every((k) => typeof c[k] === 'number')
  // Con el nombre que tiene hoy en la pantalla (el del coarrendatario cambia con la Adenda 5).
  const nom = (k: string) => `«${nombreDe(k, v).toLowerCase()}» (${conUnidad(c[k], { clave: k, entero: META[k].unidad !== 'pct' })})`
  const toca = (...ks: string[]) => ks.includes(clave)
  // Con la Adenda 5, un segundo firmante válido no puede tener menos puntaje que el que rechaza.
  if (
    toca('PUNTAJE_MINIMO_COARRENDATARIO', 'PISO_SEGUNDO_FIRMANTE') &&
    a5dEncendida(c) &&
    hay('PUNTAJE_MINIMO_COARRENDATARIO', 'PISO_SEGUNDO_FIRMANTE') &&
    c.PUNTAJE_MINIMO_COARRENDATARIO < c.PISO_SEGUNDO_FIRMANTE
  )
    return `${capital(nom('PUNTAJE_MINIMO_COARRENDATARIO'))} no puede quedar por debajo de ${nom('PISO_SEGUNDO_FIRMANTE')}.`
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
    return 'La Adenda 5 se enciende sobre la Adenda 3 y la Adenda 4: encienda primero esas.'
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
