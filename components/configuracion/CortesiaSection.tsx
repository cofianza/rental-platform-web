'use client'

/**
 * Estudios de cortesía (reunión con Gerencia del 9-dic-2026): un administrador
 * le regala 1, 3, 5 o 10 cupos a una inmobiliaria para que conozca la plataforma.
 * Quedan en sus cupos con la vigencia de un paquete, no se facturan y a los
 * titulares les llega un aviso (campana y correo). El motivo solo lo ve
 * Cofianza. La API es /admin/cupos-cortesia.
 */

import { useCallback, useEffect, useId, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { formatDate } from '@/lib/constants'
import { titulosApilables } from '@/lib/tablaApilable'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { IconLoader, IconPlus, IconRefresh } from '@/components/icons'
import {
  CANTIDADES_CORTESIA,
  creditosEstudiosService,
  type CantidadCortesia,
  type ICortesia,
} from '@/services/creditosEstudiosService'
import { adminListInmobiliarias, type InmobiliariaAdmin } from '@/services/miembrosService'

const CAMPO =
  'w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-primary-500 disabled:opacity-50'

const fecha = (iso: string | null) =>
  iso ? formatDate(iso) : '—'

const estudios = (n: number) => (n === 1 ? '1 estudio' : `${n} estudios`)

export function CortesiaSection() {
  const ids = { org: useId(), motivo: useId(), cantidad: useId() }
  const [orgs, setOrgs] = useState<InmobiliariaAdmin[]>([])
  const [cortesias, setCortesias] = useState<ICortesia[]>([])
  const [cargando, setCargando] = useState(true)
  const [errorCarga, setErrorCarga] = useState<string | null>(null)
  const [orgId, setOrgId] = useState('')
  const [cantidad, setCantidad] = useState<CantidadCortesia>(1)
  const [motivo, setMotivo] = useState('')
  const [confirmar, setConfirmar] = useState(false)
  const [dando, setDando] = useState(false)

  const cargar = useCallback(async () => {
    setCargando(true)
    try {
      const [o, c] = await Promise.all([adminListInmobiliarias(), creditosEstudiosService.adminListCortesias()])
      setOrgs(o.filter((x) => x.estado !== 'cerrada').sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')))
      setCortesias(c)
      setErrorCarga(null)
    } catch (err) {
      setErrorCarga(err instanceof Error ? err.message : 'No se pudieron cargar los estudios de cortesía')
    } finally {
      setCargando(false)
    }
  }, [])

  useEffect(() => {
    cargar()
  }, [cargar])

  const org = useMemo(() => orgs.find((o) => o.id === orgId) ?? null, [orgs, orgId])
  const motivoValido = motivo.trim().length >= 5
  const puedeDar = !!org && motivoValido && !dando

  const dar = async () => {
    if (!org) return
    setDando(true)
    try {
      const r = await creditosEstudiosService.adminDarCortesia({ inmobiliaria_id: org.id, cantidad, motivo: motivo.trim() })
      toast.success(`Se le dieron ${estudios(r.cantidad)} de cortesía a ${r.inmobiliaria}. Se les avisa a sus titulares por la campana y por correo.`)
      setConfirmar(false)
      setOrgId('')
      setCantidad(1)
      setMotivo('')
      await cargar()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudieron dar los estudios de cortesía')
      setConfirmar(false)
    } finally {
      setDando(false)
    }
  }

  return (
    <section aria-labelledby="cortesia-titulo" className="space-y-4">
      <div>
        <h2 id="cortesia-titulo" className="text-lg font-semibold text-gray-900">
          Estudios de cortesía
        </h2>
        <p className="mt-1 text-sm text-gray-600">
          Regálele estudios a una inmobiliaria para que conozca la plataforma. Quedan en sus cupos con la misma vigencia
          de un paquete, no se facturan y sus titulares reciben un aviso. El motivo solo lo ve Cofianza.
        </p>
      </div>

      <div className="rounded-xl border border-gray-200 bg-white p-4 space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor={ids.org} className="mb-1 block text-sm font-medium text-gray-700">
              Inmobiliaria <span className="text-red-500">*</span>
            </label>
            <select id={ids.org} value={orgId} onChange={(e) => setOrgId(e.target.value)} className={CAMPO} disabled={cargando || dando || !!errorCarga}>
              <option value="">{cargando ? 'Cargando…' : 'Elija una inmobiliaria'}</option>
              {orgs.map((o) => (
                <option key={o.id} value={o.id} disabled={!o.owner_perfil_id}>
                  {o.nombre}
                  {!o.owner_perfil_id ? ' (sin titular)' : ''}
                </option>
              ))}
            </select>
          </div>
          <fieldset>
            <legend id={ids.cantidad} className="mb-1 block text-sm font-medium text-gray-700">
              Cantidad
            </legend>
            <div role="radiogroup" aria-labelledby={ids.cantidad} className="flex flex-wrap gap-2">
              {CANTIDADES_CORTESIA.map((n) => (
                <button
                  key={n}
                  type="button"
                  role="radio"
                  aria-checked={cantidad === n}
                  onClick={() => setCantidad(n)}
                  disabled={dando}
                  className={`min-h-10 rounded-lg border px-4 text-sm font-medium transition ${
                    cantidad === n
                      ? 'border-primary-600 bg-primary-50 text-primary-800'
                      : 'border-gray-300 bg-white text-gray-700 hover:bg-gray-50'
                  }`}
                >
                  {estudios(n)}
                </button>
              ))}
            </div>
          </fieldset>
        </div>
        <div>
          <label htmlFor={ids.motivo} className="mb-1 block text-sm font-medium text-gray-700">
            Motivo <span className="text-red-500">*</span>
          </label>
          <textarea
            id={ids.motivo}
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            maxLength={500}
            rows={2}
            placeholder="Por ejemplo: bienvenida a una inmobiliaria nueva"
            className={CAMPO}
            disabled={dando}
          />
          <p className="mt-1 text-xs text-gray-500">Mínimo 5 caracteres. Queda en la bitácora.</p>
        </div>
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => setConfirmar(true)}
            disabled={!puedeDar}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-primary-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-primary-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {dando ? <IconLoader size={16} className="animate-spin" /> : <IconPlus size={16} />}
            Dar estudios de cortesía
          </button>
        </div>
      </div>

      {errorCarga ? (
        <div className="rounded-lg border border-red-200 bg-white p-6 text-center">
          <p className="text-sm text-red-700">{errorCarga}</p>
          <button
            type="button"
            onClick={cargar}
            className="mt-3 inline-flex min-h-10 items-center gap-1.5 px-3 text-sm font-medium text-primary-700 hover:text-primary-800"
          >
            <IconRefresh size={14} />
            Reintentar
          </button>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
          <table className="tabla-apilable min-w-full divide-y divide-gray-200" style={titulosApilables(['Fecha', 'Inmobiliaria', 'Dados', 'Disponibles', 'Vence', 'Motivo', 'Dado por'])}>
            <caption className="sr-only">Estudios de cortesía dados</caption>
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-2 text-left text-xs font-semibold uppercase tracking-wide text-gray-600">Fecha</th>
                <th className="px-4 py-2 text-left text-xs font-semibold uppercase tracking-wide text-gray-600">Inmobiliaria</th>
                <th className="px-4 py-2 text-right text-xs font-semibold uppercase tracking-wide text-gray-600">Dados</th>
                <th className="px-4 py-2 text-right text-xs font-semibold uppercase tracking-wide text-gray-600">Disponibles</th>
                <th className="px-4 py-2 text-left text-xs font-semibold uppercase tracking-wide text-gray-600">Vence</th>
                <th className="px-4 py-2 text-left text-xs font-semibold uppercase tracking-wide text-gray-600">Motivo</th>
                <th className="px-4 py-2 text-left text-xs font-semibold uppercase tracking-wide text-gray-600">Dado por</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200 bg-white">
              {cargando && !cortesias.length ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-sm text-gray-500">
                    Cargando…
                  </td>
                </tr>
              ) : cortesias.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-sm text-gray-500">
                    Aún no se han dado estudios de cortesía.
                  </td>
                </tr>
              ) : (
                cortesias.map((c) => (
                  <tr key={c.lote_id}>
                    <td className="whitespace-nowrap px-4 py-3 text-sm text-gray-700">{fecha(c.created_at)}</td>
                    <td className="px-4 py-3 text-sm text-gray-900">{c.inmobiliaria ?? '—'}</td>
                    <td className="px-4 py-3 text-right text-sm text-gray-900">{c.cantidad}</td>
                    <td className="px-4 py-3 text-right text-sm text-gray-700">{c.disponibles}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-sm text-gray-700">{fecha(c.vence_en)}</td>
                    <td className="min-w-48 px-4 py-3 text-sm text-gray-700 break-words">{c.motivo ?? '—'}</td>
                    <td className="px-4 py-3 text-sm text-gray-700">{c.dada_por ?? '—'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      <ConfirmDialog
        isOpen={confirmar}
        onClose={() => !dando && setConfirmar(false)}
        onConfirm={dar}
        isLoading={dando}
        title="Dar estudios de cortesía"
        confirmLabel={`Dar ${estudios(cantidad)}`}
        message={
          <>
            Se le darán <strong>{estudios(cantidad)}</strong> de cortesía a <strong>{org?.nombre}</strong>, sin costo y sin
            factura. Sus titulares recibirán un aviso por la campana y por correo. Esto no se puede deshacer desde aquí.
          </>
        }
      />
    </section>
  )
}
