/**
 * Página de notificaciones — el historial completo, aviso por aviso.
 *
 * La campana del header resume por asunto; aquí está todo lo que pasó, en orden, partido por día («Hoy», «Ayer»…)
 * y con dos vistas: «Todas» y «Sin leer» (la vista va en la URL, `?filtro=sin-leer`, para que la campana pueda
 * traer aquí). Carga de 50 en 50 con «Cargar más».
 *
 * La lista vive en estado local (el store solo guarda lo que pinta la campana). Del store salen el total real de
 * no leídas, lo que la sesión ya marcó (para que leer algo en la campana se vea aquí al instante) y los avisos
 * que llegan en vivo, que se ponen arriba.
 */

'use client'

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { toast } from 'sonner'
import { PageHeader } from '@/components/ui/PageHeader'
import { Tabs } from '@/components/ui/Tabs'
import { Button } from '@/components/ui/Button'
import { useNotificationStore } from '@/stores/notification.store'
import { marcarLeidas, marcarTodasLeidas, refrescarNoLeidas, useNotificaciones } from '@/hooks/useNotificaciones'
import { notificacionService, type INotificacion } from '@/services/notificacionService'
import { BotonMarcarLeida, NotificacionIcono, NotificacionesCargando } from '@/components/notificaciones/NotificacionPiezas'
import { IconBell, IconCheckCircle, IconLoader } from '@/components/icons'
import { TITULO_TRAMO, esPrioritaria, fechaEnLista, incorporar, paginaSiguiente, porTramos, type TramoFecha } from '@/lib/notificaciones'
import { leidaEn } from '@/lib/notificacionesEstado'
import { cn, sinReferenciasInternas } from '@/lib/utils'

type Filtro = 'todas' | 'sin-leer'

/** Notificaciones por petición. */
const PAGE_SIZE = 50

interface Cargada {
  vista: Filtro
  items: INotificacion[]
  total: number
}

/**
 * Suma arriba lo que llegó después de cargar (canal en vivo o sondeo). Entra a la lista y al total, no se calcula al
 * pintar: así, al leerlo, la fila se queda como leída en vez de desaparecer.
 */
function conLoNuevo(cargada: Cargada, sinLeer: readonly INotificacion[]): Cargada {
  const tope = cargada.items.length ? Date.parse(cargada.items[0].created_at) : 0
  const items = incorporar(cargada.items, sinLeer.filter((n) => Date.parse(n.created_at) > tope))
  const nuevas = items.length - cargada.items.length
  return nuevas ? { ...cargada, items, total: cargada.total + nuevas } : cargada
}

// useSearchParams necesita un Suspense por encima (si no, la build falla al prerenderizar la página).
export default function NotificacionesPage() {
  return (
    <Suspense fallback={null}>
      <Notificaciones />
    </Suspense>
  )
}

function Fila({ n, tramo, leida }: { n: INotificacion; tramo: TramoFecha; leida: boolean }) {
  // Misma regla que la campana: leída, ya no se resalta.
  const prioritaria = !leida && esPrioritaria(n)
  const abrir = () => {
    if (!leida) marcarLeidas([n.id])
  }
  const clases = cn(
    'flex min-w-0 flex-1 gap-3 py-3.5 pl-4 pr-1 text-left',
    // El anillo de foco global (globals.css) por dentro: por fuera lo corta el borde de la lista.
    'focus-visible:-outline-offset-2!',
  )
  const contenido = (
    <>
      <NotificacionIcono tipo={n.tipo} className="mt-0.5" />
      <span className="block min-w-0 flex-1">
        <span className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
          <span className={cn('min-w-0 break-words text-sm leading-snug', leida ? 'text-gray-700' : 'font-semibold text-gray-900')}>
            {n.titulo}
            {prioritaria && (
              <span className="ml-2 rounded bg-red-600 px-1.5 py-0.5 align-middle text-[10px] font-bold uppercase tracking-wide text-white">
                Prioritaria
              </span>
            )}
          </span>
          <time dateTime={n.created_at} className={cn('shrink-0 text-xs tabular-nums', prioritaria ? 'text-red-900/80' : 'text-gray-500')}>
            {fechaEnLista(n.created_at, tramo)}
          </time>
        </span>
        <span className={cn('mt-1 block max-w-prose break-words text-sm leading-relaxed', prioritaria ? 'text-red-950/80' : 'text-gray-600')}>
          {sinReferenciasInternas(n.mensaje)}
        </span>
      </span>
    </>
  )
  return (
    <li className={cn('flex items-start transition-colors', prioritaria ? 'bg-red-50/70 hover:bg-red-50' : 'hover:bg-gray-50')}>
      {n.link ? (
        <Link href={n.link} onClick={abrir} className={clases}>
          {contenido}
        </Link>
      ) : (
        <button type="button" onClick={abrir} className={clases}>
          {contenido}
        </button>
      )}
      {leida ? (
        <span aria-hidden className="mr-1 w-10 shrink-0" />
      ) : (
        <BotonMarcarLeida className="mr-1 mt-2.5" etiqueta={`Marcar como leída: ${n.titulo}`} onClick={() => marcarLeidas([n.id])} />
      )}
    </li>
  )
}

function Notificaciones() {
  const router = useRouter()
  const filtro: Filtro = useSearchParams().get('filtro') === 'sin-leer' ? 'sin-leer' : 'todas'
  const { unreadCount, error: falloContador, isLoading: cargandoContador } = useNotificaciones()
  const leidasEn = useNotificationStore((s) => s.leidasEn)
  const todasLeidasHasta = useNotificationStore((s) => s.todasLeidasHasta)

  // Lo cargado por HTTP (todas las páginas pedidas) y de qué vista es. Al cambiar de vista, lo anterior se queda
  // en pantalla atenuado hasta que llega lo nuevo.
  const [cargada, setCargada] = useState<Cargada | null>(null)
  // La vista cuya carga falló: se dice en el recuadro, no como «Sin notificaciones».
  const [falloDe, setFalloDe] = useState<Filtro | null>(null)
  const [intento, setIntento] = useState(0)
  const [loadingMore, setLoadingMore] = useState(false)
  const [marcando, setMarcando] = useState(false)
  // Con qué hora se parten los tramos («Hoy», «Ayer»…): se pone al día al cargar, al llegar un aviso y al volver a
  // la pestaña, para que una página abierta de un día para otro no siga diciendo «Hoy».
  const [ahora, setAhora] = useState(() => new Date())
  // Qué carga de la lista está vigente: un «Cargar más» pedido sobre una anterior se descarta.
  const carga = useRef(0)

  useEffect(() => {
    // Solo cuenta la última petición: la respuesta de la vista anterior no pisa la vigente.
    let vigente = true
    carga.current += 1
    // Si la campana no pudo contar las no leídas, se reintenta al entrar aquí.
    if (useNotificationStore.getState().error) refrescarNoLeidas().catch(() => undefined)
    notificacionService
      .list({ limit: PAGE_SIZE, soloNoLeidas: filtro === 'sin-leer' })
      .then((res) => {
        if (!vigente) return
        // La vista «Sin leer» es la misma consulta de la campana: de paso deja al día su número.
        if (filtro === 'sin-leer') useNotificationStore.getState().setSinLeer(res.data, res.total)
        setCargada(conLoNuevo({ vista: filtro, items: res.data, total: res.total }, useNotificationStore.getState().sinLeer))
        setAhora(new Date())
        setFalloDe(null)
      })
      .catch(() => {
        if (vigente) setFalloDe(filtro)
      })
    return () => {
      vigente = false
    }
  }, [filtro, intento])

  useEffect(() => {
    const ponerHora = () => setAhora(new Date())
    const soltar = useNotificationStore.subscribe((s, antes) => {
      if (s.sinLeer === antes.sinLeer) return
      setCargada((prev) => prev && conLoNuevo(prev, s.sinLeer))
      ponerHora()
    })
    document.addEventListener('visibilitychange', ponerHora)
    return () => {
      soltar()
      document.removeEventListener('visibilitychange', ponerHora)
    }
  }, [])

  const alDia = cargada?.vista === filtro
  // Con la lista de esta vista en pantalla, una recarga fallida no la cambia por el error.
  const fallo = falloDe === filtro && !alDia
  const loading = !alDia && !fallo
  const primeraCarga = loading && cargada === null

  const estaLeida = useCallback(
    (n: INotificacion) => leidaEn({ leidasEn, todasLeidasHasta }, n) !== null,
    [leidasEn, todasLeidasHasta],
  )

  const lista = useMemo(() => cargada?.items ?? [], [cargada])
  const tramos = useMemo(() => porTramos(lista, ahora), [lista, ahora])

  // Cuántas quedan por traer. En «Sin leer» manda el total real del store: baja al leer y sube si llega una.
  const vigentes = filtro === 'sin-leer' ? lista.filter((n) => !estaLeida(n)).length : lista.length
  const totalVista = filtro === 'sin-leer' ? unreadCount : (cargada?.total ?? 0)
  const quedan = alDia ? Math.max(0, totalVista - vigentes) : 0

  const cambiarFiltro = (id: string) => {
    if (id === filtro) return
    router.replace(id === 'sin-leer' ? '/notificaciones?filtro=sin-leer' : '/notificaciones', { scroll: false })
  }

  const reintentar = () => {
    setFalloDe(null)
    setIntento((i) => i + 1)
  }

  const handleLoadMore = async () => {
    const vista = filtro
    const n = carga.current
    setLoadingMore(true)
    try {
      const res = await notificacionService.list({
        page: paginaSiguiente(vigentes, PAGE_SIZE),
        limit: PAGE_SIZE,
        soloNoLeidas: vista === 'sin-leer',
      })
      // Si la persona cambió de vista mientras tanto, esta respuesta ya no es de la lista que hay.
      if (n !== carga.current) return
      // La página pedida puede repetir avisos que ya están en pantalla (ver paginaSiguiente): incorporar los quita.
      setCargada((prev) => prev && { ...prev, total: res.total, items: incorporar(prev.items, res.data) })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudieron cargar más notificaciones')
    } finally {
      setLoadingMore(false)
    }
  }

  const handleMarkAll = async () => {
    setMarcando(true)
    await marcarTodasLeidas()
    setMarcando(false)
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageHeader
        className="mb-2"
        title="Notificaciones"
        subtitle={unreadCount > 0 ? `${unreadCount} sin leer` : primeraCarga || fallo || falloContador || cargandoContador ? undefined : 'Todo al día'}
        actions={
          unreadCount > 0 ? (
            <Button variante="secondary" onClick={handleMarkAll} disabled={marcando}>
              {marcando && <IconLoader size={16} className="animate-spin" />}
              Marcar todas como leídas
            </Button>
          ) : undefined
        }
      />

      <Tabs
        tabs={[
          { id: 'todas', label: 'Todas' },
          { id: 'sin-leer', label: 'Sin leer', count: unreadCount > 0 ? unreadCount : undefined },
        ]}
        activeTab={filtro}
        onChange={cambiarFiltro}
      />

      <div
        role="tabpanel"
        id={`panel-${filtro}`}
        aria-labelledby={`tab-${filtro}`}
        aria-busy={loading}
        className="overflow-hidden rounded-xl border border-gray-200 bg-white"
      >
        {primeraCarga ? (
          <NotificacionesCargando filas={6} />
        ) : fallo ? (
          <div role="alert" className="flex flex-col items-center px-6 py-16 text-center">
            <p className="text-sm font-medium text-gray-900">No pudimos cargar sus notificaciones</p>
            <p className="mt-1 text-sm text-gray-600">Esto no significa que no tenga avisos.</p>
            <Button variante="secondary" className="mt-4" onClick={reintentar}>
              Reintentar
            </Button>
          </div>
        ) : lista.length === 0 && alDia ? (
          filtro === 'sin-leer' ? (
            <div className="flex flex-col items-center px-6 py-16 text-center">
              <IconCheckCircle size={32} className="mb-3 text-primary-600" />
              <p className="text-sm font-medium text-gray-900">Está al día</p>
              <p className="mt-1 text-sm text-gray-600">No tiene notificaciones sin leer.</p>
              <Button variante="secondary" className="mt-4" onClick={() => cambiarFiltro('todas')}>
                Ver todas
              </Button>
            </div>
          ) : (
            <div className="flex flex-col items-center px-6 py-16 text-center">
              <IconBell size={32} className="mb-3 text-gray-400" />
              <p className="text-sm font-medium text-gray-900">Sin notificaciones</p>
              <p className="mt-1 text-sm text-gray-600">Aquí verá los avisos de sus estudios, contratos y pagos.</p>
            </div>
          )
        ) : lista.length === 0 ? (
          // Cambio de vista desde una lista vacía: no hay nada que atenuar.
          <NotificacionesCargando filas={6} />
        ) : (
          <div className={cn('transition-opacity', loading && 'pointer-events-none opacity-60')}>
            {tramos.map(({ tramo, items }) => (
              <section key={tramo} aria-labelledby={`tramo-${tramo}`} className="border-t border-gray-100 first:border-t-0">
                <h2 id={`tramo-${tramo}`} className="border-b border-gray-100 bg-gray-50 px-4 py-2 text-xs font-semibold text-gray-600">
                  {TITULO_TRAMO[tramo]}
                </h2>
                <ul className="divide-y divide-gray-100">
                  {items.map((n) => (
                    <Fila key={n.id} n={n} tramo={tramo} leida={estaLeida(n)} />
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}

        {/* Pie de paginación: la lista no corta en 50 sin decirlo. */}
        {alDia && lista.length > 0 && (
          <div className="flex flex-col items-center gap-2 border-t border-gray-100 px-4 py-3">
            {quedan > 0 && (
              <Button variante="secondary" onClick={handleLoadMore} disabled={loadingMore}>
                {loadingMore && <IconLoader size={16} className="animate-spin" />}
                Cargar más ({quedan} {filtro === 'sin-leer' ? 'sin leer' : 'anteriores'})
              </Button>
            )}
            <p className="text-xs text-gray-500">
              {quedan > 0
                ? `Mostrando ${lista.length} de ${lista.length + quedan}`
                : filtro === 'sin-leer'
                  ? 'No hay más notificaciones sin leer'
                  : `${lista.length} ${lista.length === 1 ? 'notificación' : 'notificaciones'} en total`}
            </p>
          </div>
        )}
      </div>
    </div>
  )
}
