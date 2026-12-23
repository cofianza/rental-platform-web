/**
 * Administración de plataforma: la conexión con nuby de una inmobiliaria.
 *
 * - El interruptor (piloto): Cofianza la enciende inmobiliaria por inmobiliaria. Solo el administrador; queda en la
 *   bitácora. A una cerrada no se le enciende (409 INMOBILIARIA_CERRADA); si la tiene encendida, sí se puede apagar.
 * - Encendida, «Integración nuby» abre el mismo panel del titular, en modo administrador, en un diálogo; no se le pide
 *   nada a la API hasta que se abre.
 */

'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { IconPlug } from '@/components/icons'
import { ConfirmDialog } from '@/components/ui'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { formatDate } from '@/lib/constants'
import {
  NUBY_CAMBIO_EN_OTRA_SESION,
  NUBY_CAMBIO_FALLIDO,
  NUBY_CAMBIO_SIN_RELEER,
  NUBY_ORG_CERRADA,
  accionPilotoNuby,
  avisoPilotoNuby,
  dialogoPilotoNuby,
  estadoPilotoNuby,
} from '@/lib/integracionNuby'
import { adminCambiarNuby, type InmobiliariaAdmin, type PilotoNuby } from '@/services/miembrosService'
import { PanelIntegracionNuby } from './PanelIntegracionNuby'

export function AccesoNubyAdmin({
  org,
  onGuardado,
  onRecargar,
}: {
  org: InmobiliariaAdmin
  onGuardado: (p: PilotoNuby) => void
  /** Vuelve a leer las inmobiliarias sin esqueletos; null si falla. */
  onRecargar: () => Promise<InmobiliariaAdmin[] | null>
}) {
  const [abierto, setAbierto] = useState(false)
  // Lo que se confirma (true = encender), fijado al abrir: el diálogo no cambia de texto al guardar mientras se cierra.
  const [confirmar, setConfirmar] = useState<boolean | null>(null)
  const [guardando, setGuardando] = useState(false)
  const encendida = org.nuby_habilitado === true
  // Sin poder leerlo no se ofrece cambiarlo (no se sabe cómo está).
  const noLeida = org.nuby_habilitado_no_leido === true
  const accion = accionPilotoNuby(org)
  const encender = confirmar ?? !encendida
  const dialogo = dialogoPilotoNuby(org.nombre, encender, org.estado === 'cerrada')

  const cambiar = async () => {
    setGuardando(true)
    try {
      const r = await adminCambiarNuby(org.id, encender)
      onGuardado(r)
      toast.success(avisoPilotoNuby(org.nombre, r.nuby_habilitado === true))
    } catch (err: unknown) {
      const code = (err as { code?: string }).code
      // Otro administrador la cambió entre tanto: se muestra cómo quedó, sin recargar la página con esqueletos.
      if (code === 'NUBY_PILOTO_CAMBIADO') {
        const releida = (await onRecargar())?.find((x) => x.id === org.id)
        toast.error(releida && !releida.nuby_habilitado_no_leido ? NUBY_CAMBIO_EN_OTRA_SESION : NUBY_CAMBIO_SIN_RELEER)
      } else {
        toast.error((err as { message?: string }).message || NUBY_CAMBIO_FALLIDO)
        // Se cerró entre tanto: al releer, ya no se ofrece encenderla.
        if (code === 'INMOBILIARIA_CERRADA') void onRecargar()
      }
    } finally {
      setGuardando(false)
    }
  }

  return (
    <div className="flex flex-col gap-3 border-b border-gray-100 px-4 py-4 sm:flex-row sm:items-start sm:justify-between sm:gap-4 sm:px-5">
      <div className="min-w-0">
        <p className="text-sm font-medium text-gray-900">Conexión con nuby</p>
        <p role={noLeida ? 'alert' : undefined} className={`mt-0.5 text-xs ${noLeida ? 'text-red-700' : 'text-gray-500'}`}>
          {estadoPilotoNuby(org, formatDate)}
        </p>
        <p className="mt-1 text-xs text-gray-500">
          Copia a Cofianza los inmuebles en arriendo que la inmobiliaria lleva en nuby (solo lectura).
        </p>
        {!noLeida && !encendida && org.estado === 'cerrada' && (
          <p className="mt-1 text-xs text-gray-600">{NUBY_ORG_CERRADA}</p>
        )}
      </div>
      {accion && (
        <div className="flex shrink-0 flex-wrap gap-2 sm:justify-end">
          {encendida && (
            <Button variante="secondary" onClick={() => setAbierto(true)} className="min-h-10">
              <IconPlug size={16} />
              Integración nuby
              <span className="sr-only"> de {org.nombre}</span>
            </Button>
          )}
          <Button
            variante={accion === 'encender' ? 'primary' : 'secondary'}
            onClick={() => setConfirmar(accion === 'encender')}
            disabled={guardando}
            className="min-h-10"
          >
            {accion === 'encender' ? 'Encender nuby' : 'Apagar nuby'}
          </Button>
        </div>
      )}

      {abierto && (
        <Modal isOpen onClose={() => setAbierto(false)} title="Conexión con nuby" description={org.nombre} size="lg">
          <PanelIntegracionNuby modo={{ tipo: 'admin', orgId: org.id }} />
        </Modal>
      )}
      <ConfirmDialog
        isOpen={confirmar !== null}
        onClose={() => setConfirmar(null)}
        onConfirm={cambiar}
        title={dialogo.titulo}
        message={dialogo.mensaje}
        confirmLabel={encender ? 'Encender nuby' : 'Apagar nuby'}
        variant={encender ? 'default' : 'danger'}
        isLoading={guardando}
      />
    </div>
  )
}
