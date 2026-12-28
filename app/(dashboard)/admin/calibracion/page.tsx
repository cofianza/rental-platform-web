/**
 * Panel de calibración del modelo — Adenda 1 a la Política V4.1, §11.
 *
 * "Todos estos valores deben poder modificarse desde el panel de calibración,
 * sin intervención de desarrollo, únicamente por la Gerencia General, y todo
 * cambio debe quedar registrado con fecha, valor anterior, valor nuevo y
 * usuario."
 *
 * Son ~130 valores ordenados por tema (no por Adenda): la pantalla abre en el
 * recorrido con el que se decide un estudio y muestra una sección a la vez. En
 * la lista cada valor es una línea; la explicación completa, el ejemplo y el
 * cambio van en su diálogo. El orden, los nombres y los textos viven en
 * components/calibracion/parametros.ts. El API valida rango, coherencia y
 * permiso y escribe el historial.
 *
 * Adenda 1 del módulo de contratos, respuesta 17: los parámetros de riesgo
 * solo los cambia la Gerencia General; a otro administrador le llegan con
 * `editable: false` y se ven de solo lectura (el API igual responde 403).
 */

'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import { Button, buttonClasses } from '@/components/ui/Button'
import { PageHeader } from '@/components/ui/PageHeader'
import { SkeletonTable } from '@/components/ui/Skeleton'
import { IconBank, IconLock, IconRefresh, IconSearch, IconX } from '@/components/icons'
import { useAuth } from '@/hooks/useAuth'
import {
  calibracionService,
  type ICascadaCentrales,
  type IHistorialCalibracion,
  type IParametroCalibracion,
  type IRevisionManual,
  type ITablasPuntaje,
} from '@/services/calibracionService'
import { EditarParametro } from '@/components/calibracion/EditarParametro'
import { Historial } from '@/components/calibracion/Historial'
import { Indicadores } from '@/components/calibracion/Indicadores'
import { Menu, vistaDe, type Vista } from '@/components/calibracion/Menu'
import { ListaParametros } from '@/components/calibracion/ParametroFila'
import { Resumen } from '@/components/calibracion/Resumen'
import { Encabezado, Seccion } from '@/components/calibracion/Seccion'
import { coincide, porOrden, seccionDe, SECCIONES, seMuestra, type SeccionId, type Valores } from '@/components/calibracion/parametros'

export default function AdminCalibracionPage() {
  const { user } = useAuth()
  const [params, setParams] = useState<IParametroCalibracion[]>([])
  const [historial, setHistorial] = useState<IHistorialCalibracion[]>([])
  const [cascada, setCascada] = useState<ICascadaCentrales | null>(null)
  const [revision, setRevision] = useState<IRevisionManual | null>(null)
  // Las tablas de puntos del motor (M-3): solo para «Cómo se calcula»; si fallan, esa parte lo dice.
  const [tablas, setTablas] = useState<ITablasPuntaje | null>(null)
  const [loading, setLoading] = useState(true)
  // Un fallo de carga no es «sin cambios registrados»: se dice y se reintenta.
  const [errorCarga, setErrorCarga] = useState(false)
  // El historial que no se pudo leer tampoco es «sin cambios»: lo dice su pestaña.
  const [errorHistorial, setErrorHistorial] = useState(false)
  const [busqueda, setBusqueda] = useState('')
  const [vista, setVista] = useState<Vista>('resumen')
  const [abierto, setAbierto] = useState<string | null>(null)
  // Al cambiar de sección el foco va al título de la sección: el lector de pantalla no se queda en el menú sin saber qué cambió.
  const contenidoRef = useRef<HTMLDivElement>(null)

  const cargar = async () => {
    try {
      const [p, h, c, r, t] = await Promise.all([
        calibracionService.listar(),
        calibracionService.historial().catch(() => null),
        calibracionService.getCascada(30).catch(() => null),
        calibracionService.getRevisionManual(30).catch(() => null),
        calibracionService.getTablas().catch(() => null),
      ])
      setParams(p.filter(seMuestra).sort(porOrden))
      setHistorial(h ?? [])
      setErrorHistorial(h === null)
      setCascada(c)
      setRevision(r)
      setTablas(t)
      setErrorCarga(false)
    } catch {
      setErrorCarga(true)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (user?.rol === 'administrador') void cargar()
    else setLoading(false)
  }, [user])

  // La sección va en el #: recargar o compartir el enlace vuelve al mismo lugar.
  useEffect(() => {
    const v = vistaDe(window.location.hash.slice(1))
    if (v) setVista(v)
  }, [])
  const irA = (v: Vista, alTitulo = true) => {
    setVista(v)
    setBusqueda('')
    window.history.replaceState(null, '', `#${v}`)
    window.scrollTo({ top: 0 })
    if (alTitulo) requestAnimationFrame(() => contenidoRef.current?.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true }))
  }
  // Indicadores y tablas de puntos son informativos: si fallaron, se vuelven a pedir sin recargar el panel.
  // Solo se pide lo que faltó; si vuelve a fallar, se avisa.
  const reintentarIndicadores = async () => {
    const [c, r] = await Promise.all([
      cascada ?? calibracionService.getCascada(30).catch(() => null),
      revision ?? calibracionService.getRevisionManual(30).catch(() => null),
    ])
    setCascada(c)
    setRevision(r)
    if (!c || !r) toast.error('No se pudieron cargar los indicadores. Intente de nuevo en un momento.')
  }
  const reintentarTablas = async () => {
    const t = await calibracionService.getTablas().catch(() => null)
    setTablas(t)
    if (!t) toast.error('No se pudieron cargar las tablas de puntos. Intente de nuevo en un momento.')
  }
  const reintentar = () => {
    setLoading(true)
    void cargar()
  }

  const valores: Valores = useMemo(() => Object.fromEntries(params.map((p) => [p.clave, p.valor])), [params])
  const conValores = useMemo(() => new Set(params.map((p) => seccionDe(p.clave))), [params])
  // Una sección que hoy no tiene valores (p. ej. «Otros» en un enlace guardado) abre el resumen.
  const visible: Vista = SECCIONES.some((s) => s.id === vista) && !conValores.has(vista as SeccionId) ? 'resumen' : vista
  // Un solo aviso arriba en lugar de repetirlo en cada fila.
  const conCandado = params.some((p) => p.editable === false)

  const q = busqueda.trim()
  const encontrados = q ? params.filter((p) => coincide(p, q, valores)) : []
  const conteo =
    encontrados.length === 0
      ? `Ningún valor coincide con «${q}».`
      : `${encontrados.length} ${encontrados.length === 1 ? 'valor coincide' : 'valores coinciden'} con «${q}».`
  const pAbierto = params.find((p) => p.clave === abierto)

  if (user?.rol !== 'administrador') {
    return (
      <div className="space-y-6">
        <PageHeader title="Calibración del modelo" />
        <div className="flex items-center gap-3 rounded-lg border border-red-200 bg-red-50 p-6">
          <IconLock className="text-red-600" size={20} />
          <p className="text-sm text-red-800">Esta sección solo la pueden ver los administradores de Cofianza.</p>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Calibración del modelo"
        subtitle="Los valores con los que la plataforma decide, cobra y fija plazos. Un cambio aplica de inmediato y queda en el historial."
        actions={
          <Link href="/admin/calibracion/acreedores" className={buttonClasses('secondary')}>
            <IconBank size={16} />
            Lista de acreedores
          </Link>
        }
      />

      {loading ? (
        <SkeletonTable filas={8} columnas={4} etiqueta="Cargando la calibración…" />
      ) : errorCarga ? (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-6 text-center">
          <p className="font-semibold text-red-800">No se pudo cargar la calibración.</p>
          <p className="mt-1 text-sm text-red-700">Intente de nuevo en un momento. Lo que ya se guardó sigue guardado.</p>
          <Button variante="secondary" onClick={reintentar} className="mt-4">
            <IconRefresh size={14} />
            Reintentar
          </Button>
        </div>
      ) : (
        <>
          <div className="space-y-2">
            <div className="relative">
              <label htmlFor="buscar-calibracion" className="sr-only">
                Buscar un valor
              </label>
              <IconSearch size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
              <input
                id="buscar-calibracion"
                type="search"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') setBusqueda('')
                }}
                placeholder="Buscar: precio, IVA, mora, plazo…"
                className="min-h-11 w-full rounded-lg border border-gray-300 bg-white py-2 pl-10 pr-12 text-base text-gray-900 placeholder:text-gray-500 sm:text-sm [&::-webkit-search-cancel-button]:hidden"
              />
              {busqueda && (
                <button
                  type="button"
                  onClick={() => setBusqueda('')}
                  aria-label="Borrar la búsqueda"
                  className="absolute right-1 top-1/2 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-gray-500 hover:bg-gray-100 hover:text-gray-800"
                >
                  <IconX size={16} />
                </button>
              )}
            </div>
            {conCandado && (
              <p className="flex items-start gap-1.5 text-sm text-gray-600">
                <IconLock size={16} className="mt-0.5 shrink-0 text-gray-500" />
                Los valores con candado no se pueden cambiar con su usuario: los maneja la Gerencia General o están fijos. Sí puede ver qué hacen.
              </p>
            )}
          </div>

          {/* Solo el conteo se anuncia (siempre montado): con la lista entera en la región viva, el lector la leía a cada tecla. */}
          <p role="status" className="sr-only">
            {q ? conteo : ''}
          </p>
          {q ? (
            <section aria-label="Resultados de la búsqueda">
              {encontrados.length === 0 ? (
                <div className="rounded-xl border border-gray-200 bg-white px-6 py-10 text-center">
                  <p aria-hidden className="font-semibold text-gray-900">
                    {conteo}
                  </p>
                  <p className="mt-1 text-sm text-gray-600">Pruebe con otra palabra, o recorra las secciones del menú.</p>
                  <Button variante="secondary" onClick={() => setBusqueda('')} className="mt-4">
                    Borrar la búsqueda
                  </Button>
                </div>
              ) : (
                <>
                  <p aria-hidden className="mb-4 text-sm text-gray-600">
                    {conteo}
                  </p>
                  <div className="space-y-6">
                    {SECCIONES.map((s) => {
                      const items = encontrados.filter((p) => seccionDe(p.clave) === s.id)
                      if (items.length === 0) return null
                      return (
                        <div key={s.id}>
                          <h2 className="mb-2 text-base font-semibold text-gray-900">{s.titulo}</h2>
                          <ListaParametros items={items} valores={valores} onAbrir={setAbierto} marcarInactivos />
                        </div>
                      )
                    })}
                  </div>
                </>
              )}
            </section>
          ) : (
            <div className="grid gap-6 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-8">
              <Menu vista={visible} conValores={conValores} onIr={irA} />
              <div ref={contenidoRef} className="min-w-0">
                {visible === 'resumen' ? (
                  <Resumen params={params} valores={valores} onAbrir={setAbierto} onIr={irA} />
                ) : visible === 'indicadores' ? (
                  <>
                    <Encabezado
                      titulo="Indicadores de los últimos 30 días"
                      ayuda="Cómo se están comportando las centrales y la revisión manual. Sirven para decidir si conviene mover un valor."
                    />
                    <Indicadores cascada={cascada} revision={revision} onReintentar={reintentarIndicadores} />
                  </>
                ) : visible === 'historial' ? (
                  <>
                    <Encabezado titulo="Historial de cambios" ayuda="Cada cambio con la fecha, quién lo hizo, el valor anterior, el nuevo y el motivo." />
                    <Historial historial={historial} params={params} error={errorHistorial} onReintentar={reintentar} />
                  </>
                ) : (
                  <Seccion key={visible} id={visible} params={params} valores={valores} tablas={tablas} onAbrir={setAbierto} onReintentarTablas={reintentarTablas} />
                )}
              </div>
            </div>
          )}

          {pAbierto && (
            <EditarParametro
              key={pAbierto.clave}
              p={pAbierto}
              valores={valores}
              params={params}
              historial={historial}
              onClose={() => setAbierto(null)}
              onGuardado={cargar}
            />
          )}
        </>
      )}
    </div>
  )
}
