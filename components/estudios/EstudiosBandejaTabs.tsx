/**
 * EstudiosBandejaTabs - HP-331
 * Tabs con contadores por estado y KPI cards para estudios.
 *
 * Los KPI cards se llenan con GET /estudios/stats (counts reales por
 * estado/resultado), no con la meta del listado paginado.
 */

'use client'

import { useCallback, useEffect, useState } from 'react'
import { KPICard } from '@/components/ui/KPICard'
import { ChipFiltro } from '@/components/ui/ChipFiltro'
import type { IEstudiosMeta, IEstudiosStats } from '@/types/estudio'
import { estudioService } from '@/services/estudioService'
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
        <KPICard enFila cargando={!stats && !fallo} label="Este mes" value={stats?.este_mes ?? null} className="col-span-2 @3xl:col-span-1" />
        <KPICard enFila cargando={!stats && !fallo} label="Aprobados" value={stats?.aprobados ?? null} tone="green" />
        <KPICard enFila cargando={!stats && !fallo} label="En revisión de Cofianza" value={stats?.condicionados ?? null} tone="amber" />
        {/* X12: «En proceso», como la insignia del estado (incluye la espera de hasta 48 h). */}
        <KPICard enFila cargando={!stats && !fallo} label="En proceso" value={stats?.en_proceso ?? null} tone="blue" />
        <KPICard enFila cargando={!stats && !fallo} label="No aprobados" value={stats?.rechazados ?? null} tone="red" />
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
      <div className="-m-1 overflow-x-auto p-1 [mask-image:linear-gradient(to_right,black_calc(100%-2.5rem),transparent)] @3xl:overflow-visible @3xl:[mask-image:none]">
        <nav className="flex min-w-max gap-2 pr-8 @3xl:min-w-0 @3xl:flex-wrap @3xl:pr-0" aria-label="Bandejas de evaluaciones">
          {BANDEJAS.map((bandeja) => {
            // Sin bandeja explícita (primera carga o filtros limpios) el estado
            // real es "Todos".
            const isActive = (activeBandeja ?? 'todos') === bandeja.id
            // Sin contador el operador no sabía si una bandeja tenía trabajo
            // dentro o estaba vacía: había que entrar a cada una.
            const count = !stats
              ? fallo
                ? 'sin_dato'
                : 'cargando'
              : bandeja.resultado
                ? (stats.por_resultado[bandeja.resultado] ?? 0)
                : bandeja.estados.length
                  ? bandeja.estados.reduce((n, e) => n + (stats.por_estado[e] ?? 0), 0)
                  : stats.total

            return (
              <ChipFiltro key={bandeja.id} activo={isActive} conteo={count} onClick={() => onBandejaChange(bandeja.id)}>
                {bandeja.label}
              </ChipFiltro>
            )
          })}
        </nav>
      </div>
    </div>
  )
}

