/**
 * Prueba sin conexión del inventario (documento técnico v1.1, 2.3 y caso 16): guarda cada foto en el teléfono al
 * tomarla y la sube cuando hay internet. La API recalcula la huella y responde si llegó íntegra.
 */

'use client'

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { ApiClientError } from '@/lib/api'
import { authService } from '@/services/authService'
import { inventarioPruebaService } from '@/services/inventarioPruebaService'
import { useAuthStore } from '@/stores/auth.store'
import {
  borrarSesion,
  dispositivoId,
  fotosDeSesion,
  fueReabierta,
  guardarFoto,
  marcarReabierta,
  nuevaSesion,
  sesionActual,
} from '@/lib/inventarioPrueba/almacen'
import { espacioUsado, paginaGuardada, pedirAlmacenamientoPersistente, prepararSinConexion } from '@/lib/inventarioPrueba/sinConexion'
import type { FotoPrueba } from '@/types/inventarioPrueba'

export interface Ubicacion {
  lat: number
  lng: number
  precision: number
}

/** Por qué no se pudo subir: sin conexión con Cofianza (pasajero), sin sesión de administrador, o con otra cuenta. */
export type AvisoSubida = 'sin_conexion' | 'sin_sesion' | 'no_admin' | null

/** Reintentos solos cuando falla la conexión con Cofianza (justo al quitar el modo avión la red tarda en responder). */
const REINTENTOS = 6
const ESPERA_REINTENTO_MS = 5_000

/** Espera a que AuthProvider termine de revisar la sesión al abrir (máximo 15 s). */
function sesionRevisada(): Promise<void> {
  if (useAuthStore.getState().isInitialized) return Promise.resolve()
  return new Promise((resolve) => {
    let quitar = () => {}
    const fin = setTimeout(() => {
      quitar()
      resolve()
    }, 15_000)
    quitar = useAuthStore.subscribe((s) => {
      if (!s.isInitialized) return
      clearTimeout(fin)
      quitar()
      resolve()
    })
  })
}

async function sesionDeAdministrador(): Promise<'ok' | 'sin_sesion' | 'no_admin' | 'sin_red'> {
  await sesionRevisada()
  // Sin señal al abrir, AuthProvider deja la sesión cerrada pero conserva el token de renovación: al volver la
  // conexión se renueva aquí.
  if (!useAuthStore.getState().accessToken) await authService.refreshToken(false)
  const { accessToken, user } = useAuthStore.getState()
  if (!accessToken) return navigator.onLine && !authService.tieneTokenDeRenovacion() ? 'sin_sesion' : 'sin_red'
  if (!user) return 'sin_sesion'
  return user.rol === 'administrador' ? 'ok' : 'no_admin'
}

function suscribirConexion(avisar: () => void) {
  window.addEventListener('online', avisar)
  window.addEventListener('offline', avisar)
  return () => {
    window.removeEventListener('online', avisar)
    window.removeEventListener('offline', avisar)
  }
}

export function useInventarioPrueba() {
  const [sesionId, setSesionId] = useState<string | null>(null)
  const [fotos, setFotos] = useState<FotoPrueba[]>([])
  const [cargando, setCargando] = useState(true)
  const enLinea = useSyncExternalStore(suscribirConexion, () => navigator.onLine, () => true)
  const [listaSinConexion, setListaSinConexion] = useState<boolean | null>(null)
  const [persistente, setPersistente] = useState<boolean | null>(null)
  const [espacio, setEspacio] = useState<{ usadoMb: number; cuotaMb: number } | null>(null)
  const [subiendo, setSubiendo] = useState(false)
  const [avisoSubida, setAvisoSubida] = useState<AvisoSubida>(null)
  const [error, setError] = useState<string | null>(null)
  const [reabierta, setReabierta] = useState(false)
  const subiendoRef = useRef(false)
  // Copia al día de las fotos para las funciones asíncronas (subir, numerar): cambia siempre junto con el estado.
  const fotosRef = useRef<FotoPrueba[]>([])
  const ponerFotos = useCallback((siguientes: FotoPrueba[]) => {
    fotosRef.current = siguientes
    setFotos(siguientes)
  }, [])

  const actualizarEspacio = useCallback(() => {
    espacioUsado().then(setEspacio).catch(() => setEspacio(null))
  }, [])

  /** Un intento de subir todo lo pendiente. «pasajero»: no hubo conexión con Cofianza y vale la pena reintentar. */
  const intentarSubida = useCallback(async (): Promise<'listo' | 'pasajero' | 'detenido'> => {
    const sesion = await sesionDeAdministrador()
    if (sesion === 'sin_red') return 'pasajero'
    if (sesion !== 'ok') {
      setAvisoSubida(sesion)
      return 'detenido'
    }
    setAvisoSubida(null)
    // Las fotos que se toman mientras sube también entran: se repite hasta que no quede ninguna sin intentar.
    const intentadas = new Set<string>()
    for (;;) {
      const foto = fotosRef.current.find((f) => f.estado === 'pendiente' && !intentadas.has(f.id))
      if (!foto) return 'listo'
      intentadas.add(foto.id)
      let actualizada: FotoPrueba
      try {
        const veredicto = await inventarioPruebaService.subirFoto(foto)
        actualizada = veredicto.coincide
          ? { ...foto, estado: 'recibida', veredicto, motivo: undefined }
          : { ...foto, estado: 'rechazada', veredicto, motivo: 'La huella cambió: la foto llegó distinta a como se tomó.' }
      } catch (e) {
        if (!(e instanceof ApiClientError)) {
          setError(e instanceof Error ? e.message : 'No se pudo subir la foto. Intente de nuevo.')
          return 'detenido'
        }
        if (e.statusCode === 400) {
          actualizada = { ...foto, estado: 'rechazada', motivo: e.message }
        } else if (e.statusCode === 401) {
          setAvisoSubida('sin_sesion')
          return 'detenido'
        } else if (e.statusCode === 403) {
          setAvisoSubida('no_admin')
          return 'detenido'
        } else if (e.statusCode === 0 || e.statusCode === 429 || e.statusCode >= 500) {
          // Sin red, límite de peticiones o falla del servidor: la foto sigue guardada.
          return 'pasajero'
        } else {
          setError(e.message)
          return 'detenido'
        }
      }
      await guardarFoto(actualizada)
      ponerFotos(fotosRef.current.map((f) => (f.id === actualizada.id ? actualizada : f)))
    }
  }, [ponerFotos])

  const subirPendientes = useCallback(async () => {
    if (subiendoRef.current) return
    if (!fotosRef.current.some((f) => f.estado === 'pendiente')) return
    subiendoRef.current = true
    setSubiendo(true)
    setError(null)
    try {
      for (let intento = 0; ; intento++) {
        const resultado = await intentarSubida()
        if (resultado !== 'pasajero') break
        // Sin internet en el teléfono no se insiste: el evento «online» la vuelve a lanzar.
        if (!navigator.onLine) {
          setAvisoSubida(null)
          break
        }
        setAvisoSubida('sin_conexion')
        if (intento >= REINTENTOS) break
        await new Promise((r) => setTimeout(r, ESPERA_REINTENTO_MS))
      }
    } finally {
      subiendoRef.current = false
      setSubiendo(false)
    }
  }, [intentarSubida])

  // Al abrir: las fotos que quedaron en el teléfono, la página guardada para abrir sin señal y el espacio persistente.
  useEffect(() => {
    let vivo = true
    const id = sesionActual()
    fotosDeSesion(id)
      .then((guardadas) => {
        if (!vivo) return
        // Abrir con fotos sin subir es el paso de cerrar y volver a abrir el navegador (2.3).
        if (guardadas.some((f) => f.estado === 'pendiente')) marcarReabierta(id)
        setSesionId(id)
        setReabierta(fueReabierta(id))
        ponerFotos(guardadas)
        if (navigator.onLine) void subirPendientes()
      })
      .catch(() => {
        if (!vivo) return
        setSesionId(id)
        setError('No se pudieron leer las fotos guardadas en el teléfono. Vuelva a abrir la página.')
      })
      .finally(() => vivo && setCargando(false))
    prepararSinConexion()
      .then((lista) => vivo && setListaSinConexion(lista))
      .catch(() => paginaGuardada().then((g) => vivo && setListaSinConexion(g)).catch(() => vivo && setListaSinConexion(false)))
    pedirAlmacenamientoPersistente()
      .then((p) => vivo && setPersistente(p))
      .catch(() => vivo && setPersistente(null))
    actualizarEspacio()

    const alVolver = () => void subirPendientes()
    window.addEventListener('online', alVolver)
    return () => {
      vivo = false
      window.removeEventListener('online', alVolver)
    }
  }, [subirPendientes, actualizarEspacio, ponerFotos])

  /** Guarda en el teléfono la foto recién tomada. Queda escrita antes de mostrarla. */
  const guardarNueva = useCallback(
    async (bytes: ArrayBuffer, sha256: string, ubicacion: Ubicacion | null): Promise<FotoPrueba> => {
      if (!sesionId) throw new Error('La prueba todavía no está lista.')
      const indice = fotosRef.current.reduce((max, f) => Math.max(max, f.indice), 0) + 1
      const foto: FotoPrueba = {
        id: `${sesionId}-${indice}`,
        sesion_id: sesionId,
        indice,
        bytes,
        sha256,
        capturada_en: new Date().toISOString(),
        ...(ubicacion ? { lat: ubicacion.lat, lng: ubicacion.lng, precision: ubicacion.precision } : {}),
        dispositivo_id: dispositivoId(),
        navegador: navigator.userAgent.slice(0, 400),
        tomada_sin_conexion: !navigator.onLine,
        estado: 'pendiente',
      }
      await guardarFoto(foto)
      ponerFotos([...fotosRef.current, foto])
      actualizarEspacio()
      if (navigator.onLine) void subirPendientes()
      return foto
    },
    [sesionId, subirPendientes, actualizarEspacio, ponerFotos],
  )

  /** Borra del teléfono las fotos de esta prueba y empieza otra. */
  const empezarDeNuevo = useCallback(async () => {
    if (sesionId) await borrarSesion(sesionId)
    const id = nuevaSesion()
    setSesionId(id)
    setReabierta(false)
    ponerFotos([])
    setAvisoSubida(null)
    setError(null)
    actualizarEspacio()
  }, [sesionId, actualizarEspacio, ponerFotos])

  return {
    sesionId,
    fotos,
    cargando,
    enLinea,
    listaSinConexion,
    persistente,
    espacio,
    subiendo,
    avisoSubida,
    error,
    reabierta,
    guardarNueva,
    subirPendientes,
    empezarDeNuevo,
  }
}
