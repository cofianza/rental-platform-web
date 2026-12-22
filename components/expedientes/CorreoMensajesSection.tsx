/**
 * CorreoMensajesSection — qué pasó con cada correo del estudio: entregado,
 * demorado, rebotado o no enviado. El estado lo actualiza el aviso de Resend.
 */

'use client'

import { useCallback, useEffect, useState } from 'react'
import { IconAlertTriangle, IconCheck, IconClock, IconMail, IconRefresh } from '@/components/icons'
import { formatDateTime } from '@/lib/constants'
import { expedienteService, type ICorreoMensaje } from '@/services/expedienteService'
import { SkeletonText } from '@/components/ui/Skeleton'

/** El motivo llega en inglés del servidor de correo: la frase útil va primero y el detalle aparte. */
function motivoFallo(m: ICorreoMensaje): string {
  const tipo = (m.error_tipo ?? '').toLowerCase()
  if (m.estado === 'spam') return 'La persona lo marcó como correo no deseado.'
  if (tipo.startsWith('no aceptado') || tipo.startsWith('falló'))
    return 'No salió de Cofianza (falla del servicio de correo). Avise a soporte y, mientras tanto, contacte a la persona por otro canal.'
  if (tipo.startsWith('suprimido') || tipo.includes('suppress'))
    return 'No se envió: esta dirección rebotó antes o marcó un correo como no deseado. Confirme el correo con la persona.'
  if (tipo.startsWith('permanent'))
    return 'El servidor de correo de la persona lo rechazó de forma definitiva (dirección inexistente o filtro antispam). Confirme el correo con la persona o pídale autorizar a Cofianza en su filtro.'
  if (tipo.startsWith('transient'))
    return 'El servidor de correo de la persona lo rechazó (antispam o buzón lleno). Pídale revisar su buzón, o use otro correo u otro canal.'
  return 'No se pudo entregar. Contacte a la persona por otro canal.'
}

const ESTADO: Record<string, { texto: string; clase: string } | undefined> = {
  aceptado: { texto: 'En camino', clase: 'text-gray-600' },
  enviado: { texto: 'Enviado', clase: 'text-gray-600' },
  demorado: { texto: 'Demorado', clase: 'text-amber-700' },
  entregado: { texto: 'Entregado', clase: 'text-primary-700' },
  rebotado: { texto: 'Rebotado', clase: 'text-red-700' },
  fallido: { texto: 'No enviado', clase: 'text-red-700' },
  spam: { texto: 'Marcado como no deseado', clase: 'text-red-700' },
}
/** Un estado que la web todavía no conoce no puede tumbar la sección. */
const ESTADO_DESCONOCIDO = { texto: 'Sin confirmar', clase: 'text-gray-600' }
const CON_PROBLEMA = new Set(['rebotado', 'fallido', 'spam'])

export function CorreoMensajesSection({ expedienteId }: { expedienteId: string }) {
  const [correos, setCorreos] = useState<ICorreoMensaje[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)

  const cargar = useCallback(async () => {
    setLoading(true)
    try {
      setCorreos(await expedienteService.getCorreos(expedienteId))
      setError(false)
    } catch {
      setError(true)
    } finally {
      setLoading(false)
    }
  }, [expedienteId])

  useEffect(() => {
    cargar()
  }, [cargar])

  return (
    <section className="mb-6 rounded-lg border border-gray-200">
      <div className="flex items-center gap-2 border-b border-gray-200 px-4 py-3">
        <IconMail size={16} className="text-gray-500" />
        <h3 className="text-sm font-semibold text-gray-900">Correos</h3>
      </div>
      {loading && correos.length === 0 ? (
        <div role="status" className="space-y-3 p-4">
          <span className="sr-only">Cargando correos…</span>
          <SkeletonText lineas={3} />
        </div>
      ) : error ? (
        <div className="p-4 text-center">
          <p className="text-sm text-red-700">No pudimos cargar los correos.</p>
          <button
            onClick={cargar}
            className="mt-2 inline-flex min-h-10 items-center gap-1.5 text-sm font-medium text-primary-700 hover:text-primary-800"
          >
            <IconRefresh size={14} />
            Reintentar
          </button>
        </div>
      ) : correos.length === 0 ? (
        <p className="p-4 text-sm text-gray-500">No hay correos registrados para este estudio. Aquí aparecen los enviados desde el 11 de diciembre de 2026; algunos avisos automáticos pueden no figurar.</p>
      ) : (
        <ul className="divide-y divide-gray-100">
          {correos.map((m) => {
            const estado = ESTADO[m.estado] ?? ESTADO_DESCONOCIDO
            const hora = m.fallido_en ?? m.entregado_en ?? m.enviado_en
            const problema = CON_PROBLEMA.has(m.estado)
            return (
              <li key={m.id} className="flex items-start gap-3 px-4 py-3">
                {problema ? (
                  <IconAlertTriangle size={16} className="mt-0.5 shrink-0 text-red-600" />
                ) : m.estado === 'entregado' ? (
                  <IconCheck size={16} className="mt-0.5 shrink-0 text-primary-600" />
                ) : (
                  <IconClock size={16} className="mt-0.5 shrink-0 text-gray-400" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="break-words text-sm text-gray-900">{m.asunto || 'Correo'}</p>
                  <p className="break-words text-xs text-gray-500">
                    {m.destino_mascara ? `${m.destino_mascara} · ` : ''}
                    {formatDateTime(hora)}
                  </p>
                  {problema && (
                    <>
                      <p className="mt-0.5 text-xs text-red-700">{motivoFallo(m)}</p>
                      {(m.error_tipo || m.error_detalle) && (
                        <p className="break-words text-xs text-gray-500">
                          Detalle técnico: {[m.error_tipo, m.error_detalle].filter(Boolean).join(' · ')}
                        </p>
                      )}
                    </>
                  )}
                </div>
                <span className={`shrink-0 text-xs font-medium ${estado.clase}`}>{estado.texto}</span>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
