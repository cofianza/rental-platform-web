/**
 * EstudiosBandejaTabs - HP-331
 * Tabs con contadores por estado y KPI cards para estudios.
 *
 * Los KPI cards se llenan con GET /estudios/stats (counts reales por
 * estado/resultado), no con la meta del listado paginado.
 */

'use client'

import { useCallback, useEffect, useState } from 'react'
import { ESTADOS_ESTUDIO, type EstadoEstudioType } from '@/lib/constants'
import type { IEstudiosMeta, IEstudiosStats } from '@/types/estudio'
import { estudioService } from '@/services/estudioService'
import { cn } from '@/lib/utils'
import { BANDEJAS } from './constants'

export interface EstudiosBandejaTabsProps {
  activeBandeja: string | null
  /** Ya no se usa: «Este mes» sale de las estadísticas (U19). */
  meta?: IEstudiosMeta | null
  onBandejaChange: (bandeja: string | null) => void
}

export function EstudiosBandejaTabs({
  activeBandeja,
  onBandejaChange,
}: EstudiosBandejaTabsProps) {
  const [stats, setStats] = useState<IEstudiosStats | null>(null)
  // U19: si la API falla, «—» con reintento (no ceros que parecen datos).
  const [fallo, setFallo] = useState(false)

  const cargar = useCallback(() => {
    setFallo(false)
    estudioService
      .getStats()
      .then(setStats)
      .catch(() => {
        setStats(null)
        setFallo(true)
      })
  }, [])

  useEffect(() => {
    cargar()
  }, [cargar])

  return (
    <div className="space-y-4">
      {/* KPI Cards — nueva propuesta UI Gerencia (12-may-2026): Este mes /
          Aprobados / En proceso / Rechazados. El resultado 'condicionado' se sumó
          porque stats ya lo devolvía y es la cola que exige decisión humana (§14):
          sin él, esos casos no se contaban en ninguna parte. Reporte de Gerencia
          (21-nov), punto 6: sin «Condicionados»; la API cuenta solo lo que está en
          revisión de Cofianza (sin el segundo firmante ni el bloqueo por listas). */}
      {/* Angosta: de a dos y en fila compacta (nombre y cifra en la misma línea; «Este mes» a todo el ancho); con
          ancho, las cinco en una fila. Antes, en el celular ocupaban media pantalla antes de la lista. */}
      <div className="grid grid-cols-2 gap-3 @3xl:grid-cols-5 @3xl:gap-4">
        {/* «Este mes» sale solo de las estadísticas: el total del listado filtrado no es «este mes». */}
        <KPIMini label="Este mes" value={stats?.este_mes} color="bg-primary-600" className="col-span-2 @3xl:col-span-1" />
        <KPIMini label="Aprobados" value={stats?.aprobados} color="bg-green-500" />
        <KPIMini label="En revisión de Cofianza" value={stats?.condicionados} color="bg-amber-500" />
        {/* X12: «En proceso», como la insignia del estado (incluye la espera de hasta 48 h). */}
        <KPIMini label="En proceso" value={stats?.en_proceso} color="bg-blue-500" />
        <KPIMini label="No aprobados" value={stats?.rechazados} color="bg-red-500" />
      </div>
      {fallo && (
        <p role="status" className="flex flex-wrap items-center gap-2 text-sm text-gray-600">
          No se pudieron cargar los contadores.
          <button
            type="button"
            onClick={cargar}
            className="min-h-10 rounded-lg px-3 text-sm font-medium text-primary-700 hover:bg-primary-50"
          >
            Reintentar
          </button>
        </p>
      )}

      {/* Tabs */}
      {/* Angosta: una tira que se desliza. Con ancho, en dos filas si no caben: antes la tira se cortaba en
          «En revisión de Cofian…» y las bandejas del final quedaban fuera de la vista. El borde se desvanece: hay más. */}
      <div className="overflow-x-auto [mask-image:linear-gradient(to_right,black_calc(100%-2.5rem),transparent)] @3xl:overflow-visible @3xl:[mask-image:none]">
        <nav className="flex min-w-max gap-1 pr-8 @3xl:min-w-0 @3xl:flex-wrap @3xl:pr-0" aria-label="Bandejas de evaluaciones">
          {BANDEJAS.map((bandeja) => {
            // Sin bandeja explícita (primera carga o filtros limpios) el estado
            // real es "Todos".
            const isActive = (activeBandeja ?? 'todos') === bandeja.id
            // El punto de color solo tiene sentido cuando la bandeja es un
            // estado único; las agrupadas no tienen un color propio.
            const config =
              bandeja.estados.length === 1
                ? ESTADOS_ESTUDIO[bandeja.estados[0] as EstadoEstudioType]
                : null
            // Sin contador el operador no sabía si una bandeja tenía trabajo
            // dentro o estaba vacía: había que entrar a cada una.
            const count = !stats
              ? '—'
              : bandeja.resultado
                ? (stats.por_resultado[bandeja.resultado] ?? 0)
                : bandeja.estados.length
                  ? bandeja.estados.reduce((n, e) => n + (stats.por_estado[e] ?? 0), 0)
                  : stats.total

            return (
              <button
                key={bandeja.id}
                type="button"
                onClick={() => onBandejaChange(bandeja.id)}
                aria-pressed={isActive}
                className={cn(
                  'flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-all',
                  isActive
                    ? config
                      ? `${config.bgColor} ${config.textColor} ${config.borderColor} border`
                      : 'bg-primary-100 text-primary-700 border border-primary-300'
                    : 'text-gray-600 hover:bg-gray-100 border border-transparent'
                )}
              >
                {config && (
                  <span
                    className={cn(
                      'w-2 h-2 rounded-full',
                      isActive ? config.textColor.replace('text-', 'bg-') : 'bg-gray-400'
                    )}
                  />
                )}
                {bandeja.label}
                <span className="bg-white/60 px-1.5 rounded text-xs">{count}</span>
              </button>
            )
          })}
        </nav>
      </div>
    </div>
  )
}

function KPIMini({
  label,
  value,
  color,
  className,
}: {
  label: string
  /** undefined = sin dato (cargando o falló). */
  value: number | undefined
  color: string
  className?: string
}) {
  return (
    <div
      className={cn(
        'relative flex items-center justify-between gap-2 overflow-hidden rounded-lg border border-gray-200 bg-white px-4 py-3 @3xl:block @3xl:p-4',
        className,
      )}
    >
      <div className={cn('absolute left-0 top-0 bottom-0 w-1', color)} />
      <p className="min-w-0 text-xs font-medium text-gray-500 @3xl:mb-1">{label}</p>
      <p className="shrink-0 text-xl font-bold tabular-nums text-gray-900 @3xl:text-2xl">{value ?? '—'}</p>
    </div>
  )
}
