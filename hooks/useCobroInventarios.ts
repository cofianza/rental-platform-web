'use client'

/**
 * Cobro del inventario (módulo de inventario v1.1, numeral 11 y caso 14): el saldo de inventarios de la inmobiliaria,
 * su compra (uno suelto o el paquete) y la vuelta de la pasarela a la página del inmueble
 * (`?compra_inventario=<id>&status=success|pending|cancelled|failed`).
 */

import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { inventariosService } from '@/services/inventariosService'
import type { ISaldoInventarios } from '@/types/inventario'

/**
 * El saldo con lo que agrega la API de la revisión 2 (ausente en una anterior): `plazo_salida_dias_habiles`, los días
 * hábiles para iniciar la SALIDA desde el día siguiente a la restitución (7.5).
 */
export type SaldoInventarios = ISaldoInventarios & { plazo_salida_dias_habiles?: number }

const PARAM_COMPRA = 'compra_inventario'
/** Lo que agrega la pasarela a la URL de vuelta (Mercado Pago): se quita junto con el nuestro. */
const PARAMS_PASARELA = [
  'status',
  'payment_id',
  'collection_id',
  'collection_status',
  'external_reference',
  'merchant_order_id',
  'preference_id',
  'payment_type',
  'site_id',
  'processing_mode',
  'merchant_account_id',
]
/** Al volver con el pago aprobado, la acreditación puede tardar unos segundos (la confirma la pasarela). */
const INTENTOS_CONFIRMACION = 6
const ESPERA_CONFIRMACION_MS = 3000

const TEXTO_EN_PROCESO =
  'Su pago quedó en proceso en el medio de pago: puede tardar desde minutos hasta horas según el método. Los inventarios quedan disponibles cuando se confirme; no necesita volver a pagar.'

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
  for (const p of PARAMS_PASARELA) url.searchParams.delete(p)
  // La pestaña Inventario queda en la dirección: al volver de un inventario con «Atrás» se abre esa.
  url.searchParams.set('tab', 'inventario')
  window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`)
}

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** `activo`: solo la inmobiliaria tiene saldo de inventarios (quien solo consulta lo ve, pero no compra). */
export function useCobroInventarios(inmuebleId: string, activo: boolean) {
  const [saldo, setSaldo] = useState<SaldoInventarios | null>(null)
  const [errorSaldo, setErrorSaldo] = useState(false)
  const [comprando, setComprando] = useState(false)
  const [retorno] = useState(leerRetorno)

  const cargarSaldo = useCallback(async () => {
    try {
      const s: SaldoInventarios = await inventariosService.saldo()
      setSaldo(s)
      setErrorSaldo(false)
      return s
    } catch {
      // Iniciar sigue funcionando sin el saldo: la API dice si hace falta comprar.
      setErrorSaldo(true)
      return null
    }
  }, [])

  useEffect(() => {
    if (activo) void cargarSaldo()
  }, [activo, cargarSaldo])

  // Volver con «Atrás» desde la pasarela puede restaurar la página de la caché del navegador con el diálogo «abriendo
  // el pago»: se libera, y el saldo se vuelve a leer (la compra que se dejó a medias sale en proceso).
  useEffect(() => {
    const alMostrar = (e: PageTransitionEvent) => {
      if (!e.persisted) return
      setComprando(false)
      if (activo) void cargarSaldo()
    }
    window.addEventListener('pageshow', alMostrar)
    return () => window.removeEventListener('pageshow', alMostrar)
  }, [activo, cargarSaldo])

  // Vuelta de la pasarela.
  useEffect(() => {
    if (!retorno || !activo) return
    limpiarUrl()
    let vivo = true
    void (async () => {
      if (retorno.status === 'cancelled' || retorno.status === 'failed') {
        // Mercado Pago vuelve por «failed» también cuando la persona abandona el pago: no se afirma un rechazo.
        toast.info('No se completó el pago de los inventarios. Si quiere, inténtelo de nuevo desde «Comprar inventarios».')
        return
      }
      if (retorno.status === 'pending') {
        toast.info(TEXTO_EN_PROCESO, { duration: 12000 })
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
                ? 'Pago confirmado. Tiene 1 inventario disponible: ya puede iniciar el inventario.'
                : `Pago confirmado. Tiene ${compra.saldo} inventarios disponibles: ya puede iniciar el inventario.`,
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
        toast.info(
          'Su pago todavía no se ha confirmado. Los inventarios quedan disponibles en cuanto la pasarela lo confirme; recargue la página más tarde.',
          { duration: 12000 },
        )
        void cargarSaldo()
      }
    })()
    return () => {
      vivo = false
    }
  }, [retorno, activo, cargarSaldo])

  /**
   * Abre el pago en la pasarela (sale de la página). Si el precio cambió desde que se mostró (la Gerencia lo cambió en
   * el panel), no sigue: recarga la oferta para que la persona vea el nuevo. Lanza con el mensaje para la persona.
   */
  const comprar = useCallback(
    async (cantidad: number, totalMostrado: number) => {
      setComprando(true)
      try {
        const compra = await inventariosService.comprar(cantidad, inmuebleId)
        if (compra.cotizacion.total_cop !== totalMostrado) {
          await cargarSaldo()
          throw new Error('El precio de los inventarios cambió. Revise el valor nuevo antes de pagar.')
        }
        window.location.assign(compra.checkout_url)
        // Sigue «comprando» hasta que cargue la pasarela: un segundo toque no abre otra compra.
      } catch (e) {
        setComprando(false)
        throw e
      }
    },
    [inmuebleId, cargarSaldo],
  )

  return { saldo, setSaldo, errorSaldo, comprando, comprar, cargarSaldo, volvioDelPago: retorno !== null }
}
