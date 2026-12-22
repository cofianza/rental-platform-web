/**
 * Integración nuby: estados que reemplazan al panel entero (cargando, función
 * apagada, miembro que no es titular, fallo de carga) y las reglas en corto.
 */

'use client'

import { IconCheck, IconLock, IconPlug, IconRefresh } from '@/components/icons'
import { Skeleton, SkeletonText } from '@/components/ui/Skeleton'
import { CONTACTO_NUBY, textoHorasNuby } from '@/lib/integracionNuby'

const TARJETA = 'rounded-xl border border-gray-200 bg-white shadow-sm'

export function NubyCargando() {
  return (
    <div role="status" aria-live="polite" className={`${TARJETA} space-y-4 p-4 sm:p-6`}>
      <span className="sr-only">Cargando la conexión con nuby…</span>
      <Skeleton className="h-5 w-1/2" />
      <SkeletonText lineas={3} />
      <Skeleton className="h-10 w-40" />
    </div>
  )
}

/** La función está apagada en la plataforma: sin formulario. */
export function NubyNoDisponible({ esAdmin = false }: { esAdmin?: boolean }) {
  return (
    <div className={`${TARJETA} px-4 py-10 text-center sm:px-6`}>
      <IconPlug size={32} className="mx-auto mb-3 text-gray-500" />
      <h2 className="text-base font-semibold text-gray-900">{esAdmin ? 'La conexión con nuby no está disponible para esta inmobiliaria' : 'La conexión con nuby no está disponible'}</h2>
      <p className="mx-auto mt-1 max-w-md text-sm text-gray-600">
        {esAdmin
          ? 'Puede que otro administrador la haya apagado o que esté apagada en toda la plataforma. Recargue la página para ver cómo quedó; si sigue encendida, avísele al equipo técnico.'
          : `Cofianza la habilita inmobiliaria por inmobiliaria. Si la necesita, escríbanos ${CONTACTO_NUBY}.`}
      </p>
    </div>
  )
}

/** Solo el titular conecta y gestiona nuby; al resto del equipo la API le responde 403. */
export function NubySoloTitular() {
  return (
    <div className={`${TARJETA} px-4 py-10 text-center sm:px-6`}>
      <IconLock size={32} className="mx-auto mb-3 text-gray-500" />
      <h2 className="text-base font-semibold text-gray-900">La conexión con nuby la gestiona el titular</h2>
      <p className="mx-auto mt-1 max-w-md text-sm text-gray-600">
        Solo el titular de la inmobiliaria puede conectarla, cambiarla o desconectarla.
      </p>
    </div>
  )
}

export function NubyErrorCarga({ mensaje, onReintentar }: { mensaje: string; onReintentar: () => void }) {
  return (
    <div role="alert" className="rounded-xl border border-red-200 bg-white p-6 text-center shadow-sm sm:p-8">
      <p className="mb-3 text-sm text-red-700">{mensaje}</p>
      <button
        type="button"
        onClick={onReintentar}
        className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-red-300 bg-white px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-50"
      >
        <IconRefresh size={16} /> Reintentar
      </button>
    </div>
  )
}

// Las reglas van en dos grupos cortos: juntas eran una lista larga a 390 px.
const gruposDeReglas = (fotosPorInmueble: number, horasParaRetirar: number) => [
  {
    titulo: 'Qué se trae',
    reglas: [
      'Los que en nuby figuran arrendados o inactivos no se crean en Cofianza; entran cuando vuelvan a estar «Activa».',
      'Los inmuebles nuevos entran sin publicar en la vitrina.',
      'El asesor que tenga el inmueble en nuby queda como responsable en Cofianza si su correo es el de un miembro de su equipo, salvo que alguien haya asignado otro responsable a mano.',
      `Las fotos se copian una sola vez (hasta ${fotosPorInmueble} por inmueble) y solo si el inmueble no tiene fotos en Cofianza. Los cambios de fotos en nuby no se traen, y una foto traída de nuby que se borre en Cofianza no vuelve.`,
      'Cofianza solo lee: no escribe nada en nuby.',
    ],
  },
  {
    titulo: 'Qué pasa después',
    reglas: [
      'Los datos se cambian en nuby: lo que se edite en Cofianza en un inmueble que viene de nuby se reemplaza en una copia siguiente.',
      'Un inmueble con estudio en curso, contrato o cartera migrada en Cofianza no se toca: sus datos y su estado se quedan como están. Si tiene un estudio abierto pero no tiene reserva, contrato ni cartera migrada en curso, y nuby ya no lo tiene «Activa», solo sale de la vitrina.',
      'Si en nuby un inmueble pasa a arrendado, inactivo o vendido, en Cofianza queda inactivo (no disponible) y sale de la vitrina; vuelve a estar disponible cuando nuby lo reactive, salvo que una persona lo haya eliminado en Cofianza. Cofianza nunca publica por su cuenta.',
      `Si un inmueble deja de aparecer en nuby, sale de la vitrina cuando dos revisiones completas seguidas, con al menos ${textoHorasNuby(horasParaRetirar)} entre una y otra, lo confirman. Nunca se borra.`,
    ],
  },
]

/**
 * Las reglas de la copia, en corto. Que la copia automática está apagada lo
 * dice la tarjeta de la conexión: aquí no se repite.
 */
export function ReglasNuby({
  sincronizacionAutomatica,
  fotosPorInmueble,
  horasParaRetirar,
}: {
  sincronizacionAutomatica: boolean
  fotosPorInmueble: number
  /** Horas sin aparecer en nuby tras las que se retira de la vitrina (lo dice la API). */
  horasParaRetirar: number
}) {
  return (
    <section className={`${TARJETA} p-4 sm:p-6`}>
      <h2 className="text-sm font-semibold text-gray-900">Cómo funciona la copia</h2>
      <p className="mt-1 text-sm text-gray-600">
        Cofianza trae los inmuebles en arriendo que están en estado «Activa» en nuby
        {sincronizacionAutomatica
          ? ': copia sola lo modificado cada 3 horas y revisa el inventario completo una vez al día.'
          : ', cada vez que se pulsa «Copiar ahora».'}
      </p>
      <div className="mt-4 grid grid-cols-1 gap-x-8 gap-y-4 sm:grid-cols-2">
        {gruposDeReglas(fotosPorInmueble, horasParaRetirar).map((grupo) => (
          <div key={grupo.titulo}>
            <h3 className="text-sm font-medium text-gray-900">{grupo.titulo}</h3>
            <ul className="mt-2 space-y-2">
              {grupo.reglas.map((regla) => (
                <li key={regla} className="flex items-start gap-2 text-sm text-gray-700">
                  <IconCheck size={16} className="mt-0.5 shrink-0 text-primary-700" />
                  <span>{regla}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  )
}
