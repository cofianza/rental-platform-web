'use client'

/**
 * Cobro del inventario (módulo de inventario v1.1, numeral 11 y caso 14): el saldo de inventarios de la inmobiliaria,
 * su compra (uno suelto o el paquete) y la vuelta de la pasarela a la página del inmueble
 * (`?compra_inventario=<id>&status=success|cancelled|failed`).
 */

import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { inventariosService } from '@/services/inventariosService'
import type { ISaldoInventarios } from '@/types/inventario'

const PARAM_COMPRA = 'compra_inventario'
/** Al volver con el pago aprobado, la acreditación puede tardar unos segundos (la confirma la pasarela). */
const INTENTOS_CONFIRMACION = 6
const ESPERA_CONFIRMACION_MS = 3000

interface Retorno {
  compraId: string
  status: string | null
}

/** Lee una sola vez la vuelta de la pasarela (también en el doble montaje de desarrollo, antes de limpiar la URL). */
function leerRetorno(): Retorno | null {
  if (typeof window === 'undefined') return null
  const q = new URLSearchParams(window.location.search)
  const compraId = q.get(PARAM_COMPRA)
  return compraId ? { compraId, status: q.get('status') } : null
}

/** Quita de la URL los datos de la vuelta: recargar la página no repite los avisos. */
function limpiarUrl() {
  const url = new URL(window.location.href)
  if (!url.searchParams.has(PARAM_COMPRA)) return
  url.searchParams.delete(PARAM_COMPRA)
  url.searchParams.delete('status')
  url.searchParams.delete('payment_id')
  url.searchParams.delete('collection_id')
  url.searchParams.delete('collection_status')
  window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`)
}

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** `activo`: solo la inmobiliaria tiene saldo de inventarios (quien solo consulta lo ve, pero no compra). */
export function useCobroInventarios(inmuebleId: string, activo: boolean) {
  const [saldo, setSaldo] = useState<ISaldoInventarios | null>(null)
  const [comprando, setComprando] = useState(false)
  const [retorno] = useState(leerRetorno)

  const cargarSaldo = useCallback(async () => {
    try {
      const s = await inventariosService.saldo()
      setSaldo(s)
      return s
    } catch {
      // Sin el saldo no se muestra la línea; iniciar sigue funcionando (la API dice si hace falta comprar).
      return null
    }
  }, [])

  useEffect(() => {
    if (activo) void cargarSaldo()
  }, [activo, cargarSaldo])

  // Vuelta de la pasarela.
  useEffect(() => {
    if (!retorno || !activo) return
    limpiarUrl()
    let vivo = true
    void (async () => {
      if (retorno.status === 'cancelled') {
        toast.info('No se completó el pago de los inventarios.')
        return
      }
      if (retorno.status === 'failed') {
        toast.error('El pago de los inventarios no fue aprobado. Puede intentarlo de nuevo con otro medio de pago.')
        return
      }
      for (let i = 0; i < INTENTOS_CONFIRMACION && vivo; i++) {
        try {
          const compra = await inventariosService.estadoCompra(retorno.compraId)
          if (!vivo) return
          if (compra.estado === 'completado') {
            void cargarSaldo()
            toast.success(
              compra.saldo === 1
                ? 'Pago confirmado. Tiene 1 inventario disponible.'
                : `Pago confirmado. Tiene ${compra.saldo} inventarios disponibles.`,
            )
            return
          }
          if (compra.estado === 'fallido' || compra.estado === 'cancelado') {
            toast.error('El pago de los inventarios no se completó. Puede intentarlo de nuevo.')
            return
          }
        } catch {
          // Un error de lectura no es un pago fallido: se reintenta y, si sigue, se avisa abajo.
        }
        if (i < INTENTOS_CONFIRMACION - 1) await esperar(ESPERA_CONFIRMACION_MS)
      }
      if (vivo) {
        toast.info('Su pago se está confirmando. Los inventarios aparecerán en unos minutos; recargue la página para verlos.')
        void cargarSaldo()
      }
    })()
    return () => {
      vivo = false
    }
  }, [retorno, activo, cargarSaldo])

  /** Abre el pago en la pasarela (sale de la página). Lanza con el mensaje para la persona si no se pudo. */
  const comprar = useCallback(
    async (cantidad: number) => {
      setComprando(true)
      try {
        const compra = await inventariosService.comprar(cantidad, inmuebleId)
        window.location.assign(compra.checkout_url)
        // Sigue «comprando» hasta que cargue la pasarela: un segundo toque no abre otra compra.
      } catch (e) {
        setComprando(false)
        throw e
      }
    },
    [inmuebleId],
  )

  return { saldo, setSaldo, comprando, comprar, cargarSaldo }
}
