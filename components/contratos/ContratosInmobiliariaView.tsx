/**
 * ContratosInmobiliariaView — vista de Contratos para la inmobiliaria con el
 * diseño del mockup 13_v2 (tab "Contratos"): 3 stat-cards + tres paneles por
 * etapa (Pendientes de generar / En proceso de firma / Contratos activos) con
 * el lenguaje visual de EstudiosExpedientesFusion (stat-cards font-black,
 * paneles con punto de color, chips de código monospace y badges pill con bdot).
 *
 * NO inventa datos: reutiliza contratoService.getStats (KPIs reales) y
 * contratoService.getAllContratos (listado), agrupando por estado igual que
 * No se replican columnas ficticias del mockup (tier, tipo de contrato
 * comercial, cédula, firma por-parte) — solo campos reales.
 * Es la vista de todos los roles: Cofianza también necesita buscar, paginar y
 * encontrar los terminados y cancelados (antes veía 100 contratos sin buscador).
 *
 * Reporte de la Oficina Virtual (25-nov), puntos 1 y 7: los contadores salen de GET /oficina-virtual/conteos (el
 * mismo «por generar» del Inicio, sin el tope de 50 de la lista), con esqueleto mientras cargan (antes un 0 que luego
 * saltaba al total), y «Activos» dice los cancelados y terminados («0 (4 cancelados)»), que antes solo se veían
 * desplegando el panel de abajo.
 *
 * Responsive: cada panel se adapta al ancho que de verdad tiene la vista (container query, no el de la ventana: el
 * menú lateral, la Oficina Virtual sin menú o el del propietario dejan anchos distintos). Tabla desde 56rem, sin
 * ancho mínimo forzado (el texto largo se parte en vez de correr la tabla de lado); debajo, una fila-tarjeta por
 * contrato con el estado arriba y la acción a todo el ancho (ListaAdaptable).
 */

'use client'

import { Fragment, useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { contratoService, type IContratosStats } from '@/services/contratoService'
import type { IContratoListItem, IContratoMeta, IContratoListFilters } from '@/types/contrato'
import { ESTADOS_CONTRATO, type EstadoContratoKey, etiquetaContrato, formatCurrency, formatDate, formatDateTime, rutaContrato } from '@/lib/constants'
import { cn, formatNumeroEstudio } from '@/lib/utils'
import { tieneTrabaContrato, useAprobadosSinContrato } from '@/hooks/useAprobadosSinContrato'
import { etapaDeTraba, etiquetaTraba } from '@/lib/etapaEstudio'
import { usePuedeEditar } from '@/hooks/usePuedeEditar'
import { useConteosOficina } from '@/hooks/useConteosOficina'
import { notaContratosCerrados } from '@/lib/contratosCancelados'
import type { SeccionOficina } from '@/types/oficinaVirtual'
import { ContratosFilters } from './ContratosFilters'
import { Skeleton, SkeletonCards, SkeletonTable } from '@/components/ui/Skeleton'
import { AvisoCifras } from '@/components/ui/AvisoCifras'
import { ErrorLectura } from '@/components/ui/ErrorLectura'
import {
  IconAlertTriangle,
  IconFileText,
  IconChevronDown,
  IconChevronRight,
  IconArrowLeft,
  IconArrowRight,
  IconRefresh,
} from '@/components/icons'

// ── Helpers de presentación ──

function arrendatario(c: IContratoListItem): string {
  // Adenda 5: el contrato va a nombre del titular de la decisión, que puede no ser el solicitante.
  if (c.arrendatario_contrato_nombre?.trim()) return c.arrendatario_contrato_nombre.trim()
  const s = c.expedientes?.solicitantes
  const nombre = s ? `${s.nombre ?? ''} ${s.apellido ?? ''}`.trim() : ''
  return nombre || '—'
}

type InmuebleResumen = { codigo?: string | null; direccion?: string | null; ciudad?: string | null } | null | undefined

function Inmueble({ inm }: { inm: InmuebleResumen }) {
  if (!inm) return <span className="text-gray-500">—</span>
  return (
    <div>
      <span className="text-gray-900">
        {inm.codigo && (
          <span className="mr-1.5 whitespace-nowrap rounded bg-gray-100 px-1.5 py-0.5 font-mono text-xs font-bold">{inm.codigo}</span>
        )}
        {inm.direccion}
      </span>
      {inm.ciudad && <span className="block text-xs text-gray-500">{inm.ciudad}</span>}
    </div>
  )
}

function Propiedad({ c }: { c: IContratoListItem }) {
  return <Inmueble inm={c.expedientes?.inmuebles} />
}

const canon = (c: IContratoListItem) => (
  <span className="whitespace-nowrap font-bold text-gray-900">{c.valor_arriendo ? formatCurrency(c.valor_arriendo) : '—'}</span>
)

// En la tabla ancha, una línea. Más angosto (la tarjeta, o la tabla de 56 a 64rem) la hora baja entera a la segunda
// línea: la fecha y la hora no se parten por dentro («p.» arriba y «m.» abajo).
const fechaCelda = (texto: string) => (
  <span className="text-xs text-gray-500 @5xl:whitespace-nowrap">
    {texto.split(', ').map((parte, i) => (
      <Fragment key={i}>
        {i > 0 && ', '}
        <span className="whitespace-nowrap">{parte}</span>
      </Fragment>
    ))}
  </span>
)

const fecha = (iso: string | null) => (iso ? formatDateTime(iso) : '—')

/**
 * Primera columna = enlace al contrato, con su número: el nombre ya lleva al
 * contrato, sin depender del botón de la última columna.
 */
function Arrendatario({ c }: { c: IContratoListItem }) {
  return (
    <Link href={rutaContrato(c)} className="font-medium text-primary-700 hover:underline">
      {arrendatario(c)}
      {c.numero && <span className="block whitespace-nowrap font-mono text-xs font-normal text-gray-500">N° {c.numero}</span>}
    </Link>
  )
}

// ── Badges tipo pill con bdot: el color de cada estado sale de ESTADOS_CONTRATO
// (una sola fuente); el label, de etiquetaContrato ─────────────────────────

function EstadoBadge({ c }: { c: IContratoListItem }) {
  const conf = ESTADOS_CONTRATO[c.estado as EstadoContratoKey] ?? ESTADOS_CONTRATO.borrador
  const label = etiquetaContrato(c.estado, !!c.destinacion)
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <span className={cn('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-bold', conf.bgColor, conf.textColor)}>
        <span className={cn('h-1.5 w-1.5 rounded-full', conf.dotColor, c.estado === 'pendiente_firma' && 'animate-pulse')} />
        {label}
      </span>
      {c.origen === 'migracion' && (
        <span className="inline-flex items-center rounded-md bg-purple-50 px-2 py-0.5 text-[11px] font-semibold text-purple-700">Migrado</span>
      )}
    </span>
  )
}

// ── Componente ───────────────────────────────────────────────

/** Grupos de estado por panel. El backend acepta `estado` separado por comas. */
const ESTADOS_PENDIENTES = 'borrador,en_revision,aprobado'
// firma_incompleta (V3) va con "en firma": es trabajo pendiente del gestor (reenviar o cancelar).
const ESTADOS_EN_FIRMA = 'pendiente_firma,firma_incompleta'
const ESTADOS_ACTIVOS = 'firmado,vigente'
// Plegado: se piden solo al abrirlo (o al filtrar por uno de estos estados).
const ESTADOS_CERRADOS = 'finalizado,cancelado'

/** Lo que devuelve cada consulta de grupo (filas + su paginación). */
interface Grupo {
  data: IContratoListItem[]
  meta: IContratoMeta
}

const GRUPO_VACIO: Grupo = { data: [], meta: { total: 0, page: 1, limit: 0, totalPages: 0 } }

/** Los contadores de esta pestaña (los mismos que lee el encabezado de la página: una sola petición). */
export const SECCIONES_CONTRATOS: readonly SeccionOficina[] = ['contratos']

/**
 * Si el usuario filtra por un estado concreto, ese estado solo debe alimentar
 * SU panel: los otros dos quedan vacíos en vez de ignorar el filtro.
 */
function estadosDelGrupo(grupo: string, filtro?: string): string | null {
  if (!filtro) return grupo
  const permitidos = grupo.split(',')
  return permitidos.includes(filtro) ? filtro : null
}

export function ContratosInmobiliariaView() {
  const [pendientes, setPendientes] = useState<Grupo>(GRUPO_VACIO)
  const [enFirma, setEnFirma] = useState<Grupo>(GRUPO_VACIO)
  const [activos, setActivos] = useState<Grupo>(GRUPO_VACIO)
  const [stats, setStats] = useState<IContratosStats | null>(null)
  const [loading, setLoading] = useState(true)
  // Solo la PRIMERA carga tapa la pantalla; al filtrar dejamos la tabla puesta
  // y el spinner va dentro del buscador (menos parpadeo).
  const [primeraCarga, setPrimeraCarga] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Estudios aprobados a los que aún les falta el contrato: no son contratos,
  // por eso no salían en esta pestaña pese a ser el trabajo pendiente real.
  const {
    expedientes: sinContrato,
    isLoading: loadingSinContrato,
    error: errorSinContrato,
    refetch: recargarSinContrato,
  } = useAprobadosSinContrato()

  // Filtros + paginación del panel de activos (el único que puede crecer sin
  // techo; pendientes y en firma son colas de trabajo y se muestran completas).
  const [filters, setFilters] = useState<IContratoListFilters>({})
  const [search, setSearch] = useState('')
  const [pageActivos, setPageActivos] = useState(1)
  const [verCerrados, setVerCerrados] = useState(false)
  const [cerrados, setCerrados] = useState<Grupo>(GRUPO_VACIO)
  const [pageCerrados, setPageCerrados] = useState(1)
  const puedeEditar = usePuedeEditar()

  // Debounce de la búsqueda: sin esto cada tecla dispara 3 consultas.
  useEffect(() => {
    const t = setTimeout(() => {
      setFilters((prev) => (prev.search === (search || undefined) ? prev : { ...prev, search: search || undefined }))
      setPageActivos(1)
      setPageCerrados(1)
    }, 300)
    return () => clearTimeout(t)
  }, [search])

  const { estado: estadoFiltro, fecha_desde, fecha_hasta, search: searchAplicado } = filters

  // Solo cuenta la última carga: estado, fechas y página disparan cargar() sin
  // debounce, y una respuesta vieja que tardó más no puede pisar la vigente.
  const peticionRef = useRef(0)
  const cargar = useCallback(async () => {
    const n = ++peticionRef.current
    setLoading(true)
    setError(null)
    const comunes = { search: searchAplicado, fecha_desde, fecha_hasta, sortBy: 'created_at', sortDir: 'desc' as const }
    const pedir = async (estados: string | null, extra: Partial<IContratoListFilters>): Promise<Grupo> => {
      if (!estados) return GRUPO_VACIO
      return contratoService.getAllContratos({ ...comunes, ...extra, estado: estados })
    }
    try {
      const [p, f, a, c] = await Promise.all([
        pedir(estadosDelGrupo(ESTADOS_PENDIENTES, estadoFiltro), { limit: 50, page: 1 }),
        pedir(estadosDelGrupo(ESTADOS_EN_FIRMA, estadoFiltro), { limit: 50, page: 1 }),
        pedir(estadosDelGrupo(ESTADOS_ACTIVOS, estadoFiltro), { limit: 20, page: pageActivos }),
        pedir(verCerrados ? estadosDelGrupo(ESTADOS_CERRADOS, estadoFiltro) : null, { limit: 20, page: pageCerrados }),
      ])
      if (n !== peticionRef.current) return
      setPendientes(p)
      setEnFirma(f)
      setActivos(a)
      setCerrados(c)
    } catch (e) {
      if (n !== peticionRef.current) return
      setError(e instanceof Error ? e.message : 'Error al cargar contratos')
    } finally {
      if (n === peticionRef.current) {
        setLoading(false)
        setPrimeraCarga(false)
      }
    }
  }, [searchAplicado, estadoFiltro, fecha_desde, fecha_hasta, pageActivos, verCerrados, pageCerrados])

  useEffect(() => {
    cargar()
  }, [cargar])

  // Los KPI son globales (no dependen de los filtros): se piden una sola vez. Salen de los conteos de la Oficina
  // Virtual; con una API anterior (sin ese endpoint), de /contratos/stats y de la lista, como antes.
  const ov = useConteosOficina(SECCIONES_CONTRATOS)
  const conteos = ov.data?.contratos ?? null
  const sinConteos = ov.disponible === false
  useEffect(() => {
    if (!sinConteos) return
    let cancel = false
    contratoService.getStats().then((s) => {
      if (!cancel) setStats(s)
    }).catch(() => {})
    return () => {
      cancel = true
    }
  }, [sinConteos])
  const cargandoConteos = sinConteos ? false : ov.isLoading && !ov.data
  // Punto 7: «(4 cancelados)» junto a los activos; tocarlo abre el panel plegado de abajo.
  const cerradosRef = useRef<HTMLDivElement>(null)
  const notaCerrados = notaContratosCerrados(conteos ?? (stats ? { cancelados: stats.cancelados, finalizados: stats.finalizados } : null))
  const abrirCerrados = () => {
    setVerCerrados(true)
    requestAnimationFrame(() => cerradosRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
  }

  const hasActiveFilters = !!(search || filters.estado || filters.fecha_desde || filters.fecha_hasta)
  // La búsqueda también acota los estudios aprobados sin contrato (antes los ignoraba).
  const plegar = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  const sinContratoVisibles = searchAplicado
    ? sinContrato.filter((e) =>
        plegar(
          [e.solicitante?.nombre, e.numero_expediente, formatNumeroEstudio(e.numero_expediente), e.inmueble?.codigo, e.inmueble?.direccion, e.inmueble?.ciudad]
            .filter(Boolean)
            .join(' '),
        ).includes(plegar(searchAplicado.trim())),
      )
    : sinContrato
  // Reporte de Gerencia (21-nov): con traba_contrato (canon, segundo firmante sin terminar o resultado vencido)
  // no son contratos por generar: van aparte, con su etiqueta y sin «Generar contrato».
  const porGenerar = sinContrato.filter((e) => !tieneTrabaContrato(e))
  const porGenerarVisibles = sinContratoVisibles.filter((e) => !tieneTrabaContrato(e))
  // Bloque 4: el vencido ya no tiene nada por resolver (lo que sigue es un estudio nuevo): va en su propio panel.
  const esVencido = (e: (typeof sinContrato)[number]) => e.traba_contrato?.codigo === 'vencido'
  const conTraba = sinContrato.filter((e) => tieneTrabaContrato(e) && !esVencido(e))
  const conTrabaVisibles = sinContratoVisibles.filter((e) => tieneTrabaContrato(e) && !esVencido(e))
  const vencidos = sinContrato.filter(esVencido)
  const vencidosVisibles = sinContratoVisibles.filter(esVencido)
  const tablaAprobados = (filas: typeof sinContrato) => (
    <ListaAdaptable
      filas={filas}
      tituloPrincipal="Arrendatario"
      principal={(e) => {
        const etapaTraba = etapaDeTraba(e.traba_contrato?.codigo)
        return (
          <>
            <Link href={`/expedientes/${e.id}`} className="font-medium text-primary-700 hover:underline">
              {e.solicitante?.nombre ?? '—'}
            </Link>
            {etapaTraba && (
              <span className={cn('block text-xs font-medium', etapaTraba === 'vencido' ? 'text-gray-600' : 'text-amber-800')}>
                {etiquetaTraba(etapaTraba, e.traba_contrato)}
              </span>
            )}
          </>
        )
      }}
      tituloInmueble="Inmueble"
      inmueble={(e) => <Inmueble inm={e.inmueble} />}
      datos={[{ titulo: 'Aprobado el', valor: (e) => fechaCelda(formatDate(e.updated_at)) }]}
      accion={(e, enTarjeta) => {
        const etapaTraba = etapaDeTraba(e.traba_contrato?.codigo)
        const cta = !puedeEditar || e.traba_contrato?.codigo === 'vencido' ? 'Ver estudio' : etapaTraba ? 'Ver qué falta' : 'Generar contrato'
        return (
          <Link href={`/expedientes/${e.id}`} className={cn(BTN_CORAL, 'min-h-10', enTarjeta && BTN_TARJETA)}>
            {cta}
            <IconChevronRight size={14} />
          </Link>
        )
      }}
    />
  )
  const onFilterChange = (patch: Partial<IContratoListFilters>) => {
    if ('search' in patch) {
      setSearch(patch.search ?? '')
      return
    }
    setFilters((prev) => ({ ...prev, ...patch }))
    setPageActivos(1)
    setPageCerrados(1)
    // Filtrar por terminado o cancelado abre su panel: si no, la lista quedaba vacía sin explicación.
    if (patch.estado && ESTADOS_CERRADOS.split(',').includes(patch.estado)) setVerCerrados(true)
  }

  const onClearFilters = () => {
    setSearch('')
    setFilters({})
    setPageActivos(1)
    setPageCerrados(1)
  }

  if (primeraCarga) {
    return (
      <div className="space-y-6">
        <SkeletonTable filas={1} columnas={4} etiqueta="Cargando filtros…" />
        <SkeletonCards cantidad={3} etiqueta="Cargando indicadores…" />
        <SkeletonTable filas={3} columnas={5} etiqueta="Cargando contratos…" />
        <SkeletonTable filas={3} columnas={5} etiqueta="Cargando contratos…" />
      </div>
    )
  }

  return (
    <div className="@container space-y-6">
      {/* El error va dentro de la vista, no en lugar de ella: si falla una
          búsqueda, el usuario tiene que poder quitar el filtro. */}
      {error && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700" role="alert">
          <IconAlertTriangle size={18} className="shrink-0" />
          <span className="flex-1">{error}</span>
          <button
            type="button"
            onClick={() => void cargar()}
            disabled={loading}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs sm:min-h-0 font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
          >
            <IconRefresh size={14} /> Reintentar
          </button>
        </div>
      )}

      {/* Búsqueda y filtros: antes la vista pedía 100 contratos de golpe y el
          101 desaparecía sin aviso. */}
      <ContratosFilters
        filters={{ ...filters, search }}
        isLoading={loading}
        onFilterChange={onFilterChange}
        onClearFilters={onClearFilters}
        hasActiveFilters={hasActiveFilters}
      />

      {/* Stat cards: mientras cargan, esqueleto; sin la cifra (falló), «—» y se puede reintentar: un 0 contradecía los
          paneles de abajo. */}
      {!sinConteos && !cargandoConteos && !conteos && <AvisoCifras onReintentar={() => void ov.refetch()} cargando={ov.isLoading} />}
      <div className="grid grid-cols-1 gap-3 @xl:grid-cols-3 @xl:gap-4">
        <StatCard
          label="Pendientes de generar"
          // El total real (el mismo del Inicio); la lista de abajo puede mostrar menos.
          value={conteos ? conteos.aprobados_sin_contrato.por_generar : sinConteos && !loadingSinContrato && !errorSinContrato ? porGenerar.length : null}
          cargando={cargandoConteos || (sinConteos && loadingSinContrato)}
          color="text-coral-700"
          sub="Estudios aprobados sin contrato"
        />
        <StatCard
          label="En proceso de firma"
          value={conteos ? conteos.en_firma : stats ? stats.en_proceso_firma + (stats.por_estado.firma_incompleta ?? 0) : null}
          cargando={cargandoConteos}
          color={ESTADOS_CONTRATO.pendiente_firma.textColor}
          sub="Esperando firmas o por reenviar"
        />
        <StatCard
          label="Activos"
          value={conteos ? conteos.activos : (stats?.activos ?? null)}
          cargando={cargandoConteos}
          color={ESTADOS_CONTRATO.vigente.textColor}
          sub="Contratos vigentes"
          nota={
            notaCerrados && (
              <button
                type="button"
                onClick={abrirCerrados}
                aria-label={`${notaCerrados.replace(/[()]/g, '')}: ver los contratos terminados y cancelados`}
                className="-my-2 inline-flex min-h-10 items-center text-xs font-semibold text-gray-700 underline decoration-dotted underline-offset-2 hover:text-gray-900 focus-visible:outline-2 focus-visible:outline-primary-600"
              >
                {notaCerrados}
              </button>
            )
          }
        />
      </div>

      {/* Estudios aprobados a los que todavía les falta generar el contrato.
          No son contratos, por eso ninguna consulta de esta pestaña los veía. */}
      <Panel
        title="Estudios aprobados sin contrato"
        // Colores de ESTADOS_CONTRATO (una sola fuente): lo que todavía no se envía a firma, el gris del borrador.
        dot={ESTADOS_CONTRATO.borrador.dotColor}
        subtitle="Genere el contrato desde el estudio"
      >
        {loadingSinContrato ? (
          <SkeletonTable filas={2} columnas={4} etiqueta="Buscando estudios aprobados…" className="rounded-none border-0" />
        ) : errorSinContrato ? (
          <ErrorLectura
            texto="No pudimos cargar los estudios aprobados que esperan contrato."
            onReintentar={recargarSinContrato}
            className="m-4"
          />
        ) : porGenerarVisibles.length === 0 ? (
          // Sin filas cargadas pero con pendientes (la lista trae los aprobados más recientes), no se dice «ninguno».
          porGenerar.length === 0 && (conteos?.aprobados_sin_contrato.por_generar ?? 0) > 0 ? null : (
            <EmptyRow
              texto={porGenerar.length > 0 ? 'Ningún estudio aprobado coincide con la búsqueda.' : 'Ningún estudio aprobado espera contrato.'}
            />
          )
        ) : (
          tablaAprobados(porGenerarVisibles)
        )}
        {/* La lista trae los aprobados más recientes (con contrato o sin él): si hay más pendientes que los listados, se
            dice y se lleva a Estudios, donde están todos. El enlace abre la pestaña «Aprobados» de la lista de siempre;
            con la lista de la Adenda 7 (§7), que no tiene esa pestaña, abre «Todos» (filtroDesdeUrl). Por eso el texto
            no nombra la pestaña. El contador de arriba es el total. */}
        {!loadingSinContrato && !errorSinContrato && !searchAplicado && conteos && conteos.aprobados_sin_contrato.por_generar > porGenerar.length && (
          <p className="border-t border-gray-200 px-4 py-3 text-xs text-gray-600 sm:px-6">
            Se muestran los {porGenerar.length.toLocaleString('es-CO')} más recientes de{' '}
            {conteos.aprobados_sin_contrato.por_generar.toLocaleString('es-CO')}. Los demás están en{' '}
            <Link href="/expedientes?estudio_filtro=aprobado" className="font-semibold text-primary-700 underline underline-offset-2 hover:text-primary-800">
              Estudios
            </Link>
            .
          </p>
        )}
      </Panel>

      {/* Aprobados que todavía no pueden pasar al contrato (traba_contrato): aparte, sin «Generar contrato».
          El mismo nombre que en el inicio (AccionesPendientesWidget). */}
      {!loadingSinContrato && conTraba.length > 0 && (
        <Panel
          title="Aprobados con algo por resolver"
          dot="bg-amber-500"
          subtitle="Abra el estudio para ver qué falta"
        >
          {conTrabaVisibles.length === 0 ? (
            <EmptyRow texto="Ningún estudio coincide con la búsqueda." />
          ) : (
            tablaAprobados(conTrabaVisibles)
          )}
        </Panel>
      )}

      {/* Los vencidos, aparte: su resultado ya no sirve para el contrato (lo que sigue es un estudio nuevo). */}
      {!loadingSinContrato && vencidos.length > 0 && (
        <Panel
          title="Resultado vencido"
          dot="bg-gray-400"
          // A quien es solo lectura no se le dice «cree»: lo hace alguien con permiso de edición.
          subtitle={
            puedeEditar
              ? 'Ya no sirve para el contrato: para continuar, cree un estudio nuevo'
              : 'Ya no sirve para el contrato: para continuar hace falta un estudio nuevo'
          }
        >
          {vencidosVisibles.length === 0 ? (
            <EmptyRow texto="Ningún estudio coincide con la búsqueda." />
          ) : (
            tablaAprobados(vencidosVisibles)
          )}
        </Panel>
      )}

      {/* Borradores YA generados: aquí la acción no es generar (el contrato
          existe), sino revisarlo y mandarlo a firma. */}
      <Panel title="Borradores por enviar a firma" dot={ESTADOS_CONTRATO.borrador.dotColor} subtitle="Contratos generados que faltan revisar o enviar">
        {pendientes.data.length === 0 ? (
          <EmptyRow texto={error ? SIN_LEER : 'No hay contratos en borrador.'} />
        ) : (
          <ListaAdaptable
            filas={pendientes.data}
            {...COLUMNAS_CONTRATO}
            datos={[
              { titulo: 'Canon', valor: canon },
              { titulo: 'Generado', valor: (c) => fechaCelda(fecha(c.fecha_generacion ?? c.created_at)) },
            ]}
            estado={(c) => <EstadoBadge c={c} />}
            accion={(c, enTarjeta) => (
              <Link href={rutaContrato(c)} className={cn(BTN_CORAL, enTarjeta && BTN_TARJETA)}>
                {/* Un borrador V3 puede estar en el paso 1: "enviar a firma" sería prometer de más. */}
                {!puedeEditar ? (enTarjeta ? 'Ver contrato' : 'Ver') : c.destinacion ? 'Continuar contrato' : 'Revisar y enviar a firma'}
                <IconChevronRight size={14} />
              </Link>
            )}
          />
        )}
        <ResumenTope meta={pendientes.meta} />
      </Panel>

      {/* En proceso de firma (pendiente_firma y, en V3, firma_incompleta) */}
      <Panel title="En proceso de firma" dot={ESTADOS_CONTRATO.pendiente_firma.dotColor} subtitle="Esperando firmas o por reenviar (firma incompleta)">
        {enFirma.data.length === 0 ? (
          <EmptyRow texto={error ? SIN_LEER : 'Ningún contrato en proceso de firma.'} />
        ) : (
          <ListaAdaptable
            filas={enFirma.data}
            {...COLUMNAS_CONTRATO}
            datos={[{ titulo: 'Generado', valor: (c) => fechaCelda(fecha(c.fecha_generacion ?? c.created_at)) }]}
            estado={(c) => <EstadoBadge c={c} />}
            accion={(c, enTarjeta) => <VerLink c={c} enTarjeta={enTarjeta} />}
          />
        )}
        <ResumenTope meta={enFirma.meta} />
      </Panel>

      {/* Contratos activos (firmado / vigente) */}
      <Panel title="Contratos activos" dot={ESTADOS_CONTRATO.vigente.dotColor} subtitle="Contratos vigentes">
        {activos.data.length === 0 ? (
          <EmptyRow texto={error ? SIN_LEER : 'Sin contratos activos.'} />
        ) : (
          <ListaAdaptable
            filas={activos.data}
            {...COLUMNAS_CONTRATO}
            datos={[
              { titulo: 'Canon', valor: canon },
              { titulo: 'Inicio', valor: (c) => fechaCelda(c.fecha_inicio ? formatDate(c.fecha_inicio) : '—') },
            ]}
            estado={(c) => <EstadoBadge c={c} />}
            accion={(c, enTarjeta) => <VerLink c={c} enTarjeta={enTarjeta} />}
          />
        )}
        <Paginacion meta={activos.meta} que="contratos activos" loading={loading} onPage={setPageActivos} />
      </Panel>

      {/* Terminados y cancelados: plegado, se piden al abrirlo. */}
      <div ref={cerradosRef} className="scroll-mt-4 overflow-hidden rounded-xl border border-gray-200 bg-white">
        <button
          type="button"
          onClick={() => setVerCerrados((v) => !v)}
          aria-expanded={verCerrados}
          className="flex w-full flex-wrap items-center justify-between gap-3 px-4 py-4 text-left hover:bg-gray-50/60 sm:px-6 sm:py-5"
        >
          <span className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-base font-bold text-gray-900">
            <span className="inline-block h-2 w-2 rounded-full bg-gray-400" />
            Terminados y cancelados
            {/* Punto 7: cuántos hay, sin tener que desplegarlo. */}
            {notaCerrados && <span className="text-sm font-medium text-gray-500">{notaCerrados}</span>}
          </span>
          <span className="inline-flex items-center gap-1 text-xs text-gray-500">
            {verCerrados ? 'Ocultar' : 'Ver'}
            <IconChevronDown size={14} className={cn('transition-transform', verCerrados && 'rotate-180')} />
          </span>
        </button>
        {verCerrados && (
          <div className="border-t border-gray-200">
            {loading && cerrados.data.length === 0 ? (
              <SkeletonTable filas={3} columnas={6} etiqueta="Cargando contratos terminados y cancelados…" className="rounded-none border-0" />
            ) : cerrados.data.length === 0 ? (
              <EmptyRow texto="Ningún contrato terminado ni cancelado." />
            ) : (
              <ListaAdaptable
                filas={cerrados.data}
                {...COLUMNAS_CONTRATO}
                datos={[
                  { titulo: 'Inicio', valor: (c) => fechaCelda(c.fecha_inicio ? formatDate(c.fecha_inicio) : '—') },
                  { titulo: 'Terminado', valor: (c) => fechaCelda(c.fecha_terminacion ? formatDate(c.fecha_terminacion) : '—') },
                ]}
                estado={(c) => <EstadoBadge c={c} />}
                accion={(c, enTarjeta) => <VerLink c={c} enTarjeta={enTarjeta} />}
              />
            )}
            <Paginacion meta={cerrados.meta} que="contratos terminados y cancelados" loading={loading} onPage={setPageCerrados} />
          </div>
        )}
      </div>
    </div>
  )
}

function Paginacion({
  meta,
  que,
  loading,
  onPage,
}: {
  meta: IContratoMeta
  que: string
  loading: boolean
  onPage: (cambio: (p: number) => number) => void
}) {
  if (meta.totalPages <= 1) return null
  return (
    <nav
      className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-200 px-4 py-3 sm:px-6"
      aria-label={`Paginación de ${que}`}
    >
      <p className="text-xs text-gray-500">
        Página {meta.page} de {meta.totalPages} · {meta.total} contratos
      </p>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => onPage((p) => Math.max(1, p - 1))}
          disabled={meta.page <= 1 || loading}
          aria-label={`Página anterior de ${que}`}
          className="inline-flex min-h-10 items-center gap-1 rounded-md border border-gray-200 px-3 py-1.5 text-xs font-semibold text-gray-600 transition-colors sm:min-h-0 hover:border-gray-300 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <IconArrowLeft size={14} />
          Anterior
        </button>
        <button
          type="button"
          onClick={() => onPage((p) => p + 1)}
          disabled={meta.page >= meta.totalPages || loading}
          aria-label={`Página siguiente de ${que}`}
          className="inline-flex min-h-10 items-center gap-1 rounded-md border border-gray-200 px-3 py-1.5 text-xs font-semibold text-gray-600 transition-colors sm:min-h-0 hover:border-gray-300 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Siguiente
          <IconArrowRight size={14} />
        </button>
      </div>
    </nav>
  )
}

/**
 * Aviso explícito cuando el panel muestra menos filas de las que hay. Antes el
 * tope se aplicaba en silencio y el resto simplemente no existía para el gestor.
 */
function ResumenTope({ meta }: { meta: IContratoMeta }) {
  if (meta.total <= meta.limit || meta.limit === 0) return null
  return (
    <p className="border-t border-gray-200 px-6 py-3 text-xs text-gray-500">
      Mostrando {meta.limit} de {meta.total}. Use la búsqueda o los filtros para acotar la lista.
    </p>
  )
}

// ── Subcomponentes de presentación ───────────────────────────

function StatCard({
  label,
  value,
  sub,
  color = 'text-gray-900',
  cargando = false,
  nota,
}: {
  label: string
  /** null = no se pudo leer: «—» (nunca un 0). */
  value: number | string | null
  sub: string
  color?: string
  /** Mientras carga, el esqueleto en lugar de la cifra. */
  cargando?: boolean
  /** Al lado de la cifra (p. ej. «(4 cancelados)»). */
  nota?: ReactNode
}) {
  // Angosta, una fila (nombre y ayuda a la izquierda, la cifra a la derecha): las tres tarjetas apiladas ocupaban
  // media pantalla del celular antes de la primera lista. Con ancho, la tarjeta de siempre (la grilla se ignora).
  return (
    <div
      className="grid grid-cols-[minmax(7rem,1fr)_auto] items-center gap-x-3 rounded-xl border border-gray-200 bg-white px-4 py-3 @xl:block @xl:px-5 @xl:py-4"
      aria-busy={cargando}
    >
      <div className="col-start-1 row-start-1 text-[11px] font-bold uppercase tracking-wide text-gray-500 @xl:mb-1.5">{label}</div>
      {cargando ? (
        <div className="col-start-2 row-span-2 row-start-1">
          <span className="sr-only">Cargando…</span>
          <Skeleton className="h-[30px] w-14" />
        </div>
      ) : (
        <div className="col-start-2 row-span-2 row-start-1 flex flex-wrap items-baseline justify-end gap-x-2 @xl:justify-start">
          <span className={cn('text-3xl font-black leading-none tracking-tight', color)}>{value ?? '—'}</span>
          {nota}
        </div>
      )}
      <div className="col-start-1 row-start-2 mt-1 text-xs text-gray-500">{sub}</div>
    </div>
  )
}

function Panel({
  title,
  dot,
  subtitle,
  children,
}: {
  title: string
  dot: string
  subtitle: string
  children: React.ReactNode
}) {
  return (
    <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-gray-200 px-4 py-4 sm:px-6 sm:py-5">
        <h3 className="flex items-center gap-2.5 text-base font-bold text-gray-900">
          <span className={cn('inline-block h-2 w-2 rounded-full', dot)} />
          {title}
        </h3>
        <span className="text-xs text-gray-500">{subtitle}</span>
      </div>
      <div className="overflow-x-auto">{children}</div>
    </div>
  )
}

/** La lista vacía por una lectura que falló (el aviso con «Reintentar» va arriba de la vista). */
const SIN_LEER = 'No pudimos cargar esta lista. Use «Reintentar», arriba.'

function EmptyRow({ texto }: { texto: string }) {
  return (
    <div className="px-6 py-8 text-center text-sm text-gray-500">
      <IconFileText size={28} className="mx-auto mb-2 text-gray-300" />
      {texto}
    </div>
  )
}

function VerLink({ c, enTarjeta = false }: { c: Parameters<typeof rutaContrato>[0]; enTarjeta?: boolean }) {
  return (
    <Link
      href={rutaContrato(c)}
      className={cn(
        'inline-flex items-center gap-1 rounded-md border-[1.5px] border-gray-200 px-3 py-1 text-xs font-bold text-gray-600 transition-colors hover:border-coral-500 hover:text-coral-700',
        enTarjeta && BTN_TARJETA,
      )}
    >
      {enTarjeta ? 'Ver contrato' : 'Ver'}
      <IconChevronRight size={14} />
    </Link>
  )
}

// ── Lista adaptable: tabla con ancho, filas-tarjeta sin él ───

// Sin partirse desde 64rem; más angosto, «Revisar y enviar a firma» puede ir en dos líneas en vez de correr la tabla.
const BTN_CORAL =
  'inline-flex items-center gap-1 @5xl:whitespace-nowrap rounded-md border-[1.5px] border-coral-500 px-3 py-1 text-xs font-bold text-coral-700 transition-colors hover:bg-coral-50'
/** En la tarjeta la acción ocupa todo el ancho y mide 40 px (dedo). */
const BTN_TARJETA = 'w-full min-h-10 justify-center'

/** Las dos primeras columnas de todas las listas de contratos. */
const COLUMNAS_CONTRATO = {
  tituloPrincipal: 'Arrendatario',
  principal: (c: IContratoListItem) => <Arrendatario c={c} />,
  tituloInmueble: 'Propiedad',
  inmueble: (c: IContratoListItem) => <Propiedad c={c} />,
}

interface DatoFila<T> {
  titulo: string
  valor: (fila: T) => ReactNode
}

/**
 * Desde 56rem de ancho de la vista, tabla: quién, inmueble, los datos, el estado y la acción. Debajo, una fila por
 * registro con quién y el estado arriba, el inmueble, los datos en una grilla y la acción a todo el ancho: antes la
 * tabla tenía un ancho mínimo y en pantallas pequeñas (o con zoom) había que correrla de lado para llegar al botón.
 */
function ListaAdaptable<T extends { id: string }>({
  filas,
  tituloPrincipal,
  principal,
  tituloInmueble,
  inmueble,
  datos,
  estado,
  accion,
}: {
  filas: T[]
  tituloPrincipal: string
  principal: (fila: T) => ReactNode
  tituloInmueble: string
  inmueble: (fila: T) => ReactNode
  datos: DatoFila<T>[]
  estado?: (fila: T) => ReactNode
  accion: (fila: T, enTarjeta: boolean) => ReactNode
}) {
  // Primera y última celda con el margen del encabezado del panel (sm:px-6).
  const borde = 'sm:first:pl-6 sm:last:pr-6'
  const th = cn('px-4 py-3 font-bold', borde)
  return (
    <>
      <div className="hidden overflow-x-auto @4xl:block">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-200 text-left text-[11px] uppercase tracking-wide text-gray-600">
              <th className={th}>{tituloPrincipal}</th>
              <th className={th}>{tituloInmueble}</th>
              {datos.map((d) => (
                <th key={d.titulo} className={cn(th, 'whitespace-nowrap')}>
                  {d.titulo}
                </th>
              ))}
              {estado && <th className={th}>Estado</th>}
              <th className={cn('px-4 py-3', borde)}>
                <span className="sr-only">Acción</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {filas.map((f) => (
              <tr key={f.id} className="border-b border-gray-100 last:border-0 hover:bg-gray-50/60">
                <td className={cn('px-4 py-3', borde)}>{principal(f)}</td>
                <td className="min-w-[12rem] px-4 py-3">{inmueble(f)}</td>
                {datos.map((d) => (
                  <td key={d.titulo} className="px-4 py-3">
                    {d.valor(f)}
                  </td>
                ))}
                {estado && <td className="px-4 py-3">{estado(f)}</td>}
                <td className={cn('px-4 py-3 text-right', borde)}>{accion(f, false)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="divide-y divide-gray-100 @4xl:hidden">
        {filas.map((f) => (
          <li key={f.id} className="px-4 py-4 sm:px-6">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">{principal(f)}</div>
              {estado && <div className="flex max-w-[50%] shrink-0 justify-end">{estado(f)}</div>}
            </div>
            <div className="mt-2 text-sm">{inmueble(f)}</div>
            {datos.length > 0 && (
              <dl className="mt-3 grid grid-cols-2 gap-3 rounded-lg bg-gray-50 p-3 @xl:grid-cols-3">
                {datos.map((d) => (
                  <div key={d.titulo} className="min-w-0">
                    <dt className="text-[11px] font-bold uppercase tracking-wide text-gray-600">{d.titulo}</dt>
                    <dd className="mt-0.5 text-sm">{d.valor(f)}</dd>
                  </div>
                ))}
              </dl>
            )}
            <div className="mt-3">{accion(f, true)}</div>
          </li>
        ))}
      </ul>
    </>
  )
}
