/**
 * PendientesFacturarSection — lista de pagos completados que aun no tienen
 * factura electronica emitida. Cada fila tiene un boton "Facturar" que
 * dispara la emision via Factus.
 *
 * Para el solicitante: solo ve sus propios pagos (filtrado backend).
 * Para inmobiliaria/propietario: pagos de expedientes asociados.
 * Para admin/operador: todo el universo, incluidas las compras de paquetes
 * de créditos (se facturan a la inmobiliaria que compró).
 *
 * Si los datos fiscales de quien pagó estan incompletos, la emision falla con
 * CLIENTE_DATOS_INCOMPLETOS. Al solicitante (son sus datos) se le lleva al tab
 * "Datos Fiscales"; a los demás se les dice junto a la fila qué falta y quién
 * debe completarlo (no son sus datos: su pestaña no sirve para corregirlos).
 */

'use client'
import { usePuedeEditar } from '@/hooks/usePuedeEditar'

import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { facturacionService, type IPagoPendienteFacturar } from '@/services/facturacionService'
import { creditosEstudiosService } from '@/services/creditosEstudiosService'
import { inventariosService } from '@/services/inventariosService'
import { formatCurrency, formatDate } from '@/lib/constants'
import { IconLoader, IconCheck, IconAlertTriangle, IconRefresh } from '@/components/icons'
import { cn, formatNumeroEstudio } from '@/lib/utils'
import { SkeletonTable } from '@/components/ui/Skeleton'

interface PendientesFacturarSectionProps {
  /** Callback cuando una factura se emite — el page la usa para refrescar
   *  el tab de Mis facturas si el usuario cambia de tab despues. */
  onFacturaEmitida?: () => void
  /** Solo para el solicitante: cuando faltan SUS datos fiscales, el page lo
   *  lleva al tab "Datos Fiscales". Sin callback, el aviso va junto a la fila. */
  onDatosFiscalesIncompletos?: () => void
}

export function PendientesFacturarSection({
  onFacturaEmitida,
  onDatosFiscalesIncompletos,
}: PendientesFacturarSectionProps) {
  const puedeEditar = usePuedeEditar()
  const [items, setItems] = useState<IPagoPendienteFacturar[]>([])
  const [loading, setLoading] = useState(true)
  const [emitiendo, setEmitiendo] = useState<string | null>(null)
  // Sin esto un fallo de carga se veía como «no hay pendientes».
  const [errorCarga, setErrorCarga] = useState<string | null>(null)
  // Datos fiscales faltantes por fila (id del pago o de la compra).
  const [faltaDatos, setFaltaDatos] = useState<Record<string, string>>({})

  const fetchPendientes = useCallback(async () => {
    setLoading(true)
    try {
      const data = await facturacionService.listPendientesFacturar()
      setItems(data)
      setErrorCarga(null)
    } catch (err) {
      setErrorCarga(err instanceof Error ? err.message : 'No pudimos cargar los pagos pendientes de facturar')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { fetchPendientes() }, [fetchPendientes])

  const handleFacturar = async (pago: IPagoPendienteFacturar) => {
    const id = itemId(pago)
    setEmitiendo(id)
    try {
      // Las compras de inventarios (módulo de inventario, numeral 11) tienen su propia factura.
      if (pago.compra_id && pago.concepto === 'inventarios') await inventariosService.facturarCompra(pago.compra_id)
      else if (pago.compra_id) await creditosEstudiosService.facturarCompra(pago.compra_id)
      else await facturacionService.facturarPago(id)
      toast.success('Factura emitida correctamente')
      onFacturaEmitida?.()
      // Quitar el pago de la lista; el item ya esta facturado.
      setItems((prev) => prev.filter((p) => itemId(p) !== id))
    } catch (err) {
      // El backend devuelve CLIENTE_DATOS_INCOMPLETOS con details.faltantes
      // cuando faltan campos del solicitante. Detectamos ese caso para
      // ofrecer la accion correcta al usuario.
      const errObj = err as { code?: string; message?: string; details?: { faltantes?: string[] } }
      if (errObj.code === 'CLIENTE_DATOS_INCOMPLETOS') {
        const faltantes = describirFaltantes(errObj.details?.faltantes)
        if (onDatosFiscalesIncompletos) {
          toast.error(`Faltan datos fiscales: ${faltantes}. Complételos en la pestaña Datos Fiscales.`)
          onDatosFiscalesIncompletos()
        } else {
          // Los datos son de quien pagó (o de la inmobiliaria que compró el
          // paquete), no de quien está mirando la lista.
          const aviso = pago.compra_id
            ? `Faltan datos fiscales de ${pago.cliente_nombre || 'la inmobiliaria'}: ${faltantes}. La inmobiliaria debe completarlos en Configuración › Datos de mi inmobiliaria.`
            : `Faltan datos fiscales de quien pagó: ${faltantes}. Si pagó el arrendatario, los completa en Facturación › Datos Fiscales; si pagó la inmobiliaria, en Configuración › Datos de mi inmobiliaria; si pagó el propietario, en Configuración › Mis datos de propietario.`
          setFaltaDatos((prev) => ({ ...prev, [id]: aviso }))
          toast.error('No se emitió la factura: faltan datos fiscales de quien pagó.')
        }
      } else {
        toast.error(errObj.message || 'No pudimos emitir la factura')
      }
    } finally {
      setEmitiendo(null)
    }
  }

  if (loading && items.length === 0) {
    return <SkeletonTable filas={4} columnas={4} etiqueta="Cargando pagos pendientes de facturación…" />
  }

  if (errorCarga) {
    return (
      <div className="bg-white rounded-lg border border-red-200 p-6 text-center">
        <p className="text-sm text-red-700">{errorCarga}</p>
        <button
          onClick={fetchPendientes}
          className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-primary-700 hover:text-primary-800"
        >
          <IconRefresh size={14} />
          Reintentar
        </button>
      </div>
    )
  }

  if (items.length === 0) {
    return (
      <div className="bg-white rounded-xl border border-gray-200 p-8 text-center">
        <IconCheck size={32} className="mx-auto text-green-500 mb-3" />
        <h3 className="text-base font-semibold text-gray-900 mb-1">No hay pagos pendientes de facturar</h3>
        <p className="text-sm text-gray-500">
          Aquí aparecen los pagos confirmados que aún no tienen factura electrónica, con su botón para emitirla.
        </p>
        <button
          onClick={fetchPendientes}
          className="mt-4 inline-flex items-center gap-1.5 text-xs font-medium text-primary-700 hover:text-primary-800"
        >
          <IconRefresh size={14} />
          Refrescar
        </button>
      </div>
    )
  }

  return (
    <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
      <div className="px-4 sm:px-6 py-4 border-b border-gray-200 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-base font-semibold text-gray-900">Pagos pendientes de facturación</h3>
          <p className="text-sm text-gray-500 mt-0.5">
            {items.length} {items.length === 1 ? 'pago completado' : 'pagos completados'} sin factura electrónica.
          </p>
        </div>
        <button
          onClick={fetchPendientes}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-gray-700 bg-gray-50 border border-gray-200 rounded-lg hover:bg-gray-100 min-h-10 sm:min-h-8"
          disabled={loading}
        >
          <IconRefresh size={14} className={loading ? 'animate-spin' : ''} />
          Refrescar
        </button>
      </div>

      <div className={cn('divide-y divide-gray-100 transition-opacity', loading && 'pointer-events-none opacity-60')} aria-busy={loading}>
        {items.map((pago) => {
          const isEmitiendo = emitiendo === itemId(pago)
          return (
            <div key={itemId(pago)} className="px-4 sm:px-6 py-4 flex items-start sm:items-center gap-4 flex-col sm:flex-row">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-semibold text-gray-900">
                    {inferConceptoLabel(pago.concepto)}
                  </span>
                  {pago.compra_id ? (
                    <span className="text-xs text-gray-600">{pago.cliente_nombre || '—'}</span>
                  ) : (
                    <span className="text-xs tabular-nums text-primary-700">
                      {formatNumeroEstudio(pago.expediente_numero) || '—'}
                    </span>
                  )}
                  {pago.factura_error && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-red-50 text-red-700 border border-red-200">
                      <IconAlertTriangle size={11} />
                      Intento previo fallido
                    </span>
                  )}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-600">
                  <span>{formatCurrency(pago.monto)}</span>
                  {pago.fecha_pago && (
                    <>
                      <span className="text-gray-300">·</span>
                      <span>Pagado: {formatDate(pago.fecha_pago)}</span>
                    </>
                  )}
                </div>
                {pago.factura_error && (
                  <p className="mt-1 text-xs text-red-600 line-clamp-2" title={pago.factura_error}>
                    {pago.factura_error}
                  </p>
                )}
                {faltaDatos[itemId(pago)] && (
                  <p className="mt-1 text-xs text-red-600" role="alert">
                    {faltaDatos[itemId(pago)]}
                  </p>
                )}
              </div>

              <button
                onClick={() => handleFacturar(pago)}
                hidden={!puedeEditar}
                disabled={isEmitiendo || emitiendo !== null}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-primary-700 rounded-lg hover:bg-primary-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors shrink-0 w-full sm:w-auto min-h-10"
              >
                {isEmitiendo ? (
                  <>
                    <IconLoader size={14} className="animate-spin" />
                    Emitiendo…
                  </>
                ) : (
                  <>
                    <IconCheck size={14} />
                    Facturar
                  </>
                )}
              </button>
            </div>
          )
        })}
      </div>
    </div>
  )
}

// Un pago o una compra de créditos: uno de los dos ids viene siempre.
function itemId(p: IPagoPendienteFacturar): string {
  return (p.pago_id ?? p.compra_id)!
}

// Claves de details.faltantes (cliente-fiscal.ts de la API) en palabras.
const FALTANTE_LABEL: Record<string, string> = {
  tipo_documento: 'tipo de documento válido para facturar',
  numero_documento: 'número de documento',
  email: 'correo',
  direccion: 'dirección',
  telefono: 'teléfono',
  municipio_codigo: 'municipio',
  razon_social: 'razón social',
  digito_verificacion: 'dígito de verificación del NIT',
}

function describirFaltantes(faltantes?: string[]): string {
  if (!faltantes?.length) return 'algunos campos'
  return faltantes.map((f) => FALTANTE_LABEL[f] ?? f.replace(/_/g, ' ')).join(', ')
}

// Labels mas legibles que el slug del concepto. Si aparece un concepto nuevo
// que no este en el mapa, devolvemos el slug capitalizado.
function inferConceptoLabel(concepto: string): string {
  const map: Record<string, string> = {
    estudio: 'Estudio de arrendamiento',
    estudio_credito: 'Estudio de arrendamiento',
    afianzamiento: 'Afianzamiento',
    garantia: 'Prima de vinculación de la fianza',
    creditos_estudios: 'Paquete de cupos de estudios',
    inventarios: 'Compra de inventarios',
    tarifa_mensual: 'Tarifa mensual de la fianza',
    canon: 'Canon de arrendamiento',
    administracion: 'Cuota de administración',
  }
  return map[concepto] || concepto.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase())
}
