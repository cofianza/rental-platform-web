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

/** 4 y 7.1: SALIDA e INSPECCION se construyen sobre la última entrada en firme y cada elemento se compara con ella. */
export const esComparativo = (tipo: TipoInventario): boolean => tipo === 'inspeccion' || tipo === 'salida'
/** 7.1: contra cuáles se comparan. */
export const esDeEntrada = (tipo: TipoInventario): boolean => tipo === 'entrada' || tipo === 'ingreso_total'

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

export const NOMBRE_ESTADO_INVENTARIO: Record<EstadoInventario, string> = {
  borrador: 'En captura',
  en_firma: 'En firma',
  en_observaciones: 'En observaciones',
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

/** 5.5: un elemento Regular, Malo o No funciona, o que requiere limpieza, necesita al menos una foto propia. */
export function necesitaFotoPropia(e: { estado: EstadoElemento | null; limpieza: Limpieza | null }): boolean {
  return (e.estado !== null && e.estado !== 'bueno') || e.limpieza === 'requiere_limpieza'
}

export interface InventarioParaCierre {
  /** SALIDA o INSPECCION (7): cada elemento se marca frente a la entrada. */
  comparativo?: boolean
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
    }>
  }>
  contadores: Array<{ id: string; tipo: TipoContador; numero_medidor: string | null; lectura: number | null; fotos: number }>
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
        pendientes.push({ tipo: 'elemento_sin_revisar', texto: `${donde}: sin revisar`, ...ids })
      } else if (inv.comparativo) {
        if (esDiferencia(el.comparacion)) {
          const cual = NOMBRE_DIFERENCIA[el.comparacion]
          if (el.diferencia_previa === false) {
            pendientes.push({
              tipo: 'diferencia_nueva',
              texto: `${donde}: la corrección no puede agregar una diferencia que la salida que corrige no tenía`,
              ...ids,
            })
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
        texto: `Contador de ${NOMBRE_CONTADOR[c.tipo].toLowerCase()}: falta ${enumerar(falta)}`,
        contador_id: c.id,
      })
    }
  }
  for (const l of inv.llaves) {
    const nombre = nombreLlave(l)
    const deLaEntrada = inv.comparativo && l.entregada !== null && l.entregada !== undefined
    if (deLaEntrada && (l.cantidad === null || l.cantidad === undefined)) {
      pendientes.push({ tipo: 'llave_sin_contar', texto: `${nombre}: falta contar cuántas hay hoy`, llave_id: l.id })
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
