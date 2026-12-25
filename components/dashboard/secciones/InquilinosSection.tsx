'use client'

/**
 * /inquilinos — inquilinos con contrato activo (admin).
 *
 * La lista se adapta al ancho que de verdad tiene (container query, no el de
 * la ventana: el menú lateral abierto o cerrado cambia el espacio): tabla
 * desde 56rem, con los textos de los botones desde 64rem; debajo, una tarjeta
 * por inquilino (dos columnas desde 42rem). Mismo criterio que la lista de
 * inmobiliarias y propietarios (GestionPerfilesPage).
 */

import { Fragment, useMemo, useState } from 'react'
import Link from 'next/link'
import { dashboardService, type InquilinoRow, type TonoFicha } from '@/services/dashboardService'
import { ESTADOS_RESULTADO_ESTUDIO } from '@/lib/constants'
import { normalizarTexto } from '@/lib/filtrosExpedientes'
import {
  IconUsers,
  IconAlertTriangle,
  IconShieldCheck,
  IconCheckCircle,
  IconPhone,
  IconArrowRight,
  IconChevronDown,
  IconChevronUp,
  IconMail,
  IconSearch,
} from '@/components/icons'
import { PageHeader } from '@/components/ui'
import {
  money,
  fechaCorta,
  useSeccion,
  SeccionEstado,
  KpiRow,
  Kpi,
  Chip,
  FiltroBar,
  FiltroSelect,
  Tabla,
  Td,
  type ChipTone,
} from '@/components/dashboard/secciones/_shared'

const esZonaRiesgo = (mes: number) => mes >= 8 && mes <= 14

const capitalizar = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s)

const resultadoTone = (resultado: string | null): ChipTone => {
  switch (resultado) {
    case 'aprobado':
      return 'green'
    case 'condicionado':
      return 'yellow'
    case 'rechazado':
      return 'red'
    default:
      return 'gray'
  }
}

/**
 * Nombre del resultado con las etiquetas de toda la plataforma: sin «Condicionado» ni «Rechazado»
 * (reporte de Gerencia del 21-nov, punto 6), igual que el filtro de esta misma pantalla.
 */
const resultadoLabel = (resultado: string | null) =>
  // null: sin evaluación terminada (la API no manda las pendientes; la cartera migrada no tiene).
  !resultado
    ? 'Sin evaluación'
    : (ESTADOS_RESULTADO_ESTUDIO[resultado as keyof typeof ESTADOS_RESULTADO_ESTUDIO]?.label ?? capitalizar(resultado))

// El color de las fichas (puntaje de la central y carga del arriendo) lo decide
// el API con los cortes del panel y del motor: aquí no se escriben cortes (M-3).
// Un API anterior no manda el tono: la ficha queda en gris.
const TONO: Record<TonoFicha, ChipTone> = { verde: 'green', amarillo: 'yellow', rojo: 'red' }
const tono = (t: TonoFicha | null | undefined): ChipTone => (t ? TONO[t] : 'gray')

const TIPO_PERSONA: Record<string, string> = { natural: 'Persona natural', juridica: 'Persona jurídica' }

/** Número marcable desde el celular: solo dígitos y el «+». */
const telHref = (tel: string) => `tel:${tel.replace(/[^\d+]/g, '')}`

const BTN_FILA =
  'inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-ink-200 bg-white px-2.5 text-xs font-semibold text-ink-700 transition-colors hover:border-primary-400 hover:text-primary-600 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary-600/20'

// Campo etiqueta/valor para la ficha de detalle expandible.
function Campo({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <div className="text-[11px] font-semibold uppercase tracking-wide text-ink-500">{label}</div>
      <div className="mt-0.5 break-words text-xs text-ink-800">{children}</div>
    </div>
  )
}

export function InquilinosSection() {
  const { data, loading, error, reload } = useSeccion<InquilinoRow[]>(() =>
    dashboardService.getInquilinos()
  )

  const [pago, setPago] = useState('todos')
  const [resultado, setResultado] = useState('todos')
  const [riesgo, setRiesgo] = useState('todos')
  const [municipio, setMunicipio] = useState('todos')
  const [busqueda, setBusqueda] = useState('')
  const [expanded, setExpanded] = useState<string | null>(null)

  const rows = useMemo<InquilinoRow[]>(() => data ?? [], [data])

  const municipios = useMemo<string[]>(() => {
    const set = new Set<string>()
    rows.forEach((r) => {
      if (r.municipio) set.add(r.municipio)
    })
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'es-CO'))
  }, [rows])

  const filtrados = useMemo<InquilinoRow[]>(() => {
    const q = normalizarTexto(busqueda)
    const qDigitos = q.replace(/\D/g, '')
    // Solo una búsqueda hecha de números se compara con el teléfono: «Calle 45» no trae teléfonos con 45.
    const esNumero = /^[\d\s+().-]+$/.test(q)
    return rows.filter((r) => {
      if (pago !== 'todos' && r.pago !== pago) return false
      if (resultado !== 'todos' && r.resultado !== resultado) return false
      if (riesgo === 'zona' && !esZonaRiesgo(r.mes)) return false
      if (riesgo === 'fuera' && esZonaRiesgo(r.mes)) return false
      if (municipio !== 'todos' && r.municipio !== municipio) return false
      if (q) {
        const texto = normalizarTexto([r.inquilino, r.cedula, r.inmueble, r.coarrendatario].filter(Boolean).join(' '))
        // «1.020.304» encuentra la cédula 1020304, y los dígitos del teléfono sin espacios ni signos.
        const enNumeros =
          esNumero &&
          qDigitos.length >= 3 &&
          [r.cedula, r.telefono].some((v) => (v ?? '').replace(/\D/g, '').includes(qDigitos))
        if (!texto.includes(q) && !enNumeros) return false
      }
      return true
    })
  }, [rows, pago, resultado, riesgo, municipio, busqueda])

  const total = rows.length
  const enRiesgo = useMemo(() => rows.filter((r) => esZonaRiesgo(r.mes)), [rows])
  const zonaRiesgo = enRiesgo.length
  const enMora = rows.filter((r) => r.pago === 'mora').length
  const alDia = total - enMora

  const conScore = rows.filter((r) => r.score != null)
  const scorePromedio = conScore.length
    ? Math.round(conScore.reduce((acc, r) => acc + (r.score ?? 0), 0) / conScore.length)
    : null

  const filtroActivo =
    pago !== 'todos' ||
    resultado !== 'todos' ||
    riesgo !== 'todos' ||
    municipio !== 'todos' ||
    busqueda.trim() !== ''

  const limpiar = () => {
    setPago('todos')
    setResultado('todos')
    setRiesgo('todos')
    setMunicipio('todos')
    setBusqueda('')
  }

  const alternar = (id: string) => setExpanded((actual) => (actual === id ? null : id))

  const subtitulo = `${total} activo${total === 1 ? '' : 's'} · ${zonaRiesgo} en zona de riesgo M8-14`

  const head = [
    'Inquilino',
    'Inmueble',
    'Canon y mes',
    'Evaluación',
    'Pago',
    <span key="acciones" className="sr-only">
      Acciones
    </span>,
  ]

  return (
    <div>
      <PageHeader title="Inquilinos" subtitle={subtitulo} />

      <KpiRow loading={loading && !data} error={error}>
        <Kpi
          label="Activos al día"
          value={alDia}
          sub={`de ${total} inquilinos`}
          tone="green"
          Icon={IconCheckCircle}
        />
        <Kpi
          label="En mora"
          value={enMora}
          tone="red"
          accent="warning"
          Icon={IconAlertTriangle}
          onClick={() => setPago(pago === 'mora' ? 'todos' : 'mora')}
          active={pago === 'mora'}
        />
        <Kpi
          label="Puntaje promedio de la central"
          value={scorePromedio ?? '—'}
          sub={scorePromedio != null ? `${conScore.length} con puntaje` : undefined}
          tone="blue"
          unavailable={scorePromedio == null}
          Icon={IconShieldCheck}
        />
        <Kpi
          label="Zona riesgo M8-14"
          value={zonaRiesgo}
          tone="purple"
          accent="risk"
          Icon={IconUsers}
          onClick={() => setRiesgo(riesgo === 'zona' ? 'todos' : 'zona')}
          active={riesgo === 'zona'}
        />
      </KpiRow>

      {enRiesgo.length > 0 && (
        <div className="mb-4 rounded-xl border border-purple-200 bg-purple-50/60 p-3">
          <div className="flex items-center gap-2 text-purple-700">
            <IconAlertTriangle size={16} />
            <span className="text-xs font-bold uppercase tracking-wide">
              Zona de riesgo M8-14 · {enRiesgo.length}
            </span>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {enRiesgo.map((r) => (
              <Chip key={r.contratoId} tone="risk">
                {r.inquilino} · M{r.mes}
              </Chip>
            ))}
          </div>
        </div>
      )}

      <FiltroBar
        count={`${filtrados.length} de ${total}`}
        onClear={filtroActivo ? limpiar : undefined}
      >
        <div className="relative w-full sm:w-72">
          <span className="pointer-events-none absolute inset-y-0 left-2.5 flex items-center text-ink-400">
            <IconSearch size={14} />
          </span>
          <input
            type="search"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Nombre, documento, inmueble o teléfono…"
            aria-label="Buscar por nombre, documento, inmueble o teléfono"
            className="w-full rounded-lg border border-ink-200 bg-white py-1.5 pl-8 pr-2.5 text-xs text-ink-700 placeholder:text-ink-400 focus:border-primary-600 focus:outline-none focus:ring-[3px] focus:ring-primary-600/10"
          />
        </div>
        <FiltroSelect
          label="Riesgo"
          value={riesgo}
          onChange={setRiesgo}
          options={[
            { value: 'todos', label: 'Todos los meses' },
            { value: 'zona', label: 'En zona M8-14' },
            { value: 'fuera', label: 'Fuera de M8-14' },
          ]}
        />
        <FiltroSelect
          label="Pago"
          value={pago}
          onChange={setPago}
          options={[
            { value: 'todos', label: 'Todos los pagos' },
            { value: 'al_dia', label: 'Al día' },
            { value: 'mora', label: 'En mora' },
          ]}
        />
        <FiltroSelect
          label="Resultado"
          value={resultado}
          onChange={setResultado}
          options={[
            { value: 'todos', label: 'Todos los resultados' },
            { value: 'aprobado', label: resultadoLabel('aprobado') },
            { value: 'condicionado', label: resultadoLabel('condicionado') },
            { value: 'rechazado', label: resultadoLabel('rechazado') },
          ]}
        />
        {municipios.length > 0 && (
          <FiltroSelect
            label="Municipio"
            value={municipio}
            onChange={setMunicipio}
            options={[
              { value: 'todos', label: 'Todos los municipios' },
              ...municipios.map((m) => ({ value: m, label: m })),
            ]}
          />
        )}
      </FiltroBar>

      <SeccionEstado
        loading={loading} datos={!!data}
        error={error}
        onRetry={reload}
        vacio={
          !loading && filtrados.length === 0
            ? {
                icon: IconUsers,
                titulo: filtroActivo ? 'Sin inquilinos con estos filtros' : 'Sin inquilinos activos',
                descripcion: filtroActivo
                  ? 'Ajuste o limpie los filtros para ver más resultados.'
                  : 'Aún no hay contratos activos con inquilinos para mostrar.',
                action: filtroActivo ? (
                  <button
                    onClick={limpiar}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-ink-200 px-3 py-1.5 text-xs font-semibold text-ink-700 hover:border-primary-400 hover:text-primary-600 transition-colors"
                  >
                    Limpiar filtros
                  </button>
                ) : undefined,
              }
            : false
        }
      >
        <div className="@container">
          {/* Tabla: solo con ancho suficiente para que no haya que correrla de lado. */}
          <div className="hidden @4xl:block">
            <Tabla zebra head={head}>
              {filtrados.map((r) => {
                const abierto = expanded === r.contratoId
                return (
                  <Fragment key={r.contratoId}>
                    <FilaTabla r={r} abierto={abierto} onAlternar={alternar} />
                    {abierto && (
                      <tr>
                        <td
                          id={`ficha-tabla-${r.contratoId}`}
                          colSpan={head.length}
                          className="border-b border-ink-100 bg-ink-50/60 px-4 py-3"
                        >
                          <Ficha r={r} />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                )
              })}
            </Tabla>
          </div>

          {/* Tarjetas: pantallas angostas, zoom alto o celular. */}
          <ul className="grid items-start gap-3 @2xl:grid-cols-2 @4xl:hidden">
            {filtrados.map((r) => (
              <TarjetaInquilino
                key={r.contratoId}
                r={r}
                abierto={expanded === r.contratoId}
                onAlternar={alternar}
              />
            ))}
          </ul>
        </div>
      </SeccionEstado>
    </div>
  )
}

// ── Piezas de la lista ──────────────────────────────────────

interface PiezaProps {
  r: InquilinoRow
  abierto: boolean
  onAlternar: (contratoId: string) => void
}

/** Un API anterior no manda cargaPct: se calcula aquí (sin cortes; el color sí viene del API). */
const cargaDe = (r: InquilinoRow) =>
  r.cargaPct ?? (r.ingresos && r.ingresos > 0 ? Math.round((r.canon / r.ingresos) * 100) : null)

/** Ficha expandible: datos del solicitante y del contrato que no caben en la fila. */
function Ficha({ r }: { r: InquilinoRow }) {
  const carga = cargaDe(r)
  return (
    <div className="grid grid-cols-2 gap-x-6 gap-y-2.5 @xl:grid-cols-3 @5xl:grid-cols-4">
      <Campo label="Email">
        {r.email ? (
          <a
            href={`mailto:${r.email}`}
            title={r.email}
            className="inline-flex max-w-full items-center gap-1 text-primary-600 hover:underline"
          >
            <IconMail size={12} className="shrink-0" />
            <span className="truncate">{r.email}</span>
          </a>
        ) : (
          '—'
        )}
      </Campo>
      <Campo label="Ocupación">{r.ocupacion ?? '—'}</Campo>
      <Campo label="Empresa">{r.empresa ?? '—'}</Campo>
      <Campo label="Tipo de persona">
        {r.tipoPersona ? (TIPO_PERSONA[r.tipoPersona] ?? capitalizar(r.tipoPersona)) : '—'}
      </Campo>
      <Campo label="Actividad económica">{r.actividadEconomica ?? '—'}</Campo>
      <Campo label="Ingresos declarados">{r.ingresos != null ? money(r.ingresos) : '—'}</Campo>
      <Campo label="Carga sobre ingreso declarado">
        {carga != null ? <Chip tone={tono(r.cargaTono)}>{carga}%</Chip> : '—'}
      </Campo>
      <Campo label="Vence">{fechaCorta(r.fechaFin)}</Campo>
    </div>
  )
}

function ResultadoChip({ r }: { r: InquilinoRow }) {
  return <Chip tone={r.resultado ? resultadoTone(r.resultado) : 'gray'}>{resultadoLabel(r.resultado)}</Chip>
}

function PagoChip({ r }: { r: InquilinoRow }) {
  return r.pago === 'mora' ? (
    <Chip tone="red">
      <IconAlertTriangle size={11} /> En mora
    </Chip>
  ) : (
    <Chip tone="green">Al día</Chip>
  )
}

function MesChip({ r }: { r: InquilinoRow }) {
  return (
    // `mes` son los meses transcurridos desde el inicio (API mesesTranscurridos): empieza en 0.
    <span title={`${r.mes} ${r.mes === 1 ? 'mes' : 'meses'} desde el inicio del contrato`}>
      <Chip tone={esZonaRiesgo(r.mes) ? 'risk' : 'gray'}>M{r.mes}</Chip>
    </span>
  )
}

function Telefono({ tel, className = '' }: { tel: string; className?: string }) {
  return (
    <a
      href={telHref(tel)}
      className={`inline-flex items-center gap-1 whitespace-nowrap transition-colors hover:text-primary-600 ${className}`}
    >
      <IconPhone size={11} className="shrink-0" />
      {tel}
    </a>
  )
}

function FilaTabla({ r, abierto, onAlternar }: PiezaProps) {
  return (
    <tr>
      <Td>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="text-[13px] font-semibold text-ink-900">{r.inquilino}</span>
          {r.origen === 'migracion' && <Chip tone="purple">Migrado</Chip>}
        </div>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-ink-500">
          {r.cedula && <span className="whitespace-nowrap">Documento {r.cedula}</span>}
          {r.telefono && <Telefono tel={r.telefono} />}
        </div>
        {r.coarrendatario && (
          <div className="text-[11px] text-ink-500">Coarrendatario: {r.coarrendatario}</div>
        )}
      </Td>
      <Td className="min-w-[10rem]">
        <div className="text-ink-900">{r.inmueble}</div>
        {r.municipio && <div className="text-[11px] text-ink-500">{r.municipio}</div>}
      </Td>
      <Td>
        <div className="whitespace-nowrap font-semibold tabular-nums text-ink-900">{money(r.canon)}</div>
        <div className="mt-1">
          <MesChip r={r} />
        </div>
      </Td>
      <Td>
        <ResultadoChip r={r} />
        {r.score != null && (
          <div className="mt-1 flex items-center gap-1.5 whitespace-nowrap text-[11px] text-ink-500">
            Puntaje <Chip tone={tono(r.scoreTono)}>{r.score}</Chip>
          </div>
        )}
      </Td>
      <Td>
        <PagoChip r={r} />
      </Td>
      <Td className="text-right">
        <div className="inline-flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onAlternar(r.contratoId)}
            aria-label={`${abierto ? 'Ocultar' : 'Ver'} ficha de ${r.inquilino}`}
            aria-expanded={abierto}
            aria-controls={abierto ? `ficha-tabla-${r.contratoId}` : undefined}
            title={abierto ? 'Ocultar ficha' : 'Ver ficha'}
            className={`${BTN_FILA} w-8 px-0 @5xl:w-auto @5xl:px-2.5`}
          >
            {abierto ? <IconChevronUp size={14} /> : <IconChevronDown size={14} />}
            <span className="hidden @5xl:inline">Ficha</span>
          </button>
          <Link
            href={`/expedientes/${r.expedienteId}`}
            aria-label={`Ver estudio de ${r.inquilino}`}
            className={BTN_FILA}
          >
            Ver
            <IconArrowRight size={13} />
          </Link>
        </div>
      </Td>
    </tr>
  )
}

function Dato({ label, children, className = '' }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={`min-w-0 ${className}`}>
      <dt className="text-[10px] font-bold uppercase tracking-wide text-ink-500">{label}</dt>
      <dd className="mt-1 text-xs text-ink-800">{children}</dd>
    </div>
  )
}

function TarjetaInquilino({ r, abierto, onAlternar }: PiezaProps) {
  const idFicha = `ficha-tarjeta-${r.contratoId}`
  return (
    <li className="rounded-xl border border-ink-200 bg-white p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="text-[13px] font-semibold leading-snug text-ink-900">{r.inquilino}</span>
            {r.origen === 'migracion' && <Chip tone="purple">Migrado</Chip>}
          </div>
          {r.cedula && <p className="mt-0.5 text-[11px] text-ink-500">Documento {r.cedula}</p>}
        </div>
        <div className="shrink-0">
          <PagoChip r={r} />
        </div>
      </div>

      <p className="mt-2 text-xs text-ink-700">
        {r.inmueble}
        {r.municipio && <span className="text-ink-500"> · {r.municipio}</span>}
      </p>
      {r.telefono && (
        <div className="mt-1.5 text-xs">
          <Telefono tel={r.telefono} className="font-medium text-primary-700" />
        </div>
      )}
      {r.coarrendatario && (
        <p className="mt-1 text-[11px] text-ink-500">Coarrendatario: {r.coarrendatario}</p>
      )}

      <dl className="mt-3 grid grid-cols-3 gap-3 rounded-lg bg-ink-50 p-3">
        <Dato label="Canon">
          <span className="whitespace-nowrap font-semibold tabular-nums text-ink-900">{money(r.canon)}</span>
        </Dato>
        <Dato label="Mes">
          <MesChip r={r} />
        </Dato>
        <Dato label="Puntaje">
          {r.score != null ? <Chip tone={tono(r.scoreTono)}>{r.score}</Chip> : <span className="text-ink-400">—</span>}
        </Dato>
        <Dato label="Evaluación" className="col-span-3">
          <ResultadoChip r={r} />
        </Dato>
      </dl>

      {abierto && (
        <div id={idFicha} className="@container mt-3 rounded-lg border border-ink-100 p-3">
          <Ficha r={r} />
        </div>
      )}

      <div className="mt-3 flex gap-2">
        <button
          type="button"
          onClick={() => onAlternar(r.contratoId)}
          aria-label={`${abierto ? 'Ocultar' : 'Ver'} ficha de ${r.inquilino}`}
          aria-expanded={abierto}
          aria-controls={abierto ? idFicha : undefined}
          className={`${BTN_FILA} h-10 flex-1`}
        >
          {abierto ? <IconChevronUp size={14} /> : <IconChevronDown size={14} />}
          {abierto ? 'Ocultar ficha' : 'Ver ficha'}
        </button>
        <Link
          href={`/expedientes/${r.expedienteId}`}
          aria-label={`Ver estudio de ${r.inquilino}`}
          className={`${BTN_FILA} h-10 flex-1`}
        >
          Ver estudio
          <IconArrowRight size={13} />
        </Link>
      </div>
    </li>
  )
}
