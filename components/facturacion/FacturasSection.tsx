/**
 * FacturasSection - HP-355, HP-357
 * Tabla de facturas con filtros, paginacion y acciones
 */

'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import { useAuthStore } from '@/stores/auth.store'
import { facturacionService } from '@/services/facturacionService'
import { formatCurrency } from '@/lib/constants'
import { archivosDescargables } from '@/lib/archivosFactura'
import { ESTADO_FACTURA_CONFIG, nombreConceptoFactura } from '@/types/facturacion'
import type { IFactura, EstadoFactura } from '@/types/facturacion'
import {
  IconAlertTriangle,
  IconRefresh,
  IconPlus,
  IconSearch,
  IconDownload,
  IconEye,
  IconFileText,
} from '@/components/icons'
import { abrirEnPestana, cn } from '@/lib/utils'
import { SkeletonTable } from '@/components/ui/Skeleton'

// ============================================
// Types
// ============================================

type PageState = 'loading' | 'ready' | 'error' | 'empty'

// ============================================
// Helper: Formatear fecha
// ============================================

function formatDate(dateString: string): string {
  return new Date(dateString).toLocaleDateString('es-CO', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'America/Bogota',
  })
}

// ============================================
// Component
// ============================================

interface FacturasSectionProps {
  /** Lleva a la pestaña "Pendientes de facturación": una factura solo nace de
   *  un pago confirmado, no de un formulario en blanco. Sin este callback no
   *  se pinta el CTA (antes era un botón que solo respondía con un toast de
   *  "disponible cuando el backend esté conectado"). */
  onFacturarPendiente?: () => void
}

export function FacturasSection({ onFacturarPendiente }: FacturasSectionProps = {}) {
  const user = useAuthStore((s) => s.user)
  const isAdmin = user?.rol === 'administrador'
  // La nota crédito la emite Cofianza en Factus: el filtro es de su equipo.
  const puedeVerNotasCredito = isAdmin || user?.rol === 'operador_analista'

  // State
  const [facturas, setFacturas] = useState<IFactura[]>([])
  const [pageState, setPageState] = useState<PageState>('loading')
  // Después de la primera carga los filtros siguen en pantalla mientras se busca: quitarlos cortaría la escritura.
  const [cargoUnaVez, setCargoUnaVez] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')

  // Pagination
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [total, setTotal] = useState(0)
  const limit = 20

  // Filters
  // 'nota_credito': emitidas cuyo pago se reembolsó o cuya compra de créditos se revirtió.
  const [filterEstado, setFilterEstado] = useState<EstadoFactura | 'nota_credito' | ''>('')
  const [filterBusqueda, setFilterBusqueda] = useState('')
  // Lo que se busca: lo escrito, cuando deja de escribir.
  const [busqueda, setBusqueda] = useState('')
  const [filterFechaDesde, setFilterFechaDesde] = useState('')
  const [filterFechaHasta, setFilterFechaHasta] = useState('')

  useEffect(() => {
    const t = setTimeout(() => {
      const limpia = filterBusqueda.trim()
      if (limpia === busqueda) return
      setBusqueda(limpia)
      setPage(1)
    }, 300)
    return () => clearTimeout(t)
  }, [filterBusqueda, busqueda])

  // Fetch facturas. Solo cuenta la última petición: una anterior que llega tarde no reemplaza sus resultados.
  const peticion = useRef(0)
  const fetchFacturas = useCallback(async () => {
    const esta = ++peticion.current
    setPageState('loading')
    setErrorMessage('')

    try {
      const result = await facturacionService.listFacturas({
        page,
        limit,
        estado: filterEstado && filterEstado !== 'nota_credito' ? filterEstado : undefined,
        nota_credito_pendiente: filterEstado === 'nota_credito' || undefined,
        busqueda: busqueda || undefined,
        fecha_desde: filterFechaDesde || undefined,
        fecha_hasta: filterFechaHasta || undefined,
      })

      if (esta !== peticion.current) return
      setFacturas(result.facturas)
      setTotalPages(result.pagination.totalPages)
      setTotal(result.pagination.total)
      setCargoUnaVez(true)
      const conFiltros = Boolean(filterEstado || busqueda || filterFechaDesde || filterFechaHasta)
      setPageState(result.pagination.total === 0 && !conFiltros ? 'empty' : 'ready')
    } catch (err) {
      if (esta !== peticion.current) return
      setErrorMessage(err instanceof Error ? err.message : 'Error al cargar facturas')
      setPageState('error')
    }
  }, [page, limit, filterEstado, busqueda, filterFechaDesde, filterFechaHasta])

  useEffect(() => {
    fetchFacturas()
  }, [fetchFacturas])

  // Handle download
  const handleDownload = async (factura: IFactura, tipo: 'pdf' | 'xml') => {
    try {
      await abrirEnPestana(async () => (await facturacionService.getDownloadUrl(factura.id, tipo)).url)
    } catch {
      toast.error(`Error al descargar ${tipo.toUpperCase()}`)
    }
  }

  // ============================================
  // Render: Loading
  // ============================================
  if (pageState === 'loading' && !cargoUnaVez) {
    return <SkeletonTable filas={6} columnas={7} etiqueta="Cargando facturas…" />
  }

  // ============================================
  // Render: Error
  // ============================================
  const avisoError = (
    <div className="bg-white rounded-lg border border-red-200 p-8 text-center">
      <IconAlertTriangle size={48} className="mx-auto text-red-400 mb-4" />
      <h3 className="text-lg font-medium text-gray-900 mb-2">Error al cargar facturas</h3>
      <p className="text-sm text-gray-500 mb-4">{errorMessage}</p>
      <button
        onClick={fetchFacturas}
        className="inline-flex items-center gap-2 px-4 py-2 bg-primary-700 text-white rounded-lg hover:bg-primary-800 transition-colors"
      >
        <IconRefresh size={18} />
        Reintentar
      </button>
    </div>
  )
  // Después de la primera carga, el error va debajo de los filtros: así se puede corregir lo que se buscó.
  if (pageState === 'error' && !cargoUnaVez) return avisoError

  // ============================================
  // Render: Empty
  // ============================================
  if (pageState === 'empty') {
    return (
      <div className="bg-white rounded-lg border border-gray-200 p-8 text-center">
        <IconFileText size={48} className="mx-auto text-gray-300 mb-4" />
        <h3 className="text-lg font-medium text-gray-900 mb-2">Sin facturas</h3>
        <p className="text-sm text-gray-500 mb-6">
          Las facturas se emiten desde un pago confirmado en la pestaña Pendientes de facturación.
        </p>
        {isAdmin && onFacturarPendiente && (
          <button
            onClick={onFacturarPendiente}
            className="inline-flex items-center gap-2 px-4 py-2 bg-primary-700 text-white rounded-lg hover:bg-primary-800 transition-colors"
          >
            <IconPlus size={18} />
            Facturar un pago pendiente
          </button>
        )}
      </div>
    )
  }

  // ============================================
  // Render: Main Content
  // ============================================
  return (
    <div className="space-y-4">
      {/* Filters */}
      <div className="bg-white rounded-lg border border-gray-200 p-4">
        <div className="flex flex-col sm:flex-row sm:items-center gap-4">
          {/* Search */}
          <div className="relative flex-1">
            <IconSearch size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
            <input
              type="text"
              value={filterBusqueda}
              onChange={(e) => setFilterBusqueda(e.target.value)}
              maxLength={100}
              placeholder="Buscar por número, concepto o receptor..."
              aria-label="Buscar facturas por número, concepto o receptor"
              className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg text-sm focus:border-primary-500 focus:ring-1 focus:ring-primary-500"
            />
          </div>

          {/* Estado filter */}
          <select
            value={filterEstado}
            onChange={(e) => {
              setFilterEstado(e.target.value as EstadoFactura | 'nota_credito' | '')
              setPage(1)
            }}
            aria-label="Estado de la factura"
            className="rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-primary-500 focus:ring-1 focus:ring-primary-500"
          >
            <option value="">Todos los estados</option>
            <option value="solicitada">Solicitada</option>
            <option value="emitida">Emitida</option>
            <option value="cancelada">Cancelada</option>
            {puedeVerNotasCredito && <option value="nota_credito">Nota crédito pendiente</option>}
          </select>

          {/* Date range */}
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1.5 text-xs font-medium text-gray-600">
              Desde
              <input
                type="date"
                value={filterFechaDesde}
                max="2999-12-31"
                onChange={(e) => {
                  setFilterFechaDesde(e.target.value)
                  setPage(1)
                }}
                className="rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-primary-500 focus:ring-1 focus:ring-primary-500"
              />
            </label>
            <label className="flex items-center gap-1.5 text-xs font-medium text-gray-600">
              Hasta
              <input
                type="date"
                value={filterFechaHasta}
                max="2999-12-31"
                onChange={(e) => {
                  setFilterFechaHasta(e.target.value)
                  setPage(1)
                }}
                className="rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-primary-500 focus:ring-1 focus:ring-primary-500"
              />
            </label>
          </div>

          {/* Refresh */}
          <button
            onClick={fetchFacturas}
            disabled={pageState === 'loading'}
            className="p-2 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
            title="Actualizar"
            aria-label="Actualizar facturas"
          >
            <IconRefresh size={18} className={pageState === 'loading' ? 'animate-spin' : ''} />
          </button>

          {/* Admin: ir a la pestaña donde SÍ se puede emitir */}
          {isAdmin && onFacturarPendiente && (
            <button
              onClick={onFacturarPendiente}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-primary-700 text-white text-sm rounded-lg hover:bg-primary-800 transition-colors"
            >
              <IconPlus size={18} />
              Facturar un pago pendiente
            </button>
          )}
        </div>
      </div>

      {filterEstado === 'nota_credito' && facturas.length > 0 && (
        <div className="flex items-start gap-3 p-4 bg-amber-50 border border-amber-200 rounded-lg">
          <IconAlertTriangle size={20} className="text-amber-600 shrink-0 mt-0.5" />
          <p className="text-sm text-amber-800">
            Estas facturas siguen emitidas, pero su pago se reembolsó o su compra de créditos se revirtió.
            Emita la nota crédito de cada una en Factus.
          </p>
        </div>
      )}

      {pageState === 'error' && avisoError}

      {/* Table */}
      <div
        className={cn(
          'bg-white rounded-lg border border-gray-200 overflow-hidden transition-opacity',
          pageState === 'loading' && 'pointer-events-none opacity-60',
          pageState === 'error' && 'hidden',
        )}
        aria-busy={pageState === 'loading'}
      >
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  # Factura
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Fecha
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Concepto
                </th>
                <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Subtotal
                </th>
                <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                  IVA
                </th>
                <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Total
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Estado
                </th>
                <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Acciones
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {facturas.map((factura) => {
                const estadoConfig = ESTADO_FACTURA_CONFIG[factura.estado]
                const archivos = archivosDescargables(factura)

                return (
                  <tr key={factura.id} className="hover:bg-gray-50">
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className="text-sm font-medium text-gray-900">{factura.numero}</span>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-500">
                      {formatDate(factura.fecha)}
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-sm text-gray-900 truncate max-w-xs" title={nombreConceptoFactura(factura.concepto)}>
                        {nombreConceptoFactura(factura.concepto)}
                      </p>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-900 text-right">
                      {formatCurrency(factura.subtotal)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-500 text-right">
                      {formatCurrency(factura.iva)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-sm font-semibold text-gray-900 text-right">
                      {formatCurrency(factura.total)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span
                        className={`inline-flex px-2 py-1 text-xs font-medium rounded-full ${estadoConfig.bg} ${estadoConfig.color}`}
                      >
                        {estadoConfig.label}
                      </span>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-right">
                      <div className="flex items-center justify-end gap-1">
                        {/* Ver detalle */}
                        <Link
                          href={`/facturacion/${factura.id}`}
                          className="inline-flex min-h-10 min-w-10 items-center justify-center text-gray-500 hover:text-primary-600 hover:bg-primary-50 rounded transition-colors"
                          title="Ver detalle"
                          aria-label={`Ver detalle de la factura ${factura.numero}`}
                        >
                          <IconEye size={16} />
                        </Link>

                        {/* Download PDF */}
                        {archivos.pdf && (
                          <button
                            onClick={() => handleDownload(factura, 'pdf')}
                            className="inline-flex min-h-10 min-w-10 items-center justify-center text-gray-500 hover:text-red-600 hover:bg-red-50 rounded transition-colors"
                            title="Descargar PDF"
                            aria-label={`Descargar PDF de la factura ${factura.numero}`}
                          >
                            <IconDownload size={16} />
                          </button>
                        )}

                        {/* Download XML */}
                        {archivos.xml && (
                          <button
                            onClick={() => handleDownload(factura, 'xml')}
                            className="inline-flex min-h-10 min-w-10 items-center justify-center text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded transition-colors"
                            title="Descargar XML"
                            aria-label={`Descargar XML de la factura ${factura.numero}`}
                          >
                            <IconFileText size={16} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        {/* Empty filtered state */}
        <div role="status">
          {facturas.length === 0 && (
            <p className="p-8 text-center text-gray-500">
              {pageState === 'loading' ? 'Buscando…' : 'No se encontraron facturas con los filtros seleccionados.'}
            </p>
          )}
        </div>
      </div>

      {/* Pagination */}
      {totalPages > 1 && pageState !== 'error' && (
        <div className="flex flex-wrap items-center justify-between gap-3 bg-white rounded-lg border border-gray-200 px-4 py-3">
          <p className="text-sm text-gray-500">
            Mostrando {(page - 1) * limit + 1} - {Math.min(page * limit, total)} de {total}
          </p>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page === 1}
              className="px-3 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Anterior
            </button>
            <span className="text-sm text-gray-600">
              {page} / {totalPages}
            </span>
            <button
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page === totalPages}
              className="px-3 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Siguiente
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
