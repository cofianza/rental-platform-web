/**
 * Cuentas de cobro de la tarifa mensual: carga con estado de carga y error.
 * Estado local (no store): la lista no se comparte fuera de su pestaña.
 */

'use client'

import { useCallback, useEffect, useState } from 'react'
import { tarifaCobroService } from '@/services/tarifaCobroService'
import type { ICobroDeContrato, ICuentaCobro, ICuentaCobroDetalle, IDatosTransferencia } from '@/types/tarifaCobro'

function useCarga<T>(cargar: (() => Promise<T>) | null) {
  const [data, setData] = useState<T | null>(null)
  const [cargando, setCargando] = useState(!!cargar)
  const [error, setError] = useState<string | null>(null)

  const recargar = useCallback(async () => {
    if (!cargar) return
    setCargando(true)
    try {
      setData(await cargar())
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No pudimos cargar las cuentas de cobro')
    } finally {
      setCargando(false)
    }
  }, [cargar])

  useEffect(() => {
    recargar()
  }, [recargar])

  return { data, cargando, error, recargar }
}

/** `periodo` AAAA-MM-01, o vacío para todos los meses. */
export function useCuentasCobro(periodo: string) {
  const cargar = useCallback(
    async () => ({ periodo, cuentas: await tarifaCobroService.listarCuentas({ periodo: periodo || undefined }) }),
    [periodo],
  )
  const { data, ...resto } = useCarga<{ periodo: string; cuentas: ICuentaCobro[] }>(cargar)
  // `periodoCargado`: a qué mes corresponden las cuentas mientras llega el siguiente (null = aún no hay).
  return { cuentas: data?.cuentas ?? [], periodoCargado: data?.periodo ?? null, ...resto }
}

export function useCuentaCobro(id: string | null) {
  const cargar = useCallback(() => tarifaCobroService.obtenerCuenta(id!), [id])
  const { data, ...resto } = useCarga<ICuentaCobroDetalle>(id ? cargar : null)
  return { cuenta: id ? data : null, ...resto }
}

/** El cobro de la tarifa de un contrato (ficha del contrato); null = no se pide (rol o contrato sin tarifa). */
export function useCobroDeContrato(contratoId: string | null) {
  const cargar = useCallback(() => tarifaCobroService.cobroDeContrato(contratoId!), [contratoId])
  const { data, recargar } = useCarga<ICobroDeContrato>(contratoId ? cargar : null)
  return { cobro: contratoId ? data : null, recargar }
}

/**
 * Cuenta de Cofianza para pagar por transferencia (titular de la inmobiliaria).
 * Si no se puede leer, no se muestra (la cuenta de cobro en PDF la trae igual).
 */
export function useDatosPagoTarifa(activo: boolean) {
  const cargar = useCallback(() => tarifaCobroService.datosPago(), [])
  const { data } = useCarga<IDatosTransferencia | null>(activo ? cargar : null)
  return activo ? data : null
}

/**
 * Las cuentas del titular para el aviso del Inicio («Tiene un pago pendiente con Cofianza»).
 * null mientras carga, sin titular o si la lectura falla (el aviso no se muestra).
 */
export function usePagosCofianzaPendientes(activo: boolean) {
  const cargar = useCallback(() => tarifaCobroService.listarCuentas(), [])
  const { data } = useCarga<ICuentaCobro[]>(activo ? cargar : null)
  return activo ? data : null
}
