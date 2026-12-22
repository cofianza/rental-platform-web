'use client'

/**
 * Tareas de inventario del inmueble (módulo de inventario v1.1, numerales 9.1, 9.2 y 10.1). La API las crea al
 * registrar el inmueble (captación), con el contrato firmado (entrada) y antes del fin de cada período o al registrar la
 * terminación (salida), y las da por hechas cuando se cierra un inventario de ese tipo. Aquí la inmobiliaria asigna
 * el responsable, marca «No aplica» con su motivo o reabre una marcada así. Sin tareas, la sección no aparece.
 */

import { useId, useState } from 'react'
import { toast } from 'sonner'
import { IconCalendar, IconClipboardList, IconUser } from '@/components/icons'
import { Button } from '@/components/ui/Button'
import { MotivoDialog } from '@/components/ui/MotivoDialog'
import { useTareasInmueble } from '@/hooks/useTareasInventario'
import {
  COLOR_SITUACION_TAREA,
  NOMBRE_SITUACION_TAREA,
  textoOrigen,
  textoPlazo,
  tituloTarea,
} from '@/lib/inventario/tareas'
import { cn } from '@/lib/utils'
import type { IPersonaInventario, ITareaInventario } from '@/types/inventario'

interface Props {
  inmuebleId: string
  /** El asesor de la inmobiliaria (no quien solo consulta): asigna, marca «No aplica» y reabre. */
  puedeGestionar: boolean
}

export function TareasInventarioSection({ inmuebleId, puedeGestionar }: Props) {
  const t = useTareasInmueble(inmuebleId, puedeGestionar)
  const [noAplica, setNoAplica] = useState<ITareaInventario | null>(null)

  if (t.cargando && t.tareas.length === 0) return null
  if (t.error && t.tareas.length === 0) {
    return (
      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-gray-700">
        No pudimos cargar las tareas de inventario.
        <button
          type="button"
          onClick={() => void t.cargar()}
          className="inline-flex min-h-10 items-center font-medium text-primary-700 underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
        >
          Reintentar
        </button>
      </p>
    )
  }
  if (t.tareas.length === 0) return null

  const aplicar = async (tarea: ITareaInventario, cambio: Parameters<typeof t.cambiar>[1], hecho: string) => {
    try {
      await t.cambiar(tarea.id, cambio)
      toast.success(hecho)
      return true
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo guardar el cambio. Intente de nuevo.')
      return false
    }
  }

  return (
    <section aria-labelledby="titulo-tareas-inventario" className="space-y-3">
      <div>
        <h3 id="titulo-tareas-inventario" className="text-sm font-medium text-gray-900">
          Tareas de inventario
        </h3>
        <p className="mt-0.5 text-sm text-gray-600">
          Se crean al registrar el inmueble, al firmar el contrato, antes del fin de cada período del contrato y al
          registrarse su terminación. El plazo es para iniciar el inventario; la tarea se da por hecha al cerrarlo.
          {puedeGestionar && t.tareas.some((x) => x.estado === 'pendiente') && (
            <>
              {' '}
              {t.tareas.some((x) => x.estado === 'pendiente' && x.en_curso) ? 'Siga con el que está en captura, en' : 'Inícielo en'}{' '}
              <a
                href="#titulo-inventarios"
                className="font-medium text-primary-700 underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
              >
                Inventarios, más abajo
              </a>
              .
            </>
          )}
        </p>
      </div>
      <ul className="divide-y divide-gray-200 rounded-lg border border-gray-200">
        {t.tareas.map((tarea) => (
          <FilaTarea
            key={tarea.id}
            tarea={tarea}
            puedeGestionar={puedeGestionar}
            responsables={t.responsables}
            cargandoResponsables={t.cargandoResponsables}
            errorResponsables={t.errorResponsables}
            onReintentarResponsables={() => void t.cargarResponsables()}
            ocupada={t.cambiando.has(tarea.id)}
            onResponsable={(id) =>
              void aplicar(tarea, { accion: 'responsable', responsable_perfil_id: id }, id ? 'Responsable asignado.' : 'La tarea quedó sin responsable.')
            }
            onNoAplica={() => setNoAplica(tarea)}
            onReabrir={() => void aplicar(tarea, { accion: 'reabrir' }, 'La tarea quedó pendiente otra vez.')}
          />
        ))}
      </ul>

      {noAplica && (
        <MotivoDialog
          isOpen
          onClose={() => setNoAplica(null)}
          title={`${tituloTarea(noAplica)}: no aplica`}
          descripcion="La tarea se cierra sin inventario y queda registrado el motivo. Si se equivoca, puede reabrirla."
          label="Por qué no aplica"
          placeholder="Ej.: el propietario no entregó el inmueble a la inmobiliaria."
          confirmLabel="Marcar «No aplica»"
          minLength={3}
          isLoading={t.cambiando.has(noAplica.id)}
          onConfirm={async (motivo) => {
            // Si no se guardó, el diálogo conserva lo escrito.
            const ok = await aplicar(noAplica, { accion: 'no_aplica', motivo: motivo.trim() }, 'Tarea marcada «No aplica».')
            if (ok) setNoAplica(null)
            return ok
          }}
        />
      )}
    </section>
  )
}

function FilaTarea({
  tarea,
  puedeGestionar,
  responsables,
  cargandoResponsables,
  errorResponsables,
  onReintentarResponsables,
  ocupada,
  onResponsable,
  onNoAplica,
  onReabrir,
}: {
  tarea: ITareaInventario
  puedeGestionar: boolean
  responsables: IPersonaInventario[]
  cargandoResponsables: boolean
  errorResponsables: string | null
  onReintentarResponsables: () => void
  ocupada: boolean
  onResponsable: (id: string | null) => void
  onNoAplica: () => void
  onReabrir: () => void
}) {
  const idSelect = useId()
  const pendiente = tarea.estado === 'pendiente'
  // La persona asignada sigue en la lista aunque ya no pueda ser responsable (p. ej. salió del equipo).
  const opciones =
    tarea.responsable && !responsables.some((r) => r.id === tarea.responsable!.id) ? [tarea.responsable, ...responsables] : responsables
  const eligeResponsable = puedeGestionar && pendiente && !errorResponsables

  return (
    <li className="space-y-2 px-4 py-3">
      <div className="flex flex-wrap items-center gap-2">
        <IconClipboardList className="h-4 w-4 shrink-0 text-gray-500" aria-hidden />
        <span className="text-sm font-medium text-gray-900">{tituloTarea(tarea)}</span>
        <span className={cn('rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset', COLOR_SITUACION_TAREA[tarea.situacion])}>
          {NOMBRE_SITUACION_TAREA[tarea.situacion]}
        </span>
        {pendiente && tarea.en_curso && (
          <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800 ring-1 ring-inset ring-amber-200">
            En captura
          </span>
        )}
      </div>
      <p className="flex items-start gap-1.5 text-xs text-gray-600">
        <IconCalendar className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
        <span>
          {textoOrigen(tarea)} · {textoPlazo(tarea)}
        </span>
      </p>
      {tarea.estado === 'no_aplica' && tarea.motivo_no_aplica && (
        <p className="break-words text-xs text-gray-600">
          <span className="font-medium text-gray-700">Motivo:</span> {tarea.motivo_no_aplica}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        {eligeResponsable ? (
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <label htmlFor={idSelect} className="text-xs font-medium text-gray-700">
              Responsable
            </label>
            <select
              id={idSelect}
              value={tarea.responsable?.id ?? ''}
              disabled={ocupada || cargandoResponsables}
              onChange={(e) => onResponsable(e.target.value || null)}
              className="min-h-10 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-base text-gray-900 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/30 disabled:opacity-60 sm:w-56 sm:text-sm"
            >
              <option value="">Sin responsable</option>
              {opciones.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nombre}
                </option>
              ))}
            </select>
          </div>
        ) : (
          <p className="flex flex-wrap items-center gap-x-1.5 text-xs text-gray-600">
            <IconUser className="h-3.5 w-3.5 shrink-0" aria-hidden />
            {tarea.responsable ? `Responsable: ${tarea.responsable.nombre}` : 'Sin responsable'}
            {puedeGestionar && pendiente && errorResponsables && (
              <>
                <span>· No pudimos cargar las personas del equipo.</span>
                <button
                  type="button"
                  onClick={onReintentarResponsables}
                  className="inline-flex min-h-10 items-center font-medium text-primary-700 underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
                >
                  Reintentar
                </button>
              </>
            )}
          </p>
        )}
        {puedeGestionar && pendiente && (
          <Button variante="secondary" tamano="sm" className="min-h-10" onClick={onNoAplica} disabled={ocupada}>
            Marcar «No aplica»
          </Button>
        )}
        {puedeGestionar && tarea.estado === 'no_aplica' && tarea.reabrible && (
          <Button variante="secondary" tamano="sm" className="min-h-10" onClick={onReabrir} disabled={ocupada}>
            {ocupada ? 'Reabriendo…' : 'Reabrir'}
          </Button>
        )}
      </div>
    </li>
  )
}
