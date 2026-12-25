'use client'

import { useUsuarioVista } from '@/components/expedientes/VerComo'
import { esRolInterno } from '@/components/expedientes/textoVisible'
import { useState, useEffect } from 'react'
import { toast } from 'sonner'
import {
  IconDownload,
  IconShield,
  IconUpload,
  IconLoader,
  IconCheck,
  IconX,
  IconAlertTriangle,
} from '@/components/icons'
import { formatDateTime } from '@/lib/constants'
import { contratoService } from '@/services/contratoService'
import { useAuth } from '@/hooks/useAuth'
import { SubirFirmadoModal } from './SubirFirmadoModal'
import { LogAccesosModal } from './LogAccesosModal'
import type { IContrato, IContratoInfoFirma, IContratoVerificacionIntegridad } from '@/types/contrato'

interface ContratoFirmadoSectionProps {
  contrato: IContrato
  onContratoUpdated: () => void
  /** De dónde sale el documento firmado (la página ya lo pide para el visor):
   *  undefined mientras carga, null si no hay ninguno. */
  fuente?: 'manual' | 'auco' | 'combinado' | 'original' | null
}

export function ContratoFirmadoSection({ contrato, onContratoUpdated, fuente }: ContratoFirmadoSectionProps) {
  const { user } = useAuth()
  // Cofianza lee el nombre del proveedor de firma; la inmobiliaria y el propietario, «la plataforma de firma».
  const interno = esRolInterno(useUsuarioVista()?.rol)
  const canManage = user?.rol === 'administrador' || user?.rol === 'operador_analista'
  const isAdmin = user?.rol === 'administrador'

  const [subirOpen, setSubirOpen] = useState(false)
  const [logOpen, setLogOpen] = useState(false)
  const [downloadLoading, setDownloadLoading] = useState(false)
  const [infoFirma, setInfoFirma] = useState<IContratoInfoFirma | null>(null)
  const [infoLoading, setInfoLoading] = useState(false)
  const [verificacion, setVerificacion] = useState<IContratoVerificacionIntegridad | null>(null)
  const [verificacionLoading, setVerificacionLoading] = useState(false)

  // Estados donde Auco ya firmo (o el admin subio firmado manual). Aunque
  // firmado_storage_key este vacio, el backend lo genera al vuelo combinando
  // el contrato original + acuses de Auco en la primera descarga.
  const FIRMADO_ESTADOS = ['firmado', 'vigente', 'finalizado']
  const contratoFirmado = FIRMADO_ESTADOS.includes(contrato.estado)
  const conAuco = fuente === 'auco' || fuente === 'combinado'
  // Un cancelado que alcanzó a firmarse en Auco también muestra su documento.
  const tieneFirmado = !!contrato.firmado_storage_key || contratoFirmado || conAuco
  // Sin PDF con firmas (firmado en papel, o cancelado sin firmar) se puede
  // subir el escaneado; con el de Auco no, porque la subida lo taparía.
  const sinDocumentoFirmado = !contrato.firmado_storage_key && (fuente === 'original' || fuente === null)
  // Adenda 6.1 §4: registrado en notaría, el contrato autenticado se carga desde la tarjeta de la notaría (una sola
  // entrada, con su constancia); aquí no se ofrece la subida manual.
  const registradoEnNotaria = typeof contrato.firma_notaria === 'object' && !!contrato.firma_notaria?.registro
  const puedeSubir = canManage && sinDocumentoFirmado && !registradoEnNotaria

  async function handleDescargar() {
    setDownloadLoading(true)
    try {
      const result = await contratoService.descargarContratoFirmado(contrato.id)
      const a = document.createElement('a')
      a.href = result.url
      a.download = result.nombre_archivo || 'contrato-firmado.pdf'
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      // Si era la primera descarga (Auco firmo pero no habia firmado_storage_key
      // hasta este momento), refrescamos para que la card muestre el detalle
      // completo (hash, tamano, etc.) en lugar del mensaje generico.
      if (!contrato.firmado_storage_key) {
        onContratoUpdated()
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Error al descargar'
      toast.error(message)
    } finally {
      setDownloadLoading(false)
    }
  }

  async function handleVerificar() {
    setVerificacionLoading(true)
    try {
      const result = await contratoService.verificarIntegridad(contrato.id)
      setVerificacion(result)
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Error al verificar integridad'
      toast.error(message)
    } finally {
      setVerificacionLoading(false)
    }
  }

  async function handleLoadInfo() {
    if (infoFirma) return // Already loaded
    setInfoLoading(true)
    try {
      const result = await contratoService.getInfoFirma(contrato.id)
      setInfoFirma(result)
    } catch {
      // Non-critical
    } finally {
      setInfoLoading(false)
    }
  }

  // Auto-load info when firmado_storage_key exists. Si el estado es firmado
  // pero firmado_storage_key esta vacio (Auco firmo, aun no se descarga),
  // saltamos el load — getInfoFirma devolveria nada util hasta que la
  // descarga genere el combinado.
  useEffect(() => {
    if (contrato.firmado_storage_key && !infoFirma && !infoLoading) {
      handleLoadInfo()
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contrato.firmado_storage_key])

  function formatBytes(bytes: number | null): string {
    if (!bytes) return '—'
    if (bytes < 1024) return `${bytes} B`
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
  }

  function truncateHash(hash: string | null): string {
    if (!hash) return '—'
    return `${hash.substring(0, 12)}...${hash.substring(hash.length - 8)}`
  }

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-5">
      <h3 className="text-sm font-semibold text-gray-900 mb-4 flex items-center gap-2">
        <IconShield size={16} className="text-primary-600" />
        Documento firmado
      </h3>

      {tieneFirmado ? (
        <div className="space-y-4">
          {/* Caso 1: Auco firmo pero aun no se ha generado el PDF combinado.
              Mostramos un banner verde con CTA para descargar. La descarga
              dispara la generacion lazy en backend y refresca la vista. */}
          {!contrato.firmado_storage_key && conAuco && (
            <div className="bg-green-50 border border-green-200 rounded-lg p-4">
              <div className="flex items-start gap-3">
                <IconCheck size={18} className="text-green-600 mt-0.5 shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-green-900">
                    {interno ? 'Contrato firmado electrónicamente con Auco' : 'Contrato firmado electrónicamente en la plataforma de firma'}
                  </p>
                  <p className="text-xs text-green-700 mt-1">
                    El documento con los acuses de firma está listo para descargar.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Firmado sin documento de Auco (p. ej. "Registrar firma" de un
              contrato en papel): la descarga entrega el original sin firmas. */}
          {sinDocumentoFirmado && (
            <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
              <div className="flex items-start gap-3">
                <IconAlertTriangle size={18} className="text-amber-600 mt-0.5 shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-amber-900">
                    {registradoEnNotaria
                      ? 'Contrato registrado con firma en notaría, sin el PDF autenticado cargado'
                      : interno
                        ? 'Contrato firmado sin documento de Auco (p. ej. en papel)'
                        : 'Contrato firmado sin el documento de la plataforma de firma (p. ej. en papel)'}
                  </p>
                  <p className="text-xs text-amber-700 mt-1">
                    La descarga entrega el contrato generado, sin firmas.
                    {puedeSubir && ' Suba el escaneado firmado para guardarlo aquí.'}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* File info — solo cuando ya tenemos el PDF combinado generado */}
          {contrato.firmado_storage_key && (
            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-gray-500">Archivo</span>
                <span className="font-medium text-gray-900 text-right max-w-[200px] truncate">
                  {contrato.firmado_nombre_archivo || 'firmado.pdf'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Tamaño</span>
                <span className="font-medium text-gray-900">
                  {formatBytes(contrato.firmado_tamano_bytes)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Subido</span>
                <span className="font-medium text-gray-900">
                  {contrato.firmado_subido_en ? formatDateTime(contrato.firmado_subido_en) : '—'}
                </span>
              </div>
              {infoFirma?.firmado_subido_por && (
                <div className="flex justify-between">
                  <span className="text-gray-500">Subido por</span>
                  <span className="font-medium text-gray-900">
                    {infoFirma.firmado_subido_por.nombre} {infoFirma.firmado_subido_por.apellido}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Hash y referencia OTP: datos técnicos, solo para Cofianza. */}
          {canManage && contrato.firmado_hash_integridad && (
            <div className="bg-gray-50 rounded-lg p-3">
              <p className="text-xs text-gray-500 mb-1">Hash SHA-256</p>
              <div className="flex items-center gap-2">
                <code className="text-xs font-mono text-gray-700 flex-1">
                  {truncateHash(contrato.firmado_hash_integridad)}
                </code>
                <button
                  onClick={() => {
                    navigator.clipboard.writeText(contrato.firmado_hash_integridad || '')
                    toast.success('Hash copiado')
                  }}
                  className="text-xs text-primary-600 hover:text-primary-700 font-medium shrink-0"
                >
                  Copiar
                </button>
              </div>
            </div>
          )}

          {canManage && contrato.firmado_referencia_otp && (
            <div className="flex justify-between gap-3 text-sm">
              <span className="text-gray-500">Ref. OTP</span>
              <span className="min-w-0 break-all text-right font-medium text-gray-900">{contrato.firmado_referencia_otp}</span>
            </div>
          )}

          {/* Verification result */}
          {verificacion && (
            <div className={`p-3 rounded-lg ${verificacion.valido ? 'bg-green-50 border border-green-200' : 'bg-red-50 border border-red-200'}`}>
              <div className="flex items-center gap-2">
                {verificacion.valido ? (
                  <IconCheck size={16} className="text-green-600" />
                ) : (
                  <IconX size={16} className="text-red-600" />
                )}
                <p className={`text-sm font-medium ${verificacion.valido ? 'text-green-700' : 'text-red-700'}`}>
                  {verificacion.valido ? 'Integridad verificada' : 'Integridad comprometida'}
                </p>
              </div>
              <p className="text-xs text-gray-500 mt-1">
                Verificado: {formatDateTime(verificacion.fecha_verificacion)}
              </p>
            </div>
          )}

          {/* Action buttons */}
          <div className="flex flex-wrap gap-2 pt-1">
            <button
              onClick={handleDescargar}
              disabled={downloadLoading}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50 min-h-10 sm:min-h-8"
            >
              {downloadLoading ? <IconLoader size={14} className="animate-spin" /> : <IconDownload size={14} />}
              Descargar
            </button>

            {puedeSubir && (
              <button
                onClick={() => setSubirOpen(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-primary-700 rounded-lg hover:bg-primary-800 min-h-10 sm:min-h-8"
              >
                <IconUpload size={14} />
                Subir contrato firmado
              </button>
            )}

            {/* Verificar/accesos solo despues de tener el PDF combinado: sin
                hash o sin archivo en storage estos endpoints fallarian. */}
            {isAdmin && contrato.firmado_storage_key && (
              <>
                <button
                  onClick={handleVerificar}
                  disabled={verificacionLoading}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-purple-700 bg-purple-50 border border-purple-200 rounded-lg hover:bg-purple-100 disabled:opacity-50"
                >
                  {verificacionLoading ? <IconLoader size={14} className="animate-spin" /> : <IconShield size={14} />}
                  Verificar integridad
                </button>
                <button
                  onClick={() => setLogOpen(true)}
                  className="px-3 py-1.5 text-xs font-medium text-gray-600 hover:text-gray-800 hover:bg-gray-100 rounded-lg"
                >
                  Ver accesos
                </button>
              </>
            )}
          </div>
        </div>
      ) : (
        <div className="text-center py-4">
          <p className="text-sm text-gray-500 mb-3">
            Este contrato no tiene documento firmado
          </p>
          {puedeSubir && (
            <button
              onClick={() => setSubirOpen(true)}
              className="flex items-center gap-1.5 mx-auto px-4 py-2 text-sm font-semibold text-white bg-primary-700 rounded-lg hover:bg-primary-800 min-h-10"
            >
              <IconUpload size={16} />
              Subir contrato firmado
            </button>
          )}
        </div>
      )}

      {/* Modals */}
      <SubirFirmadoModal
        isOpen={subirOpen}
        onClose={() => setSubirOpen(false)}
        contratoId={contrato.id}
        onSuccess={onContratoUpdated}
      />

      <LogAccesosModal
        isOpen={logOpen}
        onClose={() => setLogOpen(false)}
        contratoId={contrato.id}
      />
    </div>
  )
}
