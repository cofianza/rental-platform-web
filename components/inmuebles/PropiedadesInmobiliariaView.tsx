/**
 * PropiedadesInmobiliariaView — vista de "Propiedades y Vitrina" para la
 * inmobiliaria con el diseño del mockup 13_v2 (tab Propiedades): encabezado con
 * intro + saldo de propiedades + "Agregar propiedad", stat-cards reales, chips
 * de filtro tipo pill (Todas / En vitrina / Pausadas / Sin publicar), lista de
 * filas horizontales con chip de código copiable, badge de vitrina y acciones
 * (Ver en web / Pausar-Publicar / Editar), y el panel de solicitudes de visita.
 *
 * NO inventa datos: reutiliza useInmuebles (listado + filtros + paginación), el
 * toggle real inmuebleService.toggleVisibleVitrina + updateInmuebleInList
 * optimista, y TIPO_LABELS. El mockup usaba `nombre`, `visitas` y `publicado`
 * que NO existen en IInmueble → se sustituyen por `direccion`,
 * money(valor_arriendo) y el badge de vitrina derivado de visible_vitrina/estado.
 * Admin/operador/propietario conservan su vista compartida (InmueblesTable).
 */

'use client'

import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { usePuedeEditar } from '@/hooks/usePuedeEditar'
import Image from 'next/image'
import { esStorageSupabase } from '@/lib/imagenes'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { toast } from 'sonner'
import { ApiClientError } from '@/lib/api'
import { useInmuebles } from '@/hooks/useInmuebles'
import { useAuth } from '@/hooks/useAuth'
import { usePerfilCompletitud } from '@/hooks/usePerfilCompletitud'
import { inmuebleService } from '@/services/inmuebleService'
import type { IInmueble, IInmuebleFilters } from '@/types/inmueble'
import { TIPO_LABELS } from './constants'
import { EstudiosActivosBadge } from './InmuebleBadges'
import { money } from '@/components/dashboard/secciones/_shared'
import { SolicitudesVisitaWidget } from './SolicitudesVisitaWidget'
import { PerfilIncompletoBanner } from './PerfilIncompletoBanner'
import { cn } from '@/lib/utils'
import { Skeleton } from '@/components/ui/Skeleton'
import {
  IconPlus,
  IconLoader,
  IconEye,
  IconEyeOff,
  IconGlobe,
  IconPencil,
  IconBuilding2,
  IconHome,
  IconImage,
  IconMapPin,
  IconBed,
  IconBath,
  IconRuler,
  IconCar,
  IconAlertTriangle,
  IconRefresh,
  IconCalendar,
} from '@/components/icons'
import { rutaDatosConRegreso } from '@/lib/datosArrendador'
import { contadoresVitrina, notaTotalVitrina, type TotalesVitrina } from '@/lib/contadoresVitrina'

/** El rechazo de la API al publicar o pausar (p. ej. sin foto de fachada) ya dice qué hacer; si no, el genérico. */
function mensajeVitrina(err: unknown): string {
  return err instanceof ApiClientError && err.statusCode >= 400 && err.statusCode < 500 && err.message
    ? err.message
    : 'Error al actualizar la visibilidad en vitrina'
}


// ── Helpers de presentación (estilo mockup) ──────────────────

type VitrinaKind = 'vitrina' | 'pausada' | 'inactiva' | 'arrendada' | 'reservada' | 'estudio'

const VITRINA_STYLE: Record<VitrinaKind, { wrap: string; dot: string; label: string }> = {
  vitrina: { wrap: 'bg-primary-50 text-primary-700', dot: 'bg-primary-600', label: 'En vitrina' },
  arrendada: { wrap: 'bg-amber-50 text-amber-700', dot: 'bg-amber-500', label: 'Arrendada' },
  // Reservada: hay un candidato aprobado con el contrato en proceso, todavía
  // sin firmar. En la base es 'ocupado' igual que "Arrendada" — el matiz lo da
  // `reservado`, que el backend calcula junto al indicador de estudios.
  reservada: { wrap: 'bg-amber-50 text-amber-700', dot: 'bg-amber-500', label: 'Reservada' },
  estudio: { wrap: 'bg-blue-50 text-blue-700', dot: 'bg-blue-500', label: 'En estudio' },
  pausada: {
    wrap: 'bg-gray-50 text-gray-600 border border-gray-200',
    dot: 'bg-gray-400',
    label: 'Pausada',
  },
  inactiva: {
    wrap: 'bg-gray-50 text-gray-600 border border-gray-200',
    dot: 'bg-gray-400',
    label: 'Inactiva',
  },
}

// Publicado DE VERDAD = flag + estado 'disponible' (la vitrina pública exige
// ambos; el flag solo no basta — un ocupado con flag residual NO se publica).
function estaPublicado(i: IInmueble): boolean {
  return i.visible_vitrina && i.estado === 'disponible'
}

// 2.5: "Pausar" = visible_vitrina=false conservando estado 'disponible'. Por
// eso "Pausada" es NO estar en vitrina estando disponible; 'inactivo' es el
// soft-delete ("Inactiva") y 'ocupado' es una propiedad comprometida.
//
// Flujo §4.2: 'ocupado' ya no significa solo "arrendada". Se reparte en dos:
//   - Reservada: contrato en proceso, aún sin firmar (`reservado`).
//   - Arrendada: contrato vigente.
// Y 'en_estudio' quedó como legado — ya no se escribe (una propiedad con
// estudios en curso se queda 'disponible' y los muestra con el contador), pero
// se sigue pintando por si queda alguna fila histórica.
function vitrinaKind(i: IInmueble): VitrinaKind {
  if (i.estado === 'inactivo') return 'inactiva'
  if (i.estado === 'ocupado') return i.reservado && !i.arrendado ? 'reservada' : 'arrendada'
  if (i.estado === 'en_estudio') return 'estudio'
  if (estaPublicado(i)) return 'vitrina'
  return 'pausada'
}

// Chips de filtro: reutilizan el mapeo de patch de VitrinaFilterChips (page).
type ChipKey = 'todas' | 'vitrina' | 'pausadas' | 'arrendadas' | 'inactivas'

const CHIPS: Array<{
  key: ChipKey
  label: string
  patch: { visible_vitrina: boolean | ''; estado: IInmueble['estado'] | '' }
}> = [
  { key: 'todas', label: 'Todas', patch: { visible_vitrina: '', estado: '' } },
  // Publicado real = flag + disponible (un ocupado con flag residual no está en la vitrina).
  { key: 'vitrina', label: 'En vitrina', patch: { visible_vitrina: true, estado: 'disponible' } },
  // 2.5: "Pausadas" = fuera de vitrina estando disponible (lo que produce Pausar).
  { key: 'pausadas', label: 'Pausadas', patch: { visible_vitrina: false, estado: 'disponible' } },
  // Punto 14 del reporte de la Oficina Virtual: el contador «Arrendadas» lleva a su lista (estado 'ocupado': arrendadas y
  // reservadas, con contrato vigente o en firma).
  { key: 'arrendadas', label: 'Arrendadas', patch: { visible_vitrina: '', estado: 'ocupado' } },
  { key: 'inactivas', label: 'Inactivas', patch: { visible_vitrina: '', estado: 'inactivo' } },
]

// ── Componente ───────────────────────────────────────────────

export function PropiedadesInmobiliariaView() {
  const router = useRouter()
  const puedeEditar = usePuedeEditar()
  const { user } = useAuth()
  // Esta vista filtra con los chips: no usa las opciones de filtro (ciudades…) y no las pide.
  const { inmuebles, meta, filters, isLoading, error, fetchInmuebles, setFilters, updateInmuebleInList } = useInmuebles({
    sinOpcionesFiltro: true,
  })

  const { completitud } = usePerfilCompletitud()
  const perfilIncompleto =
    user?.rol === 'inmobiliaria' && completitud !== null && !completitud.completo

  // Contadores de TODA la cartera (antes contaban solo la página visible y el
  // chip activo). Cada uno es el total del listado con su filtro, limit 1.
  // Reporte de la Oficina Virtual (25-nov), punto 14: Total, En vitrina, Pausadas y Arrendadas, que suman el Total
  // (lib/contadoresVitrina: pausadas = disponibles − en vitrina; arrendadas = estado 'ocupado').
  const [totales, setTotales] = useState<TotalesVitrina | null>(null)
  const conteos = totales ? contadoresVitrina(totales) : null
  // Si los conteos fallan se muestra «—»: con «…» parecían cargar sin fin.
  const [conteosError, setConteosError] = useState(false)
  const [intentoConteos, setIntentoConteos] = useState(0)
  useEffect(() => {
    let vivo = true
    const total = (f: Partial<IInmuebleFilters>) =>
      inmuebleService.getInmuebles({ ...f, page: 1, limit: 1 }).then((r) => r.meta.total)
    Promise.all([
      total({}),
      total({ visible_vitrina: true, estado: 'disponible' }),
      total({ estado: 'disponible' }),
      total({ estado: 'ocupado' }),
    ])
      .then(([t, v, d, o]) => {
        if (!vivo) return
        setTotales({ total: t, enVitrina: v, disponibles: d, arrendadas: o })
        setConteosError(false)
      })
      .catch(() => {
        if (!vivo) return
        setTotales(null)
        setConteosError(true)
      })
    return () => {
      vivo = false
    }
  }, [intentoConteos])
  const cifra = (n: number | undefined) => (n === undefined ? (conteosError ? '—' : '…') : n)

  function reintentar() {
    fetchInmuebles()
    if (conteosError) {
      setConteosError(false)
      setIntentoConteos((n) => n + 1)
    }
  }

  // Detección endurecida: los chips vitrina/pausadas setean flag + estado
  // 'disponible'; una combinación mixta (p. ej. flag=true con otro estado,
  // metida por URL o filtros externos) no resalta ningún chip específico.
  const activeChip: ChipKey =
    filters.visible_vitrina === true && filters.estado === 'disponible'
      ? 'vitrina'
      : filters.visible_vitrina === false && filters.estado === 'disponible'
        ? 'pausadas'
        : filters.estado === 'ocupado'
          ? 'arrendadas'
          : filters.estado === 'inactivo'
            ? 'inactivas'
            : 'todas'

  // "Agregar propiedad": gate por perfil incompleto → «Datos de mi inmobiliaria» con returnTo.
  function handleCreateClick() {
    if (perfilIncompleto) {
      router.push(rutaDatosConRegreso('/inmuebles/nuevo'))
      return
    }
    router.push('/inmuebles/nuevo')
  }

  // Toggle vitrina: optimista + revert (lógica de page.tsx:113-135).
  async function handleToggleVitrina(inmueble: IInmueble, value: boolean) {
    updateInmuebleInList({ ...inmueble, visible_vitrina: value })
    try {
      await inmuebleService.toggleVisibleVitrina(inmueble.id, value)
      toast.success(value ? 'Inmueble publicado en la vitrina' : 'Inmueble retirado de la vitrina')
      // Pausar/Publicar solo mueve una unidad entre «en vitrina» y «pausadas»
      // (y solo si está disponible): se ajusta local, sin volver a contar.
      if (inmueble.estado === 'disponible' && inmueble.visible_vitrina !== value) {
        const delta = value ? 1 : -1
        setTotales((t) => t && { ...t, enVitrina: t.enVitrina + delta })
      }
    } catch (err) {
      updateInmuebleInList({ ...inmueble, visible_vitrina: !value })
      // Un rechazo de la API (p. ej. sin foto de fachada) ya trae qué hacer.
      toast.error(mensajeVitrina(err))
    }
  }

  async function copiarCodigo(codigo: string) {
    try {
      await navigator.clipboard.writeText(codigo)
      toast.success(`Código ${codigo} copiado`)
    } catch {
      toast.error('No se pudo copiar el código')
    }
  }

  return (
    <div className="space-y-6">
      {perfilIncompleto && <PerfilIncompletoBanner completitud={completitud} />}
      {/* Encabezado: intro + saldo + agregar propiedad */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-medium text-gray-500">
          Gestione sus propiedades · Publique en cofianza.co · Reciba solicitudes de visita
        </p>
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-primary-600 bg-primary-50 px-3.5 py-1.5 text-sm font-bold text-primary-700">
            <IconBuilding2 size={14} />
            {meta ? meta.total : error ? '—' : '…'} {meta?.total === 1 ? 'propiedad' : 'propiedades'}
          </span>
          {/* Reporte de la Oficina Virtual (25-nov), punto 13: el acceso a las visitas vive en Inmuebles. */}
          <Link
            href="/citas"
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-primary-700 hover:text-primary-800 hover:underline"
          >
            <IconCalendar size={14} aria-hidden="true" />
            Ver mis visitas
          </Link>
          {puedeEditar && (
            <Button variante="accent" onClick={handleCreateClick}>
              <IconPlus size={16} />
              Agregar propiedad
            </Button>
          )}
        </div>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          label="Total"
          value={cifra(conteos?.total)}
          sub={conteos ? notaTotalVitrina(conteos) : 'Propiedades registradas'}
          icon={IconBuilding2}
          iconClass="bg-slate-100 text-slate-500"
        />
        <StatCard
          label="En vitrina"
          value={cifra(conteos?.enVitrina)}
          color="text-primary-600"
          sub="Publicadas en cofianza.co"
          icon={IconGlobe}
          iconClass="bg-primary-50 text-primary-600"
        />
        <StatCard
          label="Pausadas"
          value={cifra(conteos?.pausadas)}
          sub="Sin inquilino, fuera de la vitrina"
          icon={IconEyeOff}
          iconClass="bg-gray-100 text-gray-500"
        />
        <StatCard
          label="Arrendadas"
          value={cifra(conteos?.arrendadas)}
          color="text-amber-700"
          sub="Con contrato vigente o en firma"
          icon={IconHome}
          iconClass="bg-amber-50 text-amber-700"
        />
      </div>

      {/* Lista de propiedades */}
      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-200 px-4 py-4 sm:px-6 sm:py-5">
          <h3 className="flex items-center gap-2.5 text-base font-bold text-gray-900">
            <span className="inline-block h-2 w-2 rounded-full bg-primary-600" />
            Sus propiedades
          </h3>
          {/* Se acomodan en dos filas si no caben (antes se corrían de lado con barra de scroll). */}
          <div className="flex max-w-full flex-wrap items-center gap-2" role="group" aria-label="Ver propiedades">
            {CHIPS.map((c) => (
              <button
                key={c.key}
                type="button"
                aria-pressed={activeChip === c.key}
                onClick={() => setFilters({ ...c.patch, page: 1 })}
                className={cn(
                  'inline-flex min-h-10 items-center whitespace-nowrap rounded-full border-[1.5px] px-3.5 text-xs font-bold transition-colors',
                  activeChip === c.key
                    ? 'border-primary-600 bg-primary-50 text-primary-700'
                    : 'border-gray-200 bg-white text-gray-600 hover:border-primary-600',
                )}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>

        <div className={cn('relative p-4 sm:p-6', isLoading && inmuebles.length > 0 && 'pointer-events-none opacity-60')} aria-busy={isLoading}>
          {/* Al filtrar o paginar se siguen viendo las filas anteriores: que se note que se están actualizando. */}
          {isLoading && inmuebles.length > 0 && (
            <span role="status" className="absolute right-3 top-3 z-10 inline-flex items-center gap-1 rounded-full bg-white/90 px-2.5 py-1 text-xs text-gray-600 shadow-sm">
              <IconLoader size={12} className="animate-spin" /> Actualizando…
            </span>
          )}
          {isLoading && inmuebles.length === 0 ? (
            <div role="status" aria-live="polite" className="space-y-4">
              <span className="sr-only">Cargando propiedades…</span>
              {[0, 1, 2].map((k) => (
                <div key={k} className="flex flex-col gap-4 rounded-2xl border border-gray-200 p-3 sm:flex-row sm:items-center">
                  <Skeleton className="h-40 w-full shrink-0 rounded-xl sm:h-24 sm:w-36" />
                  <div className="min-w-0 flex-1 space-y-2">
                    <Skeleton className="h-4 w-24" />
                    <Skeleton className="h-5 w-2/3" />
                    <Skeleton className="h-3 w-1/3" />
                    <Skeleton className="h-6 w-28" />
                  </div>
                </div>
              ))}
            </div>
          ) : error && !isLoading ? (
            <div className="py-12 text-center" role="alert">
              <IconAlertTriangle size={40} className="mx-auto mb-3 text-amber-400" />
              <p className="text-sm font-medium text-gray-900">No pudimos cargar sus propiedades</p>
              <p className="mt-1 text-sm text-gray-500">Inténtelo de nuevo en un momento.</p>
              <Button variante="secondary" className="mt-4" onClick={reintentar}>
                <IconRefresh size={16} />
                Reintentar
              </Button>
            </div>
          ) : inmuebles.length === 0 && conteos?.total === 0 ? (
            <div className="py-12 text-center">
              <IconBuilding2 size={44} className="mx-auto mb-3 text-gray-300" />
              <p className="text-sm font-medium text-gray-900">Aún no tiene propiedades</p>
              {puedeEditar ? (
                <>
                  <p className="mt-1 text-sm text-gray-500">Agregue la primera y publíquela en la vitrina.</p>
                  <Button variante="accent" className="mt-4" onClick={handleCreateClick}>
                    <IconPlus size={16} />
                    Agregar propiedad
                  </Button>
                </>
              ) : (
                <p className="mt-1 text-sm text-gray-500">Su rol es de solo consulta.</p>
              )}
            </div>
          ) : inmuebles.length === 0 ? (
            <div className="py-12 text-center">
              <IconBuilding2 size={44} className="mx-auto mb-3 text-gray-300" />
              <p className="text-sm font-medium text-gray-900">No hay propiedades para este filtro</p>
              {puedeEditar && (
                <p className="mt-1 text-sm text-gray-500">
                  Agregue una con el botón “Agregar propiedad”.
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {inmuebles.map((i) => {
                const vk = vitrinaKind(i)
                const vs = VITRINA_STYLE[vk]
                // "Pausar" se ofrece siempre que el flag esté encendido (limpia
                // también un flag residual en no-disponibles); "Publicar" solo
                // en 'disponible' (el API rechaza publicar en otros estados).
                const flagVitrina = i.visible_vitrina
                const puedeTogglear = i.estado !== 'inactivo' && (flagVitrina || i.estado === 'disponible')
                return (
                  <div
                    key={i.id}
                    className="flex flex-col gap-4 rounded-2xl border border-gray-200 bg-white p-3 shadow-sm transition-all hover:border-primary-300 hover:shadow-md sm:flex-row sm:items-center"
                  >
                    {/* Foto de la fachada */}
                    <Link
                      href={`/inmuebles/${i.id}`}
                      className="relative h-40 w-full shrink-0 overflow-hidden rounded-xl bg-gray-100 sm:h-24 sm:w-36"
                    >
                      {i.foto_fachada_url ? (
                        <Image
                          src={i.foto_fachada_url}
                          alt={i.direccion}
                          fill
                          sizes="(max-width: 640px) 100vw, 144px"
                          unoptimized={!esStorageSupabase(i.foto_fachada_url)}
                          className="object-cover transition-transform duration-300 hover:scale-105"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-gray-300">
                          <IconImage size={30} />
                        </div>
                      )}
                      {/* Badge de vitrina sobre la foto */}
                      <span
                        className={cn(
                          'absolute left-2 top-2 inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-bold shadow-sm backdrop-blur-sm',
                          vs.wrap,
                        )}
                      >
                        <span className={cn('h-1.5 w-1.5 rounded-full', vs.dot)} />
                        {vs.label}
                      </span>
                    </Link>

                    {/* Info de la propiedad */}
                    <div className="min-w-0 flex-1">
                      <div className="mb-1 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => copiarCodigo(i.codigo)}
                          title="Click para copiar el código"
                          className="inline-flex shrink-0 items-center gap-1 rounded-md bg-primary-50 px-2 py-0.5 font-mono text-[11px] font-extrabold text-primary-700 transition-colors hover:bg-primary-100"
                        >
                          {i.codigo}
                        </button>
                        <span className="truncate text-xs font-medium text-gray-500">{i.tipo ? TIPO_LABELS[i.tipo] : '—'}</span>
                        {/* Indicador §4.2: varios candidatos en paralelo sobre la misma propiedad. */}
                        <EstudiosActivosBadge count={i.expedientes_activos} reservado={i.reservado} arrendado={i.arrendado} />
                      </div>

                      <h4 className="truncate text-base font-bold text-gray-900">{i.direccion}</h4>
                      {i.ciudad && (
                        <p className="mt-0.5 flex items-center gap-1 text-xs text-gray-500">
                          <IconMapPin size={12} className="shrink-0 text-gray-500" />
                          <span className="truncate">{i.ciudad}</span>
                        </p>
                      )}

                      {/* Chips de amenidades */}
                      <div className="mt-2 flex flex-wrap items-center gap-x-3.5 gap-y-1 text-xs font-medium text-gray-500">
                        {i.habitaciones > 0 && (
                          <span className="inline-flex items-center gap-1" title="Habitaciones">
                            <IconBed size={14} className="text-gray-500" />
                            {i.habitaciones}
                          </span>
                        )}
                        {i.banos > 0 && (
                          <span className="inline-flex items-center gap-1" title="Baños">
                            <IconBath size={14} className="text-gray-500" />
                            {i.banos}
                          </span>
                        )}
                        {i.area_m2 ? (
                          <span className="inline-flex items-center gap-1" title="Área">
                            <IconRuler size={14} className="text-gray-500" />
                            {i.area_m2} m²
                          </span>
                        ) : null}
                        {i.parqueaderos > 0 && (
                          <span className="inline-flex items-center gap-1" title="Parqueaderos">
                            <IconCar size={14} className="text-gray-500" />
                            {i.parqueaderos}
                          </span>
                        )}
                      </div>

                      {/* Precio */}
                      <p className="mt-2">
                        <span className="text-lg font-black tracking-tight text-gray-900">{money(i.valor_arriendo)}</span>
                        <span className="ml-1 text-xs font-medium text-gray-500">/mes</span>
                      </p>
                    </div>

                    {/* Acciones */}
                    <div className="flex shrink-0 flex-wrap items-center gap-2 sm:flex-col sm:items-stretch">
                      {/* «Ver en web» abre la ficha pública de la vitrina; si no está
                          publicada no hay ficha pública y se ofrece la interna. */}
                      <Link
                        href={estaPublicado(i) ? `/inmueble/${i.id}` : `/inmuebles/${i.id}`}
                        target={estaPublicado(i) ? '_blank' : undefined}
                        rel={estaPublicado(i) ? 'noopener noreferrer' : undefined}
                        className="inline-flex items-center justify-center gap-1.5 rounded-lg border-[1.5px] border-gray-200 px-3 py-1.5 text-xs font-bold text-gray-600 transition-colors hover:border-coral-500 hover:text-coral-700"
                      >
                        <IconGlobe size={13} />
                        {estaPublicado(i) ? 'Ver en web' : 'Ver ficha'}
                      </Link>
                      {puedeEditar && puedeTogglear && (
                        <button
                          type="button"
                          onClick={() => handleToggleVitrina(i, !flagVitrina)}
                          className="inline-flex items-center justify-center gap-1.5 rounded-lg border-[1.5px] border-gray-200 px-3 py-1.5 text-xs font-bold text-gray-600 transition-colors hover:border-coral-500 hover:text-coral-700"
                        >
                          {flagVitrina ? <IconEyeOff size={13} /> : <IconEye size={13} />}
                          {flagVitrina ? 'Pausar' : 'Publicar'}
                        </button>
                      )}
                      {puedeEditar && (
                        <Link
                          href={`/inmuebles/${i.id}/editar`}
                          className="inline-flex items-center justify-center gap-1.5 rounded-lg border-[1.5px] border-gray-200 px-3 py-1.5 text-xs font-bold text-gray-600 transition-colors hover:border-coral-500 hover:text-coral-700"
                        >
                          <IconPencil size={13} />
                          Editar
                        </Link>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* Paginación simple (reusa meta del listado) */}
        {meta && meta.totalPages > 1 && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-200 px-4 py-3 text-sm text-gray-500 sm:px-6">
            <span>
              Página {meta.page} de {meta.totalPages} · {meta.total} {meta.total === 1 ? 'propiedad' : 'propiedades'}
            </span>
            <div className="flex gap-2">
              <button
                onClick={() => setFilters({ page: meta.page - 1 })}
                disabled={meta.page <= 1}
                className="rounded-md border border-gray-200 px-3 py-1 font-semibold text-gray-600 hover:bg-gray-50 disabled:opacity-40"
              >
                Anterior
              </button>
              <button
                onClick={() => setFilters({ page: meta.page + 1 })}
                disabled={meta.page >= meta.totalPages}
                className="rounded-md border border-gray-200 px-3 py-1 font-semibold text-gray-600 hover:bg-gray-50 disabled:opacity-40"
              >
                Siguiente
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Solicitudes de visita recibidas (la page deja de renderizarlo para
          inmobiliaria por el early-return; se incluye aquí para evitar perderlo). */}
      <SolicitudesVisitaWidget />
    </div>
  )
}

function StatCard({
  label,
  value,
  sub,
  color = 'text-gray-900',
  icon: Icon,
  iconClass = 'bg-gray-100 text-gray-500',
}: {
  label: string
  value: number | string
  sub: string
  color?: string
  icon?: typeof IconBuilding2
  iconClass?: string
}) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4 transition-shadow hover:shadow-sm">
      <div className="flex items-center justify-between">
        <div className="text-[11px] font-bold uppercase tracking-wide text-gray-500">{label}</div>
        {Icon && (
          <span className={cn('flex h-7 w-7 items-center justify-center rounded-lg', iconClass)}>
            <Icon size={15} />
          </span>
        )}
      </div>
      <div className={cn('mt-2 text-3xl font-black leading-none tracking-tight', color)}>{value}</div>
      <div className="mt-1 text-xs text-gray-500">{sub}</div>
    </div>
  )
}
