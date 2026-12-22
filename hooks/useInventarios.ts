'use client'

/**
 * Inventarios de un inmueble (módulo de inventario v1.1, numeral 4): la lista y el inicio de uno nuevo. Para iniciar
 * hace falta la ubicación del celular (5.4, caso 2): sin permiso no se crea nada. También dice cuáles tienen algo sin
 * enviar en este celular (la captura solo envía con su página abierta).
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { inventariosConPendientes } from '@/lib/inventario/almacen'
import { ErrorUbicacionAlIniciar, textoUbicacionAlIniciar, ubicacionActual } from '@/lib/inventario/camara'
import { esDeLaCuenta } from '@/lib/inventario/cuenta'
import { abrirEnPestana } from '@/lib/utils'
import { useAuthStore } from '@/stores/auth.store'
import { inventariosService } from '@/services/inventariosService'
import type { IInventarioResumen, TipoQueSeInicia } from '@/types/inventario'

export function useInventarios(inmuebleId: string) {
  const [inventarios, setInventarios] = useState<IInventarioResumen[]>([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [creando, setCreando] = useState(false)
  const [buscandoUbicacion, setBuscandoUbicacion] = useState(false)
  const [sinEnviar, setSinEnviar] = useState<Set<string>>(new Set())
  const usuarioId = useAuthStore((s) => s.user?.id)
  // Solo cuenta la respuesta de la última carga.
  const carga = useRef(0)

  const traer = useCallback(
    (n: number) =>
      inventariosService.listar(inmuebleId).then(
        (r) => {
          if (n !== carga.current) return
          setInventarios(r)
          setError(null)
          setCargando(false)
        },
        (err) => {
          if (n !== carga.current) return
          setError(err instanceof Error ? err.message : 'No se pudieron cargar los inventarios.')
          setCargando(false)
        },
      ),
    [inmuebleId],
  )

  useEffect(() => {
    void traer(++carga.current)
  }, [traer])

  // Lo que esta cuenta dejó sin enviar en este celular (sin almacenamiento, nada).
  useEffect(() => {
    let vivo = true
    inventariosConPendientes().then(
      (lista) => vivo && setSinEnviar(new Set(lista.filter((i) => esDeLaCuenta(i.usuario_id, usuarioId)).map((i) => i.id))),
      () => undefined,
    )
    return () => {
      vivo = false
    }
  }, [usuarioId])

  const cargar = useCallback(() => {
    setCargando(true)
    setError(null)
    return traer(++carga.current)
  }, [traer])

  /**
   * Inicia un inventario y devuelve su id. Lanza con el mensaje para la persona si no se pudo. La SALIDA lleva la fecha
   * en que se restituyó el inmueble (7.5).
   */
  const crear = useCallback(
    async (tipo: TipoQueSeInicia, fechaRestitucion?: string): Promise<string> => {
      setCreando(true)
      try {
        setBuscandoUbicacion(true)
        const ubicacion = await ubicacionActual()
          .catch((e) => {
            throw new ErrorUbicacionAlIniciar(textoUbicacionAlIniciar(e instanceof Error ? e.message : ''))
          })
          .finally(() => setBuscandoUbicacion(false))
        const detalle = await inventariosService.crear({
          inmueble_id: inmuebleId,
          tipo,
          ubicacion,
          ...(tipo === 'salida' && fechaRestitucion ? { fecha_restitucion: fechaRestitucion } : {}),
        })
        // Sigue «creando» hasta que la página de captura cargue: un segundo toque no inicia otro.
        return detalle.id
      } catch (e) {
        setCreando(false)
        throw e
      }
    },
    [inmuebleId],
  )

  /** 8.1 y 10.1: abre el PDF definitivo (o el comparativo de una salida o inspección) de la lista (enlace de 10 minutos). */
  const abrirDocumento = useCallback(async (id: string) => {
    try {
      await abrirEnPestana(async () => (await inventariosService.documentoFirma(id, 'en_firme')).url)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo abrir el documento. Intente de nuevo.')
    }
  }, [])

  return { inventarios, cargando, error, creando, buscandoUbicacion, sinEnviar, cargar, crear, abrirDocumento }
}
