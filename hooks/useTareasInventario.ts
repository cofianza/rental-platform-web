'use client'

/**
 * Tareas de inventario (módulo de inventario v1.1, numeral 9), la lista de inventarios con filtros (10.2) y el
 * indicador de daños (10.3). La API decide qué tarea hay, su plazo y quién la ve; aquí se cargan y se cambian.
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { ApiClientError } from '@/lib/api'
import { abrirEnPestana } from '@/lib/utils'
import { expedienteService } from '@/services/expedienteService'
import { inventariosService } from '@/services/inventariosService'
import type { IInmobiliariaFiltro } from '@/types/expediente'
import type {
  CambioTareaInventario,
  IFiltrosListaInventarios,
  IFiltrosTareasInventario,
  IIndicadorDanos,
  IInventarioDeLista,
  IPagina,
  IPersonaInventario,
  ITareaInventario,
} from '@/types/inventario'

const mensaje = (e: unknown, porDefecto: string) => (e instanceof Error && e.message ? e.message : porDefecto)

/** Carga una vez por cada `clave` distinta; solo cuenta la respuesta de la última. */
function useCarga<T>(clave: string, cargarFn: () => Promise<T>, activo = true) {
  const [datos, setDatos] = useState<T | null>(null)
  const [cargando, setCargando] = useState(activo)
  const [error, setError] = useState<string | null>(null)
  const n = useRef(0)
  const fn = useRef(cargarFn)
  // Antes que el efecto que carga (mismo orden en que se declaran): carga con los filtros de este render.
  useEffect(() => {
    fn.current = cargarFn
  })

  const cargar = useCallback(() => {
    const yo = ++n.current
    setCargando(true)
    setError(null)
    return fn.current().then(
      (r) => {
        if (yo !== n.current) return
        setDatos(r)
        setCargando(false)
      },
      (e) => {
        if (yo !== n.current) return
        setError(mensaje(e, 'No se pudo cargar. Intente de nuevo.'))
        setCargando(false)
      },
    )
  }, [])

  useEffect(() => {
    if (activo) void cargar()
  }, [clave, activo, cargar])

  return { datos, setDatos, cargando, error, cargar }
}

/**
 * 10.1 y 9.2: las tareas del inmueble y sus cambios (responsable, «No aplica», reabrir). Las personas que pueden ser
 * responsables se piden solo si se van a mostrar (`conResponsables`: quien gestiona).
 */
export function useTareasInmueble(inmuebleId: string, conResponsables: boolean) {
  const tareas = useCarga(`tareas:${inmuebleId}`, () => inventariosService.tareasDelInmueble(inmuebleId))
  const personas = useCarga(`responsables:${inmuebleId}`, () => inventariosService.responsables(inmuebleId), conResponsables)
  // Las tareas que se están guardando (una por fila: cambiar dos seguidas no rehabilita la otra antes de tiempo).
  const [cambiando, setCambiando] = useState<ReadonlySet<string>>(() => new Set())
  const { setDatos, cargar } = tareas

  /** Aplica el cambio y deja la tarea como la devolvió la API. Lanza con el mensaje para la persona. */
  const cambiar = useCallback(
    async (tareaId: string, cambio: CambioTareaInventario) => {
      setCambiando((prev) => new Set(prev).add(tareaId))
      try {
        const nueva = await inventariosService.cambiarTarea(tareaId, cambio)
        setDatos((prev) => (prev ?? []).map((t) => (t.id === tareaId ? nueva : t)))
      } catch (e) {
        // Otra persona la cambió o ya se cumplió: se recarga para que se vea cómo quedó.
        if (e instanceof ApiClientError && (e.statusCode === 409 || e.statusCode === 404)) void cargar()
        throw new Error(mensaje(e, 'No se pudo guardar el cambio. Intente de nuevo.'))
      } finally {
        setCambiando((prev) => {
          const sig = new Set(prev)
          sig.delete(tareaId)
          return sig
        })
      }
    },
    [setDatos, cargar],
  )

  return {
    tareas: tareas.datos ?? [],
    cargando: tareas.cargando,
    error: tareas.error,
    cargar: tareas.cargar,
    responsables: personas.datos ?? [],
    cargandoResponsables: personas.cargando,
    errorResponsables: personas.error,
    cargarResponsables: personas.cargar,
    cambiando,
    cambiar,
  }
}

/** 9.5: las tareas de la cartera, con su filtro y su página. */
export function useTareasCartera(filtros: IFiltrosTareasInventario) {
  const r = useCarga<IPagina<ITareaInventario>>(JSON.stringify(filtros), () => inventariosService.tareas(filtros))
  return { pagina: r.datos, cargando: r.cargando, error: r.error, cargar: r.cargar }
}

/** 10.2: los inventarios de la cartera con filtros, y quiénes los iniciaron (para el filtro por asesor). */
export function useListaInventarios(filtros: IFiltrosListaInventarios) {
  const r = useCarga<IPagina<IInventarioDeLista>>(JSON.stringify(filtros), () => inventariosService.lista(filtros))
  const asesores = useCarga<IPersonaInventario[]>('asesores', () => inventariosService.asesores())
  return {
    pagina: r.datos,
    cargando: r.cargando,
    error: r.error,
    cargar: r.cargar,
    asesores: asesores.datos ?? [],
    errorAsesores: asesores.error,
    cargarAsesores: asesores.cargar,
  }
}

/** 10.3: el indicador de daños por inmobiliaria (solo Cofianza: `activo`). */
export function useIndicadorInventarios(activo: boolean) {
  const r = useCarga<IIndicadorDanos>('indicador', () => inventariosService.indicador(), activo)
  return { indicador: r.datos, cargando: r.cargando, error: r.error, cargar: r.cargar }
}

/** Cofianza: las inmobiliarias para el filtro de la lista (las mismas del filtro de estudios). */
export function useInmobiliariasFiltro(activo: boolean) {
  const r = useCarga<IInmobiliariaFiltro[]>('inmobiliarias', () => expedienteService.getInmobiliariasFiltro(), activo)
  return { inmobiliarias: r.datos ?? [], error: r.error, cargar: r.cargar }
}

/** 8.1: abre el PDF del inventario (el definitivo, o el comparativo de una salida o inspección; enlace de 10 minutos). */
export function useAbrirPdfInventario() {
  const [abriendo, setAbriendo] = useState<string | null>(null)
  const abrir = useCallback(async (id: string) => {
    setAbriendo(id)
    try {
      await abrirEnPestana(async () => (await inventariosService.documentoFirma(id, 'en_firme')).url)
    } catch (e) {
      toast.error(mensaje(e, 'No se pudo abrir el documento. Intente de nuevo.'))
    } finally {
      setAbriendo(null)
    }
  }, [])
  return { abriendo, abrir }
}
