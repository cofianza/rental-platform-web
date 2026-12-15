'use client'

/**
 * Captura de un inventario (módulo de inventario v1.1, numeral 5) que funciona sin conexión (2.2): cada cambio y cada
 * foto se guarda primero en el celular y se envía a Cofianza cuando hay señal. Lo que se ve es la última copia de
 * Cofianza con lo guardado encima; lo que falta para cerrar se calcula aquí con las mismas reglas de la API.
 * Cerrar y corregir (6.1) necesitan conexión: se cierra solo lo que ya llegó a Cofianza. En la SALIDA y la INSPECCION
 * (7) cada elemento se marca frente a la entrada; la diferencia de la lectura, las llaves que faltan y las diferencias
 * de la salida también se calculan aquí con lo guardado.
 */

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { toast } from 'sonner'
import {
  borrarCambiosEnviados,
  borrarFotos,
  borrarInventarioLocal,
  cambiosDe,
  claveCambio,
  dispositivoId,
  fotosDe,
  guardarFotoNueva,
  guardarInventario,
  leerInventario,
  ponerCambio,
  quitarFoto as quitarFotoGuardada,
  quitarHijo,
  type CambioGuardado,
  type EstadoFotoLocal,
  type FotoGuardada,
  type InventarioGuardado,
} from '@/lib/inventario/almacen'
import { huellaSha256, mensajeGuardado, type CuadroTomado } from '@/lib/inventario/camara'
import { cuentaAnotada, esDeLaCuenta } from '@/lib/inventario/cuenta'
import {
  diferenciaLectura,
  diferenciasDeSalida,
  esComparativo,
  llavesFaltantes,
  pendientesDeCierre,
  rutaCaptura,
  textoDescartados,
} from '@/lib/inventario/reglas'
import { pedirAlmacenamientoPersistente, prepararSinConexion, type PreparacionSinConexion } from '@/lib/inventario/sinConexion'
import { enviarGuardado, type FinEnvio } from '@/lib/inventario/sincronizar'
import { ApiClientError } from '@/lib/api'
import { abrirEnPestana } from '@/lib/utils'
import { authService } from '@/services/authService'
import { inventariosService } from '@/services/inventariosService'
import { useAuthStore } from '@/stores/auth.store'
import type { IUser } from '@/types/auth'
import type {
  Comparacion,
  CualDocumentoInventario,
  DestinoFoto,
  EstadoElemento,
  IContadorInventario,
  IDatosParaFirmar,
  IDatosRecepcion,
  IFirmaPorEnviar,
  IElementoInventario,
  IEspacioInventario,
  IFotoInventario,
  IInventarioDetalle,
  ILlaveInventario,
  IObservacionEntrada,
  IPendiente,
  IRecepcionPorEnviar,
  IUbicacion,
  Limpieza,
  TipoContador,
  TipoLlave,
} from '@/types/inventario'

export interface FotoVista {
  id: string
  /** La foto de Cofianza (enlace por una hora) o la miniatura guardada en el celular. */
  url: string | null
  estado: 'en_cofianza' | EstadoFotoLocal
  motivo?: string
  /** Solo Cofianza (5.9). */
  lejana?: boolean
  capturada_en: string
}

export interface ElementoVista extends Omit<IElementoInventario, 'fotos'> {
  fotos: FotoVista[]
  sinEnviar: boolean
}
export interface EspacioVista extends Omit<IEspacioInventario, 'fotos' | 'elementos'> {
  fotos: FotoVista[]
  elementos: ElementoVista[]
}
export interface ContadorVista extends Omit<IContadorInventario, 'fotos'> {
  fotos: FotoVista[]
  /** Cofianza ya lo tiene (si no, solo existe en el celular). */
  enServidor: boolean
  sinEnviar: boolean
}
export interface LlaveVista extends Omit<ILlaveInventario, 'fotos'> {
  fotos: FotoVista[]
  enServidor: boolean
  sinEnviar: boolean
}
export interface VistaInventario extends Omit<IInventarioDetalle, 'espacios' | 'contadores' | 'llaves' | 'pendientes'> {
  espacios: EspacioVista[]
  contadores: ContadorVista[]
  llaves: LlaveVista[]
  pendientes: IPendiente[]
}

export type EstadoEnvio = { tipo: 'reposo' } | { tipo: 'enviando' } | Exclude<FinEnvio, { tipo: 'listo' }>

type FotoLocal = Omit<FotoGuardada, 'miniatura'> & { url: string }

/** Solo el asesor de la inmobiliaria captura (2.4); Cofianza y quien solo consulta, leen. */
export const puedeCapturar = (u: IUser | null) => u?.rol === 'inmobiliaria' && u.rol_miembro !== 'solo_lectura'

const ESPERA_ENVIO_MS = 1500
const REINTENTO_MS = 30_000

function suscribirConexion(avisar: () => void) {
  window.addEventListener('online', avisar)
  window.addEventListener('offline', avisar)
  return () => {
    window.removeEventListener('online', avisar)
    window.removeEventListener('offline', avisar)
  }
}

const cuentan = (fotos: FotoVista[]) => fotos.filter((f) => f.estado !== 'rechazada').length

function armarVista(d: IInventarioDetalle, cambios: CambioGuardado[], locales: FotoLocal[]): VistaInventario {
  const quitadas = new Set<string>()
  const quitarContadores = new Set<string>()
  const quitarLlaves = new Set<string>()
  const elementos = new Map<string, Extract<CambioGuardado, { tipo: 'elemento' }>>()
  const contadores = new Map<string, Extract<CambioGuardado, { tipo: 'contador' }>>()
  const llaves = new Map<string, Extract<CambioGuardado, { tipo: 'llave' }>>()
  for (const c of cambios) {
    if (c.tipo === 'quitar_foto') quitadas.add(c.datos.id)
    else if (c.tipo === 'quitar_contador') quitarContadores.add(c.datos.id)
    else if (c.tipo === 'quitar_llave') quitarLlaves.add(c.datos.id)
    else if (c.tipo === 'elemento') elementos.set(c.datos.id, c)
    else if (c.tipo === 'contador') contadores.set(c.datos.id, c)
    else llaves.set(c.datos.id, c)
  }
  const localesPor = new Map<string, FotoLocal[]>()
  for (const f of locales) localesPor.set(f.destino_id, [...(localesPor.get(f.destino_id) ?? []), f])

  const fotos = (servidor: IFotoInventario[], destinoId: string): FotoVista[] => {
    const ids = new Set(servidor.map((f) => f.id))
    return [
      ...servidor
        .filter((f) => !quitadas.has(f.id))
        .map((f) => ({ id: f.id, url: f.url, estado: 'en_cofianza' as const, lejana: f.lejana, capturada_en: f.capturada_en })),
      ...(localesPor.get(destinoId) ?? [])
        .filter((f) => !ids.has(f.id))
        .sort((a, b) => a.capturada_en.localeCompare(b.capturada_en))
        .map((f) => ({ id: f.id, url: f.url, estado: f.estado, motivo: f.motivo, capturada_en: f.capturada_en })),
    ]
  }

  const comparativo = esComparativo(d.tipo)
  const espacios: EspacioVista[] = d.espacios.map((e) => ({
    ...e,
    fotos: fotos(e.fotos, e.id),
    elementos: e.elementos.map((el) => {
      const c = elementos.get(el.id)
      return { ...el, ...(c ? c.datos : {}), fotos: fotos(el.fotos, el.id), sinEnviar: Boolean(c) }
    }),
  }))

  const nuevos = <T extends { creado_en?: string }>(m: Map<string, T>, enServidor: Set<string>) =>
    [...m.entries()]
      .filter(([cid]) => !enServidor.has(cid))
      .map(([, c]) => c)
      .sort((a, b) => (a.creado_en ?? '').localeCompare(b.creado_en ?? ''))

  const idsContadores = new Set(d.contadores.map((c) => c.id))
  const vistaContadores: ContadorVista[] = [
    ...d.contadores
      .filter((c) => !quitarContadores.has(c.id))
      .map((c) => {
        const cambio = contadores.get(c.id)
        const v = { ...c, ...(cambio ? cambio.datos : {}), fotos: fotos(c.fotos, c.id), enServidor: true, sinEnviar: Boolean(cambio) }
        // 7.3: con la lectura guardada en el celular, no con la que tenía Cofianza.
        return comparativo && c.entrada ? { ...v, diferencia: diferenciaLectura(c.entrada.lectura, v.lectura) } : v
      }),
    ...nuevos(contadores, idsContadores).map((c) => ({ ...c.datos, fotos: fotos([], c.datos.id), enServidor: false, sinEnviar: true })),
  ]

  const idsLlaves = new Set(d.llaves.map((l) => l.id))
  const vistaLlaves: LlaveVista[] = [
    ...d.llaves
      .filter((l) => !quitarLlaves.has(l.id))
      .map((l) => {
        const cambio = llaves.get(l.id)
        const v = { ...l, ...(cambio ? cambio.datos : {}), fotos: fotos(l.fotos, l.id), enServidor: true, sinEnviar: Boolean(cambio) }
        return comparativo && l.entrada ? { ...v, faltan: llavesFaltantes(l.entrada.cantidad, v.cantidad) } : v
      }),
    ...nuevos(llaves, idsLlaves).map((l) => ({ ...l.datos, fotos: fotos([], l.datos.id), enServidor: false, sinEnviar: true })),
  ]

  const llavesParaReglas = vistaLlaves.map((l) => ({ ...l, fotos: cuentan(l.fotos), entregada: l.entrada?.cantidad ?? null }))
  const pendientes = pendientesDeCierre(
    {
      comparativo,
      espacios: espacios.map((e) => ({
        id: e.id,
        nombre: e.nombre,
        fotos: cuentan(e.fotos),
        elementos: e.elementos.map((el) => ({ ...el, fotos: cuentan(el.fotos) })),
      })),
      contadores: vistaContadores.map((c) => ({ ...c, fotos: cuentan(c.fotos), de_la_entrada: comparativo && Boolean(c.entrada) })),
      llaves: llavesParaReglas,
    },
    d.parametros.fotos_minimas_espacio,
  )

  return {
    ...d,
    espacios,
    contadores: vistaContadores,
    llaves: vistaLlaves,
    pendientes,
    // 7.8: en la SALIDA, con lo guardado en el celular (cerrada, son las mismas que calculó Cofianza).
    ...(d.tipo === 'salida' ? { diferencias: diferenciasDeSalida({ espacios, llaves: llavesParaReglas }) } : {}),
  }
}

export interface NuevaFoto {
  destino: DestinoFoto
  destino_id: string
  cuadro: CuadroTomado
  miniatura: ArrayBuffer
  ubicacion: IUbicacion
  capturada_en: string
}

/** Vigencia que se le da a un enlace firmado de foto (la API los da por 1 h). */
const ENLACE_VIGENTE_MS = 45 * 60 * 1000

/**
 * Cada copia nueva trae enlaces firmados nuevos de las mismas fotos: se conservan los anteriores mientras sirvan, para
 * que las miniaturas no se vuelvan a descargar con cada envío.
 */
function conservarEnlaces(
  detalle: IInventarioDetalle,
  enlaces: Map<string, { url: string; desde: number }>,
): IInventarioDetalle {
  const ahora = Date.now()
  const vistas = new Set<string>()
  const fijar = <F extends { id: string; url: string | null }>(fotos: F[]) =>
    fotos.map((f) => {
      vistas.add(f.id)
      const previo = enlaces.get(f.id)
      if (previo && ahora - previo.desde < ENLACE_VIGENTE_MS) return { ...f, url: previo.url }
      if (f.url) enlaces.set(f.id, { url: f.url, desde: ahora })
      return f
    })
  // Las de la entrada (SALIDA e INSPECCION) también: son la referencia de la cámara. Y las de lo que anotó el
  // arrendatario al firmar la entrada.
  const observaciones = <T extends { observaciones_entrada?: IObservacionEntrada[] }>(x: T) =>
    x.observaciones_entrada ? { observaciones_entrada: x.observaciones_entrada.map((o) => ({ ...o, fotos: fijar(o.fotos) })) } : {}
  const resultado: IInventarioDetalle = {
    ...detalle,
    espacios: detalle.espacios.map((e) => ({
      ...e,
      fotos: fijar(e.fotos),
      ...(e.entrada_fotos ? { entrada_fotos: fijar(e.entrada_fotos) } : {}),
      elementos: e.elementos.map((el) => ({
        ...el,
        fotos: fijar(el.fotos),
        ...(el.entrada ? { entrada: { ...el.entrada, fotos: fijar(el.entrada.fotos) } } : {}),
        ...observaciones(el),
      })),
    })),
    contadores: detalle.contadores.map((c) => ({
      ...c,
      fotos: fijar(c.fotos),
      ...(c.entrada ? { entrada: { ...c.entrada, fotos: fijar(c.entrada.fotos) } } : {}),
      ...observaciones(c),
    })),
    llaves: detalle.llaves.map((l) => ({
      ...l,
      fotos: fijar(l.fotos),
      ...(l.entrada ? { entrada: { ...l.entrada, fotos: fijar(l.entrada.fotos) } } : {}),
      ...observaciones(l),
    })),
  }
  for (const id of enlaces.keys()) if (!vistas.has(id)) enlaces.delete(id)
  return resultado
}

/** Por qué no se pudo cerrar: el envío de lo guardado, que va antes, no terminó (null = ya había uno en curso). */
function mensajeSinCerrar(fin: Exclude<FinEnvio, { tipo: 'listo' }> | null): string {
  if (!fin) return 'Se está enviando a Cofianza lo que está en este celular. Ciérrelo cuando termine.'
  switch (fin.tipo) {
    case 'sin_red':
      return 'No hay conexión con Cofianza en este momento. Intente cerrarlo de nuevo en un momento.'
    case 'sin_sesion':
      return 'Su sesión se cerró: inicie sesión y vuelva a cerrarlo.'
    case 'otra_cuenta':
      return mensajeSinCopia(fin)
    default:
      return fin.mensaje
  }
}

/**
 * El mensaje de un error de la firma (6.2). Con datos que la plataforma de firma no aceptaría (FIRMANTES_INVALIDOS),
 * dice de quién y qué; los demás los redacta la API.
 */
export function mensajeErrorFirma(e: unknown, siNo: string): string {
  if (!(e instanceof Error)) return siNo
  if (e instanceof ApiClientError && e.code === 'FIRMANTES_INVALIDOS') {
    const fallas = (e.details as unknown as { fallas?: Array<{ firmante: string; motivo: string }> } | undefined)?.fallas
    if (Array.isArray(fallas) && fallas.length) return fallas.map((f) => `${f.firmante}: ${f.motivo}`).join(' ')
  }
  if (e instanceof ApiClientError && e.code === 'VALIDATION_ERROR') {
    const primero = (e.details as unknown as Array<{ message?: string }> | undefined)?.[0]?.message
    if (primero) return primero
  }
  return e.message || siNo
}

function mensajeSinCopia(fin: Exclude<FinEnvio, { tipo: 'listo' }>): string {
  switch (fin.tipo) {
    case 'sin_red':
      return 'Sin conexión. Abra este inventario una vez con internet para poder usarlo sin señal.'
    case 'sin_sesion':
      return 'Inicie sesión para ver este inventario.'
    case 'otra_cuenta':
      return 'Este celular tiene fotos o cambios de este inventario sin enviar, de otra cuenta. Para no mezclarlos, entre con esa cuenta y envíelos, o abra el inventario desde otro celular.'
    default:
      return fin.mensaje
  }
}

export function useCapturaInventario(id: string) {
  const user = useAuthStore((s) => s.user)
  const enLinea = useSyncExternalStore(suscribirConexion, () => navigator.onLine, () => true)
  const [guardado, setGuardado] = useState<InventarioGuardado | null>(null)
  const [cambios, setCambios] = useState<CambioGuardado[]>([])
  const [locales, setLocales] = useState<FotoLocal[]>([])
  const [cargando, setCargando] = useState(true)
  const [errorCarga, setErrorCarga] = useState<string | null>(null)
  const [envio, setEnvio] = useState<EstadoEnvio>({ tipo: 'reposo' })
  const [sinConexion, setSinConexion] = useState<PreparacionSinConexion | null>(null)
  const urls = useRef(new Map<string, string>())
  const usuarioDeLaCopia = useRef<string | null>(null)
  // Sin sesión (sin señal) la copia se muestra solo a la última cuenta que entró en este navegador.
  const [cuentaSinSesion, setCuentaSinSesion] = useState<string | null>(null)
  const cuentaLocal = useRef<string | null>(null)
  const enlaces = useRef(new Map<string, { url: string; desde: number }>())
  const enviando = useRef(false)
  const otraVez = useRef(false)
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null)
  const sinConexionLista = useRef(false)
  // La copia de Cofianza ya guardada en el celular que se muestra en la siguiente relectura, junto con lo que quedó
  // sin enviar (si se mostrara antes, sin haber borrado lo enviado, se vería igual; al revés, no).
  const copiaPorMostrar = useRef<InventarioGuardado | null>(null)
  // Los cambios al día, también entre una pantalla y la siguiente: cada cambio nuevo sale de lo último guardado.
  const cambiosRef = useRef<CambioGuardado[]>([])
  // Cambios que se están escribiendo en el celular: una lectura que empezó antes no los trae y no debe taparlos.
  const escribiendo = useRef(new Map<string, CambioGuardado>())
  // Cuántas escrituras han empezado: si empieza una mientras se lee, se lee de nuevo.
  const escrituras = useRef(0)

  const ponerGuardado = useCallback((g: InventarioGuardado | null) => {
    usuarioDeLaCopia.current = g?.usuario_id ?? null
    setGuardado(g)
  }, [])

  const ponerCambios = useCallback((cs: CambioGuardado[]) => {
    cambiosRef.current = cs
    setCambios(cs)
  }, [])

  /** Las fotos del celular, con la miniatura lista para mostrar (un enlace por foto, liberado al quitarla). */
  const ponerLocales = useCallback((fotos: FotoGuardada[]) => {
    const vigentes = new Set(fotos.map((f) => f.id))
    for (const [fid, url] of urls.current) {
      if (vigentes.has(fid)) continue
      URL.revokeObjectURL(url)
      urls.current.delete(fid)
    }
    setLocales(
      fotos.map(({ miniatura, ...f }) => {
        let url = urls.current.get(f.id)
        if (!url) {
          url = URL.createObjectURL(new Blob([miniatura], { type: 'image/jpeg' }))
          urls.current.set(f.id, url)
        }
        return { ...f, url }
      }),
    )
  }, [])

  useEffect(() => {
    const mapa = urls.current
    return () => {
      for (const url of mapa.values()) URL.revokeObjectURL(url)
      mapa.clear()
    }
  }, [])

  /**
   * Lo guardado en el celular, de nuevo en pantalla y todo junto: la copia de Cofianza recién guardada (si llegó), los
   * cambios sin enviar y las fotos.
   */
  const releer = useCallback(async () => {
    for (let vuelta = 0; ; vuelta++) {
      const desde = escrituras.current
      const [cs, fs] = await Promise.all([
        // Al terminar la lectura, lo que se está escribiendo (y la lectura no trae) va encima.
        cambiosDe(id).then((leidos) => {
          const enCurso = escribiendo.current
          return [...leidos.filter((c) => !enCurso.has(c.clave)), ...enCurso.values()]
        }),
        fotosDe(id),
      ])
      // Empezó otra escritura mientras se leía: puede haber terminado sin quedar en esta lectura.
      if (escrituras.current !== desde && vuelta < 5) continue
      const copia = copiaPorMostrar.current
      copiaPorMostrar.current = null
      if (copia) ponerGuardado(copia)
      ponerCambios(cs)
      ponerLocales(fs)
      return
    }
  }, [id, ponerCambios, ponerGuardado, ponerLocales])

  /** Guarda en el celular la copia que trajo Cofianza; se muestra en la siguiente relectura. Lanza si no se pudo. */
  const guardarCopia = useCallback(
    async (copia: IInventarioDetalle) => {
      const usuario = useAuthStore.getState().user
      const nuevo: InventarioGuardado = {
        id,
        usuario_id: usuario?.id ?? null,
        detalle: conservarEnlaces(copia, enlaces.current),
        editable: puedeCapturar(usuario) && copia.estado === 'borrador',
        guardado_en: new Date().toISOString(),
      }
      await guardarInventario(nuevo)
      copiaPorMostrar.current = nuevo
    },
    [id],
  )

  /** Envía lo guardado y trae la copia al día. Si algo cambia mientras envía, vuelve a enviar al terminar. */
  const sincronizar = useCallback(async (): Promise<FinEnvio | null> => {
    if (enviando.current) {
      otraVez.current = true
      return null
    }
    enviando.current = true
    setEnvio({ tipo: 'enviando' })
    try {
      let fin: FinEnvio
      do {
        otraVez.current = false
        fin = await enviarGuardado(id, usuarioDeLaCopia.current, { guardarCopia, refrescar: releer })
        // Cerrado desde otro celular con algo de este sin enviar: se muestra como lo tiene Cofianza.
        if (fin.tipo === 'cerrado' && fin.detalle) {
          await guardarCopia(fin.detalle)
          await releer()
        }
        if (fin.tipo === 'listo' || (fin.tipo === 'cerrado' && fin.detalle)) setErrorCarga(null)
        // Gana el último que se guardó: si fue otro celular, se dice.
        if (fin.tipo === 'listo' && fin.descartados > 0) toast.warning(textoDescartados(fin.descartados))
      } while (fin.tipo === 'listo' && otraVez.current)
      setEnvio(fin.tipo === 'listo' ? { tipo: 'reposo' } : fin)
      // Sin una copia de esta cuenta no hay nada que mostrar: se dice por qué.
      const cuenta = useAuthStore.getState().user?.id ?? cuentaLocal.current
      if (fin.tipo !== 'listo' && !esDeLaCuenta(usuarioDeLaCopia.current, cuenta)) setErrorCarga(mensajeSinCopia(fin))
      return fin
    } catch (e) {
      // Falla del almacenamiento del celular: lo guardado sigue ahí.
      const fin: FinEnvio = { tipo: 'error', mensaje: mensajeGuardado(e) }
      setEnvio(fin)
      return fin
    } finally {
      enviando.current = false
    }
  }, [id, releer, guardarCopia])

  const programarEnvio = useCallback(() => {
    if (temporizador.current) clearTimeout(temporizador.current)
    temporizador.current = setTimeout(() => {
      temporizador.current = null
      if (navigator.onLine) void sincronizar()
    }, ESPERA_ENVIO_MS)
  }, [sincronizar])

  // Al abrir: lo guardado en el celular primero (abre sin señal) y después, con conexión, la copia de Cofianza.
  useEffect(() => {
    let vivo = true
    void (async () => {
      try {
        const [g, cs, fs] = await Promise.all([leerInventario(id), cambiosDe(id), fotosDe(id)])
        if (!vivo) return
        const local = authService.tieneTokenDeRenovacion() ? cuentaAnotada() : null
        cuentaLocal.current = local
        setCuentaSinSesion(local)
        ponerGuardado(g ?? null)
        ponerCambios(cs)
        ponerLocales(fs)
        if (g && esDeLaCuenta(g.usuario_id, useAuthStore.getState().user?.id ?? local)) setCargando(false)
      } catch {
        // Sin almacenamiento en el celular (p. ej. navegación privada): solo funciona con conexión.
      }
      await sincronizar()
      if (vivo) setCargando(false)
    })()
    return () => {
      vivo = false
    }
  }, [id, sincronizar, ponerCambios, ponerLocales, ponerGuardado])

  // Al volver la señal o la página (iPhone la congela al pasar a otra aplicación), se envía lo guardado.
  useEffect(() => {
    const alVolver = () => {
      if (document.visibilityState === 'visible' && navigator.onLine) void sincronizar()
    }
    window.addEventListener('online', alVolver)
    document.addEventListener('visibilitychange', alVolver)
    return () => {
      window.removeEventListener('online', alVolver)
      document.removeEventListener('visibilitychange', alVolver)
    }
  }, [sincronizar])

  // Con señal pero sin respuesta de Cofianza: se reintenta cada 30 s.
  useEffect(() => {
    if (envio.tipo !== 'sin_red' || !enLinea) return
    const t = setTimeout(() => void sincronizar(), REINTENTO_MS)
    return () => clearTimeout(t)
  }, [envio, enLinea, sincronizar])

  useEffect(
    () => () => {
      if (temporizador.current) clearTimeout(temporizador.current)
    },
    [],
  )

  // La copia guardada solo se muestra a su cuenta: la de la sesión o, sin sesión, la última que entró aquí.
  const detalle = guardado && esDeLaCuenta(guardado.usuario_id, user?.id ?? cuentaSinSesion) ? guardado.detalle : null
  const editable =
    detalle?.estado === 'borrador' && (user ? puedeCapturar(user) : Boolean(guardado?.editable)) && envio.tipo !== 'cerrado'
  // Se corrige la versión cerrada vigente, una vez: si ya tiene corrección, se sigue en esa. Una entrada con otra más
  // nueva ya no se corrige (la API responde HAY_UNA_ENTRADA_MAS_NUEVA).
  const puedeCorregir =
    puedeCapturar(user) &&
    Boolean(detalle) &&
    detalle?.estado !== 'borrador' &&
    detalle?.estado !== 'reemplazado' &&
    !detalle?.correccion &&
    !detalle?.entrada_mas_nueva

  // Con el inventario abierto para capturar, la página queda guardada para abrir sin señal. Se reintenta con cada
  // copia nueva de Cofianza mientras no haya quedado (p. ej. la sesión se renovó después de abrir).
  const copia = guardado?.guardado_en
  useEffect(() => {
    if (!editable || sinConexionLista.current) return
    let vivo = true
    prepararSinConexion(rutaCaptura(id))
      .then((r) => {
        if (r === 'lista') sinConexionLista.current = true
        if (vivo) setSinConexion(r)
      })
      .catch(() => vivo && setSinConexion('no_disponible'))
    void pedirAlmacenamientoPersistente().catch(() => null)
    return () => {
      vivo = false
    }
  }, [editable, id, copia])

  const vista = useMemo(() => (detalle ? armarVista(detalle, cambios, locales) : null), [detalle, cambios, locales])
  // La copia que se muestra, para tomar de ella lo que un cambio no toca.
  const detalleRef = useRef<IInventarioDetalle | null>(null)
  useEffect(() => {
    detalleRef.current = detalle
  })

  const porEnviar = useMemo(
    () => ({
      cambios: cambios.length,
      fotos: locales.filter((f) => f.estado === 'pendiente').length,
      rechazadas: locales.filter((f) => f.estado === 'rechazada').length,
    }),
    [cambios, locales],
  )

  const escribirCambio = useCallback(
    async (c: CambioGuardado) => {
      escrituras.current++
      escribiendo.current.set(c.clave, c)
      ponerCambios([...cambiosRef.current.filter((x) => x.clave !== c.clave), c])
      let fallo: unknown = null
      try {
        await ponerCambio(c)
      } catch (e) {
        fallo = e ?? new Error('No se pudo guardar.')
      }
      // Si mientras tanto se escribió otro del mismo elemento, ese sigue en curso.
      if (escribiendo.current.get(c.clave) === c) escribiendo.current.delete(c.clave)
      if (fallo) {
        toast.error(mensajeGuardado(fallo))
        void releer()
        return
      }
      programarEnvio()
    },
    [ponerCambios, programarEnvio, releer],
  )

  /** Lo último guardado de un elemento, contador o llave (lo de este celular sin enviar o, si no hay, la copia). */
  const ultimo = useCallback(
    <T extends 'elemento' | 'contador' | 'llave'>(tipo: T, hijoId: string) =>
      cambiosRef.current.find(
        (x): x is Extract<CambioGuardado, { tipo: T }> => x.clave === claveCambio(id, tipo, hijoId) && x.tipo === tipo,
      ),
    [id],
  )

  const comparativo = detalle ? esComparativo(detalle.tipo) : false
  const cambiarElemento = useCallback(
    (
      el: ElementoVista,
      cambio: Partial<{
        estado: EstadoElemento
        limpieza: Limpieza
        comparacion: Comparacion
        cantidad: number
        observacion: string | null
        revisado: boolean
      }>,
    ) => {
      // Lo que este cambio no toca sale de lo último guardado, no de lo que mostraba la pantalla al tocar.
      const base = ultimo('elemento', el.id)?.datos ?? el
      const datos = {
        id: el.id,
        estado: cambio.estado ?? base.estado,
        limpieza: cambio.limpieza ?? base.limpieza,
        comparacion: cambio.comparacion ?? base.comparacion ?? null,
        cantidad: cambio.cantidad ?? base.cantidad,
        observacion: cambio.observacion !== undefined ? cambio.observacion : base.observacion,
        revisado: false,
        editado_en: new Date().toISOString(),
      }
      // Revisado = con estado y limpieza (en la SALIDA y la INSPECCION, con su marca frente a la entrada, 7.2);
      // «Sin cambios» lo confirma con lo precargado (3.4).
      datos.revisado =
        cambio.revisado ?? (comparativo ? datos.comparacion !== null : datos.estado !== null && datos.limpieza !== null)
      return escribirCambio({ clave: claveCambio(id, 'elemento', el.id), inventario_id: id, tipo: 'elemento', datos })
    },
    [comparativo, escribirCambio, id, ultimo],
  )

  /** Un contador nuevo (sin `id`) o un cambio de uno: lo que no viene (número de medidor o lectura) queda como estaba. */
  const guardarContador = useCallback(
    (c: { id?: string; tipo: TipoContador; numero_medidor?: string | null; lectura?: number | null }) => {
      const contadorId = c.id ?? crypto.randomUUID()
      const previo = ultimo('contador', contadorId)
      const base = previo?.datos ?? detalleRef.current?.contadores.find((x) => x.id === contadorId)
      return escribirCambio({
        clave: claveCambio(id, 'contador', contadorId),
        inventario_id: id,
        tipo: 'contador',
        creado_en: previo?.creado_en ?? (c.id ? undefined : new Date().toISOString()),
        datos: {
          id: contadorId,
          tipo: c.tipo,
          numero_medidor: c.numero_medidor !== undefined ? c.numero_medidor : (base?.numero_medidor ?? null),
          lectura: c.lectura !== undefined ? c.lectura : (base?.lectura ?? null),
          editado_en: new Date().toISOString(),
        },
      })
    },
    [escribirCambio, id, ultimo],
  )

  /** Un juego de llaves nuevo (sin `id`) o un cambio de uno: lo que no viene (para qué son o cantidad) queda como estaba. */
  const guardarLlave = useCallback(
    (l: { id?: string; tipo: TipoLlave; descripcion?: string | null; cantidad?: number | null }) => {
      const llaveId = l.id ?? crypto.randomUUID()
      const previo = ultimo('llave', llaveId)
      const base = previo?.datos ?? detalleRef.current?.llaves.find((x) => x.id === llaveId)
      return escribirCambio({
        clave: claveCambio(id, 'llave', llaveId),
        inventario_id: id,
        tipo: 'llave',
        creado_en: previo?.creado_en ?? (l.id ? undefined : new Date().toISOString()),
        datos: {
          id: llaveId,
          tipo: l.tipo,
          descripcion: l.descripcion !== undefined ? l.descripcion : (base?.descripcion ?? null),
          cantidad: l.cantidad !== undefined ? l.cantidad : (base?.cantidad ?? null),
          editado_en: new Date().toISOString(),
        },
      })
    },
    [escribirCambio, id, ultimo],
  )

  const quitar = useCallback(
    async (tipo: 'contador' | 'llave', item: { id: string; enServidor: boolean }) => {
      try {
        await quitarHijo(id, tipo, item.id, item.enServidor)
        await releer()
        if (item.enServidor) programarEnvio()
      } catch (e) {
        toast.error(mensajeGuardado(e))
      }
    },
    [id, programarEnvio, releer],
  )

  /** Guarda la foto en el celular. Lanza si no se pudo (la cámara muestra el mensaje). */
  const guardarFoto = useCallback(
    async (n: NuevaFoto) => {
      const foto: FotoGuardada = {
        id: crypto.randomUUID(),
        inventario_id: id,
        destino: n.destino,
        destino_id: n.destino_id,
        sha256: await huellaSha256(n.cuadro.bytes),
        capturada_en: n.capturada_en,
        lat: n.ubicacion.lat,
        lng: n.ubicacion.lng,
        precision: n.ubicacion.precision,
        dispositivo_id: dispositivoId(),
        ancho: n.cuadro.ancho,
        alto: n.cuadro.alto,
        lado_maximo: n.cuadro.lado_maximo,
        miniatura: n.miniatura,
        estado: 'pendiente',
      }
      await guardarFotoNueva(foto, n.cuadro.bytes)
      ponerLocales(await fotosDe(id))
      programarEnvio()
    },
    [id, ponerLocales, programarEnvio],
  )

  const quitarFoto = useCallback(
    async (foto: FotoVista) => {
      try {
        // La que ya llegó a Cofianza (o se está terminando de enviar) se pide quitar allá.
        await quitarFotoGuardada(id, foto.id, foto.estado === 'en_cofianza' || foto.estado === 'enviada')
        await releer()
        programarEnvio()
      } catch (e) {
        toast.error(mensajeGuardado(e))
      }
    },
    [id, programarEnvio, releer],
  )

  /** Descarta el inventario en captura (con conexión). true si quedó descartado. */
  const descartar = useCallback(async (): Promise<boolean> => {
    try {
      await inventariosService.descartar(id)
      await borrarInventarioLocal(id).catch(() => undefined)
      return true
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo descartar el inventario.')
      return false
    }
  }, [id])

  /** Guarda la copia que devolvió Cofianza (al cerrar ya no es editable). */
  const ponerCopia = useCallback(
    async (detalle: IInventarioDetalle) => {
      const usuario = useAuthStore.getState().user
      const nuevo: InventarioGuardado = {
        id,
        usuario_id: usuario?.id ?? null,
        detalle: conservarEnlaces(detalle, enlaces.current),
        editable: puedeCapturar(usuario) && detalle.estado === 'borrador',
        guardado_en: new Date().toISOString(),
      }
      // Esta es más nueva que una que hubiera quedado por mostrar.
      copiaPorMostrar.current = null
      ponerGuardado(nuevo)
      await guardarInventario(nuevo).catch(() => undefined)
    },
    [id, ponerGuardado],
  )

  /**
   * Cierra el inventario (6.1). Antes envía lo guardado: lo que no llegó a Cofianza no queda en lo cerrado, así que con
   * algo sin enviar no se cierra. CAPTACION y ENTRADA llevan la firma (6.2) y la SALIDA la recepción (7.6): se envían a
   * firmar al cerrar. true si quedó cerrado.
   */
  const cerrar = useCallback(async (datos?: { firma?: IFirmaPorEnviar; recepcion?: IRecepcionPorEnviar }): Promise<boolean> => {
    if (!navigator.onLine) {
      toast.error('Para cerrar el inventario necesita conexión.')
      return false
    }
    const fin = await sincronizar()
    if (fin?.tipo !== 'listo') {
      toast.error(mensajeSinCerrar(fin))
      return false
    }
    if (fin.detalle.estado !== 'borrador') {
      toast.info('Este inventario ya estaba cerrado.')
      return false
    }
    try {
      const [cs, fs] = await Promise.all([cambiosDe(id), fotosDe(id)])
      if (cs.length > 0 || fs.length > 0) {
        toast.error(
          fs.some((f) => f.estado === 'rechazada')
            ? 'Antes de cerrarlo, quite las fotos que Cofianza no recibió (con borde rojo) y, si hacen falta, tómelas de nuevo.'
            : 'Todavía hay algo de este celular por enviar. Ciérrelo cuando la línea de arriba diga «Todo enviado a Cofianza».',
        )
        return false
      }
    } catch (e) {
      toast.error(mensajeGuardado(e))
      return false
    }
    try {
      const cerrado = await inventariosService.cerrar(id, datos)
      await ponerCopia(cerrado)
      // El envío a la plataforma de firma sigue en segundo plano: si falla, la API avisa (campana).
      toast.success(
        !datos?.firma && !datos?.recepcion
          ? comparativo
            ? 'Inventario cerrado. Se está generando su PDF.'
            : 'Inventario cerrado.'
          : cerrado.firma?.intento
            ? 'Inventario cerrado. Se está enviando a firmar: si algo falla, le llega un aviso.'
            : 'Inventario cerrado. No se pudo enviar a firmar: reenvíelo desde aquí.',
      )
      return true
    } catch (e) {
      toast.error(mensajeErrorFirma(e, 'No se pudo cerrar el inventario. Intente de nuevo.'))
      // Pendientes que llegaron de otro celular, o ya cerrado desde otro: se trae la copia al día.
      if (e instanceof ApiClientError && e.statusCode === 409) void sincronizar()
      return false
    }
  }, [comparativo, id, ponerCopia, sincronizar])

  /** 6.2: los contratos para elegir el del anexo, los datos del asesor y los del último envío. Lanza si no se pudo. */
  const datosFirma = useCallback((): Promise<IDatosParaFirmar> => inventariosService.datosFirma(id), [id])

  /** «Cambiar datos y reenviar» (6.2): anula el envío vivo y envía otro con los datos corregidos. true si salió. */
  const reenviarFirma = useCallback(
    async (firma: IFirmaPorEnviar): Promise<boolean> => {
      try {
        const detalle = await inventariosService.reenviarFirma(id, firma)
        await ponerCopia(detalle)
        toast.success('Se está enviando a firmar de nuevo: si algo falla, le llega un aviso.')
        return true
      } catch (e) {
        toast.error(mensajeErrorFirma(e, 'No se pudo enviar a firmar. Intente de nuevo.'))
        if (e instanceof ApiClientError && e.statusCode === 409) void sincronizar()
        return false
      }
    },
    [id, ponerCopia, sincronizar],
  )

  /** 7.6: los datos de quien recibe la salida (el asesor) y, para precargar, los del arrendatario. Lanza si no se pudo. */
  const datosRecepcion = useCallback((): Promise<IDatosRecepcion> => inventariosService.datosRecepcion(id), [id])

  /** «Cambiar datos y reenviar» de la SALIDA (7.6): anula el envío vivo y envía otro. true si salió. */
  const reenviarRecepcion = useCallback(
    async (recepcion: IRecepcionPorEnviar): Promise<boolean> => {
      try {
        const detalle = await inventariosService.reenviarRecepcion(id, recepcion)
        await ponerCopia(detalle)
        toast.success('Se está enviando a firmar de nuevo: si algo falla, le llega un aviso.')
        return true
      } catch (e) {
        toast.error(mensajeErrorFirma(e, 'No se pudo enviar a firmar. Intente de nuevo.'))
        if (e instanceof ApiClientError && e.statusCode === 409) void sincronizar()
        return false
      }
    },
    [id, ponerCopia, sincronizar],
  )

  /**
   * Abre un PDF del inventario: el definitivo (8.1), el firmado en la plataforma de firma o el que se envió a firmar.
   * Al pedir el definitivo se trae la copia al día: si no estaba listo, la API lo empieza a generar y la vista cambia.
   */
  const abrirDocumento = useCallback(
    async (cual: CualDocumentoInventario) => {
      try {
        await abrirEnPestana(async () => (await inventariosService.documentoFirma(id, cual)).url)
        if (cual === 'en_firme') void sincronizar()
      } catch (e) {
        if (e instanceof ApiClientError && e.code === 'DOCUMENTO_EN_FIRME_PENDIENTE') {
          toast.info(e.message)
          void sincronizar()
          return
        }
        toast.error(e instanceof Error ? e.message : 'No se pudo abrir el documento. Intente de nuevo.')
      }
    },
    [id, sincronizar],
  )

  /** Borra lo que quedó en este celular de un inventario ya cerrado (no llegó a Cofianza y ya no puede llegar). */
  const borrarLoQueQuedo = useCallback(async (): Promise<boolean> => {
    try {
      const [cs, fs] = await Promise.all([cambiosDe(id), fotosDe(id)])
      await borrarCambiosEnviados(cs)
      await borrarFotos(fs.map((f) => f.id))
      await releer()
      return true
    } catch (e) {
      toast.error(mensajeGuardado(e))
      return false
    }
  }, [id, releer])

  /** Crea la versión que corrige esta (6.1, caso 7) y la abre para capturar. false si no se pudo. */
  const corregir = useCallback(
    async (motivo: string): Promise<boolean> => {
      try {
        const nueva = await inventariosService.corregir(id, motivo)
        // Carga completa: la página de la versión nueva queda guardada entera para abrir sin señal.
        window.location.assign(rutaCaptura(nueva.id))
        return true
      } catch (e) {
        toast.error(e instanceof Error ? e.message : 'No se pudo crear la corrección. Intente de nuevo.')
        if (e instanceof ApiClientError && e.statusCode === 409) void sincronizar()
        return false
      }
    },
    [id, sincronizar],
  )

  /** La sesión se cerró: se sale del todo (si no, el ingreso devuelve al panel) y se vuelve aquí al entrar. */
  const iniciarSesion = useCallback(async () => {
    await authService.logout()
    window.location.assign(`/login?redirect=${encodeURIComponent(rutaCaptura(id))}`)
  }, [id])

  return {
    vista,
    cargando,
    errorCarga,
    editable,
    puedeCorregir,
    /** El asesor de la inmobiliaria (captura, cierra y reenvía a firmar). */
    puedeCapturar: puedeCapturar(user),
    enLinea,
    envio,
    porEnviar,
    sinConexion,
    sincronizar,
    cambiarElemento,
    guardarContador,
    guardarLlave,
    quitarContador: (c: ContadorVista) => quitar('contador', c),
    quitarLlave: (l: LlaveVista) => quitar('llave', l),
    guardarFoto,
    quitarFoto,
    descartar,
    cerrar,
    corregir,
    datosFirma,
    reenviarFirma,
    datosRecepcion,
    reenviarRecepcion,
    abrirDocumento,
    borrarLoQueQuedo,
    iniciarSesion,
  }
}

/** Espera desde la última tecla antes de guardar lo escrito. */
const ESPERA_ESCRITURA_MS = 800

/**
 * Guarda un campo de texto de la captura sin esperar a que se salga de él (con una mano, el asesor puede bloquear el
 * celular o cambiar de aplicación con el teclado abierto): un momento después de la última tecla, al salir del campo y
 * al ocultarse o cerrarse la página. `guardar` compara con lo guardado y no hace nada si no cambió.
 * `programar` va en cada tecla; `ya` al salir del campo.
 */
export function useGuardadoAlEscribir(guardar: () => void): { programar: () => void; ya: () => void } {
  const guardarRef = useRef(guardar)
  useEffect(() => {
    guardarRef.current = guardar
  })
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null)

  const ya = useCallback(() => {
    if (temporizador.current) clearTimeout(temporizador.current)
    temporizador.current = null
    guardarRef.current()
  }, [])

  const programar = useCallback(() => {
    if (temporizador.current) clearTimeout(temporizador.current)
    temporizador.current = setTimeout(ya, ESPERA_ESCRITURA_MS)
  }, [ya])

  useEffect(() => {
    // Solo si quedó algo por guardar (hay una espera en curso).
    const siFalta = () => {
      if (temporizador.current) ya()
    }
    const alOcultar = () => {
      if (document.visibilityState === 'hidden') siFalta()
    }
    document.addEventListener('visibilitychange', alOcultar)
    window.addEventListener('pagehide', siFalta)
    return () => {
      document.removeEventListener('visibilitychange', alOcultar)
      window.removeEventListener('pagehide', siFalta)
      // El campo se va de la pantalla (p. ej. se cerró el espacio) con algo por guardar.
      siFalta()
    }
  }, [ya])

  return { programar, ya }
}
