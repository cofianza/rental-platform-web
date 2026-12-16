/**
 * Estado de las notificaciones de la sesión y sus transiciones. Puro: lo usa stores/notification.store.ts.
 *
 * Qué se guarda:
 * - `sinLeer`: las no leídas más recientes, tal como las da la API (`solo_no_leidas`). Es la pestaña «Sin leer».
 * - `unreadCount`: el total REAL de no leídas (el `total` de esa misma consulta), no cuántas hay cargadas. Antes el
 *   número salía de contar las 30 últimas: con más pendientes que eso, la campana y «N sin leer» mentían.
 * - `recientes`: las últimas, leídas o no, para la pestaña «Todas». `null` hasta que alguien la abre.
 * - `leidasEn` y `todasLeidasHasta`: lo que esta sesión ya marcó. Una respuesta de la API pedida antes de que el
 *   marcado llegara al servidor no devuelve a «sin leer» lo que la persona acaba de leer, y las listas que no viven
 *   aquí (el historial de /notificaciones) saben qué quedó leído desde la campana.
 *
 * Pruebas: npx tsx --test lib/notificacionesEstado.test.ts
 */

import type { INotificacion } from '@/services/notificacionService'

export interface EstadoNotificaciones {
  sinLeer: INotificacion[]
  unreadCount: number
  recientes: INotificacion[] | null
  /** id → leida_at de lo marcado en esta sesión (por la persona o porque llegó leído por el canal en vivo). */
  leidasEn: Record<string, string>
  /** Instante (ms) del último «Marcar todas»: todo aviso creado hasta ahí está leído. */
  todasLeidasHasta: number | null
  /** El último aviso NUEVO que llegó por el canal en vivo: mueve la campana y se anuncia al lector de pantalla. */
  ultimaEntrante: INotificacion | null
}

export const ESTADO_INICIAL: EstadoNotificaciones = {
  sinLeer: [],
  unreadCount: 0,
  recientes: null,
  leidasEn: {},
  todasLeidasHasta: null,
  ultimaEntrante: null,
}

type Lectura = Pick<EstadoNotificaciones, 'leidasEn' | 'todasLeidasHasta'>

/** Cuándo quedó leído un aviso, contando lo que esta sesión marcó. `null` = sigue sin leer. */
export function leidaEn(estado: Lectura, n: Pick<INotificacion, 'id' | 'leida_at' | 'created_at'>): string | null {
  if (n.leida_at) return n.leida_at
  const local = estado.leidasEn[n.id]
  if (local) return local
  const tope = estado.todasLeidasHasta
  if (tope !== null && Date.parse(n.created_at) <= tope) return new Date(tope).toISOString()
  return null
}

const conLectura = (estado: Lectura, n: INotificacion): INotificacion => {
  const leida_at = leidaEn(estado, n)
  return leida_at === n.leida_at ? n : { ...n, leida_at }
}

const masRecientesPrimero = (a: INotificacion, b: INotificacion) => Date.parse(b.created_at) - Date.parse(a.created_at)

const conRepuestas = (actuales: INotificacion[], previas: readonly INotificacion[]): INotificacion[] => {
  const ids = new Set(actuales.map((n) => n.id))
  return [...actuales, ...previas.filter((n) => !ids.has(n.id))].sort(masRecientesPrimero)
}

/** Llega la lista de no leídas de la API con su total. */
export function conSinLeer(estado: EstadoNotificaciones, items: INotificacion[], total: number): EstadoNotificaciones {
  // Una respuesta pedida antes de que el marcado llegara al servidor trae de vuelta lo que la sesión ya leyó: se
  // quita de la lista y no cuenta.
  const vigentes = items.filter((n) => leidaEn(estado, n) === null)
  // El total incluye las que no vinieron (más antiguas que la última que sí vino). Si «Marcar todas» cubre a esa
  // última, las cubre también a ellas: tampoco cuentan.
  const ultima = items[items.length - 1]
  const tope = estado.todasLeidasHasta
  const restoCubierto = tope !== null && ultima !== undefined && Date.parse(ultima.created_at) <= tope
  const resto = restoCubierto ? 0 : Math.max(0, total - items.length)
  return { ...estado, sinLeer: vigentes, unreadCount: vigentes.length + resto }
}

/** Llegan las últimas (leídas o no) para la pestaña «Todas». */
export function conRecientes(estado: EstadoNotificaciones, items: INotificacion[]): EstadoNotificaciones {
  return { ...estado, recientes: items.map((n) => conLectura(estado, n)) }
}

/**
 * Un INSERT o UPDATE del canal en vivo. Devuelve el mismo estado si no cambia nada. De un aviso que ya está en
 * pantalla solo se toma `leida_at`: el canal trae la fila como está guardada y la API la entrega recortada para la
 * agencia y el propietario (Adenda 5 §18), así que su texto no se reemplaza.
 */
export function conEntrante(estado: EstadoNotificaciones, item: INotificacion): EstadoNotificaciones {
  const enSinLeer = estado.sinLeer.some((n) => n.id === item.id)
  const enRecientes = estado.recientes?.some((n) => n.id === item.id) ?? false

  if (item.leida_at) {
    // Se leyó (aquí o en otra pestaña). Lo que esta sesión ya había marcado es el eco de su propia petición.
    const yaContada = Boolean(leidaEn(estado, { ...item, leida_at: null }))
    if (yaContada && !enSinLeer && !enRecientes) return estado
    return {
      ...estado,
      sinLeer: enSinLeer ? estado.sinLeer.filter((n) => n.id !== item.id) : estado.sinLeer,
      recientes: enRecientes ? estado.recientes!.map((n) => (n.id === item.id ? { ...n, leida_at: item.leida_at } : n)) : estado.recientes,
      leidasEn: { ...estado.leidasEn, [item.id]: item.leida_at },
      unreadCount: yaContada ? estado.unreadCount : Math.max(0, estado.unreadCount - 1),
    }
  }

  // Sin leer. Si la sesión ya lo marcó, es un UPDATE viejo que llega tarde: no revive.
  if (leidaEn(estado, item) !== null) return estado
  if (enSinLeer) return estado
  return {
    ...estado,
    sinLeer: [item, ...estado.sinLeer].sort(masRecientesPrimero),
    recientes: estado.recientes && !enRecientes ? [item, ...estado.recientes].sort(masRecientesPrimero) : estado.recientes,
    unreadCount: estado.unreadCount + 1,
    ultimaEntrante: item,
  }
}

/** La persona marca avisos como leídos (optimista). Los que ya estaban marcados no descuentan dos veces. */
export function conLeidas(estado: EstadoNotificaciones, ids: readonly string[], leidaAt: string): EstadoNotificaciones {
  const nuevos = ids.filter((id) => !estado.leidasEn[id])
  if (!nuevos.length) return estado
  const marcados = new Set(nuevos)
  const leidasEn = { ...estado.leidasEn }
  for (const id of nuevos) leidasEn[id] = leidaAt
  return {
    ...estado,
    leidasEn,
    sinLeer: estado.sinLeer.filter((n) => !marcados.has(n.id)),
    recientes: estado.recientes?.map((n) => (marcados.has(n.id) && !n.leida_at ? { ...n, leida_at: leidaAt } : n)) ?? null,
    unreadCount: Math.max(0, estado.unreadCount - nuevos.length),
  }
}

/**
 * El servidor no aceptó el marcado: esos avisos vuelven a contar y a la lista. `previas` son las no leídas que había
 * antes de marcar; sin reponerlas, una recarga que también fallara dejaba «Está al día» con avisos pendientes.
 */
export function sinLeidas(estado: EstadoNotificaciones, ids: readonly string[], previas: readonly INotificacion[] = []): EstadoNotificaciones {
  const devueltos = ids.filter((id) => estado.leidasEn[id])
  if (!devueltos.length) return estado
  const quitar = new Set(devueltos)
  const leidasEn = Object.fromEntries(Object.entries(estado.leidasEn).filter(([id]) => !quitar.has(id)))
  return {
    ...estado,
    leidasEn,
    sinLeer: conRepuestas(estado.sinLeer, previas.filter((n) => quitar.has(n.id))),
    recientes: estado.recientes?.map((n) => (quitar.has(n.id) ? { ...n, leida_at: null } : n)) ?? null,
    unreadCount: estado.unreadCount + devueltos.length,
  }
}

/**
 * «Marcar todas como leídas» (optimista): queda leído todo lo creado hasta el aviso más reciente que se conoce. El
 * tope sale de los avisos y no del reloj del equipo: con el reloj adelantado, lo que llegara después nacía leído.
 * `ahora` solo se usa si no hay ningún aviso cargado.
 */
export function conTodasLeidas(estado: EstadoNotificaciones, ahora: number): EstadoNotificaciones {
  const conocidas = [...estado.sinLeer, ...(estado.recientes ?? [])].map((n) => Date.parse(n.created_at)).filter(Number.isFinite)
  const tope = conocidas.length ? Math.max(...conocidas) : ahora
  const leidaAt = new Date(ahora).toISOString()
  return {
    ...estado,
    sinLeer: [],
    unreadCount: 0,
    todasLeidasHasta: Math.max(tope, estado.todasLeidasHasta ?? tope),
    recientes: estado.recientes?.map((n) => (n.leida_at ? n : { ...n, leida_at: leidaAt })) ?? null,
  }
}

/** «Marcar todas» falló: vuelve lo que había antes (`previo`), más lo que haya llegado entre tanto. */
export function sinTodasLeidas(estado: EstadoNotificaciones, previo: EstadoNotificaciones): EstadoNotificaciones {
  const base = { ...estado, todasLeidasHasta: previo.todasLeidasHasta }
  const eranSinLeer = new Set((previo.recientes ?? []).filter((n) => leidaEn(base, n) === null).map((n) => n.id))
  return {
    ...base,
    sinLeer: conRepuestas(estado.sinLeer, previo.sinLeer.filter((n) => leidaEn(base, n) === null)),
    unreadCount: estado.unreadCount + previo.unreadCount,
    recientes: estado.recientes?.map((n) => (eranSinLeer.has(n.id) ? { ...n, leida_at: null } : n)) ?? null,
  }
}
