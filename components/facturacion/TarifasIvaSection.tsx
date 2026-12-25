'use client'

import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { facturacionService, type ITarifaIva as Tarifa } from '@/services/facturacionService'
import { useAuthStore } from '@/stores/auth.store'
import { IconLoader, IconCheck } from '@/components/icons'
import { Skeleton, SkeletonText } from '@/components/ui/Skeleton'

const CONCEPTO_LABELS: Record<string, string> = {
  estudio: 'Estudio de arrendamiento',
  garantia: 'Prima de vinculación de la fianza',
  primer_canon: 'Primer canon',
  deposito: 'Depósito',
  otro: 'Otros conceptos',
  creditos_estudios: 'Paquetes de cupos de estudios',
  tarifa_mensual: 'Tarifa mensual de la fianza',
}

export function TarifasIvaSection() {
  const user = useAuthStore((s) => s.user)
  const isAdmin = user?.rol === 'administrador'

  const [tarifas, setTarifas] = useState<Tarifa[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [edited, setEdited] = useState(false)

  useEffect(() => {
    facturacionService
      .getTarifasIva()
      .then(setTarifas)
      .catch((err) => toast.error(err instanceof Error ? err.message : 'Error al cargar tarifas'))
      .finally(() => setLoading(false))
  }, [])

  const handleChange = (concepto: string, value: string) => {
    const tasa = Number(value)
    setTarifas((prev) => prev.map((t) => (t.concepto === concepto ? { ...t, tasa } : t)))
    setEdited(true)
  }

  const handleSave = async () => {
    for (const t of tarifas) {
      if (Number.isNaN(t.tasa) || t.tasa < 0 || t.tasa > 100) {
        toast.error(`La tasa de "${CONCEPTO_LABELS[t.concepto] ?? t.concepto}" debe estar entre 0 y 100`)
        return
      }
    }
    setSaving(true)
    try {
      const updated = await facturacionService.updateTarifasIva(
        tarifas.filter((t) => !t.derivada).map(({ concepto, tasa }) => ({ concepto, tasa })),
      )
      setTarifas(updated)
      setEdited(false)
      toast.success('Tarifas actualizadas')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Error al guardar')
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div role="status" aria-live="polite" className="bg-white rounded-xl border border-gray-200 p-4 sm:p-6 space-y-4">
        <span className="sr-only">Cargando tarifas de IVA…</span>
        <Skeleton className="h-5 w-48 max-w-full" />
        <SkeletonText lineas={4} />
      </div>
    )
  }

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-4 sm:p-6">
      <div className="mb-4">
        <h3 className="text-base font-semibold text-gray-900">Tarifas de IVA por concepto</h3>
        <p className="text-sm text-gray-500 mt-1">
          Tasa aplicada al emitir facturas electrónicas; si es mayor que 0, el monto cobrado lleva
          el IVA incluido. <strong>0 = exento</strong>. El estudio de arrendamiento y la prima de vinculación van
          gravadas con la tasa de IVA de Calibración, la misma con la que se cobran; cada cobro guarda
          la tasa con la que se facturará. Los paquetes de
          cupos son el pago anticipado de estudios y llevan su misma tasa. La tarifa mensual se
          factura con la tasa que guardó cada línea de la cuenta de cobro.
        </p>
      </div>

      <div className="divide-y divide-gray-100 border border-gray-200 rounded-lg">
        {tarifas.map((t) => (
          <div key={t.concepto} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3">
            <span className="min-w-0 text-sm font-medium text-gray-700">
              {CONCEPTO_LABELS[t.concepto] ?? t.concepto}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="number"
                inputMode="decimal"
                step="0.01"
                min={0}
                max={100}
                value={t.tasa}
                disabled={!isAdmin || saving || t.derivada}
                onChange={(e) => handleChange(t.concepto, e.target.value)}
                className="w-24 rounded-lg border border-gray-300 px-2 py-1 text-sm text-right focus:border-primary-500 focus:ring-1 focus:ring-primary-500 disabled:bg-gray-50 disabled:text-gray-500"
              />
              <span className="text-sm text-gray-500 w-4">%</span>
              {t.derivada ? (
                <span className="text-xs text-gray-500">
                  {t.derivada_de === 'estudio' ? 'igual al estudio de arrendamiento' : 'de Calibración'}
                </span>
              ) : (
                t.tasa === 0 && <span className="text-xs text-emerald-600 font-medium">Exento</span>
              )}
            </div>
          </div>
        ))}
      </div>

      {isAdmin ? (
        <div className="flex justify-end mt-4">
          <button
            onClick={handleSave}
            disabled={!edited || saving}
            className="inline-flex w-full sm:w-auto justify-center items-center gap-2 px-4 py-2 bg-primary-700 text-white text-sm rounded-lg hover:bg-primary-800 disabled:opacity-50 disabled:cursor-not-allowed font-semibold min-h-10"
          >
            {saving ? (
              <IconLoader size={16} className="animate-spin" />
            ) : (
              <IconCheck size={16} />
            )}
            {saving ? 'Guardando…' : 'Guardar tarifas'}
          </button>
        </div>
      ) : (
        <p className="text-xs text-gray-500 italic mt-3">
          Solo el administrador puede modificar estas tarifas.
        </p>
      )}
    </div>
  )
}
