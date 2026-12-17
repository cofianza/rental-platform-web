'use client'

/**
 * La lista de estudios de quien los gestiona (Adenda 7 §7). La API decide si
 * rige (`vigente`) y qué dice cada fila; aquí se piden el filtro, la búsqueda y
 * la página, y se reenvía el enlace de quien no ha autorizado (§7.4).
 *
 * `estado`: 'cargando' la primera vez; 'apagada' = la página sigue con la lista
 * de siempre (Adenda 7 apagada, una API anterior o la primera lectura falló);
 * 'lista' = la de la adenda.
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { toast } from 'sonner'
import { ApiClientError } from '@/lib/api'
import { apagadaRecordada, recordarApagada } from '@/hooks/useResultadoEstudio'
import { resultadoService } from '@/services/resultadoService'
import { autorizacionService } from '@/services/autorizacionService'
import { creditosEstudiosService, type ISaldoCreditos } from '@/services/creditosEstudiosService'
import { filtroDesdeUrl } from '@/lib/listaResultado'
import type { FiltroLista, IFilaEspera, IListaResultado } from '@/types/listaResultado'

const ESPERA_BUSQUEDA_MS = 300

export function useListaResultados() {
  // Caso 14 de la adenda: «Abrir Estudios → abre en "Requieren su acción"» (salvo un enlace que pide otro filtro).
  const sp = useSearchParams()
  const [filtro, setFiltroEstado] = useState<FiltroLista>(() => filtroDesdeUrl(sp.get('estudio_filtro')))
  const [busqueda, setBusquedaEstado] = useState(() => sp.get('search')?.trim() ?? '')
  const [buscar, setBuscar] = useState(() => sp.get('search')?.trim() ?? '')
  const [page, setPage] = useState(1)
  const [limit, setLimitEstado] = useState(20)
  const [recarga, setRecarga] = useState(0)
  const [estado, setEstado] = useState<'cargando' | 'apagada' | 'lista'>('cargando')
  const [leido, setLeido] = useState<{ clave: string; lista: IListaResultado } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const yaLeyo = useRef(false)

  // La búsqueda se pide al dejar de escribir.
  useEffect(() => {
    const t = setTimeout(() => setBuscar(busqueda.trim()), ESPERA_BUSQUEDA_MS)
    return () => clearTimeout(t)
  }, [busqueda])

  const clave = `${filtro}|${buscar}|${page}|${limit}|${recarga}`
  useEffect(() => {
    if (estado === 'apagada') return
    // Con la adenda apagada la API dice lo mismo a cada visita: se recuerda unos minutos en esta pestaña.
    if (!yaLeyo.current && apagadaRecordada()) {
      setEstado('apagada')
      return
    }
    let vigente = true
    setError(null)
    resultadoService.lista({ filtro, search: buscar, page, limit }).then(
      (r) => {
        if (!vigente) return
        if (!r.vigente) {
          recordarApagada()
          setEstado('apagada')
          return
        }
        yaLeyo.current = true
        setLeido({ clave, lista: r })
        setEstado('lista')
        // La página pedida quedó fuera (la lista se achicó): a la última que hay.
        if (r.filas.length === 0 && page > 1 && r.pagination.totalPages > 0) setPage(r.pagination.totalPages)
      },
      (err) => {
        if (!vigente) return
        // La primera lectura falló (o la API todavía no la tiene): la lista de siempre.
        if (!yaLeyo.current) {
          setEstado('apagada')
          return
        }
        setError(err instanceof Error && err.message ? err.message : 'No se pudo cargar la lista. Inténtelo de nuevo.')
      },
    )
    return () => {
      vigente = false
    }
    // `estado` no: al pasar a 'lista' no se vuelve a pedir.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clave])

  const setFiltro = useCallback((f: FiltroLista) => {
    setFiltroEstado(f)
    setPage(1)
  }, [])
  const setBusqueda = useCallback((s: string) => {
    setBusquedaEstado(s)
    setPage(1)
  }, [])
  const setLimit = useCallback((n: number) => {
    setLimitEstado(n)
    setPage(1)
  }, [])
  const recargar = useCallback(() => setRecarga((n) => n + 1), [])

  // §7.4: reenviar el enlace a quien no ha autorizado. La API vuelve a revisar todo (cartera, reenvíos que quedan…).
  const [reenviando, setReenviando] = useState<string | null>(null)
  const reenviar = useCallback(
    async (fila: IFilaEspera): Promise<boolean> => {
      setReenviando(fila.expediente_id)
      try {
        await autorizacionService.enviarEnlace(fila.expediente_id)
        toast.success(`Le enviamos otra vez el enlace a ${fila.nombre}.`)
        recargar()
        return true
      } catch (err) {
        toast.error(err instanceof Error && err.message ? err.message : 'No se pudo reenviar el enlace. Inténtelo de nuevo.')
        // La fila ya no está como se ve (firmó, se agotaron los reenvíos, cambió de estado): se vuelve a leer.
        if (err instanceof ApiClientError && (err.statusCode === 400 || err.statusCode === 409)) recargar()
        return false
      } finally {
        setReenviando(null)
      }
    },
    [recargar],
  )

  const lista = leido?.lista ?? null
  // Las filas son de otro filtro, búsqueda o página (llegando las nuevas, o porque esa lectura falló).
  const desfasada = estado === 'lista' && !!leido && leido.clave !== clave
  return {
    estado,
    lista,
    /** Se muestran atenuadas: no corresponden al filtro marcado. */
    desfasada,
    /** Y además vienen las nuevas en camino. */
    actualizando: desfasada && !error,
    error,
    filtro,
    setFiltro,
    busqueda,
    setBusqueda,
    buscando: buscar !== '',
    /** Lo que se buscó (la búsqueda ya pedida, no lo que se está escribiendo). */
    buscado: buscar,
    page,
    setPage,
    limit,
    setLimit,
    recargar,
    reenviar,
    reenviando,
  }
}

/** Los cupos de estudio disponibles (el enlace del encabezado). El propietario no tiene cupos: no se pide. */
export function useCuposDisponibles(activo: boolean) {
  const [saldo, setSaldo] = useState<ISaldoCreditos | null>(null)
  const [fallo, setFallo] = useState(false)
  useEffect(() => {
    if (!activo) return
    creditosEstudiosService.getMiSaldo().then(setSaldo, () => setFallo(true))
  }, [activo])
  // P22: lo que se puede gastar (lo que quedó en contra se resta).
  return { disponibles: saldo ? (saldo.saldo_efectivo ?? saldo.saldo_total ?? 0) : null, fallo }
}
