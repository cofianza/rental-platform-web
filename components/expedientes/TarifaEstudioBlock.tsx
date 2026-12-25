/**
 * TarifaEstudioBlock — Adenda 1 §5: tarifa mensual, prima y cashback del
 * estudio segun su via de aprobacion, con las "condiciones especiales
 * negociadas caso por caso" que solo Gerencia General puede poner o quitar
 * (`es_gerencia_general` de /auth/me; el API igual responde 403 al resto). Cada cambio queda con quien autorizo, cuando y por que, y
 * regenera el CRC ya emitido.
 *
 * Solo aparece en estudios completados y aprobados/condicionados: antes no
 * hay tarifa que mostrar.
 */

'use client'

import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Modal, ModalAcciones, botonModal } from '@/components/ui/Modal'
import { IconLoader } from '@/components/icons'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { estudioService } from '@/services/estudioService'
import { useUsuarioVista } from '@/components/expedientes/VerComo'
import { formatCurrency, formatDate } from '@/lib/constants'
import type { IEstudio, ITarifaEstudio, ITarifaOverrideInput, ViaAprobacion } from '@/types/estudio'
import { useTextoA7 } from '@/components/expedientes/VocabularioA7'

const VIA_LABEL: Record<ViaAprobacion, string> = {
  automatica: 'automática',
  condicionada_coarrendatario: 'automática (con coarrendatario)',
  revision_manual: 'no automática',
}

const INPUT_CLASS =
  'w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 disabled:opacity-50'

/** " ($300.000 + IVA = $357.000)": la base y lo que se cobra. */
function pesosConIva(base: number | null, conIva: number | null | undefined): string {
  if (base == null) return ''
  return ` (${formatCurrency(base)}${conIva != null ? ` + IVA = ${formatCurrency(conIva)}` : ''})`
}

function avisarCrc(d: ITarifaEstudio) {
  if (d.crc_regenerado) toast.success('Certificado regenerado con las nuevas condiciones')
  else if (d.crc_error) toast.warning(`La tarifa quedó guardada, pero el certificado no se regeneró: ${d.crc_error}`)
}

export function TarifaEstudioBlock({ estudio }: { estudio: IEstudio }) {
  const vocab = useTextoA7()
  const aplica =
    estudio.estado === 'completado' &&
    (estudio.resultado === 'aprobado' || estudio.resultado === 'condicionado')
  const [data, setData] = useState<ITarifaEstudio | null>(null)
  const [editando, setEditando] = useState(false)
  const [confirmarQuitar, setConfirmarQuitar] = useState(false)
  const [quitando, setQuitando] = useState(false)
  const esGerencia = useUsuarioVista()?.es_gerencia_general === true

  const cargar = useCallback(async () => {
    if (!aplica) return
    try {
      setData(await estudioService.getTarifa(estudio.id))
    } catch {
      // Sin tarifa no hay bloque; el resto del panel sigue igual.
    }
  }, [aplica, estudio.id])

  useEffect(() => {
    cargar()
  }, [cargar])

  if (!aplica || !data) return null
  const t = data.tarifas
  const o = data.override
  // Condicionado sin decidir: la tarifa depende de cómo lo apruebe el analista.
  // Negado o cerrado sin aprobarse ya está decidido: no se promete una decisión.
  const provisional = estudio.resultado === 'condicionado' && (estudio.decision_cofianza ?? 'en_curso') === 'en_curso'

  const quitar = async () => {
    setQuitando(true)
    try {
      const d = await estudioService.quitarTarifaOverride(estudio.id)
      setData(d)
      setConfirmarQuitar(false)
      toast.success('Tarifa estándar restablecida')
      avisarCrc(d)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo quitar la condición especial')
    } finally {
      setQuitando(false)
    }
  }

  // La tarifa es el dato comercial del estudio; en text-xs al pie pasaba
  // desapercibida. Bloque propio, cifras legibles y una etiqueta que avisa a
  // simple vista si hay condiciones especiales negociadas.
  return (
    <div className="mt-3 rounded-lg border border-gray-200 bg-gray-50 p-3 text-sm text-gray-800 space-y-1.5">
      <div className="flex items-center gap-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-gray-500">{provisional ? 'Tarifa prevista' : 'Tarifa'}</span>
        {o && (
          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">
            Condiciones especiales
          </span>
        )}
      </div>
      <dl className="flex flex-wrap gap-x-4 gap-y-1">
        <div>
          <dt className="text-xs text-gray-500">Mensual</dt>
          <dd className="font-semibold">
            {t.tarifa_mensual_pct}% + IVA{pesosConIva(t.tarifa_mensual_cop, t.tarifa_mensual_con_iva_cop)}
          </dd>
        </div>
        <div>
          {/* La prima también causa IVA (Adenda 1 de contratos §1.1). */}
          <dt className="text-xs text-gray-500">Prima</dt>
          <dd className="font-semibold">
            {t.prima_vinculacion_pct}% + IVA{pesosConIva(t.prima_vinculacion_cop, t.prima_vinculacion_con_iva_cop)}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-gray-500">Cashback</dt>
          <dd className="font-semibold">{t.cashback_pct}%</dd>
        </div>
      </dl>
      {/* Con precio único (lo dice la API) la tarifa no depende del tipo de aprobación: no se rotula. */}
      {!t.precio_unico && t.via && <p className="text-xs text-gray-500">Tipo de aprobación: {vocab(VIA_LABEL[t.via])}</p>}
      {provisional && (
        <p className="text-xs text-gray-500">
          {t.via === 'automatica' && !t.precio_unico
            ? 'Se confirma cuando Cofianza decida. Si el analista exige una condición adicional al aprobar, pasa a la tarifa de aprobación no automática.'
            : 'Se confirma cuando Cofianza decida el estudio.'}
        </p>
      )}
      {o && (
        <p className="text-xs text-amber-700">
          Autorizadas por {o.autorizado_por_nombre || 'Gerencia'} el {formatDate(o.autorizado_en)}
          {o.motivo ? ` — ${o.motivo}` : ''}
        </p>
      )}
      {esGerencia && (
        <div className="flex flex-wrap gap-2 pt-1">
          <button
            type="button"
            onClick={() => setEditando(true)}
            className="rounded-lg border border-gray-300 bg-white px-2.5 py-1 text-xs font-semibold text-gray-700 hover:bg-gray-50 min-h-10 sm:min-h-8"
          >
            {o ? 'Editar condiciones especiales' : 'Condiciones especiales'}
          </button>
          {o && (
            <button
              type="button"
              onClick={() => setConfirmarQuitar(true)}
              className="rounded-lg border border-gray-300 bg-white px-2.5 py-1 text-xs font-semibold text-gray-700 hover:bg-gray-50 min-h-10 sm:min-h-8"
            >
              Volver a la tabla estándar
            </button>
          )}
        </div>
      )}

      {editando && (
        <TarifaOverrideModal
          estudioId={estudio.id}
          actual={data}
          onClose={() => setEditando(false)}
          onSaved={(d) => {
            setData(d)
            setEditando(false)
            toast.success('Condiciones especiales guardadas')
            avisarCrc(d)
          }}
        />
      )}
      <ConfirmDialog
        isOpen={confirmarQuitar}
        onClose={() => setConfirmarQuitar(false)}
        onConfirm={quitar}
        isLoading={quitando}
        title="Volver a la tabla estándar"
        message="Se quitan las condiciones especiales. Si el estudio ya tiene un certificado vigente, se regenera con la tarifa estándar. Queda registro de quién lo hizo."
        confirmLabel="Quitar condiciones"
      />
    </div>
  )
}

function TarifaOverrideModal({
  estudioId,
  actual,
  onClose,
  onSaved,
}: {
  estudioId: string
  actual: ITarifaEstudio
  onClose: () => void
  onSaved: (d: ITarifaEstudio) => void
}) {
  const o = actual.override
  const [tarifa, setTarifa] = useState(o?.tarifa_mensual_pct?.toString() ?? '')
  const [prima, setPrima] = useState(o?.prima_vinculacion_pct?.toString() ?? '')
  const [cashback, setCashback] = useState(o?.cashback_pct?.toString() ?? '')
  const [motivo, setMotivo] = useState(o?.motivo ?? '')
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const num = (v: string) => (v.trim() === '' ? undefined : Number(v))

  const guardar = async () => {
    if (guardando) return
    setError(null)
    const input: ITarifaOverrideInput = {
      tarifa_mensual_pct: num(tarifa),
      prima_vinculacion_pct: num(prima),
      cashback_pct: num(cashback),
      motivo: motivo.trim() || undefined,
    }
    const pcts = [input.tarifa_mensual_pct, input.prima_vinculacion_pct, input.cashback_pct]
    if (pcts.every((p) => p === undefined)) {
      setError('Indique al menos un porcentaje.')
      return
    }
    if (pcts.some((p) => p !== undefined && (!Number.isFinite(p) || p < 0 || p > 100))) {
      setError('Los porcentajes van de 0 a 100.')
      return
    }
    setGuardando(true)
    try {
      onSaved(await estudioService.setTarifaOverride(estudioId, input))
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudieron guardar las condiciones')
    } finally {
      setGuardando(false)
    }
  }

  // El placeholder es el valor ESTANDAR, y solo se muestra si ese campo no
  // tiene ya una negociacion encima — si no, se estaria llamando "estándar" a
  // la cifra negociada que el usuario acaba de borrar para reemplazarla. Por
  // campo, no con el `negociada` global (que es un OR de los tres).
  const estandar = (valorEfectivo: number, yaNegociado: boolean) =>
    yaNegociado ? '' : String(valorEfectivo)
  const campos: Array<[string, string, string, (v: string) => void]> = [
    ['Tarifa mensual (% del canon + IVA)', estandar(actual.tarifas.tarifa_mensual_pct, o?.tarifa_mensual_pct != null), tarifa, setTarifa],
    ['Prima de vinculación (% del canon)', estandar(actual.tarifas.prima_vinculacion_pct, o?.prima_vinculacion_pct != null), prima, setPrima],
    ['Cashback (% de tarifas pagadas)', estandar(actual.tarifas.cashback_pct, o?.cashback_pct != null), cashback, setCashback],
  ]

  return (
    <Modal
      isOpen
      onClose={guardando ? () => {} : onClose}
      title="Condiciones especiales"
      description="Sobrescriben la tabla estándar solo para este estudio."
      size="sm"
      footer={
        <div className="space-y-2">
          {error && (
            <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
              {error}
            </p>
          )}
          <ModalAcciones>
            <button type="button" onClick={onClose} disabled={guardando} className={botonModal('secondary')}>
              Cancelar
            </button>
            <button type="submit" form="tarifa-override-form" disabled={guardando} aria-busy={guardando || undefined} className={botonModal('primary')}>
              {guardando && <IconLoader size={16} className="animate-spin" />}
              {guardando ? 'Guardando…' : 'Guardar condiciones'}
            </button>
          </ModalAcciones>
        </div>
      }
    >
      <form
        id="tarifa-override-form"
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          void guardar()
        }}
        className="space-y-4"
      >
        <p className="text-sm text-gray-700">
          Lo que deje vacío vuelve al valor estándar — no se conserva la negociación anterior. Queda registro de quién autorizó,
          cuándo y por qué. Si el estudio ya tiene un certificado vigente, se regenera.
        </p>
        {campos.map(([label, placeholder, valor, setValor], i) => (
          <div key={label}>
            <label htmlFor={`tarifa-override-${i}`} className="block text-sm font-medium text-gray-700">
              {label}
            </label>
            <input
              id={`tarifa-override-${i}`}
              type="number"
              inputMode="decimal"
              step="0.1"
              min={0}
              max={100}
              value={valor}
              placeholder={placeholder ? `estándar: ${placeholder}%` : ''}
              onChange={(e) => {
                setValor(e.target.value)
                setError(null)
              }}
              disabled={guardando}
              className={`${INPUT_CLASS} mt-1`}
            />
          </div>
        ))}
        <div>
          <label htmlFor="tarifa-override-motivo" className="block text-sm font-medium text-gray-700">
            Motivo <span className="font-normal text-gray-500">(opcional)</span>
          </label>
          <textarea
            id="tarifa-override-motivo"
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            rows={2}
            maxLength={500}
            disabled={guardando}
            placeholder="Por ejemplo: negociación con la inmobiliaria, cliente corporativo…"
            className={`${INPUT_CLASS} mt-1`}
          />
        </div>
      </form>
    </Modal>
  )
}
