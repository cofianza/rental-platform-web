/**
 * "Mis inmuebles" — vista principal del propietario (mockup 14).
 * 5 KPIs + tarjetas de propiedad (con inquilino/contrato/pago/garantía reales y
 * toggle de vitrina) + solicitudes de visita (Confirmar/Cancelar visita, las
 * mismas palabras que /citas).
 */

'use client'

import { PrimerosPasosWidget } from '@/components/dashboard/PrimerosPasosWidget'
import { MotivoDialog } from '@/components/ui/MotivoDialog'
import Image from 'next/image'
import { esStorageSupabase } from '@/lib/imagenes'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import { dashboardService, type MiInmueble, type HistorialInquilino } from '@/services/dashboardService'
import { citaService } from '@/services/citaService'
import { inmuebleService } from '@/services/inmuebleService'
import type { ICita } from '@/types/cita'
import { TIPO_LABELS } from '@/components/inmuebles/constants'
import {
  IconHome,
  IconCheckCircle,
  IconClock,
  IconBuilding2,
  IconDollarSign,
  IconPlus,
} from '@/components/icons'
import { Skeleton } from '@/components/ui/Skeleton'
import { formatDateTime } from '@/lib/constants'
import { notaContratosCerrados } from '@/lib/contratosCancelados'
import { buttonClasses, PageHeader } from '@/components/ui'
import {
  money,
  moneyCompact,
  fechaCorta,
  Kpi,
  KpiRow,
  Chip,
  Tabla,
  Td,
  SeccionEstado,
  useSeccion,
  type ChipTone,
} from '@/components/dashboard/secciones/_shared'

const cap = (s: string | null) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '—')
// Label legible del tipo de inmueble (los tipos nuevos llevan guion bajo:
// 'casa_finca' -> 'Casa finca'). Cae a cap() si el tipo no esta en el map.
const tipoLabel = (t: string | null) => (t && TIPO_LABELS[t as keyof typeof TIPO_LABELS]) || cap(t)

const btnS =
  'inline-flex items-center gap-1 rounded-lg border border-ink-200 bg-white px-3 py-1.5 text-xs font-semibold text-ink-700 transition-colors hover:bg-ink-50'
const btnP =
  'inline-flex items-center gap-1 rounded-lg bg-primary-700 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-primary-800'
const btnD =
  'inline-flex items-center gap-1 rounded-lg bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-600 transition-colors hover:bg-red-100'

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between border-t border-ink-50 py-1.5 first:border-t-0">
      <span className="text-ink-500">{label}</span>
      <span className="font-semibold text-ink-800">{children}</span>
    </div>
  )
}

function PropCard({ p, onChanged }: { p: MiInmueble; onChanged: () => void }) {
  const [vitrina, setVitrina] = useState(p.visibleVitrina)
  const [saving, setSaving] = useState(false)
  const arrendado = p.garantiaActiva

  const detalles =
    [
      // Cada dato solo si tiene valor: un 0 es «sin dato», no «0 hab».
      (p.habitaciones ?? 0) > 0 ? `${p.habitaciones} hab` : null,
      (p.banos ?? 0) > 0 ? `${p.banos} baños` : null,
      (p.area ?? 0) > 0 ? `${p.area} m²` : null,
    ]
      .filter(Boolean)
      .join(' · ') || '—'

  const toggleVitrina = async (checked: boolean) => {
    setVitrina(checked)
    setSaving(true)
    try {
      await inmuebleService.toggleVisibleVitrina(p.id, checked)
      toast.success(checked ? 'Publicado en la vitrina Cofianza' : 'Retirado de la vitrina')
      onChanged()
    } catch (e) {
      setVitrina(!checked)
      toast.error(e instanceof Error ? e.message : 'No se pudo actualizar la vitrina')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="overflow-hidden rounded-xl border border-ink-200 bg-white transition hover:border-primary-400 hover:shadow-sm">
      {/* Foto de la fachada con los estados superpuestos */}
      <Link href={`/inmuebles/${p.id}`} className="relative block h-32 w-full overflow-hidden bg-ink-100">
        {p.fotoFachadaUrl ? (
          <Image
            src={p.fotoFachadaUrl}
            alt={p.direccion ?? 'Inmueble'}
            fill
            sizes="(max-width: 640px) 100vw, 33vw"
            unoptimized={!esStorageSupabase(p.fotoFachadaUrl)}
            className="object-cover transition-transform duration-300 hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-ink-300">
            <IconHome size={32} />
          </div>
        )}
        <div className="absolute right-2 top-2 flex flex-col items-end gap-1">
          {/* §4.2: 'ocupado' sin contrato vigente = Reservada (candidato
              aprobado con el contrato en proceso). Antes ambas cosas se
              pintaban igual, y una propiedad con estudios en curso salía
              "Disponible" sin decir cuántos candidatos había. */}
          <Chip tone={arrendado ? 'green' : 'orange'}>
            {arrendado ? 'Arrendado' : p.reservado ? 'Reservado' : 'Disponible'}
          </Chip>
          {!arrendado && !p.reservado && (p.estudiosActivos ?? 0) > 0 && (
            <Chip tone="blue">
              {p.estudiosActivos === 1 ? '1 estudio en curso' : `${p.estudiosActivos} estudios en curso`}
            </Chip>
          )}
          {/* Publicado real = flag + disponible + sin arriendo (mismo guard que
              el toggle de abajo): un arrendado con flag residual NO está en la
              vitrina pública — no mostrar "En vitrina" encima de "Arrendado". */}
          {!arrendado && p.estado === 'disponible' && p.visibleVitrina && (
            <Chip tone="blue">En vitrina</Chip>
          )}
        </div>
      </Link>

      <div className="border-b border-ink-200 px-4 py-3">
        <h3 className="truncate text-sm font-bold text-ink-900">
          {p.codigo ? `${p.codigo} — ` : ''}
          {tipoLabel(p.tipo)}
        </h3>
        <p className="truncate text-[11px] text-ink-500">
          {p.direccion ?? 'Sin dirección'}
          {p.ciudad ? `, ${p.ciudad}` : ''}
        </p>
      </div>

      <div className="px-4 py-3 text-[13px]">
        <Row label="Tipo">{tipoLabel(p.tipo)}</Row>
        <Row label="Canon">{money(p.canon)}</Row>
        <Row label="Detalles">{detalles}</Row>
        {arrendado ? (
          <>
            <Row label="Inquilino">{p.inquilino ?? '—'}</Row>
            <Row label="Vence contrato">{fechaCorta(p.venceContrato)}</Row>
            <Row label="Pago mes">
              {p.pago === 'mora' ? <Chip tone="red">En mora</Chip> : <Chip tone="green">Al día</Chip>}
            </Row>
            <Row label="Garantía Cofianza">
              <Chip tone="green">Activo</Chip>
            </Row>
          </>
        ) : (
          <Row label="Estado">
            {p.reservado ? (
              <Chip tone="orange">Reservado para un candidato aprobado</Chip>
            ) : (
              <Chip tone="orange">Disponible ahora</Chip>
            )}
          </Row>
        )}

        {!arrendado && p.estado === 'disponible' && (
          <>
            <div className="mt-2 flex items-center justify-between border-t border-ink-200 pt-3">
              <span className="text-xs font-medium text-ink-600">Publicar en vitrina Cofianza</span>
              <label className="relative inline-flex h-6 w-11 cursor-pointer items-center">
                <input
                  type="checkbox"
                  className="peer sr-only"
                  checked={vitrina}
                  disabled={saving}
                  onChange={(e) => toggleVitrina(e.target.checked)}
                  aria-label="Publicar en vitrina Cofianza"
                />
                <span className="h-6 w-11 rounded-full bg-ink-300 transition-colors peer-checked:bg-primary-600" />
                <span className="absolute left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform peer-checked:translate-x-5" />
              </label>
            </div>
            {vitrina && (
              <div className="mt-2 rounded-md bg-blue-50 px-3 py-2 text-[11px] text-blue-700">
                Este inmueble aparece en la vitrina comercial de Cofianza y es visible para prospectos.
              </div>
            )}
          </>
        )}
      </div>

      <div className="flex flex-wrap gap-2 border-t border-ink-200 bg-ink-50/60 px-4 py-2.5">
        {p.expedienteId && (
          <Link href={`/expedientes/${p.expedienteId}`} className={btnS}>
            Ver estudio
          </Link>
        )}
        <Link href={`/inmuebles/${p.id}/editar`} className={btnS}>
          Editar
        </Link>
        {!arrendado && !p.reservado && (
          <Link href={`/expedientes/nuevo?inmueble_id=${p.id}`} className={btnP}>
            Evaluar candidato
          </Link>
        )}
        {p.reservado && !arrendado && (
          <Link href="/contratos" className={btnP}>
            Ver el contrato
          </Link>
        )}
        {arrendado && p.contratoId && p.pago !== 'mora' && (
          <Link href={`/moras?contrato_id=${p.contratoId}`} className={btnD}>
            Reportar mora
          </Link>
        )}
        {p.pago === 'mora' && (
          <Link href="/moras" className={btnS}>
            Ver mora
          </Link>
        )}
      </div>
    </div>
  )
}

function SolicitudesVisita() {
  const [citas, setCitas] = useState<ICita[]>([])
  const [citasError, setCitasError] = useState(false)
  const [rechazando, setRechazando] = useState<ICita | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState<string | null>(null)
  const [version, setVersion] = useState(0)

  useEffect(() => {
    let cancel = false
    setLoading(true)
    setCitasError(false)
    citaService
      .listMisCitas({ estado: 'solicitada', limit: 20, page: 1 })
      .then((r) => {
        if (!cancel) setCitas(r.data)
      })
      .catch(() => {
        if (!cancel) {
          setCitas([])
          setCitasError(true)
        }
      })
      .finally(() => {
        if (!cancel) setLoading(false)
      })
    return () => {
      cancel = true
    }
  }, [version])

  const aprobar = async (c: ICita) => {
    setBusy(c.id)
    try {
      await citaService.confirmarCita(c.id, c.fecha_propuesta ? { fecha_confirmada: c.fecha_propuesta } : {})
      toast.success('Visita confirmada.')
      setVersion((v) => v + 1)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo confirmar la visita.')
    } finally {
      setBusy(null)
    }
  }

  const rechazar = async (c: ICita, motivo: string) => {
    setBusy(c.id)
    try {
      await citaService.cancelarCita(c.id, { motivo_cancelacion: motivo })
      setRechazando(null)
      toast.success('Visita cancelada.')
      setVersion((v) => v + 1)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo cancelar la visita.')
    } finally {
      setBusy(null)
    }
  }

  if (loading && citas.length === 0) {
    return (
      <div role="status" aria-live="polite" className="rounded-xl border border-ink-200 bg-white p-4 sm:p-6 space-y-3">
        <span className="sr-only">Cargando solicitudes…</span>
        <Skeleton className="h-5 w-40 max-w-full" />
        {Array.from({ length: 2 }, (_, i) => (
          <Skeleton key={i} className="h-10 w-full rounded-lg" />
        ))}
      </div>
    )
  }

  if (citas.length === 0) {
    return (
      <div className="rounded-xl border border-ink-200 bg-white p-8 text-center text-sm text-ink-500">
        {citasError ? (
          <>
            No se pudieron cargar las solicitudes de visita.{' '}
            <button type="button" onClick={() => setVersion((v) => v + 1)} className="font-medium underline">
              Reintentar
            </button>
          </>
        ) : (
          'No hay solicitudes de visita pendientes.'
        )}
      </div>
    )
  }

  return (
    <div className="space-y-2">
      {citas.map((c) => {
        const sol = c.expediente?.solicitante
        const inm = c.expediente?.inmueble
        const nombre = sol ? `${sol.nombre} ${sol.apellido}`.trim() : 'Sin solicitante'
        return (
          <div
            key={c.id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-ink-200 bg-white px-4 py-3 transition-colors hover:border-primary-400"
          >
            <div className="min-w-0">
              <div className="text-sm font-semibold text-ink-900">{nombre}</div>
              <div className="text-xs text-ink-500">
                {inm ? inm.direccion : '—'}
                {c.fecha_propuesta ? ` · ${formatDateTime(c.fecha_propuesta)}` : ''}
                {sol?.telefono ? ` · Tel: ${sol.telefono}` : ''}
              </div>
            </div>
            <div className="flex shrink-0 gap-2">
              <button type="button" disabled={busy === c.id} onClick={() => aprobar(c)} className={`${btnP} disabled:opacity-50`}>
                Confirmar visita
              </button>
              <MotivoDialog
                isOpen={rechazando?.id === c.id}
                onClose={() => setRechazando(null)}
                onConfirm={(motivo) => rechazar(c, motivo)}
                isLoading={busy === c.id}
                title="Cancelar la visita"
                label="Motivo (el solicitante lo verá)"
                placeholder="Ej.: el inmueble ya se está negociando con otra persona…"
                confirmLabel="Cancelar visita"
                variant="danger"
              />
              <button type="button" disabled={busy === c.id} onClick={() => setRechazando(c)} className={`${btnS} disabled:opacity-50`}>
                Cancelar visita
              </button>
            </div>
          </div>
        )
      })}
    </div>
  )
}

const ESTADO_HIST: Record<string, { label: string; tone: ChipTone }> = {
  vigente: { label: 'Vigente', tone: 'green' },
  firmado: { label: 'Vigente', tone: 'green' },
  finalizado: { label: 'Finalizó', tone: 'gray' },
  cancelado: { label: 'Cancelado', tone: 'red' },
}

function periodo(h: HistorialInquilino): string {
  const vigente = h.estado === 'vigente' || h.estado === 'firmado'
  return `${fechaCorta(h.desde)} → ${vigente ? 'presente' : fechaCorta(h.hasta)}`
}

function HistorialInquilinos({ inmuebles }: { inmuebles: MiInmueble[] }) {
  const conHistorial = inmuebles.filter((i) => i.historial.length > 0)
  if (conHistorial.length === 0) return null
  return (
    <div className="space-y-4">
      {conHistorial.map((i) => (
        <div key={i.id}>
          <div className="mb-1.5 text-xs font-bold text-ink-700">
            {i.codigo ? `${i.codigo} — ` : ''}
            {tipoLabel(i.tipo)}
          </div>
          <Tabla head={['Inquilino', 'Período', 'Estado']} density="compact">
            {i.historial.map((h, idx) => {
              const e = ESTADO_HIST[h.estado] ?? { label: h.estado, tone: 'gray' as ChipTone }
              return (
                <tr key={idx}>
                  <Td>
                    <span className="font-semibold text-ink-900">{h.inquilino}</span>
                  </Td>
                  <Td>{periodo(h)}</Td>
                  <Td>
                    <Chip tone={e.tone}>{e.label}</Chip>
                  </Td>
                </tr>
              )
            })}
          </Tabla>
        </div>
      ))}
    </div>
  )
}

export function MisInmueblesPropietario() {
  const { data, loading, error, reload } = useSeccion(() => dashboardService.getMisInmuebles())
  const r = data?.resumen
  const inmuebles = data?.inmuebles ?? []
  // Reporte de la Oficina Virtual (25-nov), punto 7 (amplía la Adenda 6 §9): con contratos cancelados o terminados se
  // dice bajo «Arrendados» («(4 contratos cancelados)»); el canon conserva su definición.
  const notaCancelados = r
    ? notaContratosCerrados({ cancelados: r.contratosCancelados, finalizados: r.contratosFinalizados }, { conPalabraContratos: true })
    : null

  const agregarBtn = (
    <Link href="/inmuebles/nuevo" className={buttonClasses()}>
      <IconPlus size={16} /> Agregar inmueble
    </Link>
  )

  return (
    <div>
      <PrimerosPasosWidget />
      <PageHeader
        title="Mis inmuebles"
        subtitle="Gestione sus propiedades, agréguelas a la vitrina comercial de Cofianza y administre inquilinos."
      />

      {/* 4 KPIs, no 5: con 1-2 inmuebles "Total" es redundante con la lista de
          abajo. Y "Ingreso mes" mentía: no es plata recaudada, es la suma de
          los cánones contratados (con mora o sin ella). */}
      {/* Sin leerlas (cargando o con error) no se pintan ceros. */}
      <KpiRow cols={4}>
        <Kpi label="Arrendados" value={r?.arrendados ?? '—'} sub={notaCancelados ?? undefined} tone="green" Icon={IconCheckCircle} />
        <Kpi label="Disponibles" value={r?.disponibles ?? '—'} tone="orange" Icon={IconClock} />
        <Kpi label="En vitrina" value={r?.enVitrina ?? '—'} tone="blue" Icon={IconBuilding2} />
        <Kpi
          label="Canon contratado / mes"
          sub="Suma de los cánones de sus contratos vigentes"
          value={r ? moneyCompact(r.ingresoMes) : '—'}
          tone="green"
          Icon={IconDollarSign}
        />
      </KpiRow>

      <div className="mb-3 flex items-center justify-between gap-3">
        <h3 className="text-base font-bold text-ink-900">Propiedades</h3>
        {agregarBtn}
      </div>

      <SeccionEstado
        loading={loading} datos={!!data}
        error={error}
        onRetry={reload}
        vacio={
          !loading && inmuebles.length === 0
            ? {
                icon: IconHome,
                titulo: 'Aún no tiene inmuebles',
                descripcion: 'Agregue su primera propiedad para gestionarla con Cofianza.',
                action: agregarBtn,
              }
            : false
        }
      >
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3">
          {inmuebles.map((p) => (
            <PropCard key={p.id} p={p} onChanged={reload} />
          ))}
        </div>
      </SeccionEstado>

      <h3 className="mb-3 mt-8 text-base font-bold text-ink-900">Solicitudes de visita</h3>
      <SolicitudesVisita />

      {inmuebles.some((i) => i.historial.length > 0) && (
        <>
          <h3 className="mb-3 mt-8 text-base font-bold text-ink-900">Historial de inquilinos</h3>
          <HistorialInquilinos inmuebles={inmuebles} />
        </>
      )}
    </div>
  )
}
