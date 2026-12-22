'use client'

/**
 * Inventario base de un inmueble: lo carga y aplica cada cambio. La API devuelve el inventario completo tras cada
 * escritura, así que lo que se ve es siempre lo guardado. Si la API dice que lo que se ve está viejo (otra persona lo
 * creó, lo borró o quitó un espacio), se vuelve a cargar.
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { ApiClientError } from '@/lib/api'
import { CODIGOS_RECARGAR } from '@/lib/inventarioBase'
import { inventarioBaseService } from '@/services/inventarioBaseService'
import type { ICrearInventarioBase, IInventarioBase, TipoEspacio } from '@/types/inventarioBase'

export function useInventarioBase(inmuebleId: string) {
  const [base, setBase] = useState<IInventarioBase | null>(null)
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  // Solo cuenta la respuesta de la última carga (cambiar de inmueble no deja pintar la del anterior).
  const carga = useRef(0)

  const traer = useCallback(
    (n: number) =>
      inventarioBaseService.obtener(inmuebleId).then(
        (r) => {
          if (n !== carga.current) return
          setBase(r)
          setError(null)
          setCargando(false)
        },
        (err) => {
          if (n !== carga.current) return
          setError(err instanceof Error ? err.message : 'No se pudo cargar el inventario base.')
          setCargando(false)
        },
      ),
    [inmuebleId],
  )

  useEffect(() => {
    void traer(++carga.current)
  }, [traer])

  const cargar = useCallback(() => {
    setCargando(true)
    setError(null)
    return traer(++carga.current)
  }, [traer])

  /** Corre un cambio; true si quedó guardado. */
  const aplicar = useCallback(
    async (
      cambio: () => Promise<IInventarioBase | null>,
      exito?: string | ((b: IInventarioBase | null) => string),
    ): Promise<boolean> => {
      setGuardando(true)
      try {
        const b = await cambio()
        setBase(b)
        // El aviso también lo anuncia el lector de pantalla.
        if (exito) toast.success(typeof exito === 'function' ? exito(b) : exito)
        return true
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'No se pudo guardar el cambio. Intente de nuevo.')
        if (err instanceof ApiClientError && err.code && CODIGOS_RECARGAR.has(err.code)) void cargar()
        return false
      } finally {
        setGuardando(false)
      }
    },
    [cargar],
  )

  return {
    base,
    cargando,
    error,
    guardando,
    recargar: cargar,
    crear: (datos: ICrearInventarioBase) =>
      aplicar(() => inventarioBaseService.crear(inmuebleId, datos), 'Inventario base creado.'),
    borrar: () =>
      aplicar(async () => {
        await inventarioBaseService.borrar(inmuebleId)
        return null
      }, 'Inventario base borrado.'),
    agregarEspacio: (tipo: TipoEspacio, nombre?: string) =>
      aplicar(
        () => inventarioBaseService.agregarEspacio(inmuebleId, tipo, nombre),
        (b) => `Se agregó «${b?.espacios.at(-1)?.nombre ?? 'el espacio'}».`,
      ),
    renombrarEspacio: (espacioId: string, nombre: string) =>
      aplicar(() => inventarioBaseService.renombrarEspacio(inmuebleId, espacioId, nombre), 'Nombre cambiado.'),
    quitarEspacio: (espacioId: string, nombre: string) =>
      aplicar(() => inventarioBaseService.quitarEspacio(inmuebleId, espacioId), `Se quitó «${nombre}».`),
    agregarElemento: (espacioId: string, nombre: string) =>
      aplicar(() => inventarioBaseService.agregarElemento(inmuebleId, espacioId, nombre), `Se agregó «${nombre.trim()}».`),
    renombrarElemento: (elementoId: string, nombre: string) =>
      aplicar(() => inventarioBaseService.renombrarElemento(inmuebleId, elementoId, nombre), 'Nombre cambiado.'),
    /** Sin aviso: el componente lo muestra con «Deshacer». */
    quitarElemento: (elementoId: string) => aplicar(() => inventarioBaseService.quitarElemento(inmuebleId, elementoId)),
  }
}
