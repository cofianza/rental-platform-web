/**
 * ReintentarEstudioForm — reintento de un estudio 'fallido' (o ejecución a mano
 * del que no arrancó solo tras la firma o el pago) con el documento
 * verificable/corregible en el lugar (la causa típica del fallo es una cédula
 * mal escrita o un tipo de documento no soportado). La central NO se elige
 * (CORR §2): la decide la cascada del motor, con DataCrédito como primaria.
 *
 * Compartido por EstudioEstadoCard (resumen) y EstudiosSection (tab Estudios).
 * El documento ya no se corrige aquí (BLQ §3.5): /ejecutar lo descarta, y el
 * del titular se corrige con «Corregir datos» (corrección ciega con la
 * fuente de verificación) y luego se reenvía el enlace. Solo el primer
 * apellido viaja como override.
 */

'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { IconLoader, IconMail, IconPencil, IconRefresh } from '@/components/icons'
import { estudioService } from '@/services/estudioService'
import { autorizacionService } from '@/services/autorizacionService'
import { ApiClientError } from '@/lib/api'
import { CorregirDocumentoModal } from '@/components/expedientes/CorregirDocumentoModal'
import { EVENTO_BLOQUEOS } from '@/components/expedientes/BloqueosPendientesBanner'
import { documento } from '@/components/contratos/v3/campos'

// Los mismos tipos que ofrece el asistente (TIPO_DOCUMENTO_OPTIONS). El
// pasaporte también se consulta (DataCrédito y TransUnion tienen código para
// él); PPT/PEP (A13, migrantes) solo DataCrédito. Antes el pasaporte se
// mostraba como «CC» y se le exigía el apellido de la Registraduría.
export type TipoDocEstudio = 'cc' | 'nit' | 'ce' | 'ppt' | 'pep' | 'ti' | 'pasaporte'

export function normalizeTipoDocEstudio(t?: string | null): TipoDocEstudio {
  const v = (t || '').toLowerCase()
  return v === 'cc' || v === 'nit' || v === 'ce' || v === 'ppt' || v === 'pep' || v === 'ti' || v === 'pasaporte'
    ? v
    : 'cc'
}

/**
 * Un estudio completado, condicionado y SIN score significa que el buró no
 * pudo evaluar a la persona (código 14 de DataCrédito, exclusiones de
 * CreditVision). No es un perfil marginal: es falta de información, y lo
 * resuelve el analista en la revisión manual (ya no se re-consulta a mano
 * «el otro buró», CORR §2).
 */
export function esCondicionadoSinInfo(estudio: {
  estado: string
  resultado?: string | null
  score?: number | null
  sin_centrales?: boolean
}): boolean {
  // Caso L (ninguna central respondió) no es falta de información del buró.
  // `null` = la API dice que no hubo puntaje. Si la API no envía el dato (undefined), no se puede afirmar eso.
  return estudio.estado === 'completado' && estudio.resultado === 'condicionado' && estudio.score === null && !estudio.sin_centrales
}

/**
 * Autorizado y listo pero nunca ejecutado: el arranque automático tras la
 * firma o el pago falló antes del lock (503 de pago, gate 8.4, documento) y el
 * timeline manda a ejecutarlo a mano. Mismos estados que la API acepta en
 * /ejecutar (ESTADOS_PERMITIDOS_EJECUCION), sin contar 'fallido'.
 */
export function esPendienteDeEjecutar(estudio: { estado: string }): boolean {
  return estudio.estado === 'formulario_completado' || estudio.estado === 'documentos_cargados'
}

/**
 * ¿Se puede relanzar este estudio? Compartido por la card del resumen y el
 * tab Estudios para que no se desincronicen.
 */
export function puedeRelanzarEstudio(estudio: { estado: string }): boolean {
  return estudio.estado === 'fallido' || esPendienteDeEjecutar(estudio)
}

/**
 * Propone el primer apellido a partir del nombre completo. En Colombia el
 * orden habitual es `Nombre1 [Nombre2] Apellido1 [Apellido2]`, así que con 4+
 * palabras el primer apellido es la antepenúltima y con 3 la penúltima.
 * Es solo una propuesta editable: DataCrédito lo contrasta contra la
 * Registraduría y basta un error para que la consulta falle con código 10.
 */
function proponerPrimerApellido(nombreCompleto?: string | null): string {
  const partes = (nombreCompleto || '').trim().split(/\s+/).filter(Boolean)
  if (partes.length === 0) return ''
  if (partes.length <= 2) return partes[partes.length - 1]
  if (partes.length === 3) return partes[1]
  return partes[partes.length - 2]
}

interface ReintentarEstudioFormProps {
  estudioId: string
  /** Documento actual del evaluado — se muestra para verificarlo. */
  persona?: {
    tipo_documento?: string | null
    numero_documento?: string | null
    /** Nombre completo — solo se usa para PROPONER el apellido si no viene. */
    nombre?: string | null
    /** Apellido ya separado. Si existe se usa tal cual (más fiable que derivarlo). */
    apellido?: string | null
  } | null
  /** true = titular (solo su documento se corrige desde aquí). */
  esTitular?: boolean
  /** Para corregir el documento y reenviar el enlace. Solo titular. */
  expedienteId?: string
  /** true cuando el estudio nunca se ejecutó (ver esPendienteDeEjecutar): el copy dice "ejecutar", no "reintentar". */
  esPrimeraEjecucion?: boolean
  /** Refresca la lista/card padre tras disparar el reintento. */
  onRetried?: () => void
}

export function ReintentarEstudioForm({
  estudioId,
  persona,
  esTitular = true,
  expedienteId,
  esPrimeraEjecucion = false,
  onRetried,
}: ReintentarEstudioFormProps) {
  const tipoDoc = normalizeTipoDocEstudio(persona?.tipo_documento)
  const numeroDoc = persona?.numero_documento?.trim() ?? ''
  const puedeCorregir = esTitular && !!expedienteId
  // undefined = cerrado; null = abierto sin conteo de correcciones.
  const [corregir, setCorregir] = useState<number | null | undefined>(undefined)
  // Si el apellido viene separado se usa tal cual; solo si no, se propone a
  // partir del nombre completo. En ambos casos queda editable: es lo que el
  // buró contrasta contra la Registraduría.
  const [primerApellido, setPrimerApellido] = useState(() => {
    const separado = persona?.apellido?.trim()
    if (separado) return separado.split(/\s+/)[0]
    return proponerPrimerApellido(persona?.nombre)
  })
  const [reintentando, setReintentando] = useState(false)
  // La persona firmó con otro documento: consultar el corregido exige que
  // vuelva a autorizar (Ley 1266), así que se ofrece enviarle el enlace.
  const [firmoOtroDocumento, setFirmoOtroDocumento] = useState(false)
  const [enviandoAutorizacion, setEnviandoAutorizacion] = useState(false)
  // Sin correcciones la API no guarda nada: solo cerraría el estudio.
  const [sinCorrecciones, setSinCorrecciones] = useState(false)

  // DataCrédito (la central primaria) valida el apellido contra la
  // Registraduría, y únicamente cuando el documento es CC.
  const requiereApellido = tipoDoc === 'cc'

  const abrirCorregir = async () => {
    if (!expedienteId) return
    const aut = await autorizacionService.getStatus(expedienteId).catch(() => null)
    if (aut?.correcciones_restantes === 0) {
      setSinCorrecciones(true)
      return
    }
    setCorregir(aut?.correcciones_restantes ?? null)
  }

  const handleReintentar = async () => {
    const apellido = primerApellido.trim()
    if (requiereApellido && apellido.length < 2) {
      toast.error('La central de riesgo requiere el primer apellido para validar la identidad')
      return
    }
    setReintentando(true)
    try {
      await estudioService.ejecutarEstudio(estudioId, {
        // SOLO cuando el campo está visible: el backend trata cualquier
        // primer_apellido como corrección explícita y lo sincroniza en
        // solicitantes.apellido. Mandarlo con el campo oculto (CE/TI) pisaba en silencio un apellido compuesto
        // ('Pérez García' → 'Pérez') que el gestor nunca vio ni tocó.
        ...(requiereApellido && apellido ? { primer_apellido: apellido } : {}),
      })
      toast.success(`${esPrimeraEjecucion ? 'Ejecutando' : 'Reintentando'} la consulta…`)
      onRetried?.()
    } catch (err) {
      const motivo =
        err instanceof ApiClientError && err.code === 'AUTORIZACION_PREVIA_REQUERIDA'
          ? (err.details as unknown as { motivo?: string } | undefined)?.motivo
          : undefined
      if (motivo === 'documento_distinto' && esTitular && expedienteId) setFirmoOtroDocumento(true)
      toast.error(
        err instanceof Error
          ? err.message
          : `No se pudo ${esPrimeraEjecucion ? 'ejecutar' : 'reintentar'} la consulta.`,
      )
      // Refrescar también al fallar: el backend pudo haber tomado el lock
      // antes de romperse, y sin esto la card seguiría con el estado anterior.
      onRetried?.()
    } finally {
      setReintentando(false)
    }
  }

  const handleEnviarAutorizacion = async () => {
    if (!expedienteId) return
    setEnviandoAutorizacion(true)
    try {
      await autorizacionService.enviarEnlace(expedienteId)
      window.dispatchEvent(new Event(EVENTO_BLOQUEOS))
      toast.success('Enviamos la nueva autorización. Cuando la persona la firme, reintente la consulta.')
      setFirmoOtroDocumento(false)
      onRetried?.()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo enviar la autorización.')
    } finally {
      setEnviandoAutorizacion(false)
    }
  }

  return (
    // Sin marco propio: va dentro de una sección de la tarjeta que lo contiene.
    <div>
      <p className="mb-2 text-sm text-gray-700">
        {esPrimeraEjecucion
          ? 'Verifique el documento antes de ejecutar la consulta'
          : 'Verifique el documento antes de reintentar'}
      </p>
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-end">
        <div className="flex-1 min-w-0 sm:min-w-[10rem]">
          <p className="mb-1 block text-xs font-medium text-gray-600">Documento</p>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex min-h-10 items-center px-3 py-2 rounded-lg border border-gray-200 bg-gray-50 text-sm tabular-nums text-gray-900">
              {documento(tipoDoc, numeroDoc || '—')}
            </span>
            {puedeCorregir && !sinCorrecciones && (
              <button
                type="button"
                onClick={abrirCorregir}
                disabled={reintentando}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-primary-700 hover:bg-primary-50 hover:text-primary-800 disabled:opacity-50"
              >
                <IconPencil size={14} />
                Corregir datos
              </button>
            )}
          </div>
        </div>
        {/* Solo CC: es el único caso en que DataCrédito contrasta el apellido
            contra Registraduría (código 10 si no coincide). */}
        {requiereApellido && (
          <div className="sm:w-52">
            <label htmlFor="reintentar-estudio-form-primer-apellido" className="mb-1 block text-xs font-medium text-gray-600">
              Primer apellido
            </label>
            <input id="reintentar-estudio-form-primer-apellido"
              type="text"
              value={primerApellido}
              onChange={(e) => setPrimerApellido(e.target.value)}
              placeholder="Como en la Registraduría"
              disabled={reintentando}
              maxLength={80}
              className="w-full min-h-10 px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 disabled:opacity-50"
            />
          </div>
        )}
        <button
          type="button"
          onClick={handleReintentar}
          disabled={reintentando || numeroDoc.length < 5}
          className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-lg bg-primary-700 px-4 text-sm font-semibold text-white transition-colors hover:bg-primary-800 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {reintentando ? <IconLoader size={16} className="animate-spin" /> : <IconRefresh size={16} />}
          {reintentando
            ? esPrimeraEjecucion
              ? 'Ejecutando…'
              : 'Reintentando…'
            : esPrimeraEjecucion
              ? 'Ejecutar consulta'
              : 'Reintentar consulta'}
        </button>
      </div>
      {sinCorrecciones && (
        <p className="text-xs text-gray-700 mt-2">
          Ya usó todas las correcciones del documento en este estudio. Si el documento sigue mal, cancele este
          estudio y cree uno nuevo.
        </p>
      )}
      <p className="mt-2 text-xs text-gray-600">
        Se consultan cédula de ciudadanía, cédula de extranjería, PPT, PEP y pasaporte.
        {requiereApellido
          ? ' La central de riesgo valida el primer apellido contra la Registraduría: debe ir solo el primero, sin el segundo.'
          : ''}
        {puedeCorregir
          ? ' Si el documento está mal, corríjalo y reenvíe el enlace: el prospecto debe autorizar con el dato correcto.'
          : ''}
      </p>
      {firmoOtroDocumento && (
        <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3">
          <p className="text-xs text-amber-900">
            La persona autorizó la consulta con otro documento. Para consultar este, tiene que volver a
            autorizar: reenvíele el enlace. La autorización anterior queda como registro.
          </p>
          <button
            type="button"
            onClick={handleEnviarAutorizacion}
            disabled={enviandoAutorizacion}
            className="mt-2 inline-flex min-h-10 items-center gap-2 rounded-lg border border-amber-300 bg-white px-3 text-sm font-semibold text-amber-900 transition-colors hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {enviandoAutorizacion ? <IconLoader size={16} className="animate-spin" /> : <IconMail size={16} />}
            {enviandoAutorizacion ? 'Enviando…' : 'Reenviar el enlace de autorización'}
          </button>
        </div>
      )}
      {corregir !== undefined && expedienteId && (
        <CorregirDocumentoModal
          isOpen
          onClose={() => setCorregir(undefined)}
          expedienteId={expedienteId}
          tipoActual={persona?.tipo_documento}
          numeroActual={numeroDoc}
          correccionesRestantes={corregir}
          onCorregido={onRetried}
        />
      )}
    </div>
  )
}
