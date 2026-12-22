/**
 * Creditos de estudios — pantalla de la inmobiliaria (y del administrador).
 * El propietario individual paga cada evaluación con Mercado Pago (decisión
 * H2, 2026-09-28): no usa créditos y el API le responde 403.
 *
 * Muestra saldo, paquetes disponibles para comprar (checkout de la pasarela de
 * pagos: Mercado Pago en producción) y el historial de movimientos. Con el
 * saldo a favor activo (Adenda 6.1 §6), el de la inmobiliaria se descuenta solo
 * de la compra: si cubre el paquete completo se paga sin Mercado Pago.
 */

'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { toast } from 'sonner'
import { apiClient } from '@/lib/api'
import { sinReferenciasInternas } from '@/lib/utils'
import { PageHeader } from '@/components/ui/PageHeader'
import { Modal } from '@/components/ui/Modal'
import { Button } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { useAuth } from '@/hooks/useAuth'
import { usePuedeEditar } from '@/hooks/usePuedeEditar'
import { useSaldoAFavorPropio } from '@/hooks/useSaldoAFavor'
import { perfilArrendadorService } from '@/services/perfilArrendadorService'
import { MunicipioCombobox } from '@/components/registro/MunicipioCombobox'
import { problemaNit } from '@/lib/nit'
import {
  creditosEstudiosService,
  type IDatosFacturacion,
  type IPaqueteCreditos,
  type ISaldoCreditos,
  type IMovimientoCredito,
  type IDatosFiscalesFactura,
  type ICompraCredito,
  type IDetallePaquete,
} from '@/services/creditosEstudiosService'
import {
  IconLoader,
  IconCheckCircle,
  IconAlertTriangle,
  IconReceipt,
  IconRefresh,
  IconClock,
  IconDollarSign,
  IconFileText,
  IconWallet,
} from '@/components/icons'
import { SkeletonPage } from '@/components/ui/Skeleton'
import { RUTA_DATOS_INMOBILIARIA } from '@/lib/datosArrendador'
import { ahorroPaquete, condicionesCompraPaquete, textoAhorro } from '@/lib/ahorroPaquete'
import { saldoEnPaquete } from '@/lib/saldoPaquete'
import { useEnVerPanel } from '@/lib/verPanel'
import { avisoVueltaCompra, compraEnProceso } from '@/lib/compraCupos'

const TIPO_LABELS: Record<string, string> = {
  compra: 'Compra',
  reserva: 'Reserva',
  consumo: 'Consumo',
  liberacion: 'Liberación',
  expiracion: 'Vencimiento',
  ajuste: 'Ajuste',
}

const formatCOP = (n: number) => `$${n.toLocaleString('es-CO')}`

const ESTADO_PAQUETE: Record<IDetallePaquete['estado'], { label: string; clase: string }> = {
  vigente: { label: 'Vigente', clase: 'bg-green-100 text-green-800' },
  agotado: { label: 'Agotado', clase: 'bg-gray-100 text-gray-700' },
  vencido: { label: 'Vencido', clase: 'bg-red-100 text-red-700' },
}

export default function CreditosEstudiosPage() {
  const { user } = useAuth()
  // «Ver el panel» (lib/verPanel.ts): solo lectura, sin enlaces que lleven a pagar.
  const enPanel = useEnVerPanel()
  // El miembro «Sólo lectura» ve su saldo, pero no compra ni factura (el API le
  // niega esas acciones y el botón terminaba en error).
  const puedeEditar = usePuedeEditar()
  const searchParams = useSearchParams()
  const compraStatus = searchParams?.get('status')
  const compraVuelta = searchParams?.get('compra')
  // MP agrega el id del pago a la URL de retorno — lo usamos para confirmar la
  // compra directo con la pasarela (el webhook puede no llegar, p. ej. sandbox).
  const paymentId = searchParams?.get('payment_id') || searchParams?.get('collection_id')

  const [saldo, setSaldo] = useState<ISaldoCreditos | null>(null)
  const [paquetes, setPaquetes] = useState<IPaqueteCreditos[]>([])
  const [movimientos, setMovimientos] = useState<IMovimientoCredito[]>([])
  const [comprasPendientes, setComprasPendientes] = useState<ICompraCredito[]>([])
  const [detallePaquetes, setDetallePaquetes] = useState<IDetallePaquete[]>([])
  const [loading, setLoading] = useState(true)
  // La lectura falló sin nada cargado: no es un saldo de 0 ni «no hay paquetes».
  const [errorCarga, setErrorCarga] = useState(false)
  const [comprando, setComprando] = useState<string | null>(null)
  // Adenda 6.1 §6: el saldo a favor de la inmobiliaria se descuenta solo de la compra (la API decide la cifra; aquí
  // solo se anticipa). Sin el interruptor de la API llega `habilitado: false` y no se muestra nada.
  const {
    saldo: saldoAFavor,
    isLoading: cargandoSaldoAFavor,
    recargar: recargarSaldoAFavor,
  } = useSaldoAFavorPropio(user?.rol === 'inmobiliaria')
  const saldoDisponible = saldoAFavor?.habilitado && saldoAFavor.tipo_dueno === 'inmobiliaria' ? saldoAFavor.saldo_cop : 0
  const [pagarConSaldo, setPagarConSaldo] = useState<IPaqueteCreditos | null>(null)
  // Se esperaba pagar todo con el saldo, pero ya no alcanzaba (lo usó otro pago entre tanto): se avisa antes de ir a
  // Mercado Pago por lo que falta.
  const [faltaPorPagar, setFaltaPorPagar] = useState<{ url: string; aplicado: number; porPagar: number } | null>(null)

  // Facturación de compras. Reunión con Gerencia 23-oct: la factura DIAN del
  // paquete sale sola tras el pago; los datos que falten se piden antes de
  // comprar. `compraId` null = completar datos (titular) antes de comprar.
  const [datosFact, setDatosFact] = useState<IDatosFacturacion | null>(null)
  const esTitular = user?.rol === 'inmobiliaria' && user?.rol_miembro === 'owner'
  const [facturaModal, setFacturaModal] = useState<{
    compraId: string | null
    faltantes: string[]
    datos: IDatosFiscalesFactura
    /** Paquete que se compra al guardar (completar antes de comprar). */
    paqueteId?: string
  } | null>(null)
  const [facturando, setFacturando] = useState<string | null>(null)

  const saldoLeido = useRef(false)
  const fetchAll = async (): Promise<ICompraCredito[] | null> => {
    try {
      creditosEstudiosService.getDatosFacturacion().then(setDatosFact).catch(() => setDatosFact(null))
      const [s, p, m, c, d] = await Promise.all([
        creditosEstudiosService.getMiSaldo(),
        creditosEstudiosService.listPaquetes(),
        creditosEstudiosService.getMisMovimientos({ limit: 20 }),
        // El endpoint ya existia y esta pantalla nunca lo llamaba: una compra
        // pagada cuyo webhook aun no habia llegado quedaba invisible, y el
        // riesgo real es que el usuario vuelva a comprar en esa ventana.
        // Si estas dos fallan, el resto de la pantalla sigue con lo último que se leyó de ellas.
        creditosEstudiosService.getMisCompras().catch(() => null),
        // Adenda de precios §3.8.
        creditosEstudiosService.getMisPaquetes().catch(() => null),
      ])
      setSaldo(s)
      saldoLeido.current = true
      setPaquetes(p)
      setMovimientos(m.movimientos)
      if (c) setComprasPendientes(c.filter(compraEnProceso))
      if (d) setDetallePaquetes(d)
      setErrorCarga(false)
      return c
    } catch (err) {
      setErrorCarga(true)
      // Sin nada en pantalla lo dice la tarjeta con «Reintentar».
      if (saldoLeido.current) toast.error(err instanceof Error ? err.message : 'No pudimos actualizar sus cupos')
      return null
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchAll()
  }, [])

  useEffect(() => {
    if (!compraStatus) return
    void (async () => {
      let estadoCompra: string | undefined
      if (compraStatus === 'success') {
        // Reconciliación: confirma la compra consultando la pasarela con el
        // payment_id (red de seguridad si el webhook no llega) y refresca el saldo.
        if (paymentId) {
          await apiClient
            .post('/publico/pago-resultado/reconciliar', { payment_id: paymentId })
            .catch(() => { /* el webhook es el camino primario */ })
        }
        // «Pago confirmado» solo si la compra ya quedó acreditada.
        estadoCompra = (await fetchAll())?.find((x) => x.id === compraVuelta)?.estado
      }
      const aviso = avisoVueltaCompra(compraStatus, estadoCompra)
      if (aviso) toast[aviso.tono](aviso.texto, { duration: 12000 })
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [compraStatus, compraVuelta, paymentId])

  const tryFacturarCompra = async (compraId: string, datos?: IDatosFiscalesFactura) => {
    try {
      const res = await creditosEstudiosService.facturarCompra(compraId, datos)
      toast.success(`Factura emitida: ${res.factus_number || res.id}`)
      setFacturaModal(null)
      await fetchAll()
      return true
    } catch (err: unknown) {
      const e = err as { code?: string; details?: { faltantes?: string[] }; message?: string }
      if (e.code === 'CLIENTE_DATOS_INCOMPLETOS' && Array.isArray(e.details?.faltantes)) {
        // Abrir modal con los campos faltantes para que el usuario los complete.
        setFacturaModal({
          compraId,
          faltantes: e.details!.faltantes!,
          datos: datos || {},
        })
        return false
      }
      toast.error(e.message || 'Error al emitir la factura')
      return false
    }
  }

  const handleFacturarClick = async (compraId: string) => {
    setFacturando(compraId)
    try {
      await tryFacturarCompra(compraId)
    } finally {
      setFacturando(null)
    }
  }

  // Antes de comprar (titular): se guardan en «Datos de mi inmobiliaria» (los mismos datos: solo se piden los que
  // falten) y la factura de la compra sale sola.
  const guardarDatosFacturacion = async (d: IDatosFiscalesFactura) => {
    const v = (x?: string) => x?.trim() || undefined
    await perfilArrendadorService.updateMe({
      ...(v(d.razon_social) ? { razon_social: v(d.razon_social) } : {}),
      ...(v(d.nit) ? { nit: v(d.nit) } : {}),
      ...(v(d.direccion) ? { domicilio_direccion: v(d.direccion) } : {}),
      ...(v(d.email) ? { email_recaudo: v(d.email) } : {}),
      ...(v(d.telefono) ? { telefono: v(d.telefono) } : {}),
      ...(v(d.municipio_codigo) ? { municipio_codigo: v(d.municipio_codigo), municipio_nombre: v(d.municipio_nombre) } : {}),
    })
  }

  const handleSubmitFacturaModal = async () => {
    if (!facturaModal) return
    if (facturaModal.compraId === null) {
      setFacturando('datos')
      try {
        await guardarDatosFacturacion(facturaModal.datos)
        const nuevos = await creditosEstudiosService.getDatosFacturacion()
        setDatosFact(nuevos)
        if (nuevos.faltantes.length > 0) {
          setFacturaModal({ ...facturaModal, faltantes: nuevos.faltantes })
          toast.error('Todavía faltan datos para la factura.')
          return
        }
        const paqueteId = facturaModal.paqueteId
        setFacturaModal(null)
        toast.success('Datos de facturación guardados.')
        if (paqueteId) await iniciarCompra(paqueteId)
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'No se pudieron guardar los datos')
      } finally {
        setFacturando(null)
      }
      return
    }
    setFacturando(facturaModal.compraId)
    try {
      await tryFacturarCompra(facturaModal.compraId, facturaModal.datos)
    } finally {
      setFacturando(null)
    }
  }

  const handleComprar = async (paqueteId: string) => {
    // El saldo a favor cubre el paquete completo: se confirma y se paga sin Mercado Pago (y sin factura nueva, así que
    // no hacen falta los datos de facturación).
    const paquete = paquetes.find((x) => x.id === paqueteId)
    if (paquete && saldoEnPaquete(paquete.total_cop, saldoDisponible)?.cubre) {
      setPagarConSaldo(paquete)
      return
    }
    if (datosFact && datosFact.faltantes.length > 0) {
      if (esTitular) {
        setFacturaModal({ compraId: null, faltantes: datosFact.faltantes, datos: {}, paqueteId })
        return
      }
      toast.info('La factura de esta compra quedará pendiente hasta que el titular complete los datos de facturación.')
    }
    await iniciarCompra(paqueteId)
  }

  const iniciarCompra = async (paqueteId: string, esperabaCubrirConSaldo = false) => {
    setComprando(paqueteId)
    try {
      const r = await creditosEstudiosService.comprarPaquete(paqueteId)
      if (r.checkout_url) {
        if (esperabaCubrirConSaldo) {
          setFaltaPorPagar({ url: r.checkout_url, aplicado: r.saldo_aplicado_cop ?? 0, porPagar: r.por_pagar_cop ?? 0 })
          setComprando(null)
          void recargarSaldoAFavor()
          await fetchAll()
          return
        }
        window.location.href = r.checkout_url
        return
      }
      // Adenda 6.1 §6: el saldo a favor cubrió el paquete completo (sin Mercado Pago).
      toast.success(
        r.acreditado === false
          ? 'El paquete quedó pagado con su saldo a favor. Los cupos quedan disponibles en menos de media hora.'
          : 'El paquete quedó pagado con su saldo a favor y los cupos ya están disponibles.',
      )
      setComprando(null)
      void recargarSaldoAFavor()
      await fetchAll()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Error iniciando pago')
      setComprando(null)
    }
  }

  const isInmobiliaria = user?.rol === 'inmobiliaria'
  const isAdmin = user?.rol === 'administrador'

  if (!isInmobiliaria && !isAdmin) {
    return (
      <div className="space-y-6">
        <PageHeader title="Cupos de estudios" />
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-6 flex gap-3">
          <IconAlertTriangle className="text-amber-600 flex-shrink-0" size={20} />
          <div className="text-sm text-amber-800">
            Esta sección está disponible únicamente para usuarios con rol Inmobiliaria.
          </div>
        </div>
      </div>
    )
  }

  if (loading) {
    return (
      <SkeletonPage etiqueta="Cargando cupos de estudios…" />
    )
  }

  if (errorCarga && !saldo) {
    return (
      <div className="space-y-6">
        <PageHeader title="Cupos de estudios" />
        <div role="alert" className="flex flex-col items-start gap-3 rounded-lg border border-gray-200 bg-white p-4 sm:p-6">
          <p className="text-sm text-gray-700">No pudimos cargar sus cupos ni los paquetes disponibles.</p>
          <Button
            variante="secondary"
            className="min-h-10"
            onClick={() => {
              setLoading(true)
              void fetchAll()
            }}
          >
            <IconRefresh size={16} /> Reintentar
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Cupos de estudios"
        subtitle={
          puedeEditar
            ? 'Compre paquetes de cupos y úselos para pagar los estudios de sus prospectos'
            : 'Consulte el saldo de cupos de la inmobiliaria. Para comprar cupos, pídaselo al titular.'
        }
      />

      {/* P22: saldo en contra por el contracargo de una compra */}
      {(saldo?.creditos_en_contra ?? 0) > 0 && (
        <div role="alert" className="flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-4">
          <IconAlertTriangle className="text-red-600 flex-shrink-0 mt-0.5" size={20} />
          <div className="text-sm text-red-800">
            <p className="font-semibold">
              Tiene {saldo?.creditos_en_contra} {saldo?.creditos_en_contra === 1 ? 'cupo' : 'cupos'} en contra
            </p>
            <p className="mt-0.5">
              Se usaron cupos de una compra que se reversó con el banco. Se restan de su saldo y se descuentan de su
              próxima compra; si no le queda saldo, pague las evaluaciones de inmediato o con el enlace al prospecto.
            </p>
          </div>
        </div>
      )}

      {/* Saldo */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 sm:p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-500">Saldo total</p>
              <p className="text-3xl font-bold text-gray-900 mt-1">{saldo?.saldo_efectivo ?? saldo?.saldo_total ?? 0}</p>
              <p className="text-xs text-gray-500 mt-1">cupos disponibles</p>
              {!!saldo?.saldo_reservado && (
                <p className="text-xs text-gray-500 mt-1">
                  {saldo.saldo_reservado} {saldo.saldo_reservado === 1 ? 'reservado' : 'reservados'} en estudios sin resultado
                </p>
              )}
            </div>
            <div className="p-3 rounded-full bg-primary-100 text-primary-600">
              <IconCheckCircle size={28} />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 sm:p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-500">Sin vencimiento</p>
              <p className="text-3xl font-bold text-gray-900 mt-1">{saldo?.saldo_perpetuo ?? 0}</p>
              <p className="text-xs text-gray-500 mt-1">no expiran</p>
            </div>
            <div className="p-3 rounded-full bg-green-100 text-green-600">
              <IconReceipt size={28} />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 sm:p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-500">Con vencimiento</p>
              <p className="text-3xl font-bold text-gray-900 mt-1">
                {saldo?.saldo_con_vencimiento ?? 0}
              </p>
              {saldo?.proximo_vencimiento && (
                <p className="text-xs text-amber-600 mt-1">
                  próximo: {new Date(saldo.proximo_vencimiento).toLocaleDateString('es-CO')}
                </p>
              )}
            </div>
            <div className="p-3 rounded-full bg-amber-100 text-amber-600">
              <IconClock size={28} />
            </div>
          </div>
        </div>
      </div>

      {/* Detalle por paquete — Adenda de precios §3.8 */}
      {detallePaquetes.length > 0 && (
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 sm:p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-1">Sus paquetes</h2>
          <p className="text-sm text-gray-500 mb-4">
            Los estudios se descuentan primero del paquete que vence antes. El cupo queda reservado al habilitar el
            estudio y solo se consume cuando la consulta a centrales da resultado; si no lo da, vuelve al paquete. Los
            cupos no usados se extinguen al vencer el paquete.
          </p>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Compra</th>
                  <th className="px-4 py-2 text-right text-xs font-medium text-gray-500 uppercase">Comprados</th>
                  <th className="px-4 py-2 text-right text-xs font-medium text-gray-500 uppercase">Consumidos</th>
                  <th className="px-4 py-2 text-right text-xs font-medium text-gray-500 uppercase">Reservados</th>
                  <th className="px-4 py-2 text-right text-xs font-medium text-gray-500 uppercase">Disponibles</th>
                  <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Vence</th>
                  <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Estado</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {detallePaquetes.map((d) => (
                  <tr key={d.lote_id}>
                    <td className="px-4 py-3 text-sm text-gray-700 whitespace-nowrap">
                      {new Date(d.fecha_compra).toLocaleDateString('es-CO')}
                      {d.origen !== 'compra' && <span className="ml-1 text-xs text-gray-500">(cortesía de Cofianza)</span>}
                    </td>
                    <td className="px-4 py-3 text-sm text-right text-gray-900">{d.comprados}</td>
                    <td className="px-4 py-3 text-sm text-right text-gray-700">{d.consumidos}</td>
                    <td className="px-4 py-3 text-sm text-right text-gray-700">{d.reservados ?? 0}</td>
                    <td className="px-4 py-3 text-sm text-right font-semibold text-gray-900">{d.disponibles}</td>
                    <td className="px-4 py-3 text-sm text-gray-700 whitespace-nowrap">
                      {d.vence_en ? new Date(d.vence_en).toLocaleDateString('es-CO') : 'Sin vencimiento'}
                    </td>
                    <td className="px-4 py-3 text-sm">
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${ESTADO_PAQUETE[d.estado].clase}`}>
                        {ESTADO_PAQUETE[d.estado].label}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Antes de «Comprar paquete»: quien ya pagó no debe comprar otra vez. */}
      {comprasPendientes.length > 0 && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-4">
          <p className="text-sm font-semibold text-amber-900">
            {comprasPendientes.length === 1 ? 'Hay una compra en proceso' : `Hay ${comprasPendientes.length} compras en proceso`}
          </p>
          <p className="mt-1 text-xs text-amber-800">
            {puedeEditar
              ? 'Si ya la pagó, no compre otra vez: los cupos entran a su saldo cuando se confirme el pago. Si no la pagó, retómela o compre otro paquete.'
              : 'Los cupos entran al saldo cuando se confirme el pago.'}
          </p>
          <ul className="mt-3 space-y-2">
            {comprasPendientes.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
                <span>
                  {c.cantidad_estudios} estudios ·{' '}
                  {!!c.saldo_aplicado_cop && Number(c.saldo_aplicado_cop) > 0
                    ? Number(c.total_cop) <= 0
                      ? 'pagada con su saldo a favor: los cupos quedan disponibles en menos de media hora'
                      : `${formatCOP(Number(c.total_cop))} por pagar (se reservaron ${formatCOP(Number(c.saldo_aplicado_cop))} de su saldo a favor; si no la paga, ese saldo vuelve en un día)`
                    : formatCOP(Number(c.total_cop ?? c.precio_cop))}
                </span>
                {c.payment_link_url && puedeEditar && !enPanel && (
                  <a
                    href={c.payment_link_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-10 items-center rounded-md border border-amber-300 bg-white px-3 font-medium hover:bg-amber-100"
                  >
                    Retomar el pago
                  </a>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Paquetes */}
      {isInmobiliaria && puedeEditar && (
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 sm:p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-1">Comprar paquete</h2>
          <p className="text-sm text-gray-500 mb-4">
            Pague con tarjeta o PSE por la pasarela de pago segura. Los cupos se suman a su saldo
            automáticamente al confirmarse el pago.
          </p>
          {saldoDisponible > 0 && (
            <div className="mb-4 flex items-start gap-2 rounded-lg border border-primary-200 bg-primary-50 p-3 text-sm text-primary-900">
              <IconWallet size={18} className="mt-0.5 shrink-0 text-primary-700" aria-hidden="true" />
              <p>
                Su inmobiliaria tiene <span className="font-semibold">{formatCOP(saldoDisponible)}</span> de saldo a favor: se
                descuenta automáticamente de la compra y lo que falte se paga con tarjeta o PSE. Lo pagado con saldo a favor
                no genera una factura nueva.
              </p>
            </div>
          )}

          {paquetes.length === 0 ? (
            <div className="text-center py-8 text-gray-500 text-sm">
              No hay paquetes disponibles. Contacte al administrador.
            </div>
          ) : (() => {
            // Reporte de la Oficina Virtual (25-nov), punto 6: el ahorro se mide contra el estudio individual que manda la
            // API (lib/ahorroPaquete). El «Más popular» sigue eligiéndose como antes (no muestra cifras).
            const precioIndividual = paquetes.find((x) => typeof x.precio_individual_cop === 'number')?.precio_individual_cop
            const [condicionVigencia, condicionReembolso] = condicionesCompraPaquete(paquetes.find((x) => x.vigencia_meses != null)?.vigencia_meses)
            // Calcular el paquete "Más popular": el que ofrece el mejor descuento
            // por estudio respecto al paquete más pequeño (Gerencia 12-may-2026).
            const sortedByQty = [...paquetes].sort((a, b) => a.cantidad_estudios - b.cantidad_estudios)
            const baseUnit = sortedByQty[0].precio_cop / sortedByQty[0].cantidad_estudios
            let popularId: string | null = null
            if (paquetes.length >= 2) {
              let mejorAhorro = 0
              for (const pkg of paquetes.slice(1)) {
                const unitario = pkg.precio_cop / pkg.cantidad_estudios
                const ahorro = (baseUnit - unitario) / baseUnit
                // Preferimos un descuento intermedio (no el más caro), por eso
                // damos un pequeño boost al middle-tier vs el más grande.
                if (ahorro > mejorAhorro && pkg.id !== sortedByQty[sortedByQty.length - 1].id) {
                  mejorAhorro = ahorro
                  popularId = pkg.id
                }
              }
              // Fallback: si no hay un middle-tier claro, marcar el segundo.
              if (!popularId && sortedByQty.length >= 2) {
                popularId = sortedByQty[Math.min(1, sortedByQty.length - 1)].id
              }
            }

            return (
              <>
              {/* Punto 6: antes de pagar, las dos condiciones de la Adenda de precios (§3.1 y §3.2). */}
              <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                <p className="font-semibold">Antes de comprar, tenga en cuenta:</p>
                <ul className="mt-1 list-disc space-y-0.5 pl-5">
                  <li>{condicionVigencia}</li>
                  <li>{condicionReembolso}</li>
                </ul>
                {precioIndividual != null && (
                  <p className="mt-2 text-xs text-amber-800">
                    El ahorro se calcula frente al estudio individual ({formatCOP(precioIndividual)} + IVA).
                  </p>
                )}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {paquetes.map((p) => {
                  const precioPorEstudio = Math.round(p.precio_cop / p.cantidad_estudios)
                  const ahorroPct = ahorroPaquete(p, p.precio_individual_cop ?? precioIndividual)
                  const esPopular = p.id === popularId
                  const conSaldo = saldoEnPaquete(p.total_cop, saldoDisponible)
                  return (
                    <div
                      key={p.id}
                      className={`relative border rounded-lg p-5 transition ${
                        esPopular
                          ? 'border-2 border-coral-500 shadow-md md:scale-[1.02]'
                          : 'border-gray-200 hover:border-primary-400 hover:shadow-md'
                      }`}
                    >
                      {esPopular && (
                        <span className="absolute -top-3 left-1/2 -translate-x-1/2 inline-flex items-center px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wide bg-coral-500 text-ink-900 shadow-sm whitespace-nowrap">
                          Más popular
                        </span>
                      )}
                      <h3 className="text-base font-semibold text-gray-900">{p.nombre}</h3>
                      <p className="text-3xl font-bold text-primary-600 mt-2">
                        {p.cantidad_estudios}
                        <span className="text-sm font-normal text-gray-500"> estudios</span>
                      </p>
                      <p className="text-2xl font-semibold text-gray-900 mt-3">
                        {formatCOP(p.precio_cop)}
                        <span className="text-sm font-normal text-gray-500"> + IVA</span>
                      </p>
                      {/* Adenda de precios §1.1-1.3: base + IVA (TARIFA_IVA del API, no un 19 fijo). */}
                      {p.total_cop != null && (
                        <p className="text-xs text-gray-600 mt-1">
                          {formatCOP(p.precio_cop)} + IVA = <span className="font-semibold text-gray-900">{formatCOP(p.total_cop)}</span>
                        </p>
                      )}
                      <p className="text-xs text-gray-500 mt-1">
                        {formatCOP(precioPorEstudio)} + IVA c/u
                        {ahorroPct !== null && (
                          <span className="ml-1 font-semibold text-primary-700">
                            · {textoAhorro(ahorroPct)}
                          </span>
                        )}
                      </p>
                      {p.vigencia_meses != null && (
                        <p className="text-xs text-amber-600 mt-2 flex items-center gap-1">
                          <IconClock size={14} />
                          Vigencia: {p.vigencia_meses} {p.vigencia_meses === 1 ? 'mes' : 'meses'} desde el pago
                        </p>
                      )}
                      {p.descripcion && (
                        <p className="text-xs text-gray-500 mt-2">{p.descripcion}</p>
                      )}
                      {conSaldo && (
                        <p className="text-xs text-primary-800 mt-2 flex items-start gap-1">
                          <IconWallet size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
                          <span>
                            {conSaldo.cubre
                              ? 'Su saldo a favor cubre el paquete completo.'
                              : `Con su saldo a favor: −${formatCOP(conSaldo.aplicaria)} · Pagaría ${formatCOP(conSaldo.porPagar)} con tarjeta o PSE`}
                          </span>
                        </p>
                      )}
                      <button
                        onClick={() => handleComprar(p.id)}
                        // Mientras se lee el saldo a favor no se sabe si cubre el paquete (y si hay que confirmarlo).
                        disabled={comprando !== null || cargandoSaldoAFavor}
                        className={`w-full min-h-10 mt-4 px-4 py-2 disabled:bg-gray-400 rounded-md text-sm font-medium transition flex items-center justify-center gap-2 ${
                          esPopular
                            ? 'bg-coral-500 text-ink-900 hover:bg-coral-400'
                            : 'bg-primary-700 text-white hover:bg-primary-800'
                        }`}
                      >
                        {comprando === p.id ? (
                          <>
                            <IconLoader className="animate-spin" size={16} />
                            {conSaldo?.cubre ? 'Procesando…' : 'Redirigiendo…'}
                          </>
                        ) : conSaldo?.cubre ? (
                          <>
                            <IconWallet size={16} aria-hidden="true" />
                            Pagar con su saldo a favor
                          </>
                        ) : (
                          <>
                            <IconDollarSign size={16} />
                            Comprar
                          </>
                        )}
                      </button>
                    </div>
                  )
                })}
              </div>
              </>
            )
          })()}
        </div>
      )}

      {/* Facturación electrónica del paquete */}
      {datosFact && (
        datosFact.faltantes.length === 0 ? (
          <div className="flex gap-3 rounded-lg border border-gray-200 bg-white p-4 text-sm text-gray-700">
            <IconReceipt size={18} className="mt-0.5 shrink-0 text-primary-700" />
            <p>
              Cofianza le envía la factura electrónica de cada compra a <strong>{datosFact.email}</strong>, a nombre
              de <strong>{datosFact.razon_social}</strong> ({datosFact.juridica ? 'NIT' : 'documento'} {datosFact.nit}).{' '}
              {esTitular && (
                <Link href={RUTA_DATOS_INMOBILIARIA} className="font-medium text-primary-700 underline">
                  Cambiar datos
                </Link>
              )}
            </p>
          </div>
        ) : (
          <div className="flex flex-wrap items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <IconAlertTriangle size={18} className="mt-0.5 shrink-0 text-amber-600" />
            <div className="min-w-0 flex-1">
              <p className="font-semibold">Faltan datos para su factura electrónica</p>
              <p className="mt-1 text-xs">
                Falta: {datosFact.faltantes.map((f) => CAMPO_LABEL[f] ?? f).join(', ')}.{' '}
                {esTitular
                  ? 'Complételos una vez y la factura de cada compra le llegará sola al correo.'
                  : 'Pídale al titular de la inmobiliaria que los complete en Configuración › Datos de mi inmobiliaria.'}
              </p>
            </div>
            {esTitular && (
              <button
                type="button"
                onClick={() => setFacturaModal({ compraId: null, faltantes: datosFact.faltantes, datos: {} })}
                className="rounded-md border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold hover:bg-amber-100"
              >
                Completar ahora
              </button>
            )}
          </div>
        )
      )}

      {/* Historial */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 sm:p-6">
        <h2 className="text-lg font-semibold text-gray-900 mb-4">Historial de movimientos</h2>

        {movimientos.length === 0 ? (
          <div className="text-center py-8 text-gray-500 text-sm">Aún no hay movimientos</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                    Fecha
                  </th>
                  <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                    Tipo
                  </th>
                  <th className="px-4 py-2 text-right text-xs font-medium text-gray-500 uppercase">
                    Cantidad
                  </th>
                  <th className="px-4 py-2 text-right text-xs font-medium text-gray-500 uppercase">
                    Saldo
                  </th>
                  <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                    Notas
                  </th>
                  <th className="px-4 py-2 text-right text-xs font-medium text-gray-500 uppercase">
                    Factura
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {movimientos.map((m) => (
                  <tr key={m.id}>
                    <td className="px-4 py-3 text-sm text-gray-700 whitespace-nowrap">
                      {new Date(m.created_at).toLocaleString('es-CO')}
                    </td>
                    <td className="px-4 py-3 text-sm">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium ${
                          m.tipo === 'compra'
                            ? 'bg-green-100 text-green-700'
                            : m.tipo === 'consumo' || m.tipo === 'reserva'
                            ? 'bg-blue-100 text-blue-700'
                            : m.tipo === 'expiracion'
                            ? 'bg-red-100 text-red-700'
                            : 'bg-gray-100 text-gray-700'
                        }`}
                      >
                        {TIPO_LABELS[m.tipo] || m.tipo}
                      </span>
                    </td>
                    <td
                      className={`px-4 py-3 text-sm text-right font-medium whitespace-nowrap ${
                        m.cantidad > 0 ? 'text-green-700' : m.cantidad < 0 ? 'text-red-700' : 'text-gray-500'
                      }`}
                      title={m.cantidad === 0 && m.tipo === 'consumo' ? 'El cupo ya se había descontado al reservarlo' : undefined}
                    >
                      {/* Adenda §2: el consumo confirma una reserva (ya descontada) y la liberación de un paquete vencido no devuelve nada. */}
                      {m.cantidad !== 0
                        ? `${m.cantidad > 0 ? '+' : ''}${m.cantidad}`
                        : m.tipo === 'consumo'
                          ? 'Confirmado'
                          : '—'}
                    </td>
                    <td className="px-4 py-3 text-sm text-right text-gray-700 whitespace-nowrap">
                      {m.saldo_resultante}
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-500 max-w-xs truncate">
                      {m.notas ? sinReferenciasInternas(m.notas) : '—'}
                    </td>
                    <td className="px-4 py-3 text-sm text-right whitespace-nowrap">
                      {m.tipo === 'compra' && m.compra_id ? (
                        m.cubierta_con_saldo && !m.factura ? (
                          // Adenda 6.1 §6: pagada entera con saldo a favor: no se factura de nuevo.
                          <span className="text-xs text-gray-600">Pagada con saldo a favor</span>
                        ) : m.factura ? (
                          <Link
                            href={`/facturacion/${m.factura.id}`}
                            className="inline-flex items-center gap-1 text-emerald-700 hover:text-emerald-800 text-xs font-medium"
                          >
                            <IconFileText size={14} />
                            {m.factura.factus_number || 'Ver factura'}
                          </Link>
                        ) : !puedeEditar ? (
                          <span className="text-xs text-amber-700">Pendiente</span>
                        ) : (
                          // La factura sale sola tras el pago; esto queda para cuando
                          // faltaban datos o la emisión falló.
                          <button
                            onClick={() => handleFacturarClick(m.compra_id!)}
                            disabled={facturando === m.compra_id}
                            className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-primary-700 bg-primary-50 border border-primary-200 rounded hover:bg-primary-100 disabled:opacity-50 transition"
                          >
                            {facturando === m.compra_id ? (
                              <IconLoader className="animate-spin" size={12} />
                            ) : (
                              <IconReceipt size={12} />
                            )}
                            Pedir mi factura
                          </button>
                        )
                      ) : (
                        <span className="text-gray-300 text-xs">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Adenda 6.1 §6: el saldo a favor cubre el paquete completo */}
      <ConfirmDialog
        isOpen={!!pagarConSaldo}
        onClose={() => setPagarConSaldo(null)}
        onConfirm={async () => {
          if (pagarConSaldo) await iniciarCompra(pagarConSaldo.id, true)
        }}
        isLoading={!!pagarConSaldo && comprando === pagarConSaldo.id}
        title="Pagar con su saldo a favor"
        message={
          pagarConSaldo
            ? `Se descuentan ${formatCOP(pagarConSaldo.total_cop ?? 0)} del saldo a favor de su inmobiliaria y los ${pagarConSaldo.cantidad_estudios} cupos se suman a su saldo de cupos, sin pasar por Mercado Pago. Lo pagado con saldo a favor no genera una factura nueva.`
            : ''
        }
        confirmLabel="Pagar con su saldo a favor"
      />
      <ConfirmDialog
        isOpen={!!faltaPorPagar}
        onClose={() => setFaltaPorPagar(null)}
        onConfirm={() => {
          if (faltaPorPagar) window.location.href = faltaPorPagar.url
        }}
        title="Falta una parte por pagar"
        message={
          faltaPorPagar
            ? `Su saldo a favor ya no cubría todo el paquete: se aplicaron ${formatCOP(faltaPorPagar.aplicado)}. Falta pagar ${formatCOP(faltaPorPagar.porPagar)} con tarjeta o PSE. La compra queda en proceso hasta que la pague.`
            : ''
        }
        confirmLabel="Ir a pagar"
        cancelLabel="Pagar después"
      />

      {/* Modal datos fiscales para facturar compra */}
      <Modal
        isOpen={!!facturaModal}
        onClose={() => !facturando && setFacturaModal(null)}
        title="Datos para su factura electrónica"
        size="md"
      >
        {facturaModal && (
          <FacturaDatosForm
            faltantes={facturaModal.faltantes}
            datos={facturaModal.datos}
            onChange={(datos) => setFacturaModal({ ...facturaModal, datos })}
            onSubmit={handleSubmitFacturaModal}
            onCancel={() => setFacturaModal(null)}
            loading={facturando === (facturaModal.compraId ?? 'datos')}
            accion={facturaModal.compraId === null ? (facturaModal.paqueteId ? 'Guardar y comprar' : 'Guardar') : 'Pedir mi factura'}
            esTitular={esTitular}
          />
        )}
      </Modal>
    </div>
  )
}

// ===========================================
// Sub-componente: form de datos fiscales
// ===========================================

const CAMPO_LABEL: Record<string, string> = {
  razon_social: 'Razón social',
  nit: 'NIT / Documento',
  direccion: 'Dirección',
  email: 'Email',
  telefono: 'Teléfono',
  municipio_codigo: 'Municipio',
  municipio_nombre: 'Municipio',
}

interface FacturaDatosFormProps {
  faltantes: string[]
  datos: IDatosFiscalesFactura
  onChange: (d: IDatosFiscalesFactura) => void
  onSubmit: () => void
  onCancel: () => void
  loading: boolean
  accion: string
  esTitular: boolean
}

function FacturaDatosForm({ faltantes, datos, onChange, onSubmit, onCancel, loading, accion, esTitular }: FacturaDatosFormProps) {
  const errorNit = faltantes.includes('nit') && datos.nit?.trim() ? problemaNit(datos.nit) : null
  const set = (key: keyof IDatosFiscalesFactura, value: string) => {
    onChange({ ...datos, [key]: value })
  }

  return (
    <div className="space-y-4">
      <div className="bg-amber-50 border border-amber-200 rounded-md p-3 text-xs text-amber-800">
        Cofianza le emite la factura electrónica (DIAN) de sus compras y se la envía por correo. Para eso necesitamos
        estos datos de su inmobiliaria.{' '}
        {esTitular ? (
          <>
            Se guardan en{' '}
            <Link href={RUTA_DATOS_INMOBILIARIA} className="underline font-medium">
              Datos de mi inmobiliaria
            </Link>{' '}
            y no se le vuelven a pedir.
          </>
        ) : (
          'Se usan para esta factura; para que no se le vuelvan a pedir, el titular debe completarlos en Configuración › Datos de mi inmobiliaria.'
        )}
      </div>

      {faltantes.includes('razon_social') && (
        <div>
          <label htmlFor="creditos-estudios-campo" className="block text-sm font-medium text-gray-700 mb-1">
            {CAMPO_LABEL.razon_social} <span className="text-red-500">*</span>
          </label>
          <input id="creditos-estudios-campo"
            type="text"
            value={datos.razon_social || ''}
            onChange={(e) => set('razon_social', e.target.value)}
            className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
            placeholder="Razón social o nombre completo"
          />
        </div>
      )}

      {faltantes.includes('nit') && (
        <div>
          <label htmlFor="creditos-estudios-campo-2" className="block text-sm font-medium text-gray-700 mb-1">
            {CAMPO_LABEL.nit} <span className="text-red-500">*</span>
          </label>
          <input id="creditos-estudios-campo-2"
            type="text"
            value={datos.nit || ''}
            onChange={(e) => set('nit', e.target.value)}
            className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
            placeholder="900123456-7"
            aria-invalid={!!errorNit}
          />
          {errorNit && <p className="mt-1 text-xs text-red-600">{errorNit}</p>}
        </div>
      )}

      {faltantes.includes('direccion') && (
        <div>
          <label htmlFor="creditos-estudios-campo-3" className="block text-sm font-medium text-gray-700 mb-1">
            {CAMPO_LABEL.direccion} <span className="text-red-500">*</span>
          </label>
          <input id="creditos-estudios-campo-3"
            type="text"
            value={datos.direccion || ''}
            onChange={(e) => set('direccion', e.target.value)}
            className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
            placeholder="Calle 100 # 20-30"
          />
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {faltantes.includes('email') && (
          <div>
            <label htmlFor="creditos-estudios-campo-4" className="block text-sm font-medium text-gray-700 mb-1">
              {CAMPO_LABEL.email} <span className="text-red-500">*</span>
            </label>
            <input id="creditos-estudios-campo-4"
              type="email"
              value={datos.email || ''}
              onChange={(e) => set('email', e.target.value)}
              className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
              placeholder="facturacion@empresa.com"
            />
          </div>
        )}

        {faltantes.includes('telefono') && (
          <div>
            <label htmlFor="creditos-estudios-campo-5" className="block text-sm font-medium text-gray-700 mb-1">
              {CAMPO_LABEL.telefono} <span className="text-red-500">*</span>
            </label>
            <input id="creditos-estudios-campo-5"
              type="tel"
              value={datos.telefono || ''}
              onChange={(e) => set('telefono', e.target.value)}
              className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
              placeholder="3001234567"
            />
          </div>
        )}
      </div>

      {faltantes.includes('municipio_codigo') && (
        <div>
          <MunicipioCombobox
            value={datos.municipio_codigo ? { codigo: datos.municipio_codigo, nombre: datos.municipio_nombre ?? '' } : null}
            onChange={(m) => onChange({ ...datos, municipio_codigo: m?.codigo ?? '', municipio_nombre: m?.nombre ?? '' })}
          />
          <p className="text-xs text-gray-500 mt-1">El municipio de la sede de su inmobiliaria (lo exige la DIAN).</p>
        </div>
      )}

      <div className="flex justify-end gap-2 pt-3 border-t border-gray-200">
        <button
          onClick={onCancel}
          disabled={loading}
          className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50"
        >
          Cancelar
        </button>
        <button
          onClick={onSubmit}
          disabled={loading || !!errorNit}
          className="px-4 py-2 text-sm font-medium text-white bg-primary-700 rounded-md hover:bg-primary-800 disabled:opacity-50 flex items-center gap-2"
        >
          {loading && <IconLoader className="animate-spin" size={14} />}
          {accion}
        </button>
      </div>
    </div>
  )
}
