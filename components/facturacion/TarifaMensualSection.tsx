/**
 * TarifaMensualSection — panel de Cofianza del cobro de la tarifa mensual
 * (plan cobro-tarifa-mensual §4). El último día de cada mes la API arma una
 * cuenta de cobro por inmobiliaria, con una línea por contrato; aquí se
 * filtran, se emiten (con la factura en Factus), se marcan pagadas por
 * transferencia y Gerencia General anula líneas. Las líneas Trasladada van en
 * la cuenta pero no en la factura.
 *
 * Los titulares de la inmobiliaria (B8) ven aquí sus «Cuentas de cobro
 * Cofianza»: lista, detalle, PDF de la factura, «no recaudada» en Trasladada,
 * el aviso de datos fiscales faltantes y la cuenta de Cofianza a la que se
 * transfiere (si el administrador la configuró). La API filtra por su organización.
 */

'use client'

import { useState } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import { ChipFiltro } from '@/components/ui/ChipFiltro'
import { Modal } from '@/components/ui/Modal'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { MotivoDialog } from '@/components/ui/MotivoDialog'
import {
  IconAlertTriangle,
  IconCalendar,
  IconCheck,
  IconChevronDown,
  IconChevronRight,
  IconCopy,
  IconDownload,
  IconFileText,
  IconLoader,
  IconMail,
  IconRefresh,
} from '@/components/icons'
import { formatCurrency, formatDate, fechaCompleta } from '@/lib/constants'
import {
  accionesDeCuenta,
  accionesDeLinea,
  calendarioCobro,
  contarCuentas,
  corteDeCuenta,
  correoComprobante,
  mesCortado,
  porPagar,
  SITUACION_LABELS,
  SITUACIONES_FILTRO,
  venceAlEmitir,
} from '@/lib/tarifaCobro'
import { hoyBogota } from '@/hooks/useContratoV3'
import { SkeletonTable, SkeletonText } from '@/components/ui/Skeleton'
import { useCuentaCobro, useCuentasCobro, useDatosPagoTarifa } from '@/hooks/useTarifaCobro'
import { tarifaCobroService } from '@/services/tarifaCobroService'
import { facturacionService } from '@/services/facturacionService'
import { useAuthStore } from '@/stores/auth.store'
import type { ICuentaCobro, ICuentaCobroDetalle, IDatosTransferencia, ILineaCobro, SituacionCuenta } from '@/types/tarifaCobro'
import { RUTA_DATOS_INMOBILIARIA } from '@/lib/datosArrendador'

const mesTexto = (periodo: string) =>
  new Date(`${periodo.slice(0, 10)}T12:00:00`).toLocaleDateString('es-CO', { month: 'long', year: 'numeric' })
const pesos = (v: number | string | null) => (v == null ? '—' : formatCurrency(Math.round(Number(v))))
const errorDe = (err: unknown, porDefecto: string) => (err instanceof Error ? err.message : porDefecto)
const mesMayus = (periodo: string) => mesTexto(periodo).replace(/^./, (c) => c.toUpperCase())

/** Copia al portapapeles con aviso; los números van sin puntos ni espacios (las apps de los bancos no los aceptan). */
const copiar = async (texto: string, ok: string) => {
  try {
    await navigator.clipboard.writeText(texto)
    toast.success(ok)
  } catch {
    toast.error('No se pudo copiar. Selecciónelo y cópielo a mano.')
  }
}

const BTN_SECUNDARIO =
  'inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 text-xs font-medium text-gray-700 hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40'

const SITUACION_CLASES: Record<SituacionCuenta, string> = {
  borrador: 'bg-gray-100 text-gray-700',
  bloqueada_fiscal: 'bg-amber-50 text-amber-800',
  emitiendo: 'bg-blue-50 text-blue-700',
  emitida: 'bg-blue-50 text-blue-700',
  pagada: 'bg-green-50 text-green-700',
  parcial: 'bg-amber-50 text-amber-800',
  vencida: 'bg-red-50 text-red-700',
  anulada: 'bg-gray-100 text-gray-500',
}

const LINEA_LABELS: Record<ILineaCobro['estado'], string> = {
  pendiente: 'Pendiente',
  pagada: 'Pagada',
  no_recaudada: 'No recaudada',
  anulada: 'Anulada',
}

type Filtro = SituacionCuenta | 'nota_credito' | null

export function TarifaMensualSection() {
  const rol = useAuthStore((s) => s.user?.rol)
  // La pestaña solo se le muestra al titular; la API también lo exige.
  const titular = rol === 'inmobiliaria'
  const datosPago = useDatosPagoTarifa(titular)
  const [mes, setMes] = useState('') // AAAA-MM del <input type="month">
  const periodo = mes ? `${mes}-01` : ''
  const { cuentas: todas, periodoCargado, cargando, error, recargar } = useCuentasCobro(periodo)
  const [filtro, setFiltro] = useState<Filtro>(null)
  const [abierta, setAbierta] = useState<string | null>(null)
  const [descargando, setDescargando] = useState(false)

  // El titular no ve borradores: se recalculan cada pasada y aún no se cobran.
  const cuentas = titular ? todas.filter((c) => c.estado !== 'borrador') : todas
  const situaciones = titular ? SITUACIONES_FILTRO.filter((s) => s !== 'borrador') : SITUACIONES_FILTRO
  const { porSituacion, notaCredito } = contarCuentas(cuentas)
  // Solo con todos los meses cargados: con un mes elegido (o mientras llega la lista completa) el «por pagar»
  // saldría incompleto, o «al día» sin estarlo.
  const resumenCompleto = titular && !mes && periodoCargado === ''
  const pendiente = resumenCompleto ? porPagar(cuentas, hoyBogota()) : null
  const visibles = cuentas.filter((c) =>
    !filtro ? true : filtro === 'nota_credito' ? c.nota_credito_pendiente : c.situacion === filtro,
  )

  const descargarExcel = async () => {
    setDescargando(true)
    try {
      await tarifaCobroService.descargarLiquidacion(periodo)
    } catch (err) {
      toast.error(errorDe(err, 'No se pudo descargar el Excel'))
    } finally {
      setDescargando(false)
    }
  }

  const chip = (id: Filtro, label: string, n: number) => (
    <ChipFiltro key={id ?? 'todas'} activo={filtro === id} conteo={n} onClick={() => setFiltro(id)}>
      {label}
    </ChipFiltro>
  )

  return (
    <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
      <div className="px-4 sm:px-6 py-4 border-b border-gray-200 space-y-3">
        <div className="flex items-start justify-between gap-3 flex-col sm:flex-row">
          <div className="min-w-0">
            <h3 className="text-base font-semibold text-gray-900">{titular ? 'Cuentas de cobro Cofianza' : 'Tarifa mensual'}</h3>
            <p className="text-sm text-gray-500 mt-0.5">
              {titular
                ? 'La tarifa mensual de sus contratos con Cofianza: una cuenta por mes, con una línea por contrato. Vence el día 10 (o 10 días después de emitida, si sale tarde).'
                : 'Una cuenta de cobro por inmobiliaria y mes, con una línea por contrato. Vence el día 10 (o 10 días después de emitida, si sale tarde); la inmobiliaria la paga por transferencia. Las líneas Trasladada se cobran, pero no se facturan.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <label htmlFor="tarifa-mes" className="text-xs font-medium text-gray-600">
              Mes
            </label>
            <input
              id="tarifa-mes"
              type="month"
              value={mes}
              onChange={(e) => setMes(e.target.value)}
              className="rounded-lg border border-gray-300 px-2 py-2 text-sm focus:border-primary-500 focus:ring-1 focus:ring-primary-500"
            />
            {mes && (
              <button
                type="button"
                onClick={() => setMes('')}
                className="inline-flex min-h-10 items-center px-2 text-xs font-medium text-primary-700 hover:text-primary-800"
              >
                Todos los meses
              </button>
            )}
            {!titular && (
            <button
              type="button"
              onClick={descargarExcel}
              disabled={!periodo || descargando}
              title={periodo ? 'Descargar las líneas del mes en Excel' : 'Elija un mes para descargar el Excel'}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-gray-700 bg-gray-50 border border-gray-200 rounded-lg hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed min-h-10 sm:min-h-8"
            >
              {descargando ? <IconLoader size={14} className="animate-spin" /> : <IconDownload size={14} />}
              Excel
            </button>
            )}
            <button
              type="button"
              onClick={recargar}
              disabled={cargando}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-gray-700 bg-gray-50 border border-gray-200 rounded-lg hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed min-h-10 sm:min-h-8"
            >
              <IconRefresh size={14} className={cargando ? 'animate-spin' : ''} />
              Refrescar
            </button>
          </div>
        </div>
        {titular && porSituacion.bloqueada_fiscal > 0 && <AvisoDatosFiscales />}
        {pendiente && <PorPagar pendiente={pendiente} datos={datosPago} />}
        {resumenCompleto &&
          !pendiente &&
          cuentas.length > 0 &&
          !porSituacion.bloqueada_fiscal &&
          !porSituacion.emitiendo && (
            <p className="flex items-start gap-1.5 text-sm text-green-800 bg-green-50 border border-green-200 rounded-lg px-3 py-2">
              <IconCheck size={16} className="shrink-0 mt-0.5" />
              Está al día: no tiene cuentas de cobro por pagar.
            </p>
          )}
        {titular && todas.length > 0 && <ProximaCuenta />}
        {/* El titular solo ve los filtros que tienen cuentas, y ninguno con una sola cuenta (salvo uno ya elegido). */}
        {(!titular || cuentas.length > 1 || filtro !== null) && (
          <div role="group" aria-label="Filtrar cuentas de cobro" className="-mx-1 -mt-1 flex gap-2 overflow-x-auto px-1 py-1 sm:mt-0 sm:flex-wrap sm:overflow-visible sm:py-0">
            {chip(null, 'Todas', cuentas.length)}
            {situaciones
              .filter((s) => !titular || porSituacion[s] > 0 || filtro === s)
              .map((s) => chip(s, SITUACION_LABELS[s], porSituacion[s]))}
            {(!titular || notaCredito > 0 || filtro === 'nota_credito') &&
              chip('nota_credito', 'Nota crédito pendiente', notaCredito)}
          </div>
        )}
        {!titular && <CalendarioCobro />}
      </div>

      {cargando && !cuentas.length ? (
        <SkeletonTable filas={4} columnas={4} etiqueta="Cargando cuentas de cobro…" className="rounded-none border-0" />
      ) : error ? (
        <div className="p-6 text-center">
          <p className="text-sm text-red-700">{error}</p>
          <button
            onClick={recargar}
            className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-primary-700 hover:text-primary-800"
          >
            <IconRefresh size={14} />
            Reintentar
          </button>
        </div>
      ) : visibles.length === 0 ? (
        <div className="p-8 text-center">
          {cuentas.length ? (
            <IconCheck size={32} className="mx-auto text-green-500 mb-3" />
          ) : (
            <IconFileText size={32} className="mx-auto text-gray-400 mb-3" />
          )}
          <p className="text-sm text-gray-500">
            {cuentas.length
              ? 'No hay cuentas de cobro con ese filtro.'
              : 'Aún no hay cuentas de cobro. Se arman el último día de cada mes con los contratos que causan tarifa.'}
          </p>
        </div>
      ) : (
        <div className={`divide-y divide-gray-100 transition-opacity ${cargando ? 'pointer-events-none opacity-60' : ''}`} aria-busy={cargando}>
          {visibles.map((c) => (
            <FilaCuenta
              key={c.id}
              cuenta={c}
              abierta={abierta === c.id}
              onToggle={() => setAbierta(abierta === c.id ? null : c.id)}
              rol={rol}
              onCambio={recargar}
            />
          ))}
        </div>
      )}
    </div>
  )
}

function FilaCuenta({
  cuenta: c,
  abierta,
  onToggle,
  rol,
  onCambio,
}: {
  cuenta: ICuentaCobro
  abierta: boolean
  onToggle: () => void
  rol: string | undefined
  onCambio: () => void
}) {
  const hoy = hoyBogota()
  const vence = c.estado === 'borrador' ? venceAlEmitir(c.vence_en.slice(0, 10), hoy) : c.vence_en
  // Una cuenta con solo líneas «No recaudada» no queda «vencida», pero su fecha sí pudo pasar.
  const vencio = c.situacion === 'vencida' || vence.slice(0, 10) < hoy
  return (
    <div>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={abierta}
        className="w-full px-4 sm:px-6 py-4 flex items-center gap-3 text-left hover:bg-gray-50"
      >
        {abierta ? <IconChevronDown size={16} className="text-gray-500 shrink-0" /> : <IconChevronRight size={16} className="text-gray-500 shrink-0" />}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            {/* El titular solo ve las de su inmobiliaria: el mes es el título. */}
            {rol === 'inmobiliaria' ? (
              <span className="text-sm font-semibold text-gray-900">{mesMayus(c.periodo)}</span>
            ) : (
              <>
                <span className="text-sm font-semibold text-gray-900 break-words">
                  {c.inmobiliarias?.nombre ?? 'Inmobiliaria'}
                </span>
                <span className="inline-block text-sm text-gray-600 first-letter:uppercase">{mesTexto(c.periodo)}</span>
              </>
            )}
            <span className={`px-2 py-0.5 text-xs font-medium rounded-full ${SITUACION_CLASES[c.situacion]}`}>
              {SITUACION_LABELS[c.situacion]}
            </span>
            {c.sombra && (
              <span
                className="px-2 py-0.5 text-xs font-medium rounded-full bg-gray-100 text-gray-600"
                title="Emitida con la factura apagada: ese mes se cobró a mano. La inmobiliaria no la ve ni recibe recordatorios."
              >
                Sombra
              </span>
            )}
            {c.nota_credito_pendiente && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium rounded-full bg-red-50 text-red-700">
                <IconAlertTriangle size={12} />
                Nota crédito pendiente
              </span>
            )}
          </div>
          <p className="mt-0.5 text-xs text-gray-500">
            {c.lineas_n} {c.lineas_n === 1 ? 'contrato' : 'contratos'}
            {c.estado === 'borrador'
              ? c.periodo.slice(0, 10) <= mesCortado(hoy)
                ? ' · lista para emitir'
                : ` · se emite el ${formatDate(corteDeCuenta(c.periodo.slice(0, 10)))}`
              : ''}
            {c.situacion === 'pagada' || c.estado === 'anulada'
              ? ''
              : c.estado === 'emitida' && Number(c.saldo_cop ?? 0) === 0
                ? ' · sin saldo por pagar'
                : ` · ${vencio ? 'venció' : 'vence'} el ${formatDate(vence)}`}
            {c.saldo_cop != null && c.saldo_cop > 0 ? ` · saldo ${pesos(c.saldo_cop)}` : ''}
          </p>
        </div>
        <span className="text-sm font-semibold text-gray-900 shrink-0">{pesos(c.total_cop)}</span>
      </button>
      {abierta && <DetalleCuenta id={c.id} rol={rol} onCambio={onCambio} />}
    </div>
  )
}

type Pagando = { tipo: 'cuenta'; id: string; total: number } | { tipo: 'linea'; id: string; total: number; contrato: string }

function DetalleCuenta({ id, rol, onCambio }: { id: string; rol: string | undefined; onCambio: () => void }) {
  const { cuenta, cargando, error, recargar } = useCuentaCobro(id)
  const [confirmar, setConfirmar] = useState<'emitir' | 'reintentar' | null>(null)
  const [pagando, setPagando] = useState<Pagando | null>(null)
  const [anulando, setAnulando] = useState<ILineaCobro | null>(null)
  const [descargandoPdf, setDescargandoPdf] = useState(false)
  const [anulandoEnCurso, setAnulandoEnCurso] = useState(false)
  const [noRecaudada, setNoRecaudada] = useState<ILineaCobro | null>(null)

  const tras = async (accion: () => Promise<unknown>, ok: string, fallo: string) => {
    try {
      await accion()
      toast.success(ok)
      await recargar()
      onCambio()
      return true
    } catch (err) {
      toast.error(errorDe(err, fallo))
      return false
    }
  }

  if (cargando && !cuenta)
    return (
      <div role="status" aria-live="polite" className="px-4 sm:px-6 pb-4">
        <span className="sr-only">Cargando la cuenta de cobro…</span>
        <SkeletonText lineas={3} />
      </div>
    )
  if (error || !cuenta)
    return (
      <div className="px-4 sm:px-6 pb-4 text-center">
        <p className="text-sm text-red-700">{error ?? 'No pudimos cargar la cuenta de cobro'}</p>
        <button onClick={recargar} className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-primary-700 hover:text-primary-800">
          <IconRefresh size={14} />
          Reintentar
        </button>
      </div>
    )

  const acciones = accionesDeCuenta(cuenta, rol, hoyBogota())
  const descargarPdf = async () => {
    setDescargandoPdf(true)
    try {
      await tarifaCobroService.descargarCuentaPdf(cuenta.id, cuenta.periodo)
    } catch (err) {
      toast.error(errorDe(err, 'No se pudo descargar la cuenta de cobro'))
    } finally {
      setDescargandoPdf(false)
    }
  }

  return (
    <div className="px-4 sm:px-6 pb-5 space-y-3 bg-gray-50/50">
      <ConfirmDialog
        isOpen={confirmar !== null}
        onClose={() => setConfirmar(null)}
        onConfirm={() =>
          tras(
            () => tarifaCobroService.emitir(cuenta.id),
            confirmar === 'reintentar' ? 'Factura reintentada: la cuenta quedó emitida.' : 'Cuenta de cobro emitida.',
            'No se pudo emitir la cuenta de cobro',
          )
        }
        title={confirmar === 'reintentar' ? 'Reintentar la factura' : 'Emitir la cuenta de cobro'}
        message={
          confirmar === 'reintentar'
            ? 'La emisión anterior no terminó. Si Factus ya había emitido la factura, se recupera por su referencia; si no, se vuelve a enviar. Solo se puede reintentar pasados 10 minutos desde el intento anterior.'
            : `Se congelan las ${cuenta.lineas.filter((l) => l.estado !== 'anulada').length} líneas por ${pesos(cuenta.total_cop)}, y, con la facturación encendida, se emite la factura de las líneas facturables y se avisa a los titulares de la inmobiliaria.`
        }
        confirmLabel={confirmar === 'reintentar' ? 'Reintentar' : 'Emitir'}
      />
      <PagoTarifaModal
        pagando={pagando}
        onClose={() => setPagando(null)}
        onConfirm={(datos) =>
          tras(
            () =>
              pagando!.tipo === 'cuenta'
                ? tarifaCobroService.pagarCuenta(pagando!.id, datos)
                : tarifaCobroService.pagarLinea(pagando!.id, datos),
            'Pago registrado.',
            'No se pudo registrar el pago',
          )
        }
      />
      <ConfirmDialog
        isOpen={noRecaudada !== null}
        onClose={() => setNoRecaudada(null)}
        onConfirm={() =>
          tras(
            () => tarifaCobroService.marcarNoRecaudada(noRecaudada!.id),
            'Línea marcada como no recaudada. Recuerde reportar la mora del arrendatario.',
            'No se pudo marcar la línea',
          )
        }
        title="Tarifa no recaudada"
        message={
          noRecaudada
            ? `Se informará a Cofianza que el arrendatario no le pagó la tarifa de ${mesTexto(noRecaudada.periodo)} del contrato ${noRecaudada.contrato?.numero ?? ''}. ` +
              'No se le cobra mientras tanto; recuerde reportar la mora. Cuando el arrendatario pague, remita el valor y Cofianza lo registrará como pagado.'
            : ''
        }
        confirmLabel="Marcar no recaudada"
      />
      <MotivoDialog
        key={anulando?.id}
        isOpen={anulando !== null}
        onClose={() => setAnulando(null)}
        isLoading={anulandoEnCurso}
        onConfirm={async (motivo) => {
          if (!anulando) return
          setAnulandoEnCurso(true)
          // Sin Gerencia General la API responde 403 con su mensaje: se muestra tal cual.
          const ok = await tras(() => tarifaCobroService.anularLinea(anulando.id, motivo), 'Línea anulada.', 'No se pudo anular la línea')
          setAnulandoEnCurso(false)
          if (!ok) return false
          setAnulando(null)
        }}
        title="Anular línea de cobro"
        descripcion={
          anulando
            ? `Se anula la tarifa de ${mesTexto(anulando.periodo)} del contrato ${anulando.contrato?.numero ?? ''}. Solo la Gerencia General puede hacerlo.` +
              (cuenta.factura_id && anulando.facturable ? ' Ya salió en la factura: quedará marcada para nota crédito.' : '')
            : ''
        }
        confirmLabel="Anular línea"
        variant="danger"
      />

      <div className="flex flex-wrap items-center gap-2 pt-1">
        {cuenta.estado === 'emitida' && cuenta.situacion !== 'anulada' && (
          <button
            type="button"
            onClick={descargarPdf}
            disabled={descargandoPdf}
            aria-busy={descargandoPdf}
            className="inline-flex min-h-10 items-center gap-1.5 text-xs font-medium text-primary-700 hover:text-primary-800 disabled:opacity-60 disabled:cursor-wait"
          >
            {descargandoPdf ? <IconLoader size={14} className="animate-spin" /> : <IconDownload size={14} />}
            {descargandoPdf ? 'Descargando…' : 'Descargar cuenta de cobro'}
          </button>
        )}
        {cuenta.factura_id && (
          <Link
            href={`/facturacion/${cuenta.factura_id}`}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-primary-700 hover:text-primary-800"
          >
            <IconFileText size={14} />
            Ver factura
          </Link>
        )}
        {cuenta.factura_id && (
          <button
            type="button"
            onClick={() =>
              facturacionService
                .descargarYGuardar(cuenta.factura_id!, 'pdf')
                .catch((err) => toast.error(errorDe(err, 'No se pudo descargar el PDF de la factura')))
            }
            className="inline-flex items-center gap-1.5 text-xs font-medium text-primary-700 hover:text-primary-800"
          >
            <IconDownload size={14} />
            PDF de la factura
          </button>
        )}
        {cuenta.referencia && cuenta.estado === 'emitida' && (
          <span className="inline-flex flex-wrap items-center gap-x-1.5 text-xs text-gray-600">
            Referencia para el pago:
            <span className="inline-flex items-center gap-1 whitespace-nowrap">
              <span className="font-medium tabular-nums text-gray-900">{cuenta.referencia}</span>
              <button
                type="button"
                onClick={() => copiar(cuenta.referencia!, 'Referencia copiada')}
                aria-label={`Copiar la referencia ${cuenta.referencia}`}
                title="Copiar referencia"
                className="-my-1 inline-flex h-10 w-10 items-center justify-center rounded-md text-primary-700 hover:bg-primary-50"
              >
                <IconCopy size={14} />
              </button>
            </span>
          </span>
        )}
        {cuenta.cliente_nit && (
          <span className="text-xs text-gray-500">
            {cuenta.cliente_razon_social} · NIT {cuenta.cliente_nit}
          </span>
        )}
        <div className="flex-1" />
        {acciones.emitir && (
          <button
            type="button"
            onClick={() => setConfirmar('emitir')}
            className="px-3 py-1.5 text-xs font-semibold text-white bg-primary-700 rounded-lg hover:bg-primary-800 min-h-10 sm:min-h-8"
          >
            Emitir
          </button>
        )}
        {acciones.reintentar && (
          <button
            type="button"
            onClick={() => setConfirmar('reintentar')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-primary-700 rounded-lg hover:bg-primary-800 min-h-10 sm:min-h-8"
          >
            <IconRefresh size={14} />
            Reintentar factura
          </button>
        )}
        {acciones.pagar && (
          <button
            type="button"
            onClick={() => setPagando({ tipo: 'cuenta', id: cuenta.id, total: cuenta.saldo_cop })}
            className="px-3 py-1.5 text-xs font-semibold text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 min-h-10 sm:min-h-8"
          >
            Marcar cuenta pagada
          </button>
        )}
      </div>
      {cuenta.estado === 'bloqueada_fiscal' && rol === 'inmobiliaria' && <AvisoDatosFiscales />}
      {cuenta.estado === 'bloqueada_fiscal' && rol !== 'inmobiliaria' && (
        <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
          <IconAlertTriangle size={12} className="inline mr-1 -mt-0.5" />
          Faltan datos fiscales de la inmobiliaria. Ya se avisó a sus titulares; la cuenta vuelve sola a borrador cuando
          los completen.
        </p>
      )}

      <div className="@container">
        <ul className="space-y-2 @4xl:hidden">
          {cuenta.lineas.map((l) => (
            <LineaMovil
              key={l.id}
              linea={l}
              cuenta={cuenta}
              rol={rol}
              onPagar={setPagando}
              onAnular={setAnulando}
              onNoRecaudada={setNoRecaudada}
            />
          ))}
        </ul>
        <div className="hidden @4xl:block overflow-x-auto border border-gray-200 rounded-xl bg-white">
          <table className="min-w-full text-xs">
            <thead className="bg-gray-50 text-gray-600">
              <tr>
                <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-gray-600">Contrato</th>
                <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-gray-600">Mes</th>
                <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-gray-600">Modalidad</th>
                <th className="px-3 py-2 text-right text-xs font-semibold uppercase tracking-wide text-gray-600">Canon sin IVA</th>
                <th className="px-3 py-2 text-right text-xs font-semibold uppercase tracking-wide text-gray-600">Tarifa</th>
                <th className="px-3 py-2 text-right text-xs font-semibold uppercase tracking-wide text-gray-600">Días</th>
                <th className="px-3 py-2 text-right text-xs font-semibold uppercase tracking-wide text-gray-600">Base</th>
                <th className="px-3 py-2 text-right text-xs font-semibold uppercase tracking-wide text-gray-600">IVA</th>
                <th className="px-3 py-2 text-right text-xs font-semibold uppercase tracking-wide text-gray-600">Total</th>
                <th className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-gray-600">Estado</th>
                <th className="px-3 py-2 text-xs font-semibold uppercase tracking-wide text-gray-600" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {cuenta.lineas.map((l) => (
                <FilaLinea
                  key={l.id}
                  linea={l}
                  cuenta={cuenta}
                  rol={rol}
                  onPagar={setPagando}
                  onAnular={setAnulando}
                  onNoRecaudada={setNoRecaudada}
                />
              ))}
            </tbody>
          </table>
        </div>
      </div>
      {cuenta.lineas.some((l) => accionesDeLinea(l, cuenta.estado, rol).noRecaudada) && (
        <p className="text-xs text-gray-600">
          <span className="font-medium text-gray-800">Contratos Trasladada:</span> si el arrendatario no le pagó la
          tarifa del mes, márquela como «No recaudada». No se le cobra mientras tanto; recuerde reportar la mora. Cuando el
          arrendatario le pague, remita ese valor a Cofianza.
        </p>
      )}
    </div>
  )
}

type PropsLinea = {
  linea: ILineaCobro
  cuenta: ICuentaCobroDetalle
  rol: string | undefined
  onPagar: (p: Pagando) => void
  onAnular: (l: ILineaCobro) => void
  onNoRecaudada: (l: ILineaCobro) => void
}

/** Los botones de una línea (tabla y tarjeta). */
function AccionesLinea({
  linea: l,
  cuenta,
  rol,
  onPagar,
  onAnular,
  onNoRecaudada,
  tarjeta = false,
}: PropsLinea & { tarjeta?: boolean }) {
  // «Anular» es solo de la Gerencia General (la API responde 403 al resto de administradores).
  const esGerencia = useAuthStore((s) => s.user?.es_gerencia_general === true)
  const acciones = accionesDeLinea(l, cuenta.estado, rol, esGerencia)
  const numero = l.contrato?.numero ?? 'Sin número'
  if (!acciones.pagar && !acciones.anular && !acciones.noRecaudada) return null
  return (
    <span className="inline-flex items-center gap-3">
      {acciones.pagar && (
        <button
          type="button"
          onClick={() => onPagar({ tipo: 'linea', id: l.id, total: Number(l.total_cop), contrato: numero })}
          className={`inline-flex ${tarjeta ? 'min-h-10' : 'min-h-8'} items-center font-medium text-primary-700 hover:text-primary-800`}
        >
          Marcar pagada
        </button>
      )}
      {acciones.anular && (
        <button
          type="button"
          onClick={() => onAnular(l)}
          className={`inline-flex ${tarjeta ? 'min-h-10' : 'min-h-8'} items-center font-medium text-red-700 hover:text-red-800`}
        >
          Anular
        </button>
      )}
      {acciones.noRecaudada && (
        <button
          type="button"
          onClick={() => onNoRecaudada(l)}
          className={`inline-flex ${tarjeta ? 'min-h-10' : 'min-h-8'} items-center font-medium text-amber-800 hover:text-amber-900`}
        >
          No recaudada
        </button>
      )}
    </span>
  )
}

/** Estado de la línea con su fecha y referencia de pago, motivo de anulación o nota crédito. */
function EstadoLinea({ linea: l }: { linea: ILineaCobro }) {
  return (
    <>
      {LINEA_LABELS[l.estado]}
      {l.pagada_en && (
        <span className="block text-gray-500">
          el {formatDate(l.pagada_en)}
          {l.referencia_pago ? ` · ${l.referencia_pago}` : ''}
        </span>
      )}
      {l.anulada_motivo && <span className="block text-gray-500">{l.anulada_motivo}</span>}
      {l.requiere_nota_credito && <span className="block text-red-700">Nota crédito pendiente</span>}
    </>
  )
}

/** Sin espacio para la tabla de once columnas (celular, tableta): una tarjeta por línea. */
function LineaMovil(props: PropsLinea) {
  const l = props.linea
  const anulada = l.estado === 'anulada'
  return (
    <li
      className={`rounded-lg border border-gray-200 bg-white p-3 text-xs ${anulada ? 'text-gray-600' : 'text-gray-700'}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className={`tabular-nums ${anulada ? 'text-gray-500' : 'text-gray-900'}`}>
            {l.contrato?.numero ?? 'Sin número'}
          </p>
          <p className="text-gray-500">
            {mesMayus(l.periodo)} · <span className="capitalize">{l.modalidad}</span>
            {!l.facturable && ' sin factura'}
          </p>
        </div>
        <p
          className={`shrink-0 text-sm tabular-nums ${anulada ? 'text-gray-500 line-through' : 'font-semibold text-gray-900'}`}
        >
          {pesos(l.total_cop)}
        </p>
      </div>
      <p className="mt-1.5 text-gray-500 tabular-nums">
        {Number(l.pct).toLocaleString('es-CO')} % de {pesos(l.canon_base)} × {l.dias}/{l.dias_mes} días = {pesos(l.base_cop)} + IVA{' '}
        {pesos(l.iva_cop)}
      </p>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-gray-100 pt-2">
        <span>
          <EstadoLinea linea={l} />
        </span>
        <AccionesLinea {...props} tarjeta />
      </div>
    </li>
  )
}

function FilaLinea({ linea: l, cuenta, rol, onPagar, onAnular, onNoRecaudada }: PropsLinea) {
  const numero = l.contrato?.numero ?? 'Sin número'
  return (
    <tr className={l.estado === 'anulada' ? 'text-gray-400' : 'text-gray-700'}>
      <td className="px-3 py-2 tabular-nums">{numero}</td>
      <td className="px-3 py-2 first-letter:uppercase">{mesTexto(l.periodo)}</td>
      <td className="px-3 py-2 capitalize">
        {l.modalidad}
        {!l.facturable && <span className="block normal-case text-gray-500">sin factura</span>}
      </td>
      <td className="px-3 py-2 text-right">{pesos(l.canon_base)}</td>
      <td className="px-3 py-2 text-right">{Number(l.pct)} %</td>
      <td className="px-3 py-2 text-right">
        {l.dias}/{l.dias_mes}
      </td>
      <td className="px-3 py-2 text-right">{pesos(l.base_cop)}</td>
      <td className="px-3 py-2 text-right">{pesos(l.iva_cop)}</td>
      <td className="px-3 py-2 text-right font-medium">{pesos(l.total_cop)}</td>
      <td className="px-3 py-2">
        <EstadoLinea linea={l} />
      </td>
      <td className="px-3 py-2 text-right whitespace-nowrap">
        <AccionesLinea
          linea={l}
          cuenta={cuenta}
          rol={rol}
          onPagar={onPagar}
          onAnular={onAnular}
          onNoRecaudada={onNoRecaudada}
        />
      </td>
    </tr>
  )
}

/** Basado en PagoManualModal: la referencia de la transferencia y el día en que la inmobiliaria pagó. */
function PagoTarifaModal({
  pagando,
  onClose,
  onConfirm,
}: {
  pagando: Pagando | null
  onClose: () => void
  onConfirm: (datos: { referencia: string; fecha: string }) => Promise<boolean>
}) {
  const [referencia, setReferencia] = useState('')
  const [fecha, setFecha] = useState(hoyBogota)
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const cerrar = () => {
    if (enviando) return
    setReferencia('')
    setFecha(hoyBogota())
    setError(null)
    onClose()
  }

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!referencia.trim()) return setError('Indique la referencia del pago')
    if (!fechaCompleta(fecha)) return setError('Seleccione una fecha de pago válida')
    if (fecha > hoyBogota()) return setError('La fecha de pago no puede ser futura')
    setError(null)
    setEnviando(true)
    const ok = await onConfirm({ referencia: referencia.trim(), fecha })
    setEnviando(false)
    if (ok) {
      setReferencia('')
      onClose()
    }
  }

  return (
    <Modal isOpen={pagando !== null} onClose={cerrar} title="Registrar pago de la tarifa" size="md">
      <form onSubmit={enviar} className="space-y-4">
        {pagando && (
          <p className="text-sm text-gray-600">
            {pagando.tipo === 'cuenta'
              ? `Se marcan como pagadas todas las líneas pendientes de la cuenta (${pesos(pagando.total)}). Las no recaudadas quedan como están.`
              : `Se marca como pagada la línea del contrato ${pagando.contrato} (${pesos(pagando.total)}).`}
          </p>
        )}
        {error && <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">{error}</div>}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="pago-tarifa-referencia" className="block text-sm font-medium text-gray-700 mb-1">
              Referencia de la transferencia <span className="text-red-500">*</span>
            </label>
            <input
              id="pago-tarifa-referencia"
              type="text"
              value={referencia}
              onChange={(e) => setReferencia(e.target.value)}
              maxLength={120}
              placeholder="Número de referencia o transacción"
              disabled={enviando}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-primary-500 focus:ring-1 focus:ring-primary-500"
            />
          </div>
          <div>
            <label htmlFor="pago-tarifa-fecha" className="block text-sm font-medium text-gray-700 mb-1">
              Fecha de pago <span className="text-red-500">*</span>
            </label>
            <input
              id="pago-tarifa-fecha"
              type="date"
              value={fecha}
              max={hoyBogota()}
              onChange={(e) => setFecha(e.target.value)}
              disabled={enviando}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-primary-500 focus:ring-1 focus:ring-primary-500"
            />
          </div>
        </div>
        <div className="flex justify-end gap-3 pt-2 border-t border-gray-200">
          <button
            type="button"
            onClick={cerrar}
            disabled={enviando}
            className="px-4 py-2 text-sm font-semibold text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 min-h-10"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={enviando}
            className="px-4 py-2 text-sm font-semibold text-white bg-primary-700 rounded-lg hover:bg-primary-800 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 min-h-10"
          >
            {enviando && <IconLoader size={16} className="animate-spin" />}
            {enviando ? 'Registrando…' : 'Registrar pago'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

/**
 * Para Cofianza: qué cuenta se cobra ahora, cuál sigue y cuándo se arma, se
 * emite, vence y se recuerda. Fechas calculadas como la API (calendarioCobro).
 */
function CalendarioCobro() {
  const hoy = hoyBogota()
  const { actual, siguiente } = calendarioCobro(hoy)
  return (
    <div className="rounded-lg border border-gray-200 bg-gray-50 px-3 sm:px-4 py-3 text-sm text-gray-700 space-y-3">
      <p className="flex items-center gap-1.5 font-semibold text-gray-900">
        <IconCalendar size={16} className="text-primary-700 shrink-0" />
        Calendario del cobro
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="rounded-lg bg-white border border-gray-200 px-3 py-2">
          <p className="text-xs font-medium text-gray-500">Cuenta del mes</p>
          <p className="font-semibold text-gray-900 first-letter:uppercase">{mesTexto(actual.periodo)}</p>
          <p className="text-xs text-gray-600 mt-0.5">
            {hoy > actual.vence
              ? `Se emitió el ${formatDate(actual.corte)} y venció el ${formatDate(actual.vence)}.`
              : `Se emitió el ${formatDate(actual.corte)} y vence el ${formatDate(actual.vence)}.`}
          </p>
        </div>
        <div className="rounded-lg bg-white border border-gray-200 px-3 py-2">
          <p className="text-xs font-medium text-gray-500">Próxima cuenta</p>
          <p className="font-semibold text-gray-900 first-letter:uppercase">{mesTexto(siguiente.periodo)}</p>
          <p className="text-xs text-gray-600 mt-0.5">
            {hoy === siguiente.corte ? 'Se arma y se emite hoy' : `Se arma y se emite el ${formatDate(siguiente.corte)}`}
            {`; vence el ${formatDate(siguiente.vence)}.`}
          </p>
        </div>
      </div>
      <ul className="list-disc pl-5 space-y-1 text-xs text-gray-600">
        <li>
          Cada cuenta cobra por adelantado la tarifa de su mes. Se arma el último día del mes anterior (el corte) y se
          emite ese mismo día; mientras no se emita, se recalcula. Si un contrato se activa cuando la cuenta del mes
          ya salió, su primera tarifa va en la del mes siguiente.
        </li>
        <li>
          Vence el día 10. Si se emite después (por ejemplo, por datos fiscales pendientes), vence 10 días después de
          emitida.
        </li>
        <li>
          Con saldo pendiente, se recuerda a los titulares 1, 7 y 15 días después del vencimiento (no a las cuentas en
          sombra); a los 15 días se avisa también a los administradores. No se bloquea nada ni se cobran intereses.
        </li>
        <li>
          Tarifa = porcentaje del contrato sobre el canon vigente el día 1, más IVA. El primer mes se cobra por los días
          desde la activación; el mes en que termina, completo.
        </li>
        <li>Los contratos de propietario directo no pagan tarifa mensual. Las líneas Trasladada se cobran sin factura.</li>
      </ul>
    </div>
  )
}

/**
 * Para el titular de la inmobiliaria: cuándo sale y vence su próxima cuenta
 * (solo si ya tiene cuentas, es decir, contratos que causan tarifa).
 */
function ProximaCuenta() {
  const hoy = hoyBogota()
  const { siguiente } = calendarioCobro(hoy)
  return (
    <p className="flex items-start gap-1.5 text-sm text-gray-700 bg-gray-50 border border-gray-200 rounded-lg px-3 py-2">
      <IconCalendar size={16} className="text-primary-700 shrink-0 mt-0.5" />
      <span>
        Su próxima cuenta de cobro es la de <span className="font-medium">{mesTexto(siguiente.periodo)}</span>:{' '}
        {hoy === siguiente.corte ? 'se emite hoy' : `se emite el ${formatDate(siguiente.corte)}`} y vence el{' '}
        {formatDate(siguiente.vence)}. Cada cuenta cobra por adelantado la tarifa de su mes.
      </span>
    </p>
  )
}

/**
 * Para el titular: cuánto debe hoy y cómo pagarlo, en tres pasos (transferir,
 * enviar el comprobante con la referencia, Cofianza lo registra). Sin datos de
 * pago configurados solo muestra el valor.
 */
function PorPagar({
  pendiente,
  datos,
}: {
  pendiente: NonNullable<ReturnType<typeof porPagar<ICuentaCobro>>>
  datos: IDatosTransferencia | null
}) {
  const { cuentas, total, vence, vencidas, referencias } = pendiente
  const varias = cuentas.length > 1
  const inmobiliaria = cuentas[0]?.inmobiliarias?.nombre
  const paso = (n: number) => (
    <span
      aria-hidden="true"
      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary-700 text-xs font-semibold text-white"
    >
      {n}
    </span>
  )
  return (
    <section aria-labelledby="por-pagar-titulo" className="rounded-xl border border-gray-200 bg-white">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 px-3 sm:px-4 py-3 border-b border-gray-100">
        <div>
          <h4 id="por-pagar-titulo" className="text-sm font-semibold text-gray-900">
            Por pagar a Cofianza
          </h4>
          <p className={`text-xs ${vencidas ? 'font-medium text-red-700' : 'text-gray-600'}`}>
            {varias ? `${cuentas.length} cuentas · la primera ` : `${mesMayus(cuentas[0].periodo)} · `}
            {vencidas ? 'venció' : 'vence'} el {formatDate(vence)}
          </p>
        </div>
        <p className="text-lg font-semibold tabular-nums text-gray-900">{pesos(total)}</p>
      </div>

      {datos && (
        <ol className="divide-y divide-gray-100 text-sm text-gray-700">
          <li className="flex gap-3 px-3 sm:px-4 py-3">
            {paso(1)}
            <div className="min-w-0 flex-1">
              <p className="font-medium text-gray-900">Transfiera {pesos(total)}</p>
              <p className="mt-0.5">
                {datos.banco} · {datos.tipo_cuenta === 'ahorros' ? 'cuenta de ahorros' : 'cuenta corriente'}{' '}
                <span className="whitespace-nowrap">
                  N.º <span className="font-medium tabular-nums text-gray-900">{datos.numero_cuenta}</span>
                </span>
              </p>
              <p className="text-gray-600">
                A nombre de {datos.titular} · NIT {datos.nit}
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => copiar(datos.numero_cuenta.replace(/\D/g, ''), 'Número de cuenta copiado')}
                  className={BTN_SECUNDARIO}
                >
                  <IconCopy size={14} />
                  Copiar número de cuenta
                </button>
                <button type="button" onClick={() => copiar(String(total), 'Valor copiado')} className={BTN_SECUNDARIO}>
                  <IconCopy size={14} />
                  Copiar valor
                </button>
              </div>
              {/* Sin correo para el comprobante, la referencia va en la transferencia. */}
              {!datos.correo && (
                <p className="mt-2">
                  En la descripción de la transferencia indique{' '}
                  {referencias.length ? (
                    <>
                      {varias ? 'las referencias' : 'la referencia'}{' '}
                      {referencias.map((r, i) => (
                        <span key={r}>
                          {i > 0 && ', '}
                          <span className="whitespace-nowrap font-medium tabular-nums text-gray-900">{r}</span>
                        </span>
                      ))}
                      .
                    </>
                  ) : (
                    'la referencia de la cuenta (aparece al abrirla y en «Descargar cuenta de cobro»).'
                  )}
                </p>
              )}
            </div>
          </li>

          {datos.correo && (
            <li className="flex gap-3 px-3 sm:px-4 py-3">
              {paso(2)}
              <div className="min-w-0 flex-1">
                <p className="font-medium text-gray-900">
                  Envíe el comprobante a <span className="break-words">{datos.correo}</span>
                </p>
                {referencias.length ? (
                  <>
                    <p className="mt-0.5">
                      {varias
                        ? 'Indique las referencias de las cuentas que paga:'
                        : 'Indique la referencia de la cuenta:'}
                    </p>
                    <ul className="mt-1 space-y-1">
                      {cuentas
                        .filter((c) => c.referencia)
                        .map((c) => (
                          <li key={c.id} className="flex flex-wrap items-center gap-x-2">
                            <span className="inline-flex items-center gap-1 whitespace-nowrap">
                              <span className="font-medium tabular-nums text-gray-900">{c.referencia}</span>
                              <button
                                type="button"
                                onClick={() => copiar(c.referencia!, 'Referencia copiada')}
                                aria-label={`Copiar la referencia ${c.referencia}`}
                                title="Copiar referencia"
                                className="-my-1 inline-flex h-10 w-10 items-center justify-center rounded-md text-primary-700 hover:bg-primary-50"
                              >
                                <IconCopy size={14} />
                              </button>
                            </span>
                            {varias && (
                              <span className="text-xs text-gray-500">
                                {mesMayus(c.periodo)} · {pesos(c.saldo_cop)}
                              </span>
                            )}
                          </li>
                        ))}
                    </ul>
                  </>
                ) : (
                  <p className="mt-0.5">
                    Indique la referencia de la cuenta que paga (aparece al abrir la cuenta y en «Descargar cuenta de
                    cobro»).
                  </p>
                )}
                <div className="mt-2 flex flex-wrap gap-2">
                  <a
                    href={correoComprobante(datos.correo, referencias, pesos(total), inmobiliaria)}
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-primary-700 px-3 text-xs font-semibold text-white hover:bg-primary-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40"
                  >
                    <IconMail size={14} />
                    Escribir el correo
                  </a>
                  <button type="button" onClick={() => copiar(datos.correo!, 'Correo copiado')} className={BTN_SECUNDARIO}>
                    <IconCopy size={14} />
                    Copiar correo
                  </button>
                </div>
                <p className="mt-1 text-xs text-gray-500">
                  «Escribir el correo» abre su programa de correo con el asunto listo; adjunte el comprobante.
                </p>
              </div>
            </li>
          )}

          <li className="flex gap-3 px-3 sm:px-4 py-3">
            {paso(datos.correo ? 3 : 2)}
            <div className="min-w-0 flex-1">
              <p className="font-medium text-gray-900">Cofianza registra el pago</p>
              <p className="mt-0.5 text-gray-600">
                Cuando confirme su transferencia, {varias ? 'las cuentas salen' : 'la cuenta sale'} de «Por pagar» y el
                pago queda registrado aquí.
              </p>
            </div>
          </li>
        </ol>
      )}
      {!datos && (
        <p className="px-3 sm:px-4 py-3 text-sm text-gray-600">
          Se paga por transferencia. Pida a Cofianza los datos de la cuenta e indique la referencia de cada cuenta de
          cobro (aparece al abrirla y en «Descargar cuenta de cobro»).
        </p>
      )}
    </section>
  )
}

/** D14: sin NIT ni datos fiscales completos, la cuenta no se puede emitir; los completa el titular. */
function AvisoDatosFiscales() {
  return (
    <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
      <IconAlertTriangle size={12} className="inline mr-1 -mt-0.5" />
      Faltan datos fiscales de su inmobiliaria (persona jurídica con NIT) para emitir la cuenta de cobro. Complételos en{' '}
      <Link href={RUTA_DATOS_INMOBILIARIA} className="font-medium underline hover:text-amber-900">
        Datos de mi inmobiliaria
      </Link>
      ; la cuenta se libera sola cuando estén completos.
    </p>
  )
}
