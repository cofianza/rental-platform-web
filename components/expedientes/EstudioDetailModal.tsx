/**
 * EstudioDetailModal
 * Modal de detalle de un estudio de riesgo crediticio
 * Con tabs: Información | Documentos | Timeline
 */

'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { toast } from 'sonner'
import { Modal, ModalAcciones, botonModal } from '@/components/ui/Modal'
import { Badge } from '@/components/ui/Badge'
import { IconFileText, IconLoader, IconCheck, IconAlertTriangle, IconChevronDown } from '@/components/icons'
import { estudioService, type IListasEstudio } from '@/services/estudioService'
import { pagoEstudioService, type IPagoEstudioEstado } from '@/services/pagoEstudioService'
import { ScoreGauge } from '@/components/estudios/ScoreGauge'
import { TransUnionReportDetail } from '@/components/estudios/TransUnionReportDetail'
import { DataCreditoReportDetail } from '@/components/estudios/DataCreditoReportDetail'
import { ReporteBuroErrorBoundary } from '@/components/estudios/ReporteBuroErrorBoundary'
import { ReEvaluacionSection } from './ReEvaluacionSection'
import { ListasPorConfirmar } from '@/components/estudios/ListasPorConfirmar'
import { VerificacionSegundoFirmante } from '@/components/estudios/VerificacionSegundoFirmante'
import { VerificacionListas } from '@/components/estudios/VerificacionListas'
import { ReintentoSaldoTransUnion } from '@/components/estudios/ReintentoSaldoTransUnion'
import type { IEstudio, IEstudioHistorial, IEndeudamientoMotor } from '@/types/estudio'

/** La API agrega `nota_interna`, `version_politica` y `listas` solo para administrador, operador y gerencia. */
type IEstudioConNota = IEstudio & { nota_interna?: string | null; version_politica?: string | null; listas?: IListasEstudio | null }
import type { TransUnionResponse } from '@/types/transunion'
import type { DataCreditoResponse } from '@/types/datacredito'
import { abrirEnPestana } from '@/lib/utils'
import { formatCurrency, formatDateTime, TIPOS_DOCUMENTO } from '@/lib/constants'
import { useUsuarioVista } from '@/components/expedientes/VerComo'
import { motivoCoarrendatario, textoVisible, esRolInterno, centralDefinida } from './textoVisible'
import { colorEvaluacion, rotuloEvaluacion } from './EstudioEstadoCard'
import { SOLICITANTE_ANTERIOR, rolDeclarado, type CierreEstudio } from '@/lib/personaEstudio'
import { useTextoA7, useVocabularioA7 } from './VocabularioA7'

interface EstudioDetailModalProps {
  isOpen: boolean
  onClose: () => void
  estudio: IEstudio | null
  /**
   * Si true, esconde acciones de gestion (regenerar certificado,
   * re-evaluacion). El propietario/inmobiliaria pueden ver el reporte
   * completo y descargar el certificado pero no operar sobre el estudio.
   */
  readOnly?: boolean
  /** Solicitante (persona evaluada) — viene del expediente padre. Se muestra
   *  en la seccion de informacion como nombre + tipo + numero de documento. */
  solicitante?: {
    nombre: string
    apellido: string
    tipo_documento?: string | null
    numero_documento?: string | null
  } | null
  /** Abre desplazado a la reevaluación (apelación): viene del banner del rechazo. */
  irAReevaluacion?: boolean
  /**
   * La apelación cambió desde este detalle (soporte, fecha de radicación o
   * reevaluación creada): el banner del rechazo de la página ya no la refleja.
   * También cuando el analista resuelve la verificación del segundo firmante
   * (el estudio se decide): al cerrar, la página se recarga completa.
   */
  onApelacionCambiada?: () => void
  /** En qué quedó el estudio: con él terminado, una evaluación que esperaba revisión o que pasó no se nombra «En revisión» ni «Válido». */
  cierre?: CierreEstudio
  /** El estudio está aprobado: quien no califica no lo bloquea (gris, no rojo). */
  estudioAprobado?: boolean
}

const PROVEEDOR_LABELS: Record<string, string> = {
  transunion: 'TransUnion',
  sifin: 'SIFIN',
  datacredito: 'DataCrédito',
}

const PAGO_LABELS: Record<string, string> = {
  inmobiliaria: 'Inmobiliaria',
  arrendatario: 'Arrendatario',
}

// Etiquetas de las claves que escribe el API en `datos_formulario`.
const CAMPOS_FORMULARIO: Record<string, string> = {
  nombre_completo: 'Nombre completo',
  apellido: 'Primer apellido',
  tipo_documento: 'Tipo de documento',
  numero_documento: 'Número de documento',
  email: 'Correo',
  telefono: 'Teléfono',
  ocupacion: 'Ocupación',
  empresa: 'Empresa',
  direccion_residencia: 'Dirección de residencia',
  ingresos_mensuales: 'Ingresos mensuales',
}

function valorFormulario(key: string, value: unknown): string {
  if (typeof value === 'boolean') return value ? 'Sí' : 'No'
  if (key === 'tipo_documento') {
    const tipo = String(value).toUpperCase()
    return TIPOS_DOCUMENTO[tipo as keyof typeof TIPOS_DOCUMENTO] ?? tipo
  }
  if (key === 'ingresos_mensuales' && !Number.isNaN(Number(value))) return formatCurrency(Number(value))
  return String(value)
}

function formatDate(dateStr: string | null | undefined): string {
  return dateStr ? formatDateTime(dateStr) : '—'
}

function DetailRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4 py-2 border-b border-gray-100 last:border-0">
      <dt className="shrink-0 text-sm text-gray-500">{label}</dt>
      <dd className="min-w-0 break-words text-right text-sm font-medium text-gray-900">{value}</dd>
    </div>
  )
}

// ============================================
// Main modal
// ============================================

export function EstudioDetailModal({ isOpen, onClose, estudio: initialEstudio, readOnly: readOnlyProp = false, solicitante, irAReevaluacion = false, onApelacionCambiada, cierre = null, estudioAprobado = false }: EstudioDetailModalProps) {
  const [loadingCert, setLoadingCert] = useState(false)
  const rol = useUsuarioVista()?.rol
  // Texto de la API: sin citas a documentos, y sin datos internos del modelo para quien no es de Cofianza.
  const externo = !esRolInterno(rol)
  // Adenda 7 §4.4: a quien gestiona, con la adenda, «arrendatario» y «segundo firmante», sin «cómo se presentó».
  const a7 = useVocabularioA7()
  const vocab = useTextoA7()
  // Solo admin/operador escriben aquí (certificado, re-evaluación, listas); Gerencia
  // y los demás roles ven el modal en solo lectura aunque el llamador no lo pida.
  const readOnly = readOnlyProp || !(rol === 'administrador' || rol === 'operador_analista')
  const [generatingCert, setGeneratingCert] = useState(false)
  const [estudio, setEstudio] = useState<IEstudio | null>(initialEstudio)
  const [historial, setHistorial] = useState<IEstudioHistorial | null>(null)
  const reevaluacionRef = useRef<HTMLDivElement>(null)
  // Una sola vez por apertura: el historial se recarga con cada soporte y con
  // la fecha de radicación, y cada recarga devolvía la vista a la sección.
  const desplazado = useRef(false)
  // Con el historial ya pintado la sección tiene su alto final.
  useEffect(() => {
    if (!isOpen) {
      desplazado.current = false
      return
    }
    if (!irAReevaluacion || !historial || desplazado.current) return
    const t = setTimeout(() => {
      if (!reevaluacionRef.current) return
      desplazado.current = true
      reevaluacionRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }, 150)
    return () => clearTimeout(t)
  }, [isOpen, irAReevaluacion, historial])
  // Quién paga según el cobro real (A10). `estudios.pago_por` se quedaba en
  // 'arrendatario' si el gestor eligió enviar el link y después pagó él. El
  // cobro del expediente es el del titular: el estudio del coarrendatario
  // conserva su pago_por. El expediente_id llega con la recarga por id (el
  // listado por expediente no lo trae).
  const expedienteDelCobro =
    isOpen && estudio?.tipo !== 'con_coarrendatario' ? estudio?.expediente_id : undefined
  const [pagaDe, setPagaDe] = useState<{ expedienteId: string; paga: IPagoEstudioEstado['paga'] } | null>(null)
  const paga = pagaDe && pagaDe.expedienteId === expedienteDelCobro ? pagaDe.paga : null
  useEffect(() => {
    if (!expedienteDelCobro) return
    pagoEstudioService
      .getEstado(expedienteDelCobro)
      .then((e) => setPagaDe({ expedienteId: expedienteDelCobro, paga: e.paga }))
      .catch(() => {
        // Sin estado de pago: queda el pago_por del estudio.
      })
  }, [expedienteDelCobro])

  // Sync con cambios del prop. Ademas, al abrir el modal recargamos el
  // estudio por id para traer `datos_formulario` (no viene en el listado;
  // sin esto el reporte TransUnion saldria vacio para propietarios).
  useEffect(() => {
    setEstudio(initialEstudio)
    if (initialEstudio?.id && isOpen) {
      estudioService
        .getEstudioById(initialEstudio.id)
        // La espera del coarrendatario (§12) solo llega en el listado: sin ella el
        // rótulo pasaba de «Esperando al coarrendatario» a «Consultando…».
        .then((full) => setEstudio({ ...full, espera_autorizacion: full.espera_autorizacion ?? initialEstudio.espera_autorizacion }))
        .catch(() => {
          // Sin reload silencioso: si falla, queda el snapshot del listado.
        })
    }
  }, [initialEstudio, isOpen])

  // Historial sigue siendo necesario internamente para ReEvaluacionSection
  // (lo recibe como prop). Lo cargamos solo cuando aplica re-evaluacion.
  const fetchHistorial = useCallback(async (estudioId: string) => {
    try {
      const data = await estudioService.getHistorial(estudioId)
      setHistorial(data)
    } catch {
      // silent fail — la seccion de re-evaluacion se adapta sin historial.
    }
  }, [])

  useEffect(() => {
    if (isOpen && estudio?.id) {
      fetchHistorial(estudio.id)
    } else {
      setHistorial(null)
    }
  }, [isOpen, estudio?.id, fetchHistorial])

  // Tras una acción del analista: el detalle por id, conservando la espera del
  // coarrendatario (§12), que solo llega en el listado. Devuelve la promesa para
  // que la acción espere la recarga; si entretanto se abrió otra evaluación, no la pisa.
  const estudioId = estudio?.id
  const recargarDetalle = useCallback(async () => {
    if (!estudioId) return
    try {
      const full = await estudioService.getEstudioById(estudioId)
      setEstudio((prev) =>
        prev?.id === full.id ? { ...full, espera_autorizacion: full.espera_autorizacion ?? prev.espera_autorizacion } : prev,
      )
    } catch {
      // Sin recarga: queda lo que se ve; el botón «Actualizar» o reabrir el detalle lo traen.
    }
  }, [estudioId])

  if (!estudio) return null

  // La API no siempre envía el reporte ni la central (depende de quién mira): sin ellos esta vista muestra solo los datos de la persona.
  const sinReporte = (estudio.proveedor as string | undefined) == null && estudio.respuesta_proveedor === undefined
  const hayDatosFormulario = Object.entries(estudio.datos_formulario ?? {}).some(([k, v]) => k !== 'acepta_terminos' && v != null && v !== '')
  const isTransUnion = estudio.proveedor === 'transunion'
  const isTransUnionCompleted = isTransUnion && estudio.estado === 'completado'
  const isDataCredito = estudio.proveedor === 'datacredito'
  const isDataCreditoCompleted = isDataCredito && estudio.estado === 'completado'
  // Ambos burós comparten el resumen (gauge + observaciones) y ahora ambos
  // tienen vista de reporte detallado propia.
  const isBuroCompleted = isTransUnionCompleted || isDataCreditoCompleted
  // El detalle del buró se persiste en `respuesta_proveedor` (JSON crudo del
  // proveedor). Antes leíamos de `datos_formulario`, que en realidad solo
  // contiene los inputs del form — por eso el modal aparecía vacío para los
  // estudios completados antes del fix.
  const transunionData = isTransUnionCompleted
    ? (estudio.respuesta_proveedor as TransUnionResponse | null)
    : null
  // DataCrédito sí envuelve su reporte: la raíz persistida es
  // { ReportHDCplus: {...} }, porque el provider guarda la respuesta completa
  // y no `response.ReportHDCplus`. TransUnion no tiene esa envoltura.
  const datacreditoData = isDataCreditoCompleted
    ? (estudio.respuesta_proveedor as DataCreditoResponse | null)
    : null

  // Un estudio "completado" no garantiza que haya reporte con contenido
  // financiero: DataCrédito responde código 14 (consulta efectiva SIN historia
  // crediticia) y además la persistencia de `respuesta_proveedor` es
  // best-effort en la API. En esos casos los datos del formulario (ingresos
  // declarados, ocupación, empresa) son lo único que le queda al gestor, así
  // que la sección no debe suprimirse por el simple hecho de que el buró
  // respondió.
  const dcReport = datacreditoData?.ReportHDCplus
  const dcConHistoria = Boolean(
    dcReport?.liabilities?.length ||
      dcReport?.creditCard?.length ||
      dcReport?.agregatedInfo?.overview ||
      dcReport?.AgregatedInfo?.overview
  )
  const hayReporteFinanciero = Boolean(transunionData) || dcConHistoria

  // P33: la reevaluación es la apelación del no aprobado; el condicionado se
  // resuelve con la revisión manual. Si esa revisión lo negó, también se apela (A4).
  const isReevaluable =
    estudio.estado === 'completado' &&
    (estudio.resultado === 'rechazado' ||
      (estudio.resultado === 'condicionado' &&
        estudio.tipo !== 'con_coarrendatario' &&
        // También se apela el resultado «con segundo firmante» que envía la API (ella valida plazo y permisos).
        (estudio.decision_cofianza === 'negado' || estudio.desenlace === 'aprobado_segundo_firmante')))

  // El CRC se emite sobre el estudio del titular: el del coarrendatario ya se
  // refleja en él (la API responde 409).
  const isCertificable =
    estudio.tipo !== 'con_coarrendatario' &&
    estudio.estado === 'completado' &&
    (estudio.resultado === 'aprobado' || estudio.resultado === 'condicionado')

  const handleGenerarCertificado = async () => {
    setGeneratingCert(true)
    try {
      const result = await estudioService.generarCertificado(estudio.id)
      toast.success(`Certificado ${result.codigo} generado correctamente`)
      setEstudio((prev) => prev ? { ...prev, certificado_url: result.pdf_storage_key } : prev)
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error al generar certificado'
      toast.error(msg)
    } finally {
      setGeneratingCert(false)
    }
  }

  const handleDescargarCertificado = async () => {
    setLoadingCert(true)
    try {
      await abrirEnPestana(async () => (await estudioService.descargarCertificado(estudio.id)).url)
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error al descargar certificado'
      toast.error(msg)
    } finally {
      setLoadingCert(false)
    }
  }

  // Por qué salió así: un solo bloque, sin repetir un texto que ya dijo otro campo.
  const motivoRechazo = textoVisible(estudio.motivo_rechazo, { externo })
  const porQue = [
    textoVisible(estudio.observaciones, { externo }),
    estudio.resultado === 'rechazado'
      ? estudio.tipo === 'con_coarrendatario' ? motivoCoarrendatario(motivoRechazo) : motivoRechazo
      : '',
    estudio.resultado === 'condicionado' ? textoVisible(estudio.condiciones, { externo }) : '',
  ]
    .map((t) => vocab(t))
    .filter((t, i, todos) => t && todos.indexOf(t) === i)
  const aprobadoSinTexto = estudio.estado === 'completado' && estudio.resultado === 'aprobado'
  // Regla del 30-sep: sin citas a documentos, también para Cofianza.
  const nota = textoVisible((estudio as IEstudioConNota).nota_interna, { externo: false })

  const handleReEvaluacionCreated = (nuevoEstudio: IEstudio) => {
    setEstudio(nuevoEstudio)
    fetchHistorial(nuevoEstudio.id)
    onApelacionCambiada?.()
  }

  // Soporte subido o fecha de radicación guardada: también mueven el plazo de la apelación.
  const handleDocumentoAdded = () => {
    if (estudio?.id) fetchHistorial(estudio.id)
    onApelacionCambiada?.()
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Detalle de la evaluación"
      size="xl"
      closeOnBackdrop
      footer={
        <ModalAcciones>
          <button type="button" onClick={onClose} className={botonModal('secondary')}>
            Cerrar
          </button>
        </ModalAcciones>
      }
    >
      <div className="space-y-5">
        {/* a. Resultado: de lo que más se entiende a lo más técnico. */}
        <div>
          <h3 className="sr-only">Resultado</h3>
          <div className="flex flex-col items-center gap-2 py-2">
            <Badge estado={colorEvaluacion(estudio, cierre, estudioAprobado)} label={vocab(rotuloEvaluacion(estudio, undefined, cierre))} />
            {/* La API la manda sin puntaje a los externos. Como en el Resumen: solo
                con resultado y en el titular (sin resultado la ruta dice «En revisión manual»). */}
            {estudio.estado === 'completado' && estudio.tipo !== 'con_coarrendatario' && estudio.ruta?.etiquetaGestor && (
              <p className="text-sm text-gray-700 text-center">{vocab(estudio.ruta.etiquetaGestor)}</p>
            )}
            {(isBuroCompleted || estudio.score != null) && <ScoreGauge score={estudio.score} size="md" leyenda={!externo} />}
            {/* Qué sigue, con el texto de la API (cuando lo envía). */}
            {estudio.tipo !== 'con_coarrendatario' && estudio.siguiente_accion_texto && (
              <p className="max-w-prose text-center text-sm text-gray-700">{vocab(estudio.siguiente_accion_texto)}</p>
            )}
          </div>
        </div>

        <div className="space-y-4">
            {/* b. Por qué salió así: observaciones, motivo de rechazo y condiciones en un solo bloque. */}
            {(porQue.length > 0 || aprobadoSinTexto) && (
              <div>
                <h3 className="mb-1.5 text-sm font-semibold text-gray-900">Por qué salió así</h3>
                <div className="text-sm text-gray-700 bg-gray-50 p-3 rounded-lg border border-gray-200 space-y-2">
                  {porQue.length > 0
                    ? porQue.map((t) => (
                        <p key={t} className="whitespace-pre-wrap">
                          {t}
                        </p>
                      ))
                    : <p>Cumplió las condiciones de la política de riesgo de Cofianza.</p>}
                </div>
              </div>
            )}

            {/* Adenda 3 V2 §7: coincidencia en listas por confirmar (solo Cofianza). */}
            {(estudio as IEstudioConNota).listas &&
              (readOnly && (estudio as IEstudioConNota).listas!.estado === 'por_confirmar' ? (
                // Gerencia la ve, pero confirmar o descartar es del equipo de análisis.
                <p role="status" className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
                  <IconAlertTriangle size={16} className="mt-0.5 shrink-0" />
                  Coincidencia en listas restrictivas (OFAC u ONU) por confirmar: la revisa el equipo de análisis de Cofianza.
                </p>
              ) : (
                <ListasPorConfirmar
                  estudioId={estudio.id}
                  listas={(estudio as IEstudioConNota).listas!}
                  bloqueada={estudio.desenlace === 'bloqueado_listas'}
                  onResuelto={() => {
                    void estudioService.getEstudioById(estudio.id).then(setEstudio).catch(() => undefined)
                  }}
                />
              ))}

            {/* Segundo firmante válido «en verificación» (Auco no respondió a tiempo o sus antecedentes piden
                revisión): el analista lo da por verificado o reintenta la consulta. La API solo lo manda a
                administrador y operador. Resolverlo mueve el estudio: al cerrar, la página se recarga completa. */}
            {!readOnly && estudio.verificacion_segundo_firmante && (
              <VerificacionSegundoFirmante
                estudioId={estudio.id}
                verificacion={estudio.verificacion_segundo_firmante}
                estudioAprobado={estudioAprobado}
                onHecho={async () => {
                  onApelacionCambiada?.()
                  await recargarDetalle()
                }}
              />
            )}

            {/* Adenda 6 §4: Auco no entregó las listas restrictivas de esta persona; el analista las verifica en Auco y
                registra la consulta (o se ve el registro ya hecho). La API solo lo manda a administrador y operador. */}
            {!readOnly && estudio.verificacion_listas && (
              <VerificacionListas
                estudioId={estudio.id}
                verificacion={estudio.verificacion_listas}
                onHecho={async () => {
                  onApelacionCambiada?.()
                  await recargarDetalle()
                }}
              />
            )}

            {/* Adenda 5 §19: TransUnion no entregó el saldo en mora; el analista reintenta
                la consulta (la API solo lo manda a administrador y operador, y si aplica). */}
            {!readOnly && estudio.reintento_saldo_transunion && (
              <ReintentoSaldoTransUnion
                estudioId={estudio.id}
                reintento={estudio.reintento_saldo_transunion}
                onHecho={recargarDetalle}
              />
            )}

            {/* Certificado */}
            {isCertificable && (
              <div>
                <h3 className="mb-2 text-sm font-semibold text-gray-900">Certificado</h3>
                {/* Sin efecto, quien lo recibe no lo baja (la API responde 409); Cofianza conserva su registro. */}
                {estudio.certificado_url && !(externo && estudio.certificado_sin_efecto) ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleDescargarCertificado}
                      disabled={loadingCert}
                      className={botonModal('secondary')}
                    >
                      {loadingCert ? (
                        <IconLoader size={16} className="animate-spin" />
                      ) : (
                        <IconFileText size={16} />
                      )}
                      Descargar certificado
                    </button>
                    {/* Sin efecto (P32), la API no lo regenera. */}
                    {!readOnly && !estudio.certificado_sin_efecto && (
                      <button
                        onClick={handleGenerarCertificado}
                        disabled={generatingCert}
                        className={botonModal('secondary')}
                      >
                        {generatingCert ? (
                          <IconLoader size={14} className="animate-spin" />
                        ) : (
                          <IconCheck size={14} />
                        )}
                        Regenerar certificado
                      </button>
                    )}
                  </div>
                ) : readOnly || estudio.certificado_sin_efecto ? (
                  <p className="text-sm text-gray-500 bg-gray-50 p-3 rounded-lg">
                    {estudio.certificado_sin_efecto
                      ? estudio.decision_cofianza === 'en_curso'
                        ? 'El certificado se entrega cuando el estudio queda aprobado.'
                        : 'Este estudio no tiene un certificado vigente.'
                      : 'El certificado aún no ha sido generado por el equipo de Cofianza.'}
                  </p>
                ) : (
                  <button
                    onClick={handleGenerarCertificado}
                    disabled={generatingCert}
                    className={botonModal('primary')}
                  >
                    {generatingCert ? (
                      <>
                        <IconLoader size={16} className="animate-spin" />
                        Generando certificado...
                      </>
                    ) : (
                      <>
                        <IconFileText size={16} />
                        Generar certificado
                      </>
                    )}
                  </button>
                )}
              </div>
            )}

            {/* Re-evaluacion section — solo gestores (admin/operador) */}
            {isReevaluable && !readOnly && (
              <div ref={reevaluacionRef} className="scroll-mt-4">
                <ReEvaluacionSection
                  estudio={estudio}
                  historial={historial}
                  onReEvaluacionCreated={handleReEvaluacionCreated}
                  onDocumentoAdded={handleDocumentoAdded}
                />
              </div>
            )}

            {/* d. Cómo lo calculó Cofianza: nota interna, endeudamiento y versión. La API solo los manda a Cofianza. */}
            {(nota || estudio.endeudamiento_motor || (estudio as IEstudioConNota).version_politica) && (
              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-gray-900">Cómo lo calculó Cofianza <span className="font-normal text-gray-600">(solo Cofianza)</span></h3>
                {nota && (
                  <p className="text-sm text-gray-600 bg-gray-50 p-3 rounded-lg border border-gray-200 whitespace-pre-wrap">{nota}</p>
                )}
                {/* Adenda 4 §13: el endeudamiento que decide (el del motor), no la línea cruda del reporte. */}
                {estudio.endeudamiento_motor && <EndeudamientoMotor e={estudio.endeudamiento_motor} />}
                {(estudio as IEstudioConNota).version_politica && (
                  <p className="text-xs text-gray-500">
                    Versión de la política con que se decidió:{' '}
                    <span className="font-mono">{(estudio as IEstudioConNota).version_politica}</span>
                  </p>
                )}
              </div>
            )}

            {/* e. Reporte de la central, plegado. Sin reporte con contenido
                financiero (manual, SIFIN, no completados, código 14 de
                DataCrédito o `respuesta_proveedor` no persistida) quedan los
                datos del formulario: es el único insumo que queda. */}
            {(isBuroCompleted || (hayDatosFormulario && !hayReporteFinanciero)) && (
              <details className="group rounded-lg border border-gray-200 bg-white">
                <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-2 rounded-lg px-4 py-3 text-sm hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 [&::-webkit-details-marker]:hidden">
                  <span className="font-medium text-gray-800">
                    {sinReporte ? 'Datos de la persona evaluada' : externo || !isBuroCompleted ? 'Reporte de la central de riesgo' : isTransUnion ? 'Reporte TransUnion' : 'Reporte DataCrédito'}
                  </span>
                  <IconChevronDown size={16} className="shrink-0 text-gray-500 transition-transform group-open:rotate-180" />
                </summary>
                <div className="space-y-4 border-t border-gray-200 p-4">
                  {transunionData && (
                    <ReporteBuroErrorBoundary>
                      <TransUnionReportDetail data={transunionData} />
                    </ReporteBuroErrorBoundary>
                  )}
                  {datacreditoData?.ReportHDCplus && (
                    <ReporteBuroErrorBoundary>
                      <DataCreditoReportDetail data={datacreditoData} externo={externo} />
                    </ReporteBuroErrorBoundary>
                  )}
                  {isBuroCompleted && !transunionData && !datacreditoData?.ReportHDCplus && (
                    <p className="text-sm text-gray-500 bg-gray-50 p-3 rounded-lg">
                      El detalle de este reporte no quedó guardado. El resultado y sus motivos están arriba.
                    </p>
                  )}
                  {hayDatosFormulario && !hayReporteFinanciero && (
                    <div>
                      {!sinReporte && <h4 className="text-sm font-medium text-gray-700 mb-1">Datos del formulario</h4>}
                      <dl className="bg-gray-50 rounded-lg px-4 py-2">
                        {Object.entries(estudio.datos_formulario ?? {})
                          .filter(([key, value]) => key !== 'acepta_terminos' && value != null && value !== '')
                          .map(([key, value]) => (
                            <DetailRow
                              key={key}
                              label={CAMPOS_FORMULARIO[key] ?? key.replace(/_/g, ' ')}
                              value={valorFormulario(key, value)}
                            />
                          ))}
                      </dl>
                    </div>
                  )}
                </div>
              </details>
            )}

            {/* f. Datos del trámite, plegado. */}
            <details className="group rounded-lg border border-gray-200 bg-white">
              <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-2 rounded-lg px-4 py-3 text-sm hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 [&::-webkit-details-marker]:hidden">
                <span className="font-medium text-gray-800">Datos del trámite</span>
                <IconChevronDown size={16} className="shrink-0 text-gray-500 transition-transform group-open:rotate-180" />
              </summary>
              <dl className="border-t border-gray-200 px-4 py-2">
                {solicitante && (
                  <>
                    <DetailRow
                      label="Persona evaluada"
                      value={(solicitante.nombre === SOLICITANTE_ANTERIOR ? vocab(SOLICITANTE_ANTERIOR) : `${solicitante.nombre} ${solicitante.apellido}`.trim()) || '—'}
                    />
                    {solicitante.numero_documento && (
                      <DetailRow
                        label="Documento"
                        value={`${solicitante.tipo_documento || ''} ${solicitante.numero_documento}`.trim()}
                      />
                    )}
                  </>
                )}
                {/* Cómo se presentó (el mismo nombre que la pestaña Evaluación); el papel en el estudio lo dice la pastilla. */}
                {!a7 && <DetailRow label="Evaluación de" value={rolDeclarado(estudio.tipo === 'con_coarrendatario')} />}
                {/* Reunión con Gerencia 23-oct: la central consultada es reserva de Cofianza. */}
                {!externo && centralDefinida(estudio) && <DetailRow label="Proveedor" value={PROVEEDOR_LABELS[estudio.proveedor] || estudio.proveedor} />}
                {estudio.duracion_contrato_meses != null && estudio.duracion_contrato_meses > 0 && (
                  <DetailRow label="Duración del contrato" value={`${estudio.duracion_contrato_meses} meses`} />
                )}
                <DetailRow
                  label="Quién pagó"
                  value={paga ? PAGO_LABELS[paga === 'gestor' ? 'inmobiliaria' : 'arrendatario'] : PAGO_LABELS[estudio.pago_por] || estudio.pago_por}
                />
                {!externo && estudio.referencia_proveedor && (
                  <DetailRow label="Código de la consulta en la central" value={estudio.referencia_proveedor} />
                )}
                <DetailRow label="Fecha de solicitud" value={formatDate(estudio.fecha_solicitud)} />
                <DetailRow label="Fecha de resultado" value={formatDate(estudio.fecha_completado)} />
                {estudio.solicitado_por && (
                  <DetailRow
                    label="Solicitado por"
                    value={`${estudio.solicitado_por.nombre} ${estudio.solicitado_por.apellido}`}
                  />
                )}
              </dl>
            </details>
        </div>

      </div>
    </Modal>
  )
}

const pesos = (n: number | null) => (n === null ? 'sin dato' : formatCurrency(n))

/**
 * Adenda 4 §13: cómo salió el endeudamiento con que decide Cofianza. Con
 * coarrendatarios válidos el máximo se mide con el del conjunto (Adenda 3 V2
 * §6.6); el del solicitante solo, que fijó sus puntos de endeudamiento, va
 * aparte y rotulado (sin dato si su central no estimó el ingreso). Solo
 * Cofianza (la API no lo manda a externos).
 */
function EndeudamientoMotor({ e }: { e: IEndeudamientoMotor }) {
  const c = e.conjunto ?? null
  // Sin el del conjunto la API siempre manda el del solicitante.
  const decide = c ? c.dti_pct : e.dti_pct
  if (decide === null) return null
  const supera = decide > e.maximo_pct
  const superaSolicitante = e.dti_pct !== null && e.dti_pct > e.maximo_pct
  const verificado = e.fuente === 'VERIFICADO_DOCUMENTAL'
  // La fianza entra una sola vez, también en el conjunto.
  const fianza = e.cuota_fianza_cop !== null ? ` + fianza ${pesos(e.cuota_fianza_cop)}` : ''
  const ingreso =
    verificado || e.factor === null || e.factor === 1 || e.ingreso_base_cop === null
      ? `ingreso ${verificado ? 'verificado' : 'estimado'} ${pesos(e.ingreso_ajustado_cop)}`
      : `ingreso estimado ${pesos(e.ingreso_base_cop)} × ${e.factor.toLocaleString('es-CO')} = ${pesos(e.ingreso_ajustado_cop)}`
  const delSolicitante = (
    <>
      <p className="text-xs mt-1">
        (cuotas {pesos(e.cuotas_cop)}
        {fianza}) / {ingreso}
      </p>
      {/* Adenda 4 R1: sin ingreso verificado no rechaza, pero el resultado puede ser cualquiera (rechazo por puntaje u otra regla, condición de coarrendatario, analista). */}
      {superaSolicitante && e.rama === 'sin_rechazo' && (
        <p className="text-xs mt-1">
          Supera el máximo sin ingreso verificado
          {e.puntos_por_comportamiento !== null ? ` (paga al día: ${e.puntos_por_comportamiento} de 15 puntos de endeudamiento)` : ''}: por sí solo no
          rechaza; el resultado sale del puntaje y de las demás reglas.
        </p>
      )}
      {superaSolicitante && e.rama === 'regla_dura' && <p className="text-xs mt-1">Supera el máximo con un ingreso verificado: es una condición obligatoria.</p>}
    </>
  )
  const losCoarrendatarios = c && c.coarrendatarios_validos > 1 ? 'los coarrendatarios' : 'el coarrendatario'
  return (
    <div>
      <h4 className="text-sm font-medium text-gray-700 mb-1">
        Endeudamiento con el que decide Cofianza{c ? ` (con ${losCoarrendatarios})` : ''}
      </h4>
      <div className={`text-sm p-3 rounded-lg border ${supera ? 'bg-red-50 border-red-200 text-red-800' : 'bg-gray-50 border-gray-200 text-gray-700'}`}>
        <p className="font-semibold">
          {decide.toLocaleString('es-CO')} % <span className="font-normal">(máximo {e.maximo_pct} %)</span>
        </p>
        {c ? (
          <p className="text-xs mt-1">
            (cuotas {pesos(c.cuotas_cop)}
            {fianza}) / ingreso {pesos(c.ingreso_ajustado_cop)}, con las cuotas y el ingreso{' '}
            {c.coarrendatarios_validos === 1 ? 'del coarrendatario válido' : `de los ${c.coarrendatarios_validos} coarrendatarios válidos`}
          </p>
        ) : (
          delSolicitante
        )}
        {/* Adenda 4 §10: el ingreso verificado registrado en la revisión cambia la cifra que decide. */}
        {e.estimado_pct != null && (
          <p className="text-xs mt-1">
            Con el ingreso estimado de la central daba {e.estimado_pct.toLocaleString('es-CO')} %; desde que se registró el ingreso verificado, decide esta cifra.
          </p>
        )}
        <p className="text-[11px] mt-1 text-gray-500">
          Es la cifra que cuenta para la decisión. La «cuota sobre ingreso» del reporte de la central es un dato crudo, sin el ajuste del ingreso ni la fianza.
        </p>
        {c && (
          <div className="mt-2 pt-2 border-t border-gray-200 text-gray-700">
            <p className="text-xs font-medium">
              {e.dti_pct === null
                ? `Del solicitante sin ${losCoarrendatarios}: sin dato.`
                : `Del solicitante sin ${losCoarrendatarios}: ${e.dti_pct.toLocaleString('es-CO')} %. El máximo del ${e.maximo_pct} % se mide con el del conjunto; este fijó sus puntos de endeudamiento.`}
            </p>
            {delSolicitante}
          </div>
        )}
      </div>
    </div>
  )
}
