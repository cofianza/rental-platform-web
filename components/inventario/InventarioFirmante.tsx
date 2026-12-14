'use client'

/**
 * Página de quien firma el inventario con el asesor (módulo de inventario v1.1, numeral 6.3), sin cuenta: ve el
 * inventario como lo cerró el asesor y, dentro del plazo, agrega observaciones con fotos en cada elemento, contador o
 * juego de llaves. Las observaciones son un anexo: no cambian lo que registró el asesor. Firmar se hace en Auco (la
 * plataforma de firma), con el enlace que le llega por WhatsApp; este enlace de Cofianza le llega por correo.
 */

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import {
  IconAlertTriangle,
  IconCamera,
  IconCheckCircle,
  IconClock,
  IconImage,
  IconLoader,
  IconPlus,
  IconRefresh,
} from '@/components/icons'
import { Button } from '@/components/ui/Button'
import { CamaraInventario } from '@/components/inventario/CamaraInventario'
import { FotosFila, VisorFoto } from '@/components/inventario/FotosInventario'
import { ContactoCofianza } from '@/components/public/ContactoCofianza'
import { EsqueletoFlujo } from '@/components/public/EsqueletoFlujo'
import type { FotoVista, NuevaFoto } from '@/hooks/useCapturaInventario'
import {
  useInventarioFirmante,
  type AvanceObservacion,
  type FotoObservacion,
} from '@/hooks/useInventarioFirmante'
import { formatDate, formatDateTime } from '@/lib/constants'
import { ErrorCaptura, huellaSha256 } from '@/lib/inventario/camara'
import {
  ESTADOS_ELEMENTO,
  LIMPIEZAS,
  NOMBRE_CONTADOR,
  NOMBRE_LLAVE,
  NOMBRE_TIPO_INVENTARIO,
  plural,
} from '@/lib/inventario/reglas'
import type { DestinoObservacion, IFotoInventario, IObservacionFirmante, IVistaFirmante } from '@/types/inventario'

const LARGO_OBSERVACION = 1000
const NOMBRE_CONTRATO = { arrendamiento: 'contrato de arrendamiento', mandato: 'contrato de mandato' } as const

const aVista = (fotos: Array<Pick<IFotoInventario, 'id' | 'url' | 'capturada_en'>>): FotoVista[] =>
  fotos.map((f) => ({ id: f.id, url: f.url, estado: 'en_cofianza', capturada_en: f.capturada_en }))
const nada = () => undefined

interface Destino {
  destino: DestinoObservacion
  destino_id: string
  /** «Sala · Puerta», para la cámara y los textos de lectura de pantalla. */
  titulo: string
}

/** Las observaciones que esta persona ya agregó sobre un elemento, contador o llave. */
function Observaciones({ lista, onVerFoto }: { lista: IObservacionFirmante[]; onVerFoto: (f: FotoVista) => void }) {
  if (!lista.length) return null
  return (
    <ul className="space-y-2">
      {lista.map((o) => (
        <li key={o.id} className="space-y-2 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-sm">
          <p className="text-xs font-medium text-sky-900">Su observación · {formatDateTime(o.creada_en)}</p>
          <p className="whitespace-pre-line break-words text-gray-900">{o.texto}</p>
          {o.fotos.length > 0 && (
            <FotosFila fotos={aVista(o.fotos)} editable={false} nombre="su observación" onVer={onVerFoto} onQuitar={nada} />
          )}
        </li>
      ))}
    </ul>
  )
}

/** El formulario de una observación nueva: texto y hasta N fotos con la cámara. */
function NuevaObservacion({
  destino,
  maxFotos,
  ladoMaximo,
  onGuardar,
  onCancelar,
  onVerFoto,
}: {
  destino: Destino
  maxFotos: number
  ladoMaximo: number
  onGuardar: (texto: string, fotos: FotoObservacion[], id: string, creada_en: string, avance: AvanceObservacion) => Promise<void>
  onCancelar: () => void
  onVerFoto: (f: FotoVista) => void
}) {
  const campoId = useId()
  const [texto, setTexto] = useState('')
  const [fotos, setFotos] = useState<FotoObservacion[]>([])
  const [camara, setCamara] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // El id y la hora se fijan una vez: reintentar envía la misma observación (la API no la duplica).
  const fijo = useRef<{ id: string; creada_en: string } | null>(null)
  const avance = useRef<AvanceObservacion>({ observacion: false, fotos: new Set() })
  // Lo que ya llegó a Cofianza (copia de `avance` para pintar): esas fotos no se quitan y el texto no cambia.
  const [llegado, setLlegado] = useState<{ observacion: boolean; fotos: ReadonlySet<string> }>({ observacion: false, fotos: new Set() })
  const fotosRef = useRef(fotos)
  useEffect(() => {
    fotosRef.current = fotos
  }, [fotos])

  // Las miniaturas locales se liberan al salir.
  useEffect(() => () => fotosRef.current.forEach((f) => URL.revokeObjectURL(f.vista)), [])

  const tomar = useCallback(
    async (n: Omit<NuevaFoto, 'destino' | 'destino_id'>) => {
      if (fotosRef.current.length >= maxFotos) {
        throw new ErrorCaptura(`Ya tomó ${plural(maxFotos, 'foto', 'fotos')}, el máximo de una observación. Toque «Listo».`)
      }
      const foto: FotoObservacion = {
        id: crypto.randomUUID(),
        bytes: n.cuadro.bytes,
        sha256: await huellaSha256(n.cuadro.bytes),
        capturada_en: n.capturada_en,
        ubicacion: n.ubicacion,
        lado_maximo: n.cuadro.lado_maximo,
        vista: URL.createObjectURL(new Blob([n.miniatura], { type: 'image/jpeg' })),
      }
      setFotos((fs) => [...fs, foto])
    },
    [maxFotos],
  )

  const quitar = (f: FotoVista) => {
    const foto = fotos.find((x) => x.id === f.id)
    if (!foto || llegado.fotos.has(foto.id)) return
    URL.revokeObjectURL(foto.vista)
    setFotos((fs) => fs.filter((x) => x.id !== f.id))
  }

  const guardar = async () => {
    const limpio = texto.trim()
    if (!limpio || guardando) return
    fijo.current ??= { id: crypto.randomUUID(), creada_en: new Date().toISOString() }
    setGuardando(true)
    setError(null)
    try {
      await onGuardar(limpio, fotos, fijo.current.id, fijo.current.creada_en, avance.current)
    } catch (e) {
      setLlegado({ observacion: avance.current.observacion, fotos: new Set(avance.current.fotos) })
      setError(e instanceof Error ? e.message : 'No se pudo guardar la observación. Intente de nuevo.')
      setGuardando(false)
    }
  }

  // Con la observación ya en Cofianza, el texto no cambia (sería otra observación con el mismo id).
  const textoFijo = llegado.observacion
  const vistas: FotoVista[] = fotos.map((f) => ({
    id: f.id,
    url: f.vista,
    estado: llegado.fotos.has(f.id) ? 'en_cofianza' : 'pendiente',
    capturada_en: f.capturada_en,
  }))

  return (
    <div className="space-y-3 rounded-lg border border-gray-300 bg-white p-3">
      <div>
        <label htmlFor={campoId} className="mb-1 block text-sm font-medium text-gray-800">
          Su observación sobre {destino.titulo}
        </label>
        <textarea
          id={campoId}
          value={texto}
          autoFocus
          rows={3}
          maxLength={LARGO_OBSERVACION}
          disabled={guardando || textoFijo}
          placeholder="Ej.: la puerta del baño no cierra bien."
          onChange={(e) => setTexto(e.target.value)}
          className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-base focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/30 disabled:bg-gray-50 sm:text-sm"
        />
      </div>
      <div className="space-y-2">
        <p className="text-xs text-gray-600">
          Fotos (opcional, hasta {maxFotos}): se toman con la cámara, con la hora y la ubicación.
        </p>
        {fotos.length > 0 && (
          // Con algo ya en Cofianza no se quita ninguna: reintentar envía las que faltan.
          <FotosFila
            fotos={vistas}
            editable={!guardando && llegado.fotos.size === 0}
            nombre="su observación"
            onVer={onVerFoto}
            onQuitar={quitar}
          />
        )}
        {fotos.length < maxFotos && (
          <Button variante="secondary" tamano="sm" className="min-h-11" onClick={() => setCamara(true)} disabled={guardando}>
            <IconCamera className="h-4 w-4" aria-hidden />
            Tomar foto
          </Button>
        )}
      </div>
      {error && (
        <p className="flex items-start gap-2 text-sm text-red-700" role="alert">
          <IconAlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          {error}
        </p>
      )}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variante="secondary" className="min-h-11 w-full sm:w-auto" onClick={onCancelar} disabled={guardando}>
          {textoFijo ? 'Dejarlo así' : 'Cancelar'}
        </Button>
        <Button className="min-h-11 w-full sm:w-auto" onClick={() => void guardar()} disabled={!texto.trim() || guardando}>
          {guardando && <IconLoader className="h-4 w-4 animate-spin" aria-hidden />}
          {guardando ? 'Guardando…' : error ? 'Reintentar' : 'Guardar observación'}
        </Button>
      </div>
      {camara && (
        <CamaraInventario
          titulo={`Observación · ${destino.titulo}`}
          ladoMaximo={ladoMaximo}
          onGuardar={tomar}
          onCerrar={() => setCamara(false)}
          textoTomada="Foto tomada"
        />
      )}
    </div>
  )
}

/** Lo de un elemento, contador o llave: sus observaciones y, en plazo, el botón para agregar una. */
function ZonaObservacion({
  destino,
  observaciones,
  puede,
  abierta,
  onAbrir,
  onCerrar,
  onVerFoto,
  formulario,
}: {
  destino: Destino
  observaciones: IObservacionFirmante[]
  puede: boolean
  abierta: boolean
  onAbrir: () => void
  onCerrar: () => void
  onVerFoto: (f: FotoVista) => void
  formulario: (d: Destino, onCerrar: () => void) => React.ReactNode
}) {
  return (
    <div className="space-y-2">
      <Observaciones lista={observaciones} onVerFoto={onVerFoto} />
      {abierta
        ? formulario(destino, onCerrar)
        : puede && (
            <button
              type="button"
              onClick={onAbrir}
              aria-label={`Agregar observación sobre ${destino.titulo}`}
              className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-primary-700 underline-offset-2 hover:underline"
            >
              <IconPlus className="h-4 w-4" aria-hidden />
              Agregar observación
            </button>
          )}
    </div>
  )
}

function Cabecera({ v }: { v: IVistaFirmante }) {
  const { inventario: inv, firma } = v
  const donde = [inv.inmueble?.direccion, inv.inmueble?.ciudad].filter(Boolean).join(', ')
  const plazo = formatDateTime(firma.plazo_hasta)
  const enFirme = inv.estado === 'en_firme'
  return (
    <section className="space-y-3 rounded-xl border border-gray-200 bg-white p-4 shadow-sm sm:p-6">
      <div>
        <h1 className="font-display text-xl font-semibold text-gray-900">
          Inventario de {NOMBRE_TIPO_INVENTARIO[inv.tipo].toLowerCase().replace('cofianza', 'Cofianza')}
        </h1>
        {donde && <p className="mt-0.5 break-words text-sm text-gray-700">{donde}</p>}
      </div>
      <p className="break-words text-sm text-gray-700">
        {firma.firmante}: este es el inventario que tomó {inv.asesor ? `${inv.asesor}, de ` : ''}
        {inv.inmobiliaria}
        {inv.cerrado_en ? `, el ${formatDateTime(inv.cerrado_en)} (hora de Colombia)` : ''}. Es anexo del {NOMBRE_CONTRATO[firma.anexo.contrato]} N.º{' '}
        {firma.anexo.numero}
        {firma.anexo.fecha ? ` del ${formatDate(firma.anexo.fecha)}` : ''}.
        {inv.version > 1 ? ` Versión ${inv.version}${inv.motivo_version ? ` (corrige la anterior: ${inv.motivo_version})` : ''}.` : ''}
      </p>
      <ul className="space-y-2 text-sm">
        <li className="flex items-start gap-2">
          {firma.ya_firmo ? (
            <IconCheckCircle className="mt-0.5 h-4 w-4 shrink-0 text-primary-700" aria-hidden />
          ) : (
            <IconClock className="mt-0.5 h-4 w-4 shrink-0 text-gray-500" aria-hidden />
          )}
          <span>
            {firma.ya_firmo
              ? 'Ya lo firmó. Gracias.'
              : inv.estado === 'sin_firma'
                ? 'Todavía no lo ha firmado. Puede firmarlo con el enlace que le llegó por WhatsApp desde Auco, la plataforma de firma: queda en firme en el momento de su firma.'
                : 'Fírmelo con el enlace que le llegó por WhatsApp desde Auco, la plataforma de firma. Para firmar le piden un código que llega a su celular.'}
          </span>
        </li>
        <li className="flex items-start gap-2">
          <IconClock className="mt-0.5 h-4 w-4 shrink-0 text-gray-500" aria-hidden />
          <span>
            {firma.recibe_observaciones
              ? `Hasta el ${plazo} (hora de Colombia) puede agregar observaciones con fotos en cada elemento si no está de acuerdo con algo. Quedan como anexo del inventario y no cambian lo que registró el asesor.`
              : enFirme
                ? 'El inventario está en firme: ya no recibe observaciones.'
                : `El plazo para agregar observaciones venció el ${plazo} (hora de Colombia).`}
          </span>
        </li>
      </ul>
    </section>
  )
}

export function InventarioFirmante({ token }: { token: string }) {
  const f = useInventarioFirmante(token)
  const [abierta, setAbierta] = useState<string | null>(null)
  const [visor, setVisor] = useState<FotoVista | null>(null)
  const v = f.vista

  const porDestino = useMemo(() => {
    const m = new Map<string, IObservacionFirmante[]>()
    for (const o of v?.observaciones ?? []) m.set(o.destino_id, [...(m.get(o.destino_id) ?? []), o])
    return m
  }, [v])

  if (!v) {
    if (f.cargando) return <EsqueletoFlujo etiqueta="Cargando el inventario…" bloques={3} />
    return (
      <div className="mx-auto max-w-md space-y-4 rounded-xl border border-gray-200 bg-white p-6 text-center shadow-sm">
        <IconAlertTriangle className="mx-auto h-8 w-8 text-amber-600" aria-hidden />
        <p className="text-sm text-gray-800">{f.error?.mensaje ?? 'No se pudo abrir el inventario.'}</p>
        {f.error?.reintentable && (
          <Button variante="secondary" onClick={() => void f.cargar()}>
            <IconRefresh className="h-4 w-4" aria-hidden />
            Reintentar
          </Button>
        )}
        <ContactoCofianza />
      </div>
    )
  }

  const { inventario: inv, firma, parametros } = v
  const lleno = v.observaciones.length >= parametros.max_observaciones
  const puede = firma.recibe_observaciones && !lleno

  const formulario = (d: Destino, cerrar: () => void) => (
    <NuevaObservacion
      key={d.destino_id}
      destino={d}
      maxFotos={parametros.max_fotos_por_observacion}
      ladoMaximo={parametros.foto_lado_maximo}
      onCancelar={cerrar}
      onVerFoto={setVisor}
      onGuardar={async (texto, fotos, id, creada_en, avance) => {
        await f.guardarObservacion({ id, destino: d.destino, destino_id: d.destino_id, texto, creada_en, fotos }, avance)
        fotos.forEach((x) => URL.revokeObjectURL(x.vista))
        cerrar()
        toast.success('Observación guardada.')
      }}
    />
  )

  const zona = (d: Destino) => (
    <ZonaObservacion
      destino={d}
      observaciones={porDestino.get(d.destino_id) ?? []}
      // Con un formulario abierto no se ofrece otro: cambiar de elemento perdería lo escrito y las fotos.
      puede={puede && abierta === null}
      abierta={abierta === d.destino_id}
      onAbrir={() => setAbierta(d.destino_id)}
      onCerrar={() => setAbierta(null)}
      onVerFoto={setVisor}
      formulario={formulario}
    />
  )

  return (
    <div className="space-y-6">
      <Cabecera v={v} />
      {lleno && firma.recibe_observaciones && (
        <p className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <IconAlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          Llegó al máximo de {parametros.max_observaciones} observaciones de este inventario.
        </p>
      )}

      {inv.espacios.map((e) => (
        <section key={e.id} aria-labelledby={`espacio-${e.id}`} className="space-y-3 rounded-xl border border-gray-200 bg-white p-4">
          <h2 id={`espacio-${e.id}`} className="text-base font-semibold text-gray-900">
            {e.nombre}
          </h2>
          {e.fotos.length > 0 && (
            <FotosFila fotos={aVista(e.fotos)} editable={false} nombre={`${e.nombre}, fotos generales`} onVer={setVisor} onQuitar={nada} />
          )}
          <ul className="divide-y divide-gray-100">
            {e.elementos.map((el) => {
              const estado = ESTADOS_ELEMENTO.find((x) => x.id === el.estado)?.nombre
              const limpieza = LIMPIEZAS.find((x) => x.id === el.limpieza)?.nombre
              return (
                <li key={el.id} className="space-y-2 py-3 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                    <h3 className="text-sm font-medium text-gray-900">
                      {el.nombre}
                      {el.cantidad > 1 ? <span className="font-normal text-gray-600"> · {el.cantidad}</span> : null}
                    </h3>
                    <p className="text-xs text-gray-700">{[estado, limpieza].filter(Boolean).join(' · ') || 'Sin dato'}</p>
                  </div>
                  {el.observacion && (
                    <p className="whitespace-pre-line break-words text-sm text-gray-700">
                      <span className="text-gray-500">Del asesor: </span>
                      {el.observacion}
                    </p>
                  )}
                  {el.fotos.length > 0 && (
                    <FotosFila fotos={aVista(el.fotos)} editable={false} nombre={el.nombre} onVer={setVisor} onQuitar={nada} />
                  )}
                  {zona({ destino: 'elemento', destino_id: el.id, titulo: `${e.nombre} · ${el.nombre}` })}
                </li>
              )
            })}
          </ul>
        </section>
      ))}

      {inv.contadores.length > 0 && (
        <section aria-labelledby="titulo-contadores" className="space-y-3 rounded-xl border border-gray-200 bg-white p-4">
          <h2 id="titulo-contadores" className="text-base font-semibold text-gray-900">
            Contadores
          </h2>
          <ul className="divide-y divide-gray-100">
            {inv.contadores.map((c) => {
              const titulo = `Contador de ${NOMBRE_CONTADOR[c.tipo].toLowerCase()}`
              return (
                <li key={c.id} className="space-y-2 py-3 first:pt-0 last:pb-0">
                  <h3 className="text-sm font-medium text-gray-900">{titulo}</h3>
                  <p className="text-sm text-gray-700">
                    {c.numero_medidor ? `Medidor ${c.numero_medidor}` : 'Sin número de medidor'} · Lectura{' '}
                    {c.lectura !== null ? c.lectura.toLocaleString('es-CO') : 'sin dato'}
                  </p>
                  {c.fotos.length > 0 && (
                    <FotosFila fotos={aVista(c.fotos)} editable={false} nombre={titulo} onVer={setVisor} onQuitar={nada} />
                  )}
                  {zona({ destino: 'contador', destino_id: c.id, titulo })}
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {inv.llaves.length > 0 && (
        <section aria-labelledby="titulo-llaves" className="space-y-3 rounded-xl border border-gray-200 bg-white p-4">
          <h2 id="titulo-llaves" className="text-base font-semibold text-gray-900">
            Llaves y controles
          </h2>
          <ul className="divide-y divide-gray-100">
            {inv.llaves.map((l) => {
              const titulo = `${l.cantidad} ${l.cantidad === 1 ? NOMBRE_LLAVE[l.tipo].uno : NOMBRE_LLAVE[l.tipo].varios}`.toLowerCase()
              return (
                <li key={l.id} className="space-y-2 py-3 first:pt-0 last:pb-0">
                  <h3 className="text-sm font-medium text-gray-900">
                    {l.cantidad} {l.cantidad === 1 ? NOMBRE_LLAVE[l.tipo].uno : NOMBRE_LLAVE[l.tipo].varios}
                    {l.descripcion ? <span className="font-normal text-gray-600"> · {l.descripcion}</span> : null}
                  </h3>
                  {l.fotos.length > 0 ? (
                    <FotosFila fotos={aVista(l.fotos)} editable={false} nombre={titulo} onVer={setVisor} onQuitar={nada} />
                  ) : (
                    <p className="flex items-center gap-1.5 text-xs text-gray-500">
                      <IconImage className="h-4 w-4" aria-hidden />
                      Sin fotos
                    </p>
                  )}
                  {zona({ destino: 'llave', destino_id: l.id, titulo })}
                </li>
              )
            })}
          </ul>
        </section>
      )}

      <ContactoCofianza />
      {visor && <VisorFoto foto={visor} onCerrar={() => setVisor(null)} />}
    </div>
  )
}
