'use client'

/**
 * «Elija cómo seguir» (Adenda 7 §3 y §5.3): las opciones que la API ofrece, en
 * su orden y con sus textos (el costo de una persona nueva va dicho antes de
 * abrir nada). Cada botón lleva al flujo que ya existe: invitar al segundo
 * firmante, el cambio de persona con su cotización, la tarifa alta, el
 * contrato con el canon que alcanza, llevar el estudio a otro inmueble o
 * cerrarlo. La API vuelve a decidir al hacerlo.
 */

import { useState } from 'react'
import Link from 'next/link'
import { Modal } from '@/components/ui/Modal'
import { buttonClasses } from '@/components/ui/Button'
import { IconLoader } from '@/components/icons'
import { cn } from '@/lib/utils'
import { useSustituciones } from '@/hooks/useSustituciones'
import { useCerrarEstudio, useInvitarSegundo, useTarifaAlta } from '@/hooks/useResultadoEstudio'
import { CoarrendatarioInviteForm } from '@/components/expedientes/CoarrendatarioInviteForm'
import { SustituirPersonaModal } from '@/components/expedientes/SustituirPersonaModal'
import { ReasignarEstudioModal } from '@/components/expedientes/ReasignarEstudioModal'
import { TransicionModal } from '@/components/expedientes/TransicionModal'
import type { ICotizacionSustitucion } from '@/types/sustitucion'
import type { EstadoExpediente } from '@/types/expediente'
import type { IOpcionResultado, IResultadoEstudio } from '@/types/resultado'
import { TarifaAltaModal } from './TarifaAltaModal'
import { TARJETA } from './formato'

interface Props {
  expedienteId: string
  resultado: IResultadoEstudio
  /** Quien mira puede actuar (no es solo lectura): sin eso las opciones se leen, sin botones. */
  puedeEditar: boolean
  /** El nombre de quien figura como arrendatario (para la tarifa alta). */
  arrendatario: string
  recargar: () => void
  /** Llevar el estudio a otro inmueble o vincular uno: lo abre la pantalla (el mismo modal que el botón principal). */
  onPortabilidad: () => void
}

/** La ruta del contrato del estudio: el asistente V3 o el detalle del contrato del flujo anterior. */
export function rutaDelContrato(expedienteId: string, contrato: NonNullable<IResultadoEstudio['contrato']>): string {
  return contrato.v3 ? `/expedientes/${expedienteId}/contrato` : `/contratos/${contrato.id}`
}

export function OpcionesResultado({ expedienteId, resultado, puedeEditar, arrendatario, recargar, onPortabilidad }: Props) {
  const r = resultado
  const sustituciones = useSustituciones(r.sustituciones_estudio_id ?? '', false, undefined, recargar)
  const tarifa = useTarifaAlta(r.estudio_id, recargar)
  const cierre = useCerrarEstudio(expedienteId, recargar)
  const invitar = useInvitarSegundo(expedienteId)
  const [cotizando, setCotizando] = useState<string | null>(null)
  const [cotizacion, setCotizacion] = useState<ICotizacionSustitucion | null>(null)
  /** El texto de la opción que abrió la invitación (el modal lo repite: nada de «coarrendatario» ni «solicitante»). */
  const [invitando, setInvitando] = useState<string | null>(null)
  const [tarifaAbierta, setTarifaAbierta] = useState(false)

  if (r.opciones.length === 0) return null

  const cotizar = async (o: IOpcionResultado) => {
    if (!r.sustituciones_estudio_id) return
    setCotizando(o.tipo)
    const c = await sustituciones.cotizar(o.persona ?? 'coarrendatario')
    setCotizando(null)
    if (c) setCotizacion(c)
  }

  const opcionAlta = r.tarifa_alta?.opcion ?? null
  const columnas = r.opciones.length >= 3 ? 'lg:grid-cols-3' : r.opciones.length === 2 ? 'md:grid-cols-2' : ''

  /** Los botones de cada opción; la recomendada lleva el principal. */
  const botones = (o: IOpcionResultado) => {
    const clase = (principal: boolean) => buttonClasses(principal ? 'primary' : 'secondary', 'md', 'min-h-11 w-full justify-center')
    const principal = !!o.recomendada
    switch (o.tipo) {
      case 'invitar_segundo':
        return (
          <button type="button" className={clase(principal)} onClick={() => setInvitando(o.texto)}>
            {o.boton}
          </button>
        )
      case 'agregar_segundo':
      case 'cambiar_segundo':
      case 'cambiar_arrendatario':
        return (
          <button
            type="button"
            className={clase(principal)}
            onClick={() => void cotizar(o)}
            disabled={!!cotizando || sustituciones.ocupado || !r.sustituciones_estudio_id}
            aria-busy={cotizando === o.tipo || undefined}
          >
            {cotizando === o.tipo && <IconLoader size={16} className="animate-spin" aria-hidden="true" />}
            {o.boton}
          </button>
        )
      case 'tarifa_alta':
        return opcionAlta ? (
          <button type="button" className={clase(principal)} onClick={() => setTarifaAbierta(true)}>
            {o.boton}
          </button>
        ) : null
      case 'canon_o_inmueble': {
        const otroInmueble = o.boton_inmueble && r.portabilidad && (
          <button type="button" className={clase(false)} onClick={onPortabilidad}>
            {o.boton_inmueble}
          </button>
        )
        if (r.sin_inmueble) {
          return r.portabilidad ? (
            <button type="button" className={clase(principal)} onClick={onPortabilidad}>
              {o.boton}
            </button>
          ) : null
        }
        // Con el asistente, el contrato nace con el canon que alcanza (el campo queda editable); sin él, el canon
        // se cambia en el inmueble.
        const destino = r.contrato
          ? rutaDelContrato(expedienteId, r.contrato)
          : o.ajuste === 'contrato'
            ? `/expedientes/${expedienteId}/contrato${o.canon_cop ? `?canon=${o.canon_cop}` : ''}`
            : r.inmueble
              ? `/inmuebles/${r.inmueble.id}/editar`
              : null
        return (
          <>
            {destino && (
              <Link href={destino} className={clase(principal)}>
                {o.boton}
              </Link>
            )}
            {otroInmueble}
          </>
        )
      }
      case 'cerrar':
        return (
          <button type="button" className={clase(false)} onClick={() => void cierre.abrir()} disabled={cierre.pidiendo} aria-busy={cierre.pidiendo || undefined}>
            {cierre.pidiendo && <IconLoader size={16} className="animate-spin" aria-hidden="true" />}
            {o.boton}
          </button>
        )
    }
  }

  return (
    <section aria-labelledby="elija-como-seguir" className="space-y-3">
      <h2 id="elija-como-seguir" className="font-display text-lg font-semibold text-gray-900">
        {r.estado === 'no_aprobado' ? 'Qué puede hacer' : 'Elija cómo seguir'}
      </h2>
      <ul className={cn('grid gap-4', columnas)}>
        {r.opciones.map((o) => (
          <li key={`${o.tipo}-${o.persona ?? ''}`} className={cn(TARJETA, 'flex flex-col gap-3 sm:p-6', o.recomendada && 'border-2 border-primary-700')}>
            {o.recomendada && (
              <span className="self-start rounded-full bg-primary-50 px-2.5 py-0.5 text-xs font-semibold text-primary-800">Recomendado</span>
            )}
            <h3 className="font-display text-base font-semibold text-gray-900 sm:text-lg">{o.titulo}</h3>
            <p className="text-sm leading-relaxed text-gray-700">{o.texto}</p>
            {o.detalle && <p className="text-xs leading-relaxed text-gray-600">{o.detalle}</p>}
            {puedeEditar && <div className="mt-auto flex flex-col gap-2 pt-2">{botones(o)}</div>}
          </li>
        ))}
      </ul>
      {r.pie_opciones && <p className="text-xs text-gray-600">{r.pie_opciones}</p>}

      <Modal isOpen={invitando !== null} onClose={() => setInvitando(null)} title="Agregar un segundo firmante" size="lg">
        <CoarrendatarioInviteForm
          invitar={invitar}
          audience="gestor"
          enModal={{ texto: invitando ?? '', onCancelar: () => setInvitando(null) }}
          onInvited={() => {
            setInvitando(null)
            recargar()
          }}
        />
      </Modal>

      {cotizacion && (
        <SustituirPersonaModal
          isOpen
          onClose={() => setCotizacion(null)}
          cotizacion={cotizacion}
          onConfirmar={sustituciones.crear}
          estudioRechazado={r.estado === 'no_aprobado'}
        />
      )}

      {opcionAlta && (
        <TarifaAltaModal
          // Cifras nuevas (409 TARIFA_ALTA_CAMBIO): la casilla vuelve a estar sin marcar.
          key={`${opcionAlta.canon_cop}-${opcionAlta.tarifa_mensual_pct}-${opcionAlta.tarifa_mensual_con_iva_cop ?? ''}`}
          isOpen={tarifaAbierta}
          onClose={() => setTarifaAbierta(false)}
          opcion={opcionAlta}
          numero={r.numero}
          arrendatario={arrendatario}
          ocupado={tarifa.ocupado}
          onConfirmar={() => tarifa.elegir({ canon_cop: opcionAlta.canon_cop, tarifa_mensual_pct: opcionAlta.tarifa_mensual_pct })}
        />
      )}

      {cierre.transiciones && (
        <TransicionModal
          isOpen
          onClose={cierre.cerrar}
          estadoActual={(r.estado_expediente ?? 'rechazado') as EstadoExpediente}
          transicionesDisponibles={cierre.transiciones}
          onConfirmar={cierre.confirmar}
          isLoading={cierre.cerrando}
          expedienteId={expedienteId}
        />
      )}
    </section>
  )
}

/** El modal de llevar el estudio a otro inmueble (o vincular uno), con lo que la API dijo del resultado. */
export function PortabilidadModal({
  isOpen,
  onClose,
  expedienteId,
  resultado: r,
  recargar,
}: {
  isOpen: boolean
  onClose: () => void
  expedienteId: string
  resultado: IResultadoEstudio
  recargar: () => void
}) {
  if (!r.portabilidad) return null
  return (
    <ReasignarEstudioModal
      isOpen={isOpen}
      onClose={onClose}
      estudioId={r.portabilidad.estudio_id}
      inmuebleActualId={r.inmueble?.id ?? null}
      canonEvaluado={r.portabilidad.canon_evaluado_cop}
      // «Alcanza hasta»: el valor hasta el que sirve es el canon máximo (solo viaja en ese estado, §18).
      canonAprobado={r.estado === 'alcanza_hasta' ? r.canon.maximo_cop : r.canon.aprobado_cop}
      // La API ya decidió el resultado: no se estima la tolerancia aquí (null = sin cifra aparte del aprobado).
      canonHabilitado={null}
      // «Alcanza hasta» o con la tarifa alta elegida: el estudio no se evalúa de nuevo por un canon mayor desde aquí.
      sinReevaluacion={r.estado === 'alcanza_hasta' || !!r.tarifa_alta?.elegida}
      reevaluacionSinCosto={r.portabilidad.reevaluacion_sin_costo}
      destinacion={r.portabilidad.destinacion}
      expedienteId={expedienteId}
      onReasignado={recargar}
    />
  )
}
