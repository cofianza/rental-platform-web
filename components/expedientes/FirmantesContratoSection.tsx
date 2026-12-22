'use client'

/**
 * Panel de progreso de firma multi-parte de un contrato.
 * Muestra las partes (arrendatario / arrendador / Cofianza) en su orden de
 * firma, con el estado de cada una, una barra de progreso y auto-refresco
 * mientras haya firmas pendientes (se actualiza solo cuando llega el webhook de
 * Auco). Si el contrato no tiene firmantes (flujo de un solo firmante / firma
 * multi-parte desactivada), no renderiza nada.
 */

import { useUsuarioVista } from '@/components/expedientes/VerComo'
import { esRolInterno } from '@/components/expedientes/textoVisible'
import { useEffect, useState, useCallback, useRef } from 'react'
import { toast } from 'sonner'
import { IconLoader, IconUser, IconBuilding2, IconShieldCheck, IconCheck, IconClock, IconRefresh, IconWhatsapp, IconMail, IconAlertTriangle } from '@/components/icons'
import { firmaService } from '@/services/firmaService'
import { contratoService } from '@/services/contratoService'
import { formatDate, formatDateTime } from '@/lib/constants'
import { VerificacionIdentidadFirma } from './VerificacionIdentidadFirma'
import type { IContratoFirmante, ISolicitudFirma, RolFirmante, EstadoSolicitudFirma, IVerificacionIdentidad } from '@/types/firma'
import { Skeleton } from '@/components/ui/Skeleton'

const ROL_META: Record<RolFirmante, { label: string; icon: typeof IconUser }> = {
  arrendatario: { label: 'Arrendatario', icon: IconUser },
  arrendador: { label: 'Arrendador', icon: IconBuilding2 },
  cofianza: { label: 'Cofianza', icon: IconShieldCheck },
}

const ESTADO_STYLES: Record<EstadoSolicitudFirma, { label: string; bg: string; text: string }> = {
  pendiente: { label: 'Pendiente', bg: 'bg-gray-100', text: 'text-gray-700' },
  enviado: { label: 'Enviado · esperando firma', bg: 'bg-blue-100', text: 'text-blue-700' },
  abierto: { label: 'Abrió el enlace', bg: 'bg-amber-100', text: 'text-amber-700' },
  otp_validado: { label: 'Código verificado', bg: 'bg-purple-100', text: 'text-purple-700' },
  firmado: { label: 'Firmado', bg: 'bg-green-100', text: 'text-green-700' },
  expirado: { label: 'Expirado', bg: 'bg-red-100', text: 'text-red-700' },
  cancelado: { label: 'Rechazado', bg: 'bg-red-100', text: 'text-red-700' },
  bloqueado: { label: 'Bloqueado · Cofianza lo desbloquea', bg: 'bg-amber-100', text: 'text-amber-800' },
}

// Botón de 40 px, el mismo de las filas de Documentos y Contratos.
const BOTON =
  'inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg px-3 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-50'

// Cada cuánto re-consultamos el estado de las firmas mientras haya pendientes.
const POLL_MS = 15000

export function FirmantesContratoSection({
  contratoId,
  canManage = false,
  enFirma = false,
  onAllSigned,
  onFirmantesLoaded,
}: {
  contratoId: string
  /** Habilita el botón "Enviar recordatorio" (inmobiliaria/propietario/admin). */
  canManage?: boolean
  /** El contrato sigue en «Enviado a firma»: si el proceso venció o lo rechazaron, se ofrece reenviarlo. */
  enFirma?: boolean
  /** Se dispara (una vez) cuando todas las partes quedan firmadas, para que el
   *  padre refresque el estado del contrato (badge "Enviado a Firma" → "Firmado"). */
  onAllSigned?: () => void
  /** Reporta al padre cuántos firmantes multi-parte tiene el contrato (0 = flujo
   *  de un solo firmante). El padre lo usa para ocultar la sección legacy
   *  "Solicitudes de Firma" cuando hay multi-parte. */
  onFirmantesLoaded?: (total: number) => void
}) {
  // Cofianza conserva el nombre del proveedor de firma; la agencia lo lee sin él.
  const interno = esRolInterno(useUsuarioVista()?.rol)
  const [firmantes, setFirmantes] = useState<IContratoFirmante[]>([])
  // Adenda 2 §9: verificación de identidad del arrendatario antes del sobre.
  const [verificaciones, setVerificaciones] = useState<IVerificacionIdentidad[]>([])
  // Solicitud-sobre activa del contrato: la usamos para mandar el recordatorio.
  // Auco re-notifica a las partes pendientes (no crea documento → SIN costo).
  const [solicitud, setSolicitud] = useState<ISolicitudFirma | null>(null)
  // No se pudieron leer los sobres: no se sabe si el proceso sigue vivo.
  const [errorSobres, setErrorSobres] = useState(false)
  const [enviandoRecordatorio, setEnviandoRecordatorio] = useState(false)
  const [reenviando, setReenviando] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)

  // El callback del padre puede cambiar de identidad en cada render; lo guardamos
  // en ref para no meterlo en deps de `cargar` (evitaría loops de refetch).
  const onFirmantesLoadedRef = useRef(onFirmantesLoaded)
  onFirmantesLoadedRef.current = onFirmantesLoaded

  // `silencioso` = no mostramos el spinner grande (para el auto-poll y el botón).
  const cargar = useCallback(async (silencioso = false) => {
    if (silencioso) setRefreshing(true)
    else setIsLoading(true)
    try {
      const [{ firmantes: fs, verificaciones: vs }, sols] = await Promise.all([
        firmaService.listarFirmantes(contratoId),
        firmaService.listarPorContrato(contratoId).catch(() => null),
      ])
      setFirmantes(fs)
      setVerificaciones(vs)
      // Con verificación en curso tampoco va la sección legacy de un firmante.
      onFirmantesLoadedRef.current?.(fs.length + vs.length)
      // Sobre aún en proceso (no firmado/expirado/cancelado, y dentro de su
      // plazo aunque el aviso de Auco no haya llegado) → recordable.
      setErrorSobres(sols === null)
      setSolicitud(
        (sols ?? []).find((s) => !['firmado', 'expirado', 'cancelado'].includes(s.estado) && Date.parse(s.token_expiracion) > Date.now()) ?? null,
      )
    } catch {
      // Silencioso: si el contrato no es multi-parte, no hay panel que mostrar.
      if (!silencioso) {
        setFirmantes([])
        setVerificaciones([])
        onFirmantesLoadedRef.current?.(0)
      }
    } finally {
      setIsLoading(false)
      setRefreshing(false)
    }
  }, [contratoId])

  useEffect(() => {
    cargar()
  }, [cargar])

  // El botón pregunta a Auco (no solo a la base): recupera una firma cuyo aviso
  // se perdió. Si la consulta falla (p. ej. un usuario de solo lectura), igual relee.
  const [consultandoAuco, setConsultandoAuco] = useState(false)
  const actualizarDesdeAuco = async () => {
    setConsultandoAuco(true)
    try {
      await firmaService.actualizarFirmantes(contratoId).catch(() => undefined)
      await cargar(true)
    } finally {
      setConsultandoAuco(false)
    }
  }

  const firmados = firmantes.filter((f) => f.estado === 'firmado').length
  const total = firmantes.length
  const todasFirmaron = total > 0 && firmados === total
  const pendientes = total > 0 && !todasFirmaron
  const identidadPendiente = verificaciones.some((v) => v.estado === 'pendiente')
  // contratos-firma-2: el proceso venció o una parte lo rechazó y el contrato sigue en firma.
  const sinProceso = enFirma && !isLoading && pendientes && !solicitud && !identidadPendiente && !errorSobres
  const rechazo = firmantes.some((f) => f.estado === 'cancelado')

  // Auto-refresco mientras haya firmas (o la verificación de identidad)
  // pendientes: cuando llega el webhook de Auco o el arrendatario confirma su
  // identidad, la BD cambia y el panel se actualiza solo. Con la pestaña oculta
  // no se pregunta (una firma tarda días); al volver a ella se pregunta enseguida.
  const enCurso = (pendientes && !sinProceso) || identidadPendiente
  const enCursoRef = useRef(enCurso)
  enCursoRef.current = enCurso
  useEffect(() => {
    if (!enCurso) return
    const preguntar = () => {
      if (enCursoRef.current && !document.hidden) cargar(true)
    }
    const id = setInterval(preguntar, POLL_MS)
    document.addEventListener('visibilitychange', preguntar)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', preguntar)
    }
  }, [enCurso, cargar])

  // Cuando todas firman, avisamos al padre (una vez) para que refresque el
  // estado del contrato.
  const allSignedFiredRef = useRef(false)
  useEffect(() => {
    if (todasFirmaron && !allSignedFiredRef.current) {
      allSignedFiredRef.current = true
      onAllSigned?.()
    }
  }, [todasFirmaron, onAllSigned])

  const handleRecordatorio = async () => {
    if (!solicitud) return
    setEnviandoRecordatorio(true)
    try {
      // reenviarSolicitud → Auco sendReminder sobre el sobre ya creado: recuerda
      // a las partes pendientes. NO crea documento, así que NO gasta créditos.
      await firmaService.reenviarSolicitud(solicitud.id)
      toast.success('Recordatorio enviado a las partes pendientes')
      cargar(true)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo enviar el recordatorio')
    } finally {
      setEnviandoRecordatorio(false)
    }
  }
  const recordatoriosAgotados = !!solicitud && solicitud.envios_realizados >= solicitud.max_envios

  // Un proceso nuevo con plazo nuevo (el recordatorio no revive uno vencido).
  const handleReenviar = async () => {
    setReenviando(true)
    try {
      const res = await contratoService.enviarAFirma(contratoId)
      toast.success(res.message)
      cargar(true)
    } catch (err) {
      const message = err instanceof Error ? err.message : 'No se pudo reenviar a firma'
      // Todas las partes ya habían firmado (el aviso de Auco se perdió): quedó
      // firmado. Se recargan el panel y la página del contrato.
      if ((err as { code?: string }).code === 'CONTRATO_YA_FIRMADO') {
        toast.info(message)
        cargar(true)
        onAllSigned?.()
      } else {
        toast.error(message)
      }
    } finally {
      setReenviando(false)
    }
  }

  const identidad = verificaciones.length > 0 && (
    <VerificacionIdentidadFirma
      contratoId={contratoId}
      verificaciones={verificaciones}
      hayFirmantes={total > 0}
      canManage={canManage}
      onChange={() => cargar(true)}
    />
  )

  // Sin firmantes registrados → flujo de un solo firmante: no mostramos nada,
  // salvo la verificación de identidad que va antes del sobre (Adenda 2 §9).
  if (!isLoading && total === 0) {
    return identidad ? <div className="bg-white rounded-xl border border-gray-200 p-4 mb-4">{identidad}</div> : null
  }

  const pct = total > 0 ? Math.round((firmados / total) * 100) : 0

  // 4.3 — Cada firmante recibe SU propio código (OTP) por WhatsApp en su número.
  // Detectamos números repetidos entre firmantes: si dos comparten número, no
  // queda claro a quién llegó cada código (fue la confusión del reporte 4.3).
  const normTel = (t?: string | null) => (t ? t.replace(/\D/g, '') : '')
  const telFreq = firmantes.reduce<Record<string, number>>((acc, f) => {
    const k = normTel(f.telefono)
    if (k) acc[k] = (acc[k] ?? 0) + 1
    return acc
  }, {})
  const telsDuplicados = new Set(
    Object.entries(telFreq).filter(([, n]) => n > 1).map(([k]) => k),
  )

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-4 sm:p-5 mb-4">
      <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h4 className="text-base font-semibold text-gray-900">Firmantes del contrato</h4>
          {!isLoading && (
            <p className={`mt-0.5 text-sm ${todasFirmaron ? 'text-green-800' : 'text-gray-600'}`}>
              <span className="font-semibold tabular-nums">{firmados} de {total}</span> firmaron
              {pendientes && solicitud && (
                <span className="text-gray-600"> · plazo hasta el {formatDate(solicitud.token_expiracion)}</span>
              )}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => { void actualizarDesdeAuco() }}
            disabled={refreshing || consultandoAuco || isLoading}
            className={`${BOTON} border border-gray-300 bg-white text-gray-700 hover:bg-gray-50`}
            title={interno ? 'Consultar en Auco el estado de cada firma' : 'Consultar el estado de cada firma en la plataforma de firma electrónica'}
          >
            <IconRefresh size={16} className={refreshing || consultandoAuco ? 'animate-spin' : ''} />
            Actualizar
          </button>
          {canManage && !isLoading && pendientes && solicitud && (
            <button
              type="button"
              onClick={handleRecordatorio}
              disabled={enviandoRecordatorio || recordatoriosAgotados}
              className={`${BOTON} bg-primary-700 text-white hover:bg-primary-800`}
              title={recordatoriosAgotados ? 'Alcanzó el máximo de recordatorios' : interno ? 'Recordar a las partes pendientes (sin costo de Auco)' : 'Recordar a las partes pendientes'}
            >
              {enviandoRecordatorio ? <IconLoader size={16} className="animate-spin" /> : <IconMail size={16} />}
              Enviar recordatorio
              <span className="font-normal tabular-nums opacity-90" aria-label={`${solicitud.envios_realizados} de ${solicitud.max_envios} envíos usados`}>
                ({solicitud.envios_realizados}/{solicitud.max_envios})
              </span>
            </button>
          )}
        </div>
      </div>

      {identidad}

      {/* Barra de progreso */}
      {!isLoading && total > 0 && (
        <div className="mb-3 h-1.5 w-full overflow-hidden rounded-full bg-gray-100">
          <div
            className={`h-full rounded-full transition-all duration-500 ${todasFirmaron ? 'bg-green-500' : 'bg-primary-500'}`}
            style={{ width: `${pct}%` }}
          />
        </div>
      )}

      {todasFirmaron && (
        <div className="mb-3 flex items-center gap-2 rounded-lg bg-green-50 px-3 py-2 text-sm font-medium text-green-700">
          <IconCheck size={16} /> Todas las partes firmaron el contrato.
        </div>
      )}

      {!isLoading && firmantes.some((f) => f.estado === 'bloqueado') && (
        <div className="mb-3 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
          <IconAlertTriangle size={16} className="mt-0.5 shrink-0" />
          <span>
            Un firmante quedó bloqueado tras varios intentos fallidos del código de firma. Cofianza lo
            desbloquea{interno ? ' en Auco' : ''}; el proceso sigue abierto y después podrá firmar.
          </span>
        </div>
      )}

      {!isLoading && pendientes && errorSobres && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
          <span className="flex items-center gap-2">
            <IconAlertTriangle size={16} className="shrink-0" />
            No pudimos consultar el envío a firma.
          </span>
          <button
            onClick={() => cargar(true)}
            disabled={refreshing}
            className={`${BOTON} bg-white text-amber-900 ring-1 ring-amber-300 hover:bg-amber-100`}
          >
            <IconRefresh size={16} className={refreshing ? 'animate-spin' : ''} />
            Reintentar
          </button>
        </div>
      )}

      {sinProceso && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <span className="flex items-center gap-2">
            <IconAlertTriangle size={16} className="shrink-0" />
            {rechazo ? 'Una de las partes rechazó la firma.' : 'Venció el plazo para firmar.'}
          </span>
          {canManage && (
            <button
              onClick={handleReenviar}
              disabled={reenviando}
              className={`${BOTON} bg-white text-red-800 ring-1 ring-red-300 hover:bg-red-100`}
            >
              {reenviando ? <IconLoader size={16} className="animate-spin" /> : <IconMail size={16} />}
              Reenviar a firma
            </button>
          )}
        </div>
      )}

      {!isLoading && telsDuplicados.size > 0 && (
        <div className="mb-3 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          <IconAlertTriangle size={14} className="mt-0.5 shrink-0" />
          <span>
            Dos firmantes tienen el <strong>mismo número de WhatsApp</strong>. Cada parte necesita un
            número distinto para recibir <strong>su propio</strong> código de firma; con el mismo número
            no queda claro a quién llegó cada uno.
          </span>
        </div>
      )}

      {isLoading ? (
        <div role="status" className="space-y-2">
          <span className="sr-only">Cargando firmantes…</span>
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-14 w-full rounded-lg" />
          ))}
        </div>
      ) : (
        <ol className="space-y-2">
          {firmantes.map((f) => {
            const meta = ROL_META[f.rol_firmante]
            const Icon = meta?.icon ?? IconUser
            const estado = ESTADO_STYLES[f.estado] ?? ESTADO_STYLES.pendiente
            const firmado = f.estado === 'firmado'
            return (
              <li
                key={f.id}
                className={`flex flex-col gap-2 rounded-lg border px-3 py-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3 ${firmado ? 'border-green-200 bg-green-50/40' : 'border-gray-100'}`}
              >
                <div className="flex items-start gap-3 min-w-0 sm:items-center">
                  <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${firmado ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'}`}>
                    {firmado ? <IconCheck size={14} /> : f.orden}
                  </span>
                  <span className={`shrink-0 ${firmado ? 'text-green-600' : 'text-gray-500'}`}>
                    <Icon size={16} />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-gray-900 break-words">
                      {meta?.label ?? f.rol_firmante}
                      <span className="font-normal text-gray-500"> · {f.nombre}</span>
                    </p>
                    {f.telefono && (
                      <p className={`text-xs flex items-start gap-1 ${telsDuplicados.has(normTel(f.telefono)) ? 'text-amber-700' : 'text-gray-500'}`}>
                        <IconWhatsapp size={11} className="mt-0.5 text-green-600 shrink-0" />
                        <span className="min-w-0 break-words">
                          {firmado ? 'Firmó vía WhatsApp a ' : 'Su código de firma llega por WhatsApp a '}
                          <span className="font-medium">{f.telefono}</span>
                          {telsDuplicados.has(normTel(f.telefono)) && ' · repetido'}
                        </span>
                      </p>
                    )}
                    {f.firmado_en ? (
                      <p className="text-xs text-gray-500 flex items-center gap-1">
                        <IconClock size={11} /> Firmó el {formatDateTime(f.firmado_en)}
                      </p>
                    ) : (
                      <p className="text-xs text-gray-600 break-all">{f.email}</p>
                    )}
                  </div>
                </div>
                <span className={`ml-[4.25rem] inline-flex shrink-0 items-center self-start rounded-full px-2 py-0.5 text-xs font-medium sm:ml-0 sm:self-center ${estado.bg} ${estado.text}`}>
                  {estado.label}
                </span>
              </li>
            )
          })}
        </ol>
      )}

      {pendientes && !isLoading && !sinProceso && (
        <p className="mt-3 text-xs text-gray-500">
          Se actualiza solo cuando cada parte firma. También puede consultarlo con «Actualizar».
        </p>
      )}
    </div>
  )
}
