/**
 * Página de reporte: Volumen de Expedientes
 * HP-360: Creados vs cerrados por periodo con gráfico de barras y tabla resumen
 */
'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import { PageHeader, ExportButton } from '@/components/ui'
import { IconArrowLeft } from '@/components/icons'
import {
  reporteService,
  type VolumenData,
  type VolumenPeriodo,
  type VolumenFilters,
} from '@/services/reporteService'

// ============================================
// ESTADOS DE EXPEDIENTES
// ============================================

const ESTADOS_EXPEDIENTE = [
  { value: '', label: 'Todos los estados' },
  { value: 'borrador', label: 'Borrador' },
  { value: 'en_revision', label: 'En revisión' },
  { value: 'aprobado', label: 'Aprobado' },
  { value: 'rechazado', label: 'No aprobado' },
  { value: 'cancelado', label: 'Cancelado' },
  { value: 'finalizado', label: 'Finalizado' },
]

// ============================================
// BAR CHART (SVG)
// ============================================

function BarChart({ data }: { data: VolumenPeriodo[] }) {
  if (data.length === 0) return null

  const maxValue = Math.max(...data.flatMap((d) => [d.creados, d.cerrados]), 1)
  const barWidth = Math.max(20, Math.min(40, 600 / (data.length * 2 + data.length)))
  const chartHeight = 200
  const chartWidth = data.length * (barWidth * 2 + barWidth) + barWidth

  return (
    <div className="overflow-x-auto">
      <svg
        viewBox={`0 0 ${chartWidth} ${chartHeight + 40}`}
        className="w-full min-w-[400px]"
        style={{ maxHeight: 280 }}
      >
        {data.map((d, i) => {
          const x = i * (barWidth * 2 + barWidth) + barWidth / 2
          const hCreados = (d.creados / maxValue) * chartHeight
          const hCerrados = (d.cerrados / maxValue) * chartHeight
          return (
            <g key={i}>
              <rect
                x={x}
                y={chartHeight - hCreados}
                width={barWidth}
                height={hCreados}
                fill="#059669"
                rx={2}
              />
              <rect
                x={x + barWidth + 2}
                y={chartHeight - hCerrados}
                width={barWidth}
                height={hCerrados}
                fill="#ea580c"
                rx={2}
              />
              <text
                x={x + barWidth}
                y={chartHeight + 16}
                textAnchor="middle"
                fontSize="9"
                fill="#6b7280"
              >
                {d.periodo.split(' ')[0].slice(0, 3)}
              </text>
              {d.creados > 0 && (
                <text
                  x={x + barWidth / 2}
                  y={chartHeight - hCreados - 4}
                  textAnchor="middle"
                  fontSize="9"
                  fill="#047857"
                >
                  {d.creados}
                </text>
              )}
              {d.cerrados > 0 && (
                <text
                  x={x + barWidth + 2 + barWidth / 2}
                  y={chartHeight - hCerrados - 4}
                  textAnchor="middle"
                  fontSize="9"
                  fill="#c2410c"
                >
                  {d.cerrados}
                </text>
              )}
            </g>
          )
        })}
        <line x1="0" y1={chartHeight} x2={chartWidth} y2={chartHeight} stroke="#e5e7eb" />
      </svg>
    </div>
  )
}

// ============================================
// LOADING SKELETON
// ============================================

// Alturas fijas (antes Math.random en render: impuro y distinto en cada render).
const SKELETON_CREADOS = [110, 70, 140, 50, 120, 90]
const SKELETON_CERRADOS = [80, 40, 100, 30, 90, 60]

function ChartSkeleton() {
  return (
    <div className="animate-pulse space-y-3">
      <div className="flex items-end gap-3 h-[200px]">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="flex gap-1 items-end flex-1">
            <div
              className="bg-gray-200 rounded w-full"
              style={{ height: `${SKELETON_CREADOS[i]}px` }}
            />
            <div
              className="bg-gray-200 rounded w-full"
              style={{ height: `${SKELETON_CERRADOS[i]}px` }}
            />
          </div>
        ))}
      </div>
      <div className="h-3 bg-gray-200 rounded w-full" />
    </div>
  )
}

function TableSkeleton() {
  return (
    <div className="animate-pulse">
      <div className="h-10 bg-gray-100 rounded-t" />
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="h-10 bg-gray-50 border-t border-gray-100" />
      ))}
    </div>
  )
}

// ============================================
// EMPTY STATE
// ============================================

function EmptyChart() {
  return (
    <div className="text-center py-12">
      <p className="text-gray-500 text-sm">
        No hay datos de volumen para el periodo seleccionado.
      </p>
      <p className="text-gray-500 text-xs mt-1">
        Intente ajustar los filtros de fecha o estado.
      </p>
    </div>
  )
}

// ============================================
// PAGE COMPONENT
// ============================================

export default function VolumenExpedientesPage() {
  const [data, setData] = useState<VolumenData | null>(null)
  const [loading, setLoading] = useState(true)
  // Tercer estado (como en Ingresos): sin esto un fallo se veía como «no hay
  // datos» y, al fallar con filtros nuevos, quedaban las cifras del periodo anterior.
  const [falloCarga, setFalloCarga] = useState(false)
  const [filters, setFilters] = useState<VolumenFilters>({
    dateFrom: '',
    dateTo: '',
    estado: '',
  })

  // Filtros con los que se pidió el reporte (los de arriba son el borrador
  // del formulario hasta pulsar «Aplicar»). El efecto carga cada vez que
  // cambian o se reintenta, y descarta la respuesta si llegó otra después.
  const [aplicados, setAplicados] = useState<VolumenFilters>(filters)
  const [intento, setIntento] = useState(0)

  useEffect(() => {
    let vigente = true
    const cargar = async () => {
      const cleanFilters: VolumenFilters = {}
      if (aplicados.dateFrom) cleanFilters.dateFrom = aplicados.dateFrom
      if (aplicados.dateTo) cleanFilters.dateTo = aplicados.dateTo
      if (aplicados.estado) cleanFilters.estado = aplicados.estado
      try {
        const result = await reporteService.getVolumenExpedientes(cleanFilters)
        if (!vigente) return
        setData(result)
        setFalloCarga(false)
      } catch (err) {
        if (!vigente) return
        console.error('Error cargando volumen de estudios:', err)
        toast.error('Error al cargar el reporte de volumen')
        setData(null)
        setFalloCarga(true)
      } finally {
        if (vigente) setLoading(false)
      }
    }
    cargar()
    return () => {
      vigente = false
    }
  }, [aplicados, intento])

  const handleApply = () => {
    setLoading(true)
    setAplicados({ ...filters })
  }

  const reintentar = () => {
    setLoading(true)
    setIntento((n) => n + 1)
  }

  const hasPeriodos = data && data.periodos.length > 0

  // Recarga con datos en pantalla: se dejan las cifras (atenuadas), sin volver al esqueleto.
  const recargando = loading && !!data

  return (
    <div className="space-y-6">
      {/* Header */}
      <PageHeader
        title="Volumen de Estudios"
        subtitle="Creados vs cerrados por periodo"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <ExportButton
              endpoint="/export/reportes/volumen"
              params={{
                ...(filters.dateFrom ? { dateFrom: filters.dateFrom } : {}),
                ...(filters.dateTo ? { dateTo: filters.dateTo } : {}),
                ...(filters.estado ? { estado: filters.estado } : {}),
              }}
              entityName="Volumen Estudios"
            />
            <Link
              href="/reportes"
              className="inline-flex items-center gap-1.5 text-sm text-gray-600 hover:text-gray-900 transition-colors"
            >
              <IconArrowLeft size={16} />
              Volver a reportes
            </Link>
          </div>
        }
      />

      {falloCarga && !loading && (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3">
          <p className="flex-1 text-sm text-amber-900">
            No se pudo cargar el reporte. Las cifras de abajo no están disponibles — no son cero.
          </p>
          <button
            type="button"
            onClick={reintentar}
            className="rounded-lg border border-amber-300 bg-white px-3 py-2 text-sm font-semibold text-amber-900 hover:bg-amber-100 min-h-10"
          >
            Reintentar
          </button>
        </div>
      )}

      {/* Filters */}
      <div className="bg-white rounded-xl border border-gray-200 p-4 flex flex-wrap gap-3 items-end">
        <div className="flex flex-col gap-1">
          <label htmlFor="volumen-desde" className="text-xs font-medium text-gray-600">Desde</label>
          <input id="volumen-desde"
            type="date"
            value={filters.dateFrom || ''}
            onChange={(e) => setFilters((f) => ({ ...f, dateFrom: e.target.value }))}
            className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
          />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="volumen-hasta" className="text-xs font-medium text-gray-600">Hasta</label>
          <input id="volumen-hasta"
            type="date"
            value={filters.dateTo || ''}
            onChange={(e) => setFilters((f) => ({ ...f, dateTo: e.target.value }))}
            className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
          />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="volumen-estado" className="text-xs font-medium text-gray-600">Estado</label>
          <select id="volumen-estado"
            value={filters.estado || ''}
            onChange={(e) => setFilters((f) => ({ ...f, estado: e.target.value }))}
            className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500 bg-white"
          >
            {ESTADOS_EXPEDIENTE.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
        <button
          onClick={handleApply}
          disabled={loading}
          className="px-4 py-2 bg-primary-700 text-white text-sm font-semibold rounded-lg hover:bg-primary-800 transition-colors disabled:opacity-50 disabled:cursor-not-allowed min-h-10"
        >
          Aplicar
        </button>
      </div>

      {/* Legend */}
      <div className="flex gap-4">
        <span className="flex items-center gap-1.5 text-xs text-gray-600">
          <span className="w-3 h-3 rounded bg-primary-600" />
          Creados
        </span>
        <span className="flex items-center gap-1.5 text-xs text-gray-600">
          <span className="w-3 h-3 rounded bg-coral-600" />
          Cerrados
        </span>
      </div>

      {/* Chart */}
      <div className={`bg-white rounded-xl border border-gray-200 p-4 sm:p-6 transition-opacity ${recargando ? 'opacity-60' : ''}`}>
        {loading && !data ? (
          <ChartSkeleton />
        ) : hasPeriodos ? (
          <BarChart data={data.periodos} />
        ) : falloCarga ? (
          <p className="py-12 text-center text-sm text-gray-500">No disponible</p>
        ) : (
          <EmptyChart />
        )}
      </div>

      {/* Summary Table */}
      <div className={`bg-white rounded-xl border border-gray-200 overflow-x-auto transition-opacity ${recargando ? 'opacity-60' : ''}`} aria-busy={recargando}>
        {loading && !data ? (
          <div className="p-4">
            <TableSkeleton />
          </div>
        ) : hasPeriodos ? (
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200">
                <th className="text-left px-2 py-3 sm:px-4 text-xs font-semibold uppercase tracking-wide text-gray-600">Periodo</th>
                <th className="text-right px-2 py-3 sm:px-4 text-xs font-semibold uppercase tracking-wide text-gray-600">Creados</th>
                <th className="text-right px-2 py-3 sm:px-4 text-xs font-semibold uppercase tracking-wide text-gray-600">Cerrados</th>
                <th className="text-right px-2 py-3 sm:px-4 text-xs font-semibold uppercase tracking-wide text-gray-600">Neto</th>
              </tr>
            </thead>
            <tbody>
              {data.periodos.map((p, i) => (
                <tr
                  key={i}
                  className={`border-b border-gray-100 ${i % 2 === 1 ? 'bg-gray-50/50' : ''}`}
                >
                  <td className="px-2 py-3 sm:px-4 text-gray-900">{p.periodo}</td>
                  <td className="px-2 py-3 sm:px-4 text-right text-primary-700 font-medium">{p.creados}</td>
                  <td className="px-2 py-3 sm:px-4 text-right text-coral-700 font-medium">{p.cerrados}</td>
                  <td className="px-2 py-3 sm:px-4 text-right font-medium">
                    <span className={p.neto >= 0 ? 'text-blue-600' : 'text-red-600'}>
                      {p.neto >= 0 ? '+' : ''}
                      {p.neto}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-gray-50 border-t-2 border-gray-200">
                <td className="px-2 py-3 sm:px-4 font-bold text-gray-900">Totales</td>
                <td className="px-2 py-3 sm:px-4 text-right font-bold text-primary-700">
                  {data.totales.total_creados}
                </td>
                <td className="px-2 py-3 sm:px-4 text-right font-bold text-coral-700">
                  {data.totales.total_cerrados}
                </td>
                <td className="px-2 py-3 sm:px-4 text-right font-bold">
                  <span
                    className={
                      data.totales.total_neto >= 0 ? 'text-blue-600' : 'text-red-600'
                    }
                  >
                    {data.totales.total_neto >= 0 ? '+' : ''}
                    {data.totales.total_neto}
                  </span>
                </td>
              </tr>
            </tfoot>
          </table>
        ) : !loading ? (
          <div className="p-6 text-center text-gray-500 text-sm">Sin datos para mostrar</div>
        ) : null}
      </div>
    </div>
  )
}
