/**
 * Reglas y textos de la captura de un inventario (módulo de inventario v1.1, numerales 5 y 7).
 *
 * `pendientesDeCierre` y las reglas de la salida (diferencia de la lectura, llaves que faltan, diferencias) repiten las
 * de la API (`src/modules/inventarios/inventarios.reglas.ts`) para mostrar sin conexión lo que falta para cerrar. Si
 * cambia una regla, cambian las dos; con conexión manda la de la API.
 */

import type {
  Comparacion,
  EstadoElemento,
  EstadoFirmante,
  EstadoInventario,
  IDiferenciaSalida,
  IPendiente,
  Limpieza,
  TipoContador,
  TipoInventario,
  TipoLlave,
  TipoQueSeInicia,
} from '@/types/inventario'
import type { CambioGuardado } from './almacen'

export const NOMBRE_TIPO_INVENTARIO: Record<TipoInventario, string> = {
  captacion: 'Captación',
  entrada: 'Entrada',
  ingreso_total: 'Ingreso Cofianza Total',
  inspeccion: 'Inspección',
  salida: 'Salida',
}

/** 4: cuándo se toma cada uno y quién lo firma (se muestra al elegir el tipo). */
export const TIPOS_QUE_SE_INICIAN: Array<{ id: TipoQueSeInicia; nombre: string; ayuda: string }> = [
  { id: 'captacion', nombre: 'Captación', ayuda: 'Al recibir el inmueble del propietario. Lo firma el propietario.' },
  { id: 'entrada', nombre: 'Entrada', ayuda: 'Al entregar el inmueble al arrendatario. Lo firma el arrendatario.' },
  { id: 'inspeccion', nombre: 'Inspección', ayuda: 'Durante el arrendamiento. Se compara con la entrada; no se firma.' },
  {
    id: 'salida',
    nombre: 'Salida',
    ayuda: 'Cuando el arrendatario restituye el inmueble. Se compara con la entrada. Lo firma quien recibe el inmueble y, si está presente, el arrendatario.',
  },
]

/**
 * Lo que conviene saber antes de «Empezar» (6.2): qué se pide para cerrar y firmar, y que los espacios y elementos se
 * copian del inventario base en ese momento. La salida se copia de la entrada, pero también se firma (7.6); la inspección no.
 */
export function avisosAntesDeEmpezar(tipo: TipoQueSeInicia): string[] {
  if (tipo === 'salida')
    return [
      'Usted firma la salida como quien recibe el inmueble: revise que su nombre, su celular y su documento estén en «Mi cuenta».',
      'Si el arrendatario está presente, también firma: tenga a mano su documento, su correo y su celular.',
    ]
  if (tipo !== 'captacion' && tipo !== 'entrada') return []
  return [
    'Revise primero el inventario base: después de empezar, los espacios y elementos de este inventario ya no cambian.',
    tipo === 'captacion'
      ? 'Para cerrarlo necesitará el número y la fecha del contrato de mandato, y el documento, el correo y el celular del propietario.'
      : 'Para cerrarlo necesitará el correo y el celular del arrendatario que firma. Si su contrato no está en la plataforma, también el número y la fecha del contrato y el documento del arrendatario.',
    'Usted también firma: revise que su nombre, su celular y su documento estén en «Mi cuenta».',
  ]
}

/** 4 y 7.1: SALIDA e INSPECCION se construyen sobre la última entrada en firme y cada elemento se compara con ella. */
export const esComparativo = (tipo: TipoInventario): boolean => tipo === 'inspeccion' || tipo === 'salida'
/** 7.1: contra cuáles se comparan. */
export const esDeEntrada = (tipo: TipoInventario): boolean => tipo === 'entrada' || tipo === 'ingreso_total'

/**
 * 7.1, como la API (`ultimaEntrada`): la entrada contra la que se compara una salida o inspección es la de entrada
 * cerrada más reciente que no fue reemplazada, esté o no en firme (nunca una anterior, que es la de otro arrendatario).
 */
export function ultimaEntradaCerrada<T extends { tipo: TipoInventario; estado: EstadoInventario; created_at: string }>(
  inventarios: T[],
): T | null {
  return (
    inventarios
      .filter((i) => esDeEntrada(i.tipo) && i.estado !== 'borrador' && i.estado !== 'reemplazado')
      .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))[0] ?? null
  )
}

/** 7.2: cómo está cada elemento frente a la entrada. */
export const COMPARACIONES: Array<{ id: Comparacion; nombre: string }> = [
  { id: 'igual', nombre: 'Igual' },
  { id: 'desgaste_normal', nombre: 'Desgaste normal' },
  { id: 'dano', nombre: 'Daño' },
  { id: 'faltante', nombre: 'Faltante' },
  { id: 'suciedad', nombre: 'Suciedad' },
]
export const NOMBRE_COMPARACION: Record<Comparacion, string> = Object.fromEntries(COMPARACIONES.map((c) => [c.id, c.nombre])) as Record<
  Comparacion,
  string
>
/** 7.2: las que son diferencia (piden foto nueva y descripción). */
export const esDiferencia = (c: Comparacion | null | undefined): c is 'dano' | 'faltante' | 'suciedad' =>
  c === 'dano' || c === 'faltante' || c === 'suciedad'
/** «el daño», «el faltante», «la suciedad». */
export const NOMBRE_DIFERENCIA: Record<'dano' | 'faltante' | 'suciedad', string> = { dano: 'el daño', faltante: 'el faltante', suciedad: 'la suciedad' }
/** «daño», «faltante», «suciedad» (la marca, sin artículo). */
const MARCA_DIFERENCIA: Record<'dano' | 'faltante' | 'suciedad', string> = { dano: 'daño', faltante: 'faltante', suciedad: 'suciedad' }
const BOTON_DIFERENCIA: Record<'dano' | 'faltante' | 'suciedad', string> = { dano: 'Daño', faltante: 'Faltante', suciedad: 'Suciedad' }

/**
 * 7.7, corrección de una SALIDA: la marca de un elemento que la versión que corrige ya tenía como diferencia solo se
 * deja igual o se quita; cambiarla por otra diferencia es agregar una nueva. Devuelve el texto (sin el «dónde»), igual
 * que la API, o null si la marca está bien.
 */
export function diferenciaCambiada(comparacion: Comparacion | null | undefined, previa: Comparacion | null | undefined): string | null {
  if (!esDiferencia(comparacion) || !esDiferencia(previa) || previa === comparacion) return null
  return `la salida que corrige lo tenía como ${MARCA_DIFERENCIA[previa]}: márquelo otra vez «${BOTON_DIFERENCIA[previa]}», o «Igual» o «Desgaste normal»`
}

export const NOMBRE_ESTADO_INVENTARIO: Record<EstadoInventario, string> = {
  borrador: 'En captura',
  en_firma: 'En firma',
  // Firmado y dentro del plazo de observaciones (6.3); «En observaciones» se leía como «tiene observaciones».
  en_observaciones: 'Firmado · plazo de observaciones',
  en_firme: 'En firme',
  sin_firma: 'Sin firma',
  cerrado: 'Cerrado',
  reemplazado: 'Reemplazado',
}

export const ESTADOS_ELEMENTO: Array<{ id: EstadoElemento; nombre: string }> = [
  { id: 'bueno', nombre: 'Bueno' },
  { id: 'regular', nombre: 'Regular' },
  { id: 'malo', nombre: 'Malo' },
  { id: 'no_funciona', nombre: 'No funciona' },
]

export const LIMPIEZAS: Array<{ id: Limpieza; nombre: string }> = [
  { id: 'limpio', nombre: 'Limpio' },
  { id: 'requiere_limpieza', nombre: 'Requiere limpieza' },
]

export const NOMBRE_CONTADOR: Record<TipoContador, string> = { agua: 'Agua', energia: 'Energía', gas: 'Gas' }
export const TIPOS_CONTADOR: TipoContador[] = ['agua', 'energia', 'gas']

export const NOMBRE_LLAVE: Record<TipoLlave, { uno: string; varios: string }> = {
  llave: { uno: 'Llave', varios: 'Llaves' },
  control: { uno: 'Control', varios: 'Controles' },
  tarjeta: { uno: 'Tarjeta', varios: 'Tarjetas' },
}
export const TIPOS_LLAVE: TipoLlave[] = ['llave', 'control', 'tarjeta']

/** Los mismos topes de la API. */
export const MAX_CONTADORES = 10
export const MAX_LLAVES = 30
export const MAX_FOTOS_POR_DESTINO = 20
export const MAX_FOTOS_POR_INVENTARIO = 400

/** Lo que se dice al llegar al tope de fotos del inventario (la cámara no toma más). */
export const TEXTO_MAXIMO_FOTOS = `Este inventario ya tiene ${MAX_FOTOS_POR_INVENTARIO} fotos, el máximo que recibe Cofianza. Para tomar otra, quite una que sobre.`

/** La lectura más alta de un contador (la misma de la API). */
export const LECTURA_MAXIMA = 99_999_999_999

/**
 * «12345», «12345,678» o «12345.6» → el número. Vacío = sin lectura. Los decimales van con coma; un solo punto se
 * acepta solo con 1 o 2 cifras (el teclado de algunos iPhone no trae coma). «12.430» (punto y 3 cifras) es el punto
 * de miles de Colombia (caso 13: «12.430» es doce mil cuatrocientos treinta): no se adivina, devuelve undefined y se
 * pide corregir, como «12.345.6» o «1.234,5».
 */
export function leerLectura(texto: string): number | null | undefined {
  const t = texto.replace(/\s/g, '')
  if (t === '') return null
  let normal: string
  if (/^\d+$/.test(t)) normal = t
  else if (/^(?:\d+,\d*|\d*,\d+)$/.test(t)) normal = t.replace(',', '.')
  else if (/^\d*\.\d{1,2}$/.test(t)) normal = t
  else return undefined
  const n = Number(normal)
  if (!Number.isFinite(n) || n < 0 || n > LECTURA_MAXIMA) return undefined
  return n
}

export const MENSAJE_LECTURA =
  'Escriba la lectura solo con números, sin puntos de miles (12430, no 12.430). Si tiene decimales, sepárelos con coma.'

/** 5.5: un elemento Regular, Malo o No funciona, o que requiere limpieza, necesita al menos una foto propia. */
export function necesitaFotoPropia(e: { estado: EstadoElemento | null; limpieza: Limpieza | null }): boolean {
  return (e.estado !== null && e.estado !== 'bueno') || e.limpieza === 'requiere_limpieza'
}

/**
 * Qué le falta a un elemento sin revisar (5.1 y 3.4), igual que la API: con estado y sin limpieza, la limpieza; con
 * limpieza y sin estado, el estado; sin ninguno, o con los dos precargados sin confirmar, revisarlo. En la SALIDA y la
 * INSPECCION (7.2) se marca frente a la entrada: sin marca, «sin revisar».
 */
export function faltaParaRevisar(
  el: { estado: EstadoElemento | null; limpieza: Limpieza | null },
  comparativo = false,
): 'sin revisar' | 'falta la limpieza' | 'falta el estado' {
  if (comparativo) return 'sin revisar'
  if (el.estado !== null && el.limpieza === null) return 'falta la limpieza'
  if (el.estado === null && el.limpieza !== null) return 'falta el estado'
  return 'sin revisar'
}

/** 7.4: una ENTRADA sin llaves deja la salida sin con qué compararlas. Es un aviso: no impide cerrarla. */
export const SIN_LLAVES_ENTRADA = 'Sin llaves registradas: en la salida no habrá con qué compararlas.'

/** 5.7: lo que se le dice al asesor de un contador que el inmueble quizá no tiene (igual que la API). */
export const SI_NO_TIENE_CONTADOR = 'Si el inmueble no tiene este contador, quítelo.'

export interface InventarioParaCierre {
  /** SALIDA o INSPECCION (7): cada elemento se marca frente a la entrada. */
  comparativo?: boolean
  /** SALIDA (7.4): las llaves de la entrada se cuentan como devueltas. */
  salida?: boolean
  espacios: Array<{
    id: string
    nombre: string
    fotos: number
    elementos: Array<{
      id: string
      nombre: string
      estado: EstadoElemento | null
      limpieza: Limpieza | null
      revisado: boolean
      fotos: number
      comparacion?: Comparacion | null
      observacion?: string | null
      /** 7.7, solo la corrección de una SALIDA: si la versión que corrige ya tenía una diferencia aquí. */
      diferencia_previa?: boolean | null
      /** 7.7, solo la corrección de una SALIDA: la marca que tenía en la versión que corrige. */
      comparacion_previa?: Comparacion | null
    }>
  }>
  contadores: Array<{
    id: string
    tipo: TipoContador
    numero_medidor: string | null
    lectura: number | null
    fotos: number
    /** 7.3: viene de la entrada (SALIDA e INSPECCION): no se quita, se registra su lectura de hoy. */
    de_la_entrada?: boolean
  }>
  llaves: Array<{
    id: string
    tipo: TipoLlave
    descripcion: string | null
    fotos: number
    /** 7.4: la devuelta (null = sin contar). En los demás tipos, la entregada. */
    cantidad?: number | null
    /** 7.4: la que se entregó en la entrada; null si no venía de la entrada. */
    entregada?: number | null
    /** 7.7, solo la corrección de una SALIDA: las que faltaban en la versión que corrige. */
    faltan_previas?: number | null
  }>
}

const enumerar = (partes: string[]) =>
  partes.length <= 1 ? partes.join('') : `${partes.slice(0, -1).join(', ')} y ${partes[partes.length - 1]}`

const nombreLlave = (l: { tipo: TipoLlave; descripcion: string | null }) =>
  l.descripcion ? `${NOMBRE_LLAVE[l.tipo].varios} (${l.descripcion})` : NOMBRE_LLAVE[l.tipo].varios

/** 7.4: la diferencia entre lo entregado y lo devuelto queda como faltante. null si falta alguna de las dos. */
export function llavesFaltantes(entregada: number | null | undefined, devuelta: number | null | undefined): number | null {
  if (entregada === null || entregada === undefined || devuelta === null || devuelta === undefined) return null
  return Math.max(0, entregada - devuelta)
}

/** 7.3 y caso 13: la diferencia de la lectura frente a la de entrada (12.430 → 12.910 = 480). */
export function diferenciaLectura(entrada: number | null | undefined, ahora: number | null | undefined): number | null {
  if (entrada === null || entrada === undefined || ahora === null || ahora === undefined) return null
  return Math.round((ahora - entrada) * 1000) / 1000
}

/**
 * Lo que falta para cerrar, en el orden en que se recorre. Vacío = se puede cerrar. Igual a la API. SALIDA e
 * INSPECCION (7.2 a 7.4): cada elemento marcado frente a la entrada; daño, faltante y suciedad con foto nueva y
 * descripción; las llaves de la entrada, contadas (con foto si se devolvió alguna). 7.7: la corrección de una SALIDA no
 * agrega diferencias que la versión que corrige no tenía.
 */
export function pendientesDeCierre(inv: InventarioParaCierre, fotosMinimasEspacio: number): IPendiente[] {
  const pendientes: IPendiente[] = []
  for (const espacio of inv.espacios) {
    for (const el of espacio.elementos) {
      const donde = `${espacio.nombre} · ${el.nombre}`
      const ids = { espacio_id: espacio.id, elemento_id: el.id }
      if (!el.revisado) {
        pendientes.push({ tipo: 'elemento_sin_revisar', texto: `${donde}: ${faltaParaRevisar(el, inv.comparativo)}`, ...ids })
      } else if (inv.comparativo) {
        if (esDiferencia(el.comparacion)) {
          const cual = NOMBRE_DIFERENCIA[el.comparacion]
          const cambiada = diferenciaCambiada(el.comparacion, el.comparacion_previa)
          if (el.diferencia_previa === false) {
            pendientes.push({
              tipo: 'diferencia_nueva',
              texto: `${donde}: la corrección no puede agregar una diferencia que la salida que corrige no tenía`,
              ...ids,
            })
          } else if (cambiada) {
            pendientes.push({ tipo: 'diferencia_nueva', texto: `${donde}: ${cambiada}`, ...ids })
          }
          if (el.fotos === 0) pendientes.push({ tipo: 'elemento_sin_foto', texto: `${donde}: necesita una foto que muestre ${cual}`, ...ids })
          if (!el.observacion?.trim()) pendientes.push({ tipo: 'elemento_sin_descripcion', texto: `${donde}: describa ${cual}`, ...ids })
        }
      } else if (necesitaFotoPropia(el) && el.fotos === 0) {
        pendientes.push({ tipo: 'elemento_sin_foto', texto: `${donde}: necesita una foto`, ...ids })
      }
    }
    const faltan = fotosMinimasEspacio - espacio.fotos
    if (faltan > 0) {
      pendientes.push({
        tipo: 'espacio_sin_fotos',
        texto: `${espacio.nombre}: ${faltan === 1 ? 'falta 1 foto general' : `faltan ${faltan} fotos generales`}`,
        espacio_id: espacio.id,
      })
    }
  }
  for (const c of inv.contadores) {
    const falta = [
      ...(c.numero_medidor ? [] : ['el número de medidor']),
      ...(c.lectura === null ? ['la lectura'] : []),
      ...(c.fotos > 0 ? [] : ['la foto']),
    ]
    if (falta.length > 0) {
      pendientes.push({
        tipo: 'contador_incompleto',
        // El de la entrada no se quita: se registra su lectura de hoy.
        texto: `Contador de ${NOMBRE_CONTADOR[c.tipo].toLowerCase()}: falta ${enumerar(falta)}${c.de_la_entrada ? '' : `. ${SI_NO_TIENE_CONTADOR}`}`,
        contador_id: c.id,
      })
    }
  }
  for (const l of inv.llaves) {
    const nombre = nombreLlave(l)
    const deLaEntrada = inv.comparativo && l.entregada !== null && l.entregada !== undefined
    if (deLaEntrada && (l.cantidad === null || l.cantidad === undefined)) {
      const falta = inv.salida ? 'falta contar las devueltas' : 'falta contar cuántas hay hoy'
      pendientes.push({ tipo: 'llave_sin_contar', texto: `${nombre}: ${falta}`, llave_id: l.id })
      continue
    }
    const faltanAhora = deLaEntrada ? llavesFaltantes(l.entregada, l.cantidad) : null
    if (faltanAhora !== null && l.faltan_previas !== null && l.faltan_previas !== undefined && faltanAhora > l.faltan_previas) {
      pendientes.push({
        tipo: 'diferencia_nueva',
        texto: `${nombre}: la corrección no puede agregar faltantes que la salida que corrige no tenía`,
        llave_id: l.id,
      })
    }
    // Lo devuelto se fotografía; si no se devolvió nada, no hay qué fotografiar.
    if (l.fotos === 0 && !(deLaEntrada && l.cantidad === 0)) {
      pendientes.push({ tipo: 'llave_sin_foto', texto: `${nombre}: falta la foto`, llave_id: l.id })
    }
  }
  return pendientes
}

/**
 * 7.4, 7.8 y caso 11: las diferencias de una SALIDA, igual que la API — los elementos marcados daño, faltante o
 * suciedad y las llaves, controles o tarjetas que faltan.
 */
export function diferenciasDeSalida(inv: {
  espacios: Array<{ nombre: string; elementos: Array<{ id: string; nombre: string; comparacion?: Comparacion | null; observacion?: string | null }> }>
  llaves: Array<{ id: string; tipo: TipoLlave; descripcion: string | null; cantidad?: number | null; entregada?: number | null }>
}): IDiferenciaSalida[] {
  const elementos = inv.espacios.flatMap((es) =>
    es.elementos.flatMap((el): IDiferenciaSalida[] =>
      esDiferencia(el.comparacion)
        ? [{ tipo: 'elemento', id: el.id, donde: `${es.nombre} · ${el.nombre}`, comparacion: el.comparacion, descripcion: el.observacion?.trim() || null }]
        : [],
    ),
  )
  const llaves = inv.llaves.flatMap((l): IDiferenciaSalida[] => {
    const faltan = llavesFaltantes(l.entregada, l.cantidad)
    if (!faltan) return []
    return [
      {
        tipo: 'llave',
        id: l.id,
        donde: nombreLlave(l),
        comparacion: 'faltante',
        descripcion: `Se entregaron ${l.entregada} y se devolvieron ${l.cantidad}.`,
        cantidad: faltan,
      },
    ]
  })
  return [...elementos, ...llaves]
}

/** «12.910» / «0,5»: una lectura o su diferencia, con el signo si se pide (+480). */
export function numeroCo(n: number, conSigno = false): string {
  const texto = n.toLocaleString('es-CO', { maximumFractionDigits: 3 })
  return conSigno && n > 0 ? `+${texto}` : texto
}

/** «1 foto» / «3 fotos». */
export const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`

/**
 * La franja de arriba sin señal, en una línea: «Sin conexión · 2 cambios y 1 foto guardados en este celular». Sin nada
 * por enviar, solo «Sin conexión».
 */
export function textoSinConexion(p: { cambios: number; fotos: number }, inicio = 'Sin conexión'): string {
  const partes = [
    ...(p.cambios > 0 ? [plural(p.cambios, 'cambio', 'cambios')] : []),
    ...(p.fotos > 0 ? [plural(p.fotos, 'foto', 'fotos')] : []),
  ]
  if (partes.length === 0) return inicio
  // Con cambios, o con varias cosas, va en masculino plural; solo fotos, en femenino.
  const total = p.cambios + p.fotos
  const guardados = p.cambios > 0 ? (total === 1 ? 'guardado' : 'guardados') : total === 1 ? 'guardada' : 'guardadas'
  return `${inicio} · ${partes.join(' y ')} ${guardados} en este celular`
}

/**
 * Cuántos elementos, contadores y llaves no se aplicaron porque otro celular los cambió después (gana el último) o
 * quitó el contador o la llave.
 */
export function contarDescartados(r: {
  elementos?: { descartados?: string[] }
  contadores?: { descartados?: string[]; no_encontrados?: string[] }
  llaves?: { descartados?: string[]; no_encontrados?: string[] }
}): number {
  const n = (x?: string[]) => x?.length ?? 0
  return (
    n(r.elementos?.descartados) +
    n(r.contadores?.descartados) +
    n(r.contadores?.no_encontrados) +
    n(r.llaves?.descartados) +
    n(r.llaves?.no_encontrados)
  )
}

/** El aviso de los cambios de este celular que no quedaron porque otro los cambió o los quitó después. */
export const textoDescartados = (n: number) =>
  `Otro celular cambió o quitó ${plural(n, 'dato', 'datos')} después que este: quedó lo último que se guardó.`

/** La ruta de la captura de un inventario (fuera del panel, para abrir sin conexión). */
export const rutaCaptura = (id: string) => `/captura-inventario/${id}`

// ── Firma (6.2 a 6.5) ──

/**
 * 6.2: CAPTACION y ENTRADA (e INGRESO_TOTAL) se firman como anexo del contrato, con plazo para observaciones. La SALIDA
 * lleva otra firma (`firmaDeRecepcion`) y la INSPECCION ninguna (7.9). Igual que la API.
 */
export const requiereFirma = (tipo: TipoInventario): boolean => tipo === 'captacion' || tipo === 'entrada' || tipo === 'ingreso_total'

/**
 * 7.6: la SALIDA la firma quien recibe (el asesor que la cierra) y, si está presente, el arrendatario; si no, recibe el
 * enlace para su conocimiento. No cambia su estado (7.9: queda CERRADO) ni abre plazo de observaciones. Igual que la API.
 */
export const firmaDeRecepcion = (tipo: TipoInventario): boolean => tipo === 'salida'

export const NOMBRE_ESTADO_FIRMANTE: Record<EstadoFirmante, string> = {
  pendiente: 'Pendiente',
  notificado: 'Pendiente',
  firmado: 'Firmó',
  rechazado: 'Rechazó la firma',
  bloqueado: 'Bloqueado en la plataforma de firma',
}

/** Qué es cada elemento, contador o llave, para nombrar las observaciones de quien firma. */
export function nombresDeDestinos(inv: {
  espacios: Array<{ nombre: string; elementos: Array<{ id: string; nombre: string }> }>
  contadores: Array<{ id: string; tipo: TipoContador; numero_medidor: string | null }>
  llaves: Array<{ id: string; tipo: TipoLlave; descripcion: string | null }>
}): Map<string, string> {
  const m = new Map<string, string>()
  for (const e of inv.espacios) for (const el of e.elementos) m.set(el.id, `${e.nombre} · ${el.nombre}`)
  for (const c of inv.contadores) m.set(c.id, `Contador de ${NOMBRE_CONTADOR[c.tipo].toLowerCase()}${c.numero_medidor ? ` (${c.numero_medidor})` : ''}`)
  for (const l of inv.llaves) m.set(l.id, `${NOMBRE_LLAVE[l.tipo].varios}${l.descripcion ? ` · ${l.descripcion}` : ''}`)
  return m
}

/**
 * Lo que pasa al cerrar (6.1, 7.7 y 7.9), en frases sueltas para una lista. Quién firma lo dice cada diálogo.
 * `reemplazaVersion`: la versión que esta corrige, si es una corrección.
 */
export function avisosDeCierre(tipo: TipoInventario, reemplazaVersion: number | null): { cambio: string; otroCelular: string } {
  const cambio =
    reemplazaVersion !== null
      ? `Después de cerrarlo ya no se puede cambiar y reemplaza la versión ${reemplazaVersion}; las dos se conservan. Si luego hay que corregir algo, se hace otra versión con su motivo.`
      : 'Después de cerrarlo ya no se puede cambiar. Si luego hay que corregir algo, se hace una versión nueva con su motivo, y esta se conserva.'
  return {
    cambio: tipo === 'salida' ? `${cambio} Las diferencias quedan registradas y después no se pueden agregar otras.` : cambio,
    otroCelular:
      'Si lo trabajó en otro celular, ábralo allí con señal y espere a que termine de enviar: lo que no haya llegado a Cofianza no queda en el inventario.',
  }
}

// ── Avisos de la captura ──

/** Cómo se hace la captura, junto a lo que falta para cerrar. */
export function guiaDeCaptura(tipo: TipoInventario): string {
  const pasos = esComparativo(tipo)
    ? 'marque cómo está cada elemento frente a la entrada; el daño, el faltante y la suciedad llevan foto y descripción'
    : 'marque el estado y la limpieza de cada elemento'
  const cierre = requiereFirma(tipo) || firmaDeRecepcion(tipo) ? 'cerrarlo y enviarlo a firmar' : 'cerrarlo'
  return `Abra cada espacio, tome sus fotos generales y ${pasos}. Complete también los contadores y las llaves. Se guarda solo: puede seguir otro día. Cuando no falte nada, aquí podrá ${cierre}.`
}

/** El avance de todo el inventario: «Lleva 3 de 86 elementos revisados». null si no tiene elementos. */
export function textoAvance(espacios: Array<{ elementos: Array<{ revisado: boolean }> }>): string | null {
  const elementos = espacios.flatMap((e) => e.elementos)
  if (elementos.length === 0) return null
  return `Lleva ${elementos.filter((e) => e.revisado).length} de ${plural(elementos.length, 'elemento revisado', 'elementos revisados')}.`
}

/** Un borrador sin espacios: su creación no terminó (no hay nada que capturar ni que cerrar). */
export const TEXTO_SIN_ESPACIOS = 'Este inventario no terminó de crearse: descártelo e inícielo de nuevo.'

/** Por qué no se cierra con un rechazo pendiente (el aviso en rojo va arriba, junto a lo que falta para cerrar). */
export const MOTIVO_CIERRE_RECHAZO = 'Quite primero lo que Cofianza no aceptó (arriba, en rojo).'

/** La línea fija de arriba con un rechazo: corta (el detalle y el botón van en la página). */
export const textoRechazoCorto = (cambios: number) => `Cofianza no aceptó ${plural(cambios, 'cambio', 'cambios')}: vea abajo.`

/** Las fotos con la hora del celular fuera de rango (`hora_dudosa`). */
export const textoHoraDudosa = (n: number) =>
  `${n === 1 ? '1 foto tiene' : `${n} fotos tienen`} la hora del celular fuera de lo esperado: revise la fecha y la hora de su celular.`

/** Lo que se borró para liberar espacio: fotos de inventarios ya cerrados que no alcanzaron a enviarse. */
export const textoFotosBorradasPorEspacio = (n: number) =>
  n === 1
    ? 'Para liberar espacio se borró 1 foto de un inventario ya cerrado que no alcanzó a enviarse.'
    : `Para liberar espacio se borraron ${n} fotos de inventarios ya cerrados que no alcanzaron a enviarse.`

/** «A», «B» y «C»; con más de `max`, «A», «B», «C» y 2 más. Sin repetir. */
export function listaNombres(nombres: string[], max = 3): string {
  const unicos = [...new Set(nombres)]
  const citados = unicos.slice(0, max).map((n) => `«${n}»`)
  const resto = unicos.length - citados.length
  return resto > 0 ? `${citados.join(', ')} y ${resto} más` : enumerar(citados)
}

const minuscula = (s: string) => s.charAt(0).toLowerCase() + s.slice(1)

/** Lo que nombra un cambio: el inventario de Cofianza (la copia guardada), con sus fotos. */
export interface DestinosDelInventario {
  espacios: Array<{ nombre: string; fotos: Array<{ id: string }>; elementos: Array<{ id: string; nombre: string; fotos: Array<{ id: string }> }> }>
  contadores: Array<{ id: string; tipo: TipoContador; numero_medidor: string | null; fotos: Array<{ id: string }> }>
  llaves: Array<{ id: string; tipo: TipoLlave; descripcion: string | null; fotos: Array<{ id: string }> }>
}

/**
 * Con qué nombre se le muestra a la persona cada cambio guardado («Contador de agua», «Cocina · Puerta», «Quitar una
 * foto de Sala»). Lo nuevo (no está en la copia de Cofianza) lleva «(nuevo)» («(nuevas)» en llaves y tarjetas).
 */
export function nombresDeCambios(cambios: CambioGuardado[], inv: DestinosDelInventario): string[] {
  const nombres = nombresDeDestinos(inv)
  const destinoDeFoto = new Map<string, string>()
  for (const e of inv.espacios) {
    for (const f of e.fotos) destinoDeFoto.set(f.id, e.nombre)
    for (const el of e.elementos) for (const f of el.fotos) destinoDeFoto.set(f.id, `${e.nombre} · ${el.nombre}`)
  }
  for (const c of inv.contadores) for (const f of c.fotos) destinoDeFoto.set(f.id, nombres.get(c.id) ?? '')
  for (const l of inv.llaves) for (const f of l.fotos) destinoDeFoto.set(f.id, nombres.get(l.id) ?? '')
  return cambios.map((c) => {
    switch (c.tipo) {
      case 'elemento':
        return nombres.get(c.datos.id) ?? 'Un elemento'
      case 'contador':
        return nombres.get(c.datos.id) ?? `Contador de ${NOMBRE_CONTADOR[c.datos.tipo].toLowerCase()} (nuevo)`
      case 'llave':
        return (
          nombres.get(c.datos.id) ??
          `${NOMBRE_LLAVE[c.datos.tipo].varios}${c.datos.descripcion ? ` · ${c.datos.descripcion}` : ''} (${c.datos.tipo === 'control' ? 'nuevos' : 'nuevas'})`
        )
      case 'quitar_contador':
      case 'quitar_llave': {
        const nombre = nombres.get(c.datos.id)
        return nombre ? `Quitar ${minuscula(nombre)}` : c.tipo === 'quitar_contador' ? 'Quitar un contador' : 'Quitar unas llaves'
      }
      default: {
        const donde = destinoDeFoto.get(c.datos.id)
        return donde ? `Quitar una foto de ${donde}` : 'Quitar una foto'
      }
    }
  })
}

/**
 * El aviso antes de quitar del celular lo que Cofianza no aceptó: qué se quita, por su nombre, y las fotos solo si se
 * van con lo nuevo que se quita.
 */
export function textoQuitarRechazo(r: {
  cambios: number
  nombres: string[]
  todoElEnvio: boolean
  /** Las fotos de los contadores o llaves nuevos que se quitan, y de cuáles son. */
  fotos: number
  fotosDe: string[]
}): string {
  const de = r.nombres.length > 0 ? listaNombres(r.nombres) : ''
  const inicio =
    r.todoElEnvio && r.cambios > 1
      ? `No se pudo saber cuál falló, así que se quitan de este celular los ${r.cambios} cambios de ese envío${de ? ` (${de})` : ''}; quedan como los tiene Cofianza.`
      : r.cambios === 1
        ? `Se quita de este celular el cambio ${de ? `de ${de}` : 'que Cofianza no aceptó'}; queda como lo tiene Cofianza.`
        : `Se quitan de este celular los cambios ${de ? `de ${de}` : 'que Cofianza no aceptó'}; quedan como los tiene Cofianza.`
  const fotos =
    r.fotos > 0
      ? ` ${r.fotos === 1 ? 'Se borra también 1 foto' : `Se borran también ${r.fotos} fotos`}${r.fotosDe.length > 0 ? ` de ${listaNombres(r.fotosDe)}` : ''}.`
      : ''
  return `${inicio}${fotos} No se puede deshacer.`
}
