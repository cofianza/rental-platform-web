'use client'

/**
 * Inventarios del inmueble (módulo de inventario v1.1, numerales 4, 5, 6.1, 6.4 y 10.1): la lista y el inicio de uno
 * nuevo. La captura se hace en el inmueble con el celular, en su propia página (abre sin conexión). Cada corrección de
 * uno cerrado es una versión nueva y aparece en la lista junto a la anterior; el que quedó en firme trae su PDF
 * definitivo (8.1), también si después lo corrigió una versión nueva. La salida y la inspección (7) se comparan con la
 * última entrada en firme: sin ella no se ofrecen; la salida pide la fecha de restitución (7.5). Cerradas, traen su PDF.
 * Cada inventario que se inicia descuenta uno del saldo de la inmobiliaria (11.2); sin saldo, se ofrece comprar (caso 14).
 * La captación y la entrada se arman con el inventario base (3): sin él no se ofrecen.
 */

import { useEffect, useId, useState } from 'react'
import { toast } from 'sonner'
import { IconCamera, IconCheck, IconChevronRight, IconClock, IconDownload, IconLoader, IconMapPin, IconWallet } from '@/components/icons'
import { ComprarInventariosDialog } from '@/components/inmuebles/ComprarInventariosDialog'
import { NOMBRE_SALIDA_ESPERANDO_FIRMAS, salidaEsperandoFirmas } from '@/components/inventarios/comunes'
import { Button, buttonClasses } from '@/components/ui/Button'
import { Skeleton } from '@/components/ui/Skeleton'
import { useCobroInventarios } from '@/hooks/useCobroInventarios'
import { useInventarios } from '@/hooks/useInventarios'
import { ApiClientError } from '@/lib/api'
import { formatDateTime } from '@/lib/constants'
import { ErrorUbicacionAlIniciar } from '@/lib/inventario/camara'
import { textoCompraEnProceso } from '@/lib/inventario/cobro'
import {
  NOMBRE_ESTADO_INVENTARIO,
  NOMBRE_TIPO_INVENTARIO,
  TIPOS_QUE_SE_INICIAN,
  avisosAntesDeEmpezar,
  esComparativo,
  plural,
  ultimaEntradaCerrada,
  rutaCaptura,
} from '@/lib/inventario/reglas'
import { cn } from '@/lib/utils'
import type { EstadoInventario, ISaldoInventarios, TipoQueSeInicia } from '@/types/inventario'

const COLOR_ESTADO: Partial<Record<EstadoInventario, string>> = {
  borrador: 'bg-amber-50 text-amber-800 ring-amber-200',
  en_firma: 'bg-sky-50 text-sky-800 ring-sky-200',
  en_observaciones: 'bg-sky-50 text-sky-800 ring-sky-200',
  en_firme: 'bg-primary-50 text-primary-800 ring-primary-200',
  sin_firma: 'bg-red-50 text-red-800 ring-red-200',
  cerrado: 'bg-primary-50 text-primary-800 ring-primary-200',
  reemplazado: 'bg-gray-50 text-gray-500 ring-gray-200',
}

/**
 * La API no deja iniciar estos con lo que muestra la lista (otra pestaña o la lista vieja): se recarga y se dice su
 * mensaje. Sin entrada en firme, o con una entrada que ya tiene su salida, la salida y la inspección no se pueden.
 */
const RECARGAN = ['INVENTARIO_EN_BORRADOR', 'SIN_ENTRADA_EN_FIRME', 'ENTRADA_NO_EN_FIRME', 'ENTRADA_CON_SALIDA']
const SIN_COMPARATIVO = ['SIN_ENTRADA_EN_FIRME', 'ENTRADA_NO_EN_FIRME', 'ENTRADA_CON_SALIDA']

/** Hoy en Colombia (AAAA-MM-DD): la restitución no puede ser posterior. */
const hoyColombia = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(new Date())

interface Props {
  inmuebleId: string
  /** El asesor de la inmobiliaria (no quien solo consulta): inicia y captura. */
  puedeCapturar: boolean
  /** Cualquier miembro de la inmobiliaria ve su saldo de inventarios; Cofianza no (el saldo es de cada inmobiliaria). */
  verSaldo: boolean
  /** Si el inmueble tiene inventario base con espacios (null: todavía no se sabe). */
  hayBase?: boolean | null
  /** La API dijo que no hay inventario base (409 INVENTARIO_SIN_BASE): la página lo vuelve a cargar. */
  onSinBase?: () => void
}

/** Dónde está el inventario base en la pestaña (lo pone la página del inmueble). */
const ID_INVENTARIO_BASE = 'inventario-base'

export function InventariosSection({ inmuebleId, puedeCapturar, verSaldo, hayBase = null, onSinBase }: Props) {
  const inv = useInventarios(inmuebleId)
  const cobro = useCobroInventarios(inmuebleId, verSaldo)
  // Diálogo de compra: `sinSaldo` cuando se abrió al intentar iniciar uno (caso 14).
  const [compra, setCompra] = useState<{ sinSaldo: boolean } | null>(null)
  const puedeComprar = puedeCapturar && cobro.saldo?.puede_comprar === true
  const compraEnProceso = puedeComprar ? textoCompraEnProceso(cobro.saldo?.compra_en_proceso) : null
  // Al volver del pago, la confirmación se muestra aquí: en el celular la sección queda debajo del inventario base.
  const { volvioDelPago } = cobro
  useEffect(() => {
    if (volvioDelPago) document.getElementById('titulo-inventarios')?.scrollIntoView({ block: 'start' })
  }, [volvioDelPago])
  const [eligiendo, setEligiendo] = useState(false)
  const [tipo, setTipo] = useState<TipoQueSeInicia>('captacion')
  const [fechaRestitucion, setFechaRestitucion] = useState('')
  const [errorFecha, setErrorFecha] = useState<string | null>(null)
  // Sin la ubicación no se inicia: el porqué queda junto al botón.
  const [errorUbicacion, setErrorUbicacion] = useState<string | null>(null)
  const [abriendoPdf, setAbriendoPdf] = useState<string | null>(null)
  const [revisandoSaldo, setRevisandoSaldo] = useState(false)
  // La hora de la página: dice si una salida cerrada sigue esperando sus firmas.
  const [ahora] = useState(() => Date.now())
  const idFecha = useId()
  const enCaptura = inv.inventarios.find((i) => i.estado === 'borrador')
  // 7.1: la salida y la inspección se comparan con la última entrada cerrada, y esa tiene que estar en firme (como la API).
  const ultimaEntrada = ultimaEntradaCerrada(inv.inventarios)
  const hayEntradaEnFirme = ultimaEntrada?.estado === 'en_firme'
  // Una salida cerrada sobre la última entrada (la lista trae `entrada_id`) cierra la salida y la inspección. Con una
  // API anterior sin ese campo, se sabe cuando responde 409 ENTRADA_CON_SALIDA: se recuerda esa entrada.
  const [entradaConSalida, setEntradaConSalida] = useState<string | null>(null)
  const yaTieneSalida =
    !!ultimaEntrada &&
    (entradaConSalida === ultimaEntrada.id ||
      inv.inventarios.some(
        (i) => i.tipo === 'salida' && i.entrada_id === ultimaEntrada.id && i.estado !== 'borrador' && i.estado !== 'reemplazado',
      ))
  // 3: la captación y la entrada se arman con el inventario base; la salida y la inspección, con la entrada.
  const sinBase = hayBase === false
  const bloqueado = (t: TipoQueSeInicia) => (esComparativo(t) ? !hayEntradaEnFirme || yaTieneSalida : sinBase)
  const plazoSalida = cobro.saldo?.plazo_salida_dias_habiles
  const primerTipo = TIPOS_QUE_SE_INICIAN.find((t) => !bloqueado(t.id))?.id ?? null

  const abrirFormulario = () => {
    if (bloqueado(tipo) && primerTipo) setTipo(primerTipo)
    setEligiendo(true)
  }

  /** Sin inventario base: cierra el formulario y lleva a la sección del inventario base. */
  const irALaBase = (mensaje: string) => {
    setEligiendo(false)
    setErrorFecha(null)
    toast.error(mensaje)
    onSinBase?.()
    document.getElementById(ID_INVENTARIO_BASE)?.scrollIntoView({ block: 'start', behavior: 'smooth' })
  }

  const empezar = async () => {
    setErrorUbicacion(null)
    // 11.2 y caso 14: sin saldo se ofrece comprar enseguida, sin pedir la ubicación ni intentar iniciarlo. El saldo de
    // la página puede estar viejo (un pago que se confirmó después): se vuelve a leer antes. Si no se puede leer, decide
    // la API. (Si Cofianza Total deja tipos sin cobro, este atajo tendrá que mirar el tipo.)
    if (cobro.saldo && cobro.saldo.saldo < 1 && cobro.saldo.puede_comprar) {
      setRevisandoSaldo(true)
      const s = await cobro.cargarSaldo()
      setRevisandoSaldo(false)
      if (s && s.saldo < 1) {
        setCompra({ sinSaldo: true })
        return
      }
    }
    if (tipo === 'salida') {
      const error = !fechaRestitucion
        ? 'Indique la fecha en que se restituyó el inmueble.'
        : fechaRestitucion > hoyColombia()
          ? 'La fecha de restitución no puede ser posterior a hoy.'
          : null
      setErrorFecha(error)
      if (error) return
    }
    try {
      const id = await inv.crear(tipo, fechaRestitucion)
      // Carga completa (no navegación interna): así la página queda guardada entera para abrir sin señal.
      window.location.assign(rutaCaptura(id))
    } catch (e) {
      if (e instanceof ErrorUbicacionAlIniciar) {
        setErrorUbicacion(e.message)
        return
      }
      // Los errores de la fecha van junto al campo (también el de la API: anterior a la entrada).
      if (e instanceof ApiClientError && e.code?.startsWith('FECHA_RESTITUCION_')) {
        setErrorFecha(e.message)
        return
      }
      // 3: sin inventario base (p. ej. lo borraron en otra pestaña), se lleva a armarlo.
      if (e instanceof ApiClientError && e.code === 'INVENTARIO_SIN_BASE') {
        irALaBase(e.message)
        return
      }
      // 11.2 y caso 14: sin saldo, se ofrece comprar uno suelto o el paquete antes de iniciar.
      if (e instanceof ApiClientError && e.code === 'INVENTARIO_SIN_SALDO') {
        const det = e.details as unknown as Partial<Pick<ISaldoInventarios, 'oferta'>> | undefined
        const oferta = det?.oferta ?? cobro.saldo?.oferta
        if (oferta) {
          cobro.setSaldo({ ...cobro.saldo, saldo: 0, puede_comprar: true, oferta })
          setCompra({ sinSaldo: true })
          void cobro.cargarSaldo()
          return
        }
      }
      toast.error(e instanceof Error ? e.message : 'No se pudo iniciar el inventario. Intente de nuevo.')
      if (e instanceof ApiClientError && RECARGAN.includes(e.code ?? '')) void inv.cargar()
      if (e instanceof ApiClientError && e.code === 'ENTRADA_CON_SALIDA' && ultimaEntrada) setEntradaConSalida(ultimaEntrada.id)
      // La salida y la inspección quedan deshabilitadas: no deja el tipo en una opción que no se puede.
      if (e instanceof ApiClientError && SIN_COMPARATIVO.includes(e.code ?? '')) setTipo('captacion')
    }
  }

  return (
    <section aria-labelledby="titulo-inventarios" className="space-y-3 border-t border-gray-200 pt-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 id="titulo-inventarios" className="scroll-mt-24 text-sm font-medium text-gray-900">
            Inventarios
          </h3>
          <p className="mt-0.5 text-sm text-gray-600">
            Se toman en el inmueble con el celular: el estado de cada elemento, con fotos. Después de abrirlo una vez con
            internet, funciona sin señal.
          </p>
          {!cobro.saldo && cobro.errorSaldo && (
            <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-gray-700">
              No pudimos cargar sus inventarios disponibles.
              <button
                type="button"
                onClick={() => void cobro.cargarSaldo()}
                className="inline-flex min-h-10 items-center font-medium text-primary-700 underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
              >
                Reintentar
              </button>
            </p>
          )}
          {cobro.saldo && (
            <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-gray-700">
              <span className="inline-flex items-center gap-1.5">
                <IconWallet className="h-4 w-4 shrink-0 text-gray-500" aria-hidden />
                Inventarios disponibles: <span className="font-semibold tabular-nums text-gray-900">{cobro.saldo.saldo}</span>
              </span>
              {puedeComprar && (
                <button
                  type="button"
                  onClick={() => {
                    setCompra({ sinSaldo: false })
                    void cobro.cargarSaldo()
                  }}
                  className="inline-flex min-h-10 items-center font-medium text-primary-700 underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
                >
                  Comprar inventarios
                </button>
              )}
            </p>
          )}
          {compraEnProceso && <p className="mt-1 text-sm text-amber-900">{compraEnProceso}</p>}
        </div>
        {puedeCapturar &&
          !enCaptura &&
          !eligiendo &&
          !inv.cargando &&
          !inv.error &&
          (primerTipo ? (
            <Button tamano="sm" className="min-h-10" onClick={abrirFormulario}>
              <IconCamera className="h-4 w-4" aria-hidden />
              Nuevo inventario
            </Button>
          ) : (
            <p className="text-sm text-gray-700">
              Primero arme el{' '}
              <a
                href={`#${ID_INVENTARIO_BASE}`}
                className="font-medium text-primary-700 underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
              >
                inventario base
              </a>{' '}
              (más arriba).
            </p>
          ))}
      </div>

      {eligiendo && (
        <form
          className="space-y-3 rounded-lg border border-gray-200 bg-gray-50 p-3"
          onSubmit={(e) => {
            e.preventDefault()
            void empezar()
          }}
        >
          <fieldset>
            <legend className="mb-2 block text-sm font-medium text-gray-700">¿Qué inventario va a tomar?</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {TIPOS_QUE_SE_INICIAN.map((t) => {
                const noSePuede = bloqueado(t.id)
                const elegido = tipo === t.id && !noSePuede
                return (
                  <label
                    key={t.id}
                    className={cn(
                      'rounded-lg border px-4 py-3 transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary-500',
                      noSePuede
                        ? 'cursor-not-allowed border-gray-200 bg-gray-50'
                        : elegido
                          ? 'cursor-pointer border-primary-600 bg-primary-50'
                          : 'cursor-pointer border-gray-300 bg-white hover:bg-gray-50',
                    )}
                  >
                    <input
                      type="radio"
                      name="tipo-inventario"
                      value={t.id}
                      checked={tipo === t.id}
                      disabled={noSePuede}
                      onChange={() => {
                        setTipo(t.id)
                        setErrorFecha(null)
                        setErrorUbicacion(null)
                      }}
                      className="sr-only"
                    />
                    <span className="flex items-start justify-between gap-2">
                      <span className={cn('block text-sm font-medium', noSePuede ? 'text-gray-500' : 'text-gray-900')}>{t.nombre}</span>
                      {/* La opción elegida no se distingue solo por el color. */}
                      {elegido && <IconCheck size={16} className="mt-0.5 shrink-0 text-primary-700" aria-hidden />}
                    </span>
                    <span className="mt-0.5 block text-xs text-gray-600">
                      {!noSePuede
                        ? t.ayuda
                        : esComparativo(t.id)
                          ? yaTieneSalida
                            ? t.id === 'salida'
                              ? 'Esta entrada ya tiene su inventario de salida. La próxima salida se hace sobre la entrada del siguiente arrendatario.'
                              : 'Esta entrada ya tiene su inventario de salida: el inmueble ya se entregó.'
                            : ultimaEntrada
                              ? 'La última entrada de este inmueble todavía no está en firme: es contra la que se compara. Si quedó «Sin firma», reenvíela a firma desde ese inventario.'
                              : 'Necesita una entrada en firme de este inmueble: es contra la que se compara.'
                          : 'Necesita el inventario base de este inmueble (arriba): es la lista que se revisa.'}
                    </span>
                  </label>
                )
              })}
            </div>
          </fieldset>
          {tipo === 'salida' && (
            <div>
              <label htmlFor={idFecha} className="block text-sm font-medium text-gray-700">
                Fecha en que se restituyó el inmueble
              </label>
              <input
                id={idFecha}
                type="date"
                value={fechaRestitucion}
                max={hoyColombia()}
                onChange={(e) => {
                  setFechaRestitucion(e.target.value)
                  setErrorFecha(null)
                }}
                aria-invalid={Boolean(errorFecha) || undefined}
                aria-describedby={`${idFecha}-${errorFecha ? 'error' : 'ayuda'}`}
                className="mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2 text-base focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/30 sm:w-56 sm:text-sm"
              />
              {errorFecha ? (
                <p id={`${idFecha}-error`} role="alert" className="mt-1 text-xs text-red-700">
                  {errorFecha}
                </p>
              ) : (
                <p id={`${idFecha}-ayuda`} className="mt-1 text-xs text-gray-600">
                  {plazoSalida
                    ? `El plazo para iniciar la salida es de ${plural(plazoSalida, 'día hábil', 'días hábiles')} desde el día siguiente a esta fecha.`
                    : 'El plazo para iniciar la salida se cuenta en días hábiles desde el día siguiente a esta fecha.'}{' '}
                  Si ya venció, la salida se puede hacer igual, pero queda marcada como fuera de plazo.
                </p>
              )}
            </div>
          )}
          {!bloqueado(tipo) && avisosAntesDeEmpezar(tipo).length > 0 && (
            <ul className="list-disc space-y-1 pl-5 text-sm text-gray-700">
              {avisosAntesDeEmpezar(tipo).map((aviso) => (
                <li key={aviso}>{aviso}</li>
              ))}
            </ul>
          )}
          {cobro.saldo && cobro.saldo.saldo > 0 && (
            <p className="flex items-start gap-2 text-xs text-gray-600">
              <IconWallet className="mt-0.5 h-4 w-4 shrink-0 text-gray-500" aria-hidden />
              <span>
                {cobro.saldo.saldo === 1
                  ? 'Al empezar se descuenta su único inventario disponible.'
                  : `Al empezar se descuenta 1 de sus ${cobro.saldo.saldo} inventarios disponibles.`}{' '}
                {(cobro.saldo.deuda ?? 0) > 0
                  ? `Si lo descarta antes de cerrarlo, no vuelve a sus disponibles: cubre uno de los ${cobro.saldo.deuda} inventarios que su inmobiliaria debe de una compra reembolsada.`
                  : 'Si lo descarta antes de cerrarlo, se le devuelve.'}
              </span>
            </p>
          )}
          <p className="flex items-start gap-2 text-xs text-gray-600">
            <IconMapPin className="mt-0.5 h-4 w-4 shrink-0 text-gray-500" aria-hidden />
            Se le pedirá la ubicación del celular: queda registrada con el inventario y con cada foto. Empiece en el
            inmueble.
          </p>
          {errorUbicacion && (
            <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
              {errorUbicacion}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              variante="secondary"
              tamano="sm"
              className="min-h-10"
              onClick={() => {
                setEligiendo(false)
                setErrorFecha(null)
                setErrorUbicacion(null)
              }}
              disabled={inv.creando || revisandoSaldo}
            >
              Cancelar
            </Button>
            <Button type="submit" tamano="sm" className="min-h-10" disabled={inv.creando || revisandoSaldo}>
              {inv.buscandoUbicacion ? 'Buscando su ubicación…' : inv.creando || revisandoSaldo ? 'Iniciando…' : 'Empezar'}
            </Button>
          </div>
        </form>
      )}

      {compra && cobro.saldo && (
        <ComprarInventariosDialog
          isOpen
          onClose={() => setCompra(null)}
          oferta={cobro.saldo.oferta}
          enProceso={cobro.saldo.compra_en_proceso}
          sinSaldo={compra.sinSaldo}
          comprando={cobro.comprando}
          onComprar={cobro.comprar}
        />
      )}

      {inv.cargando ? (
        <Skeleton className="h-16 w-full" />
      ) : inv.error ? (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          <p>{inv.error}</p>
          <button type="button" onClick={() => void inv.cargar()} className="mt-1 min-h-10 font-medium underline underline-offset-2">
            Reintentar
          </button>
        </div>
      ) : inv.inventarios.length === 0 ? (
        <p className="rounded-lg border border-dashed border-gray-300 px-4 py-6 text-center text-sm text-gray-600">
          Este inmueble todavía no tiene inventarios.
        </p>
      ) : (
        <ul className="divide-y divide-gray-200 rounded-lg border border-gray-200">
          {inv.inventarios.map((i) => {
            const continuar = puedeCapturar && i.estado === 'borrador'
            const nombrePdf = esComparativo(i.tipo) ? 'PDF del inventario' : 'PDF definitivo'
            // 7.6: la salida cerrada cuyo PDF espera las firmas no se ve como terminada.
            const esperandoFirmas = salidaEsperandoFirmas(i, ahora)
            return (
              <li key={i.id}>
                {/* Carga completa: la página de captura funciona aparte del panel. */}
                <a
                  href={rutaCaptura(i.id)}
                  className="flex min-h-14 items-center gap-3 px-4 py-3 hover:bg-gray-50 focus-visible:bg-gray-50 focus-visible:outline-none"
                >
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium text-gray-900">
                        {NOMBRE_TIPO_INVENTARIO[i.tipo]}
                        {(i.version > 1 || i.estado === 'reemplazado') && (
                          <span className="font-normal text-gray-600"> · versión {i.version}</span>
                        )}
                      </span>
                      <span
                        className={cn(
                          'rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset',
                          COLOR_ESTADO[esperandoFirmas ? 'en_firma' : i.estado] ?? 'bg-gray-50 text-gray-700 ring-gray-200',
                        )}
                      >
                        {esperandoFirmas ? NOMBRE_SALIDA_ESPERANDO_FIRMAS : NOMBRE_ESTADO_INVENTARIO[i.estado]}
                      </span>
                      {/* 6.7: solo Cofianza recibe el campo. */}
                      {i.entrada_tardia && (
                        <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800 ring-1 ring-inset ring-amber-200">
                          Inicio tardío
                        </span>
                      )}
                    </span>
                    <span className="mt-0.5 block text-xs text-gray-600">
                      Iniciado {formatDateTime(i.created_at)}
                      {i.creado_por_nombre ? ` por ${i.creado_por_nombre}` : ''}
                      {i.cerrado_en ? ` · cerrado ${formatDateTime(i.cerrado_en)}` : ''}
                    </span>
                    {inv.sinEnviar.has(i.id) && (
                      <span className="mt-1 flex items-center gap-1 text-xs font-medium text-amber-800">
                        <IconClock className="h-3.5 w-3.5 shrink-0" aria-hidden />
                        {i.estado === 'borrador'
                          ? 'Tiene cambios o fotos sin enviar en este celular: ábralo con señal para enviarlos.'
                          : 'Quedaron en este celular cambios o fotos que no llegaron antes del cierre: ábralo para verlos.'}
                      </span>
                    )}
                  </span>
                  <span className={cn(buttonClasses(continuar ? 'primary' : 'secondary', 'sm'), 'pointer-events-none shrink-0')}>
                    {continuar ? 'Continuar' : 'Ver'}
                    <IconChevronRight className="h-4 w-4" aria-hidden />
                  </span>
                </a>
                {/* Fuera del enlace: un botón dentro de un <a> no es válido. */}
                {i.pdf_listo && (
                  <div className="-mt-2 px-4 pb-3">
                    <button
                      type="button"
                      onClick={async () => {
                        setAbriendoPdf(i.id)
                        try {
                          await inv.abrirDocumento(i.id)
                        } finally {
                          setAbriendoPdf(null)
                        }
                      }}
                      disabled={abriendoPdf === i.id}
                      aria-label={`${nombrePdf}: inventario de ${NOMBRE_TIPO_INVENTARIO[i.tipo].toLowerCase().replace('cofianza', 'Cofianza')}${
                        i.version > 1 || i.estado === 'reemplazado' ? `, versión ${i.version}` : ''
                      }`}
                      className="inline-flex min-h-10 items-center gap-1.5 text-sm font-medium text-primary-700 underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 disabled:opacity-60"
                    >
                      {abriendoPdf === i.id ? (
                        <IconLoader className="h-4 w-4 animate-spin" aria-hidden />
                      ) : (
                        <IconDownload className="h-4 w-4" aria-hidden />
                      )}
                      {nombrePdf}
                    </button>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
