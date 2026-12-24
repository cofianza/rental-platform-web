'use client'

import Link from 'next/link'
import { Modal } from '@/components/ui/Modal'
import { IconArrowRight, IconChevronDown } from '@/components/icons'
import type { IAuditLog } from '@/types/bitacora'

interface BitacoraDetailModalProps {
  log: IAuditLog | null
  onClose: () => void
}

const fechaCompleta = (iso: string) =>
  new Date(iso).toLocaleString('es-CO', {
    timeZone: 'America/Bogota',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
  })

function Fila({ etiqueta, children }: { etiqueta: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 border-b border-gray-100 py-2 last:border-0 sm:flex-row sm:gap-4">
      <dt className="shrink-0 text-sm text-gray-500 sm:w-44">{etiqueta}</dt>
      <dd className="min-w-0 flex-1 whitespace-pre-line break-words text-sm text-gray-900">{children}</dd>
    </div>
  )
}

function Seccion({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="mt-5">
      <h3 className="mb-1 text-sm font-semibold text-gray-900">{titulo}</h3>
      {children}
    </section>
  )
}

export function BitacoraDetailModal({ log, onClose }: BitacoraDetailModalProps) {
  if (!log) return null

  const tecnicos = { accion: log.accion, entidad: log.entidad, entidad_id: log.entidad_id, detalle: log.detalle }

  return (
    <Modal isOpen onClose={onClose} title={log.accion_texto} description={fechaCompleta(log.created_at)} size="lg" closeOnBackdrop>
      <dl>
        <Fila etiqueta="Quién">
          {log.actor.texto}
          {log.actor.detalle && <span className="text-gray-500"> · {log.actor.detalle}</span>}
        </Fila>
        <Fila etiqueta="Sobre qué">
          {log.registro?.ruta ? (
            <Link href={log.registro.ruta} onClick={onClose} className="font-medium text-primary-700 hover:underline">
              {log.registro.texto}
            </Link>
          ) : (
            (log.registro?.texto ?? log.entidad_texto)
          )}
        </Fila>
        {log.ip && <Fila etiqueta="Dirección IP">{log.ip}</Fila>}
      </dl>

      {log.cambios.length > 0 && (
        <Seccion titulo="Qué cambió">
          <dl>
            {log.cambios.map((c, i) => (
              <Fila key={`${c.campo}-${i}`} etiqueta={c.campo}>
                <span className="text-gray-500">
                  <span className="sr-only">Antes: </span>
                  {c.antes ?? 'Sin dato'}
                </span>
                <IconArrowRight size={14} className="mx-2 inline text-gray-400" />
                <span className="font-medium">
                  <span className="sr-only">Después: </span>
                  {c.despues ?? 'Sin dato'}
                </span>
              </Fila>
            ))}
          </dl>
        </Seccion>
      )}

      {log.datos.length > 0 && (
        <Seccion titulo="Detalle">
          <dl>
            {log.datos.map((d, i) => (
              <Fila key={`${d.etiqueta}-${i}`} etiqueta={d.etiqueta}>
                {d.valor}
              </Fila>
            ))}
          </dl>
        </Seccion>
      )}

      <details className="group mt-5">
        <summary className="flex min-h-10 cursor-pointer list-none items-center gap-1 text-sm font-medium text-gray-600 hover:text-gray-900 [&::-webkit-details-marker]:hidden">
          Datos técnicos
          <IconChevronDown size={16} className="transition-transform group-open:rotate-180" />
        </summary>
        <pre className="max-h-64 overflow-auto rounded-lg border border-gray-200 bg-gray-50 p-3 text-xs text-gray-700">{JSON.stringify(tecnicos, null, 2)}</pre>
      </details>
    </Modal>
  )
}
