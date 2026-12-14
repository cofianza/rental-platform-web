'use client'

/**
 * Captura de un inventario (módulo de inventario v1.1, numeral 5) que funciona sin conexión (2.2): cada cambio y cada
 * foto se guarda primero en el teléfono y se envía a Cofianza cuando hay señal. Lo que se ve es la última copia de
 * Cofianza con lo guardado encima; lo que falta para cerrar se calcula aquí con las mismas reglas de la API.
 */

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { toast } from 'sonner'
import {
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
import { pendientesDeCierre, rutaCaptura } from '@/lib/inventario/reglas'
import { pedirAlmacenamientoPersistente, prepararSinConexion, type PreparacionSinConexion } from '@/lib/inventario/sinConexion'
import { enviarGuardado, type FinEnvio } from '@/lib/inventario/sincronizar'
import { authService } from '@/services/authService'
import { inventariosService } from '@/services/inventariosService'
import { useAuthStore } from '@/stores/auth.store'
import type { IUser } from '@/types/auth'
import type {
  DestinoFoto,
  EstadoElemento,
  IContadorInventario,
  IElementoInventario,
  IEspacioInventario,
  IFotoInventario,
  IInventarioDetalle,
  ILlaveInventario,
  IPendiente,
  IUbicacion,
  Limpieza,
  TipoContador,
  TipoLlave,
} from '@/types/inventario'

export interface FotoVista {
  id: string
  /** La foto de Cofianza (enlace por una hora) o la miniatura guardada en el teléfono. */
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
  /** Cofianza ya lo tiene (si no, solo existe en el teléfono). */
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
        return { ...c, ...(cambio ? cambio.datos : {}), fotos: fotos(c.fotos, c.id), enServidor: true, sinEnviar: Boolean(cambio) }
      }),
    ...nuevos(contadores, idsContadores).map((c) => ({ ...c.datos, fotos: fotos([], c.datos.id), enServidor: false, sinEnviar: true })),
  ]

  const idsLlaves = new Set(d.llaves.map((l) => l.id))
  const vistaLlaves: LlaveVista[] = [
    ...d.llaves
      .filter((l) => !quitarLlaves.has(l.id))
      .map((l) => {
        const cambio = llaves.get(l.id)
        return { ...l, ...(cambio ? cambio.datos : {}), fotos: fotos(l.fotos, l.id), enServidor: true, sinEnviar: Boolean(cambio) }
      }),
    ...nuevos(llaves, idsLlaves).map((l) => ({ ...l.datos, fotos: fotos([], l.datos.id), enServidor: false, sinEnviar: true })),
  ]

  const pendientes = pendientesDeCierre(
    {
      espacios: espacios.map((e) => ({
        id: e.id,
        nombre: e.nombre,
        fotos: cuentan(e.fotos),
        elementos: e.elementos.map((el) => ({ ...el, fotos: cuentan(el.fotos) })),
      })),
      contadores: vistaContadores.map((c) => ({ ...c, fotos: cuentan(c.fotos) })),
      llaves: vistaLlaves.map((l) => ({ ...l, fotos: cuentan(l.fotos) })),
    },
    d.parametros.fotos_minimas_espacio,
  )

  return { ...d, espacios, contadores: vistaContadores, llaves: vistaLlaves, pendientes }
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
  const fijar = (fotos: IFotoInventario[]) =>
    fotos.map((f) => {
      vistas.add(f.id)
      const previo = enlaces.get(f.id)
      if (previo && ahora - previo.desde < ENLACE_VIGENTE_MS) return { ...f, url: previo.url }
      if (f.url) enlaces.set(f.id, { url: f.url, desde: ahora })
      return f
    })
  const resultado: IInventarioDetalle = {
    ...detalle,
    espacios: detalle.espacios.map((e) => ({
      ...e,
      fotos: fijar(e.fotos),
      elementos: e.elementos.map((el) => ({ ...el, fotos: fijar(el.fotos) })),
    })),
    contadores: detalle.contadores.map((c) => ({ ...c, fotos: fijar(c.fotos) })),
    llaves: detalle.llaves.map((l) => ({ ...l, fotos: fijar(l.fotos) })),
  }
  for (const id of enlaces.keys()) if (!vistas.has(id)) enlaces.delete(id)
  return resultado
}

function mensajeSinCopia(fin: Exclude<FinEnvio, { tipo: 'listo' }>): string {
  switch (fin.tipo) {
    case 'sin_red':
      return 'Sin conexión. Abra este inventario una vez con internet para poder usarlo sin señal.'
    case 'sin_sesion':
      return 'Inicie sesión para ver este inventario.'
    case 'otra_cuenta':
      return 'Este teléfono tiene fotos o cambios de este inventario sin enviar, tomados con otra cuenta. Para no mezclarlos, ingrese con esa cuenta y envíelos primero.'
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

  const ponerGuardado = useCallback((g: InventarioGuardado | null) => {
    usuarioDeLaCopia.current = g?.usuario_id ?? null
    setGuardado(g)
  }, [])

  /** Las fotos del teléfono, con la miniatura lista para mostrar (un enlace por foto, liberado al quitarla). */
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

  const releer = useCallback(async () => {
    const [cs, fs] = await Promise.all([cambiosDe(id), fotosDe(id)])
    setCambios(cs)
    ponerLocales(fs)
  }, [id, ponerLocales])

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
        fin = await enviarGuardado(id, usuarioDeLaCopia.current, () => void releer())
        if (fin.tipo === 'listo') {
          const usuario = useAuthStore.getState().user
          const nuevo: InventarioGuardado = {
            id,
            usuario_id: usuario?.id ?? null,
            detalle: conservarEnlaces(fin.detalle, enlaces.current),
            editable: puedeCapturar(usuario) && fin.detalle.estado === 'borrador',
            guardado_en: new Date().toISOString(),
          }
          await guardarInventario(nuevo)
          ponerGuardado(nuevo)
          setErrorCarga(null)
          await releer()
        }
      } while (fin.tipo === 'listo' && otraVez.current)
      setEnvio(fin.tipo === 'listo' ? { tipo: 'reposo' } : fin)
      // Sin una copia de esta cuenta no hay nada que mostrar: se dice por qué.
      const cuenta = useAuthStore.getState().user?.id ?? cuentaLocal.current
      if (fin.tipo !== 'listo' && !esDeLaCuenta(usuarioDeLaCopia.current, cuenta)) setErrorCarga(mensajeSinCopia(fin))
      return fin
    } catch (e) {
      // Falla del almacenamiento del teléfono: lo guardado sigue ahí.
      setEnvio({ tipo: 'error', mensaje: mensajeGuardado(e) })
      return null
    } finally {
      enviando.current = false
    }
  }, [id, releer, ponerGuardado])

  const programarEnvio = useCallback(() => {
    if (temporizador.current) clearTimeout(temporizador.current)
    temporizador.current = setTimeout(() => {
      temporizador.current = null
      if (navigator.onLine) void sincronizar()
    }, ESPERA_ENVIO_MS)
  }, [sincronizar])

  // Al abrir: lo guardado en el teléfono primero (abre sin señal) y después, con conexión, la copia de Cofianza.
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
        setCambios(cs)
        ponerLocales(fs)
        if (g && esDeLaCuenta(g.usuario_id, useAuthStore.getState().user?.id ?? local)) setCargando(false)
      } catch {
        // Sin almacenamiento en el teléfono (p. ej. navegación privada): solo funciona con conexión.
      }
      await sincronizar()
      if (vivo) setCargando(false)
    })()
    return () => {
      vivo = false
    }
  }, [id, sincronizar, ponerLocales, ponerGuardado])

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
      setCambios((prev) => [...prev.filter((x) => x.clave !== c.clave), c])
      try {
        await ponerCambio(c)
        programarEnvio()
      } catch (e) {
        toast.error(mensajeGuardado(e))
        void releer()
      }
    },
    [programarEnvio, releer],
  )

  const cambiarElemento = useCallback(
    (
      el: ElementoVista,
      cambio: Partial<{ estado: EstadoElemento; limpieza: Limpieza; cantidad: number; observacion: string | null; revisado: boolean }>,
    ) => {
      const datos = {
        id: el.id,
        estado: cambio.estado ?? el.estado,
        limpieza: cambio.limpieza ?? el.limpieza,
        cantidad: cambio.cantidad ?? el.cantidad,
        observacion: cambio.observacion !== undefined ? cambio.observacion : el.observacion,
        revisado: false,
        editado_en: new Date().toISOString(),
      }
      // Revisado = con estado y limpieza; «Sin cambios» lo confirma con lo precargado (3.4).
      datos.revisado = cambio.revisado ?? (datos.estado !== null && datos.limpieza !== null)
      return escribirCambio({ clave: claveCambio(id, 'elemento', el.id), inventario_id: id, tipo: 'elemento', datos })
    },
    [escribirCambio, id],
  )

  const guardarContador = useCallback(
    (c: { id?: string; tipo: TipoContador; numero_medidor: string | null; lectura: number | null }) => {
      const contadorId = c.id ?? crypto.randomUUID()
      const previo = cambios.find((x) => x.clave === claveCambio(id, 'contador', contadorId))
      return escribirCambio({
        clave: claveCambio(id, 'contador', contadorId),
        inventario_id: id,
        tipo: 'contador',
        creado_en: previo?.creado_en ?? (c.id ? undefined : new Date().toISOString()),
        datos: { id: contadorId, tipo: c.tipo, numero_medidor: c.numero_medidor, lectura: c.lectura, editado_en: new Date().toISOString() },
      })
    },
    [cambios, escribirCambio, id],
  )

  const guardarLlave = useCallback(
    (l: { id?: string; tipo: TipoLlave; descripcion: string | null; cantidad: number }) => {
      const llaveId = l.id ?? crypto.randomUUID()
      const previo = cambios.find((x) => x.clave === claveCambio(id, 'llave', llaveId))
      return escribirCambio({
        clave: claveCambio(id, 'llave', llaveId),
        inventario_id: id,
        tipo: 'llave',
        creado_en: previo?.creado_en ?? (l.id ? undefined : new Date().toISOString()),
        datos: { id: llaveId, tipo: l.tipo, descripcion: l.descripcion, cantidad: l.cantidad, editado_en: new Date().toISOString() },
      })
    },
    [cambios, escribirCambio, id],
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

  /** Guarda la foto en el teléfono. Lanza si no se pudo (la cámara muestra el mensaje). */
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
    iniciarSesion,
  }
}
