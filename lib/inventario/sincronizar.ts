/**
 * Envío a Cofianza de lo guardado en el celular (módulo de inventario v1.1, 2.2): primero los cambios (crean los
 * contadores y llaves a los que van las fotos), después las fotos una por una y al final la copia al día del
 * inventario. Lo que no se pudo enviar queda guardado para el siguiente intento.
 *
 * Lo enviado se borra del celular solo cuando ya se guardó una copia de Cofianza que lo trae: la pantalla se arma con la
 * copia y lo guardado encima, y si lo enviado se borrara antes, mostraría un momento los valores de antes (y lo que se
 * tocara en ese rato saldría con ellos).
 */

import { ApiClientError } from '@/lib/api'
import { authService } from '@/services/authService'
import { inventariosService } from '@/services/inventariosService'
import { useAuthStore } from '@/stores/auth.store'
import type { ICambiosInventario, IInventarioDetalle } from '@/types/inventario'
import { contarDescartados } from './reglas'
import {
  borrarCambiosEnviados,
  borrarFotos,
  borrarInventarioLocal,
  bytesDeFoto,
  cambiosDe,
  fotosDe,
  marcarFoto,
  type CambioGuardado,
} from './almacen'

/** Los topes de un envío de la API. */
const ELEMENTOS_POR_ENVIO = 300
const FOTOS_QUITAR_POR_ENVIO = 100

export type FinEnvio =
  /** `descartados`: elementos, contadores o llaves que otro celular cambió después que este (quedó lo de ese). */
  | { tipo: 'listo'; detalle: IInventarioDetalle; descartados: number }
  /** Sin conexión con Cofianza (o la API ocupada): se reintenta después. */
  | { tipo: 'sin_red' }
  | { tipo: 'sin_sesion' }
  /** Lo guardado sin enviar es de otra cuenta: no se envía con esta. */
  | { tipo: 'otra_cuenta' }
  /**
   * El inventario ya no se puede editar (se cerró, se descartó o ya no está al alcance de esta cuenta). Si se cerró
   * desde otro celular mientras este tenía algo por enviar, trae la copia de Cofianza para mostrarlo como quedó.
   */
  | { tipo: 'cerrado'; mensaje: string; detalle?: IInventarioDetalle }
  | { tipo: 'error'; mensaje: string }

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

/**
 * Sin señal al abrir, AuthProvider deja la sesión cerrada pero conserva el token de renovación: al volver la conexión
 * se renueva aquí.
 */
export async function asegurarSesion(): Promise<'ok' | 'sin_sesion' | 'sin_red'> {
  await sesionRevisada()
  if (!useAuthStore.getState().accessToken) await authService.refreshToken(false)
  if (useAuthStore.getState().accessToken) return 'ok'
  return navigator.onLine && !authService.tieneTokenDeRenovacion() ? 'sin_sesion' : 'sin_red'
}

/** Cómo se clasifica un error de la API para seguir, parar o reintentar. */
function clasificar(e: unknown): FinEnvio | null {
  // Falla del almacenamiento del celular (o algo que no es de Cofianza): lo guardado sigue ahí.
  if (!(e instanceof ApiClientError)) {
    return { tipo: 'error', mensaje: 'No se pudo leer lo guardado en el celular. Vuelva a intentarlo; nada se perdió.' }
  }
  if (e.statusCode === 0 || e.statusCode === 429 || e.statusCode >= 500) return { tipo: 'sin_red' }
  if (e.statusCode === 401) return { tipo: 'sin_sesion' }
  if (e.code === 'INVENTARIO_NO_EDITABLE') return { tipo: 'cerrado', mensaje: 'Este inventario ya no está en captura.' }
  if (e.code === 'INVENTARIO_NO_ENCONTRADO' || e.statusCode === 404) {
    return { tipo: 'cerrado', mensaje: 'Este inventario se descartó o ya no está a su alcance.' }
  }
  if (e.code === 'PERFIL_PERSONAL_INCOMPLETO') {
    return { tipo: 'error', mensaje: 'Complete sus datos personales en Mi cuenta para poder enviar. Lo guardado sigue en este celular.' }
  }
  if (e.statusCode === 403) return { tipo: 'cerrado', mensaje: 'Su cuenta ya no puede cambiar este inventario.' }
  return null
}

/** Se cerró mientras había algo por enviar: se trae igual la copia (si no se puede, sin ella). */
async function conLaCopia(id: string, fin: FinEnvio, e: unknown): Promise<FinEnvio> {
  if (fin.tipo !== 'cerrado' || !(e instanceof ApiClientError) || e.code !== 'INVENTARIO_NO_EDITABLE') return fin
  try {
    return { ...fin, detalle: await inventariosService.obtener(id) }
  } catch {
    return fin
  }
}

/** Los cambios guardados, en envíos que respetan los topes de la API. */
export function armarEnvios(cambios: CambioGuardado[]): Array<{ cuerpo: ICambiosInventario; incluidos: CambioGuardado[] }> {
  const de = <T extends CambioGuardado['tipo']>(tipo: T) =>
    cambios.filter((c): c is Extract<CambioGuardado, { tipo: T }> => c.tipo === tipo)
  const elementos = de('elemento')
  const quitarFotos = de('quitar_foto')
  const primero = [...de('contador'), ...de('llave'), ...de('quitar_contador'), ...de('quitar_llave')]
  const vueltas = Math.max(
    1,
    Math.ceil(elementos.length / ELEMENTOS_POR_ENVIO),
    Math.ceil(quitarFotos.length / FOTOS_QUITAR_POR_ENVIO),
  )
  const envios: Array<{ cuerpo: ICambiosInventario; incluidos: CambioGuardado[] }> = []
  for (let i = 0; i < vueltas; i++) {
    const els = elementos.slice(i * ELEMENTOS_POR_ENVIO, (i + 1) * ELEMENTOS_POR_ENVIO)
    const fotos = quitarFotos.slice(i * FOTOS_QUITAR_POR_ENVIO, (i + 1) * FOTOS_QUITAR_POR_ENVIO)
    const otros = i === 0 ? primero : []
    const incluidos = [...els, ...otros, ...fotos]
    if (incluidos.length === 0) continue
    envios.push({
      incluidos,
      cuerpo: {
        elementos: els.map((c) => c.datos),
        // `nuevo`: creado en este celular (lleva `creado_en`). Sin la marca, la API no revive uno que otro celular quitó.
        contadores: otros.flatMap((c) => (c.tipo === 'contador' ? [{ ...c.datos, nuevo: c.creado_en !== undefined }] : [])),
        llaves: otros.flatMap((c) => (c.tipo === 'llave' ? [{ ...c.datos, nuevo: c.creado_en !== undefined }] : [])),
        quitar: {
          contadores: otros.flatMap((c) => (c.tipo === 'quitar_contador' ? [c.datos.id] : [])),
          llaves: otros.flatMap((c) => (c.tipo === 'quitar_llave' ? [c.datos.id] : [])),
          fotos: fotos.map((c) => c.datos.id),
        },
      },
    })
  }
  return envios
}

/** Lo que la pantalla hace con cada avance del envío. */
export interface AvisosEnvio {
  /**
   * Guarda en el celular la copia al día que trajo Cofianza (con lo enviado ya adentro). Se llama antes de borrar lo
   * enviado; la pantalla la muestra en el siguiente `refrescar`.
   */
  guardarCopia: (detalle: IInventarioDetalle) => Promise<void>
  /** Lo guardado cambió (copia, cambios o fotos): la pantalla se arma de nuevo con todo, de una vez. */
  refrescar: () => Promise<void>
}

/**
 * Envía lo guardado del inventario `id`. Nunca borra algo del celular que Cofianza no haya recibido, salvo la foto de
 * un elemento, contador o llave que ya no existe.
 */
export async function enviarGuardado(id: string, usuarioDeLaCopia: string | null, avisos: AvisosEnvio): Promise<FinEnvio> {
  if (!navigator.onLine) return { tipo: 'sin_red' }
  const sesion = await asegurarSesion()
  if (sesion !== 'ok') return { tipo: sesion }

  const usuario = useAuthStore.getState().user?.id
  if (usuarioDeLaCopia && usuario && usuario !== usuarioDeLaCopia) {
    const [cambios, fotos] = await Promise.all([cambiosDe(id), fotosDe(id)])
    if (cambios.length > 0 || fotos.some((f) => f.estado !== 'enviada')) return { tipo: 'otra_cuenta' }
    // Solo era la copia de consulta de otra cuenta: se empieza de cero con esta.
    await borrarInventarioLocal(id)
  }

  let copia: IInventarioDetalle | null = null
  let descartados = 0
  const enviados: CambioGuardado[] = []
  for (const envio of armarEnvios(await cambiosDe(id))) {
    try {
      descartados += contarDescartados(await inventariosService.enviarCambios(id, envio.cuerpo))
    } catch (e) {
      // Lo ya enviado en este intento sigue guardado: se reenvía en el siguiente (Cofianza lo toma igual).
      const fin = clasificar(e)
      return fin ? conLaCopia(id, fin, e) : { tipo: 'error', mensaje: e instanceof Error ? e.message : 'No se pudieron enviar los cambios.' }
    }
    enviados.push(...envio.incluidos)
  }
  if (enviados.length > 0) {
    try {
      copia = await inventariosService.obtener(id)
      await avisos.guardarCopia(copia)
    } catch (e) {
      return clasificar(e) ?? { tipo: 'error', mensaje: e instanceof Error ? e.message : 'No se pudo leer el inventario.' }
    }
    // Salvo los que se volvieron a cambiar mientras tanto (esos salen en el siguiente envío).
    await borrarCambiosEnviados(enviados)
    await avisos.refrescar()
  }

  const pendientes = (await fotosDe(id)).filter((f) => f.estado === 'pendiente')
  pendientes.sort((a, b) => a.capturada_en.localeCompare(b.capturada_en))
  let subidas = 0
  for (const foto of pendientes) {
    const bytes = await bytesDeFoto(foto.id)
    if (!bytes) {
      await marcarFoto(foto.id, 'rechazada', 'La foto no quedó guardada en el celular. Tómela de nuevo.')
      await avisos.refrescar()
      continue
    }
    try {
      await inventariosService.subirFoto(
        id,
        {
          id: foto.id,
          destino: foto.destino,
          destino_id: foto.destino_id,
          sha256: foto.sha256,
          capturada_en: foto.capturada_en,
          lat: foto.lat,
          lng: foto.lng,
          precision: foto.precision,
          dispositivo_id: foto.dispositivo_id,
          lado_maximo: foto.lado_maximo,
        },
        new Blob([bytes], { type: 'image/jpeg' }),
      )
      // Queda su miniatura (marcada enviada) hasta que llegue la copia de Cofianza con ella.
      await marcarFoto(foto.id, 'enviada')
      subidas++
    } catch (e) {
      const fin = clasificar(e)
      if (fin) return conLaCopia(id, fin, e)
      const error = e as ApiClientError
      // El elemento, contador o llave de la foto ya no existe: la foto no tiene a dónde ir.
      if (error.code === 'DESTINO_NO_ENCONTRADO') await borrarFotos([foto.id])
      else await marcarFoto(foto.id, 'rechazada', error.message)
    }
    await avisos.refrescar()
  }

  try {
    // Sin nada enviado (o solo cambios, ya con su copia) no hace falta pedirla de nuevo.
    if (!copia || subidas > 0) {
      copia = await inventariosService.obtener(id)
      await avisos.guardarCopia(copia)
    }
    // Las enviadas ya están en la copia de Cofianza (o se quitaron allá): no hace falta guardarlas más.
    const enviadas = (await fotosDe(id)).filter((f) => f.estado === 'enviada').map((f) => f.id)
    await borrarFotos(enviadas)
    await avisos.refrescar()
    return { tipo: 'listo', detalle: copia, descartados }
  } catch (e) {
    return clasificar(e) ?? { tipo: 'error', mensaje: e instanceof Error ? e.message : 'No se pudo leer el inventario.' }
  }
}
