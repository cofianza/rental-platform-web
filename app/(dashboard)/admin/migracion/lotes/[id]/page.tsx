/**
 * Tablero de un lote de migración (spec §8): conteo por estado, vista interna
 * de Cofianza (exposición y tarifa), Acta de Migración (§3.3) y la cartera
 * contrato por contrato con sus acciones (§5.1.3, §5.2.5, §6, §7) y las
 * actas de corrección de contratos ya activos (§3.8). Adenda 1: el documento de
 * los contratos PENDIENTES DE IDENTIFICACIÓN (§7) y los datos diferidos a la mora (§3);
 * el archivo original y el mapeo con que se cargó, para rastrear cada contrato (§5.6).
 */

'use client'

import Link from 'next/link'
import { useParams, useSearchParams } from 'next/navigation'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { SkeletonDetail } from '@/components/ui/Skeleton'
import { Button, ConfirmDialog, Modal, MotivoDialog, PageHeader, buttonClasses } from '@/components/ui'
import {
  IconAlertTriangle,
  IconArrowLeft,
  IconDollarSign,
  IconDownload,
  IconEye,
  IconFileCheck,
  IconFileText,
  IconFolderOpen,
  IconPencil,
  IconRefresh,
  IconScrollText,
  IconUpload,
  IconShield,
  IconX,
} from '@/components/icons'
import {
  Chip,
  FiltroBar,
  Kpi,
  KpiRow,
  SeccionEstado,
  SeccionHeader,
  Tabla,
  Td,
  fechaCorta,
  money,
  useSeccion,
  type ChipTone,
} from '@/components/dashboard/secciones/_shared'
import { ApiClientError } from '@/lib/api'
import { abrirEnPestana } from '@/lib/utils'
import { CoincidenciasListas } from '@/components/migracion/CoincidenciasListas'
import { CambiosCorreccion, CorreccionModal, ESTADO_CORRECCION_TONO } from '@/components/migracion/Correcciones'
import { IdentificacionPendiente, PanelDiferidos } from '@/components/migracion/Diferidos'
import { ResumenMapeo } from '@/components/migracion/MapeoNativo'
import { errorPdf, guardarArchivo, migracionService, motivoRevision, plazoVencido, respondidaTarde } from '@/services/migracionService'
import { useFirmantePendienteStore } from '@/stores/firmantePendiente.store'
import { useAuthStore } from '@/stores/auth.store'
import type {
  DetalleFilaExcluida,
  DetalleFilaMigrada,
  EstadoActa,
  EstadoLote,
  EstadoMigracion,
  ListasPersona,
  ResultadoAuditoria,
  VistaTablero,
} from '@/types/migracion'
import { fechaCompleta } from '@/lib/constants'

const ESTADO: Record<EstadoMigracion, { label: string; tone: ChipTone }> = {
  borrador: { label: 'Borrador', tone: 'gray' },
  pendiente_identificacion: { label: 'Pendiente de identificación', tone: 'yellow' },
  activa: { label: 'Fianza activa por migración', tone: 'green' },
  en_revision: { label: 'En revisión', tone: 'yellow' },
  // Suma los excluidos (declaración falsa, soportes no entregados) y los no migrados por documento no entregado.
  excluido: { label: 'Excluido o no migrado', tone: 'red' },
  terminado: { label: 'Terminado', tone: 'blue' },
  rechazado_validacion: { label: 'Rechazado en validación', tone: 'red' },
}

const ESTADO_LOTE: Record<EstadoLote, { label: string; tone: ChipTone }> = {
  procesado: { label: 'Procesado', tone: 'blue' },
  en_firma: { label: 'Acta en firma', tone: 'yellow' },
  activo: { label: 'Activo', tone: 'green' },
  expirado: { label: 'Expirado', tone: 'gray' },
  cancelado: { label: 'Cancelado', tone: 'red' },
}

const ESTADO_ACTA: Record<EstadoActa, { label: string; tone: ChipTone }> = {
  creando: { label: 'Enviando a Auco', tone: 'blue' },
  en_firma: { label: 'En firma', tone: 'yellow' },
  completo: { label: 'Firmada', tone: 'green' },
  incompleto: { label: 'Sin firmar', tone: 'red' },
  cancelado: { label: 'Cancelada', tone: 'gray' },
  fallido: { label: 'Envío fallido', tone: 'red' },
}

const MOTIVO_ACTA: Record<string, string> = {
  AUCO_UPLOAD: 'Auco no recibió el documento. Envíelo de nuevo.',
  HUERFANO: 'El envío a Auco no se confirmó. Envíelo de nuevo.',
  FUERA_PLAZO: 'La última firma llegó después del vencimiento del lote.',
  EXPIRED: 'El proceso de firma venció en Auco.',
  REJECTED: 'Un firmante rechazó el acta en Auco.',
  CANCELADO: 'El lote se canceló antes de la firma.',
}

const FIRMANTE: Record<string, string> = { representante_legal: 'Representante legal', cofianza: 'Cofianza' }

const RESULTADO_AUDITORIA: Record<ResultadoAuditoria, { label: string; tone: ChipTone }> = {
  conforme: { label: 'Conforme', tone: 'green' },
  declaracion_falsa: { label: 'Declaración falsa', tone: 'red' },
  no_entregado: { label: 'Soportes no entregados', tone: 'red' },
}

const INPUT =
  'w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 disabled:opacity-50'

const msg = (e: unknown, def: string) => (e instanceof Error && e.message) || def
const pct = (n: number | string | null | undefined) =>
  n == null ? '—' : `${Number(n).toLocaleString('es-CO', { maximumFractionDigits: 2 })} %`
const hoy = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Bogota' })
/** AAAA-MM-DD en Bogotá de un instante (la activación del contrato, §5.2.5). */
const diaBogota = (iso: string) => new Date(iso).toLocaleDateString('en-CA', { timeZone: 'America/Bogota' })
const siNo = (b: boolean | null) => (b == null ? '—' : b ? 'Sí' : 'No')

function Marca({ reportable }: { reportable: boolean | null }) {
  if (reportable == null) return <span className="text-ink-400">—</span>
  return reportable ? <Chip tone="green">REPORTABLE</Chip> : <Chip tone="orange">NO REPORTABLE</Chip>
}

function Dato({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-[11px] font-semibold uppercase tracking-wide text-ink-500">{label}</dt>
      <dd className="mt-0.5 text-sm text-ink-900">{children}</dd>
    </div>
  )
}

type Dialogo =
  | { tipo: 'revision' | 'quitarRevision' | 'auditoria' | 'verificacion' | 'cancelarLote' }
  // `nota`: lo ya escrito, al volver del paso 2 porque la exclusión falló.
  | { tipo: 'excluirNota'; nota?: string }
  | { tipo: 'excluir'; nota: string }
  | { tipo: 'decision'; auditoriaId: string; resultado: ResultadoAuditoria }
  | { tipo: 'cancelarCorreccion'; correccionId: string; numero: number }
  | { tipo: 'identificar'; tipoDocumento: string; numero: string }

export default function LoteMigracionPage() {
  const { id } = useParams<{ id: string }>()
  const tablero = useSeccion(() => migracionService.tablero(id))
  const acta = useSeccion(() => migracionService.estadoActa(id))
  const correcciones = useSeccion(() => migracionService.listarCorrecciones(id))
  // Modal «Corregir con acta» (§3.8): abierto desde el lote (sin contrato) o desde el detalle de uno.
  const [corrigiendo, setCorrigiendo] = useState<{ inicial: DetalleFilaMigrada | null } | null>(null)

  const [filtro, setFiltro] = useState<EstadoMigracion | null>(null)
  const [ocupado, setOcupado] = useState<string | null>(null)
  const [dialogo, setDialogo] = useState<Dialogo | null>(null)
  const [verMapeo, setVerMapeo] = useState(false)

  // Detalle del contrato migrado (una fila del lote)
  const [filaId, setFilaId] = useState<string | null>(null)
  const [det, setDet] = useState<DetalleFilaMigrada | null>(null)
  const [detError, setDetError] = useState<string | null>(null)
  const [fechaAut, setFechaAut] = useState(hoy)
  const [notas, setNotas] = useState('')
  const [soporte, setSoporte] = useState<File | null>(null)
  // Adenda 1 §6: el documento entregado coincide en listas restrictivas (409 al registrarlo).
  const [listasIdent, setListasIdent] = useState<ListasPersona | null>(null)

  const abrirDetalle = async (fid: string) => {
    setFilaId(fid)
    setDet(null)
    setDetError(null)
    setListasIdent(null)
    setNotas('')
    setSoporte(null)
    setFechaAut(hoy())
    try {
      setDet(await migracionService.detalleFila(fid))
    } catch (e) {
      setDetError(msg(e, 'No se pudo cargar el contrato'))
    }
  }

  // Enlace directo a un contrato (?fila=…): lo usan la lista de auditorías abiertas y su aviso de vencimiento (§7.3.4).
  // Depende de la query: un aviso del mismo lote cambia solo ?fila y la página no se vuelve a montar.
  const filaParam = useSearchParams().get('fila')
  // Spec §3.3: sin el firmante de Cofianza el acta no puede salir a firma (la API responde 422).
  const faltaFirmante = useFirmantePendienteStore((st) => st.falta)
  const cargarFirmante = useFirmantePendienteStore((st) => st.cargar)
  const esAdmin = useAuthStore((st) => st.user?.rol) === 'administrador'
  useEffect(() => {
    void cargarFirmante()
  }, [cargarFirmante])

  useEffect(() => {
    if (filaParam) void abrirDetalle(filaParam)
  }, [filaParam])

  /** Corre una acción con candado y toast; devuelve false si falló (MotivoDialog conserva el texto). */
  const correr = async (clave: string, fn: () => Promise<unknown>, error: string) => {
    setOcupado(clave)
    try {
      await fn()
      return true
    } catch (e) {
      const fallas = e instanceof ApiClientError ? (e.details as { fallas?: { firmante: string; motivo: string }[] } | undefined)?.fallas : undefined
      const listas = e instanceof ApiClientError ? (e.details as { listas?: ListasPersona } | undefined)?.listas : undefined
      if (listas?.estado === 'por_confirmar') setListasIdent(listas)
      toast.error(msg(e, error), fallas?.length ? { description: fallas.map((f) => `${f.firmante}: ${f.motivo}`).join(' · ') } : undefined)
      return false
    } finally {
      setOcupado(null)
    }
  }

  /** Acción sobre la fila: actualiza el detalle y el tablero. */
  const accionFila = (clave: string, fn: () => Promise<DetalleFilaMigrada | DetalleFilaExcluida>, ok: string) =>
    correr(
      clave,
      async () => {
        const r = await fn()
        setDet(r)
        setNotas('')
        setSoporte(null)
        toast.success(ok)
        if ('inmobiliaria_suspendida' in r && r.inmobiliaria_suspendida)
          toast.warning('Se suspendieron las nuevas migraciones de esta inmobiliaria hasta decisión de la Gerencia General.')
        tablero.reload()
      },
      'No se pudo completar la acción',
    )

  const accionActa = (clave: string, fn: () => Promise<unknown>, ok: string) =>
    correr(
      clave,
      async () => {
        await fn()
        toast.success(ok)
        acta.reload()
        tablero.reload()
      },
      'No se pudo completar la acción',
    )

  const accionCorreccion = (clave: string, fn: () => Promise<unknown>, ok: string) =>
    correr(
      clave,
      async () => {
        await fn()
        toast.success(ok)
        correcciones.reload()
        tablero.reload()
      },
      'No se pudo completar la acción',
    )

  const descargarTablero = (vista: VistaTablero) =>
    correr(`xlsx-${vista}`, async () => guardarArchivo(await migracionService.tableroXlsx(id, vista)), 'No se pudo descargar el tablero')

  const t = tablero.data
  const a = acta.data?.acta ?? null
  const loteEstado = acta.data?.lote.estado ?? t?.lote.estado
  const loteAbierto = loteEstado === 'procesado' || loteEstado === 'en_firma'
  const actaViva = a?.estado === 'creando' || a?.estado === 'en_firma'
  // §3.4: firmada y la activación aún reintentándose: no se pide otra firma ni se cancela el lote.
  const actaFirmada = a?.estado === 'completo'
  const filas = (t?.filas ?? []).filter((f) => !filtro || f.estado === filtro)

  // Misma condición que exigirMigrado en la API: 'terminado' también agrupa contratos cancelados, que no admiten auditoría ni exclusión.
  const migrado = det && !det.excluido_en && (det.contrato?.estado === 'vigente' || det.contrato?.estado === 'finalizado')
  const vigente = det && (det.estado === 'activa' || det.estado === 'en_revision')
  const auditoriaAbierta = det?.auditorias.find((x) => !x.resultado) ?? null

  // §3.8: solo contratos con fianza activa por migración de un lote activo; una corrección a la vez por lote (la API responde 409).
  const correccionPendiente = (correcciones.data ?? []).some((c) => c.estado === 'en_firma' || c.estado === 'firmada')
  const puedeCorregir = loteEstado === 'activo' && !correccionPendiente
  const elegibles = (t?.filas ?? [])
    .filter((f) => f.contrato_id && (f.estado === 'activa' || f.estado === 'en_revision'))
    .map((f) => ({ fila_id: f.fila_id, etiqueta: [f.contrato_numero ?? `Fila ${f.n_fila}`, f.direccion, f.arrendatario].filter(Boolean).join(' · ') }))

  return (
    <div className="space-y-8">
      <PageHeader
        // Cuatro botones no caben al lado del título: van debajo y el número del lote no se parte.
        className="sm:flex-col sm:items-start"
        title={t ? `Lote ${t.lote.numero}` : 'Lote de migración'}
        subtitle={
          t
            ? `${t.lote.inmobiliaria ?? 'Inmobiliaria'} · creado ${fechaCorta(t.lote.created_at)} · ${
                t.lote.activado_en ? `activado ${fechaCorta(t.lote.activado_en)}` : `vence ${fechaCorta(t.lote.vence_en)}`
              }`
            : undefined
        }
        actions={
          <>
            <Link href="/admin/migracion" className={buttonClasses('secondary')}>
              <IconArrowLeft size={16} /> Migración
            </Link>
            {/* Adenda 1 §5.6: el archivo tal como se cargó. Los lotes antiguos no lo guardaron: sin botón. */}
            {t?.lote.tiene_archivo !== false && (
              <Button
                variante="secondary"
                disabled={!t || !!ocupado}
                onClick={() =>
                  t &&
                  correr('archivo', async () => guardarArchivo(await migracionService.archivoOriginal(id, t.lote.numero)), 'No se pudo descargar el archivo original')
                }
              >
                <IconDownload size={16} /> {ocupado === 'archivo' ? 'Descargando…' : 'Archivo original (Excel)'}
              </Button>
            )}
            <Button variante="secondary" onClick={() => descargarTablero('cofianza')} disabled={!t || !!ocupado}>
              <IconDownload size={16} /> {ocupado === 'xlsx-cofianza' ? 'Descargando…' : 'Tablero Cofianza (Excel)'}
            </Button>
            <Button variante="secondary" onClick={() => descargarTablero('inmobiliaria')} disabled={!t || !!ocupado}>
              <IconDownload size={16} /> {ocupado === 'xlsx-inmobiliaria' ? 'Descargando…' : 'Tablero inmobiliaria (Excel)'}
            </Button>
          </>
        }
      />

      <SeccionEstado loading={tablero.loading} datos={!!tablero.data} error={tablero.error} onRetry={tablero.reload}>
        {t && (
          <>
            <section>
              <SeccionHeader
                title="Contratos por estado"
                subtitle={`${t.resumen.total_cargado} filas cargadas · ${t.resumen.aceptados} aceptadas · ${t.resumen.rechazados} rechazadas · ${t.resumen.activos} activas. Toque un estado para filtrar.`}
                right={<Chip tone={ESTADO_LOTE[t.lote.estado].tone}>{ESTADO_LOTE[t.lote.estado].label}</Chip>}
              />
              <KpiRow cols={3}>
                {(Object.keys(ESTADO) as EstadoMigracion[]).map((e) => (
                  <Kpi
                    key={e}
                    label={ESTADO[e].label}
                    value={t.conteos[e] ?? 0}
                    tone={ESTADO[e].tone === 'red' ? 'red' : ESTADO[e].tone === 'green' ? 'green' : 'gray'}
                    active={filtro === e}
                    onClick={() => setFiltro(filtro === e ? null : e)}
                  />
                ))}
              </KpiRow>
              {/* Adenda 1 §5.6: con qué archivo y mapeo se cargó el lote. */}
              <p className="mt-3 text-sm text-gray-700">
                {t.lote.mapeo_aplicado ? (
                  <>
                    Cargado con el archivo del sistema de la inmobiliaria (hoja «{t.lote.mapeo_aplicado.hoja ?? 'la primera'}», títulos en la fila{' '}
                    {t.lote.mapeo_aplicado.fila_encabezados}).{' '}
                    <button type="button" onClick={() => setVerMapeo(true)} className="font-semibold text-primary-700 hover:underline">
                      Ver mapeo aplicado
                    </button>
                  </>
                ) : (
                  'Cargado con la plantilla de Cofianza.'
                )}
                {t.lote.archivo_hash && <span className="mt-0.5 block text-xs text-ink-500">Huella del archivo: {t.lote.archivo_hash.slice(0, 12)}…</span>}
              </p>
            </section>

            <section>
              <SeccionHeader title="Solo Cofianza" subtitle="No se comparte con la inmobiliaria. La exposición suma 18 cánones por contrato con cobertura." />
              {t.cofianza.alerta_exposicion_en && (
                <div role="alert" className="mb-3 flex items-start gap-2 rounded-xl border border-coral-200 bg-coral-50 p-3 text-sm text-coral-800">
                  <IconAlertTriangle size={18} className="mt-0.5 shrink-0" />
                  <span>
                    El lote superó el umbral de exposición ({money(t.cofianza.umbral_alerta_cop)}) el{' '}
                    {fechaCorta(t.cofianza.alerta_exposicion_en)}. Se avisó a la Gerencia General; la carga no se bloquea.
                  </span>
                </div>
              )}
              <KpiRow cols={3}>
                <Kpi
                  label="Exposición acumulada"
                  value={money(t.cofianza.exposicion_cop)}
                  sub={`Al procesar: ${money(t.cofianza.exposicion_al_procesar_cop)} · umbral ${money(t.cofianza.umbral_alerta_cop)}`}
                  tone={t.cofianza.alerta_exposicion_en ? 'orange' : 'gray'}
                  accent={t.cofianza.alerta_exposicion_en ? 'warning' : 'none'}
                  Icon={IconShield}
                />
                <Kpi
                  label="Tarifa mensual total"
                  value={money(t.cofianza.tarifa_mensual_cop)}
                  sub={`Con IVA: ${money(t.cofianza.tarifa_mensual_con_iva_cop)}`}
                  tone="green"
                  Icon={IconDollarSign}
                />
                <Kpi label="Tarifa / exposición" value={pct(t.cofianza.relacion_pct)} sub="Tarifa mensual sin IVA sobre la exposición" />
              </KpiRow>
            </section>
          </>
        )}
      </SeccionEstado>

      <section>
        <SeccionHeader
          title="Acta de Migración"
          subtitle="La firma del representante legal y de Cofianza por Auco activa todos los contratos del lote a la vez."
        />
        <SeccionEstado loading={acta.loading} datos={!!acta.data} error={acta.error} onRetry={acta.reload}>
          <div className="space-y-3 rounded-xl border border-ink-200 bg-white p-4">
            {a ? (
              <>
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <Chip tone={ESTADO_ACTA[a.estado].tone}>
                    {actaFirmada && loteAbierto ? 'Firmada, activándose' : ESTADO_ACTA[a.estado].label}
                  </Chip>
                  <span className="text-ink-600">
                    Intento {a.intento} · {a.cerrado_en ? `cerrada ${fechaCorta(a.cerrado_en)}` : `vence ${fechaCorta(a.expira_en)}`}
                  </span>
                </div>
                {a.motivo && <p className="text-xs text-red-700">{MOTIVO_ACTA[a.motivo] ?? 'El proceso de firma no terminó. Envíe el acta de nuevo.'}</p>}
                {actaFirmada && loteAbierto && (
                  <p className="text-xs text-ink-600">
                    El acta ya está firmada: la plataforma está activando los contratos. Pulse «Actualizar estado» en unos minutos.
                  </p>
                )}
                <ul className="space-y-1 text-sm">
                  {a.firmantes.map((f) => (
                    <li key={f.parteId} className="flex items-center gap-2">
                      {f.firmadoEn ? <IconFileCheck size={14} className="text-primary-600" /> : <IconFileText size={14} className="text-ink-400" />}
                      <span className="font-medium">{FIRMANTE[f.parteId] ?? f.parteId}</span>
                      <span className="text-ink-500">{f.firmadoEn ? `firmó el ${fechaCorta(f.firmadoEn)}` : 'pendiente'}</span>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="text-sm text-ink-600">El acta está generada y aún no se ha enviado a firma.</p>
            )}
            {acta.data?.lote.rep_legal?.nombre && (
              <p className="text-xs text-ink-600">
                Firma por la inmobiliaria: {acta.data.lote.rep_legal.nombre}
                {acta.data.lote.rep_legal.documento ? `, documento ${acta.data.lote.rep_legal.documento}` : ''} ·{' '}
                {[acta.data.lote.rep_legal.email, acta.data.lote.rep_legal.celular].filter(Boolean).join(' · ')}. Si algún dato está mal,
                cancele el lote y cargue de nuevo el archivo.
              </p>
            )}
            <div className="flex flex-wrap gap-2 pt-1">
              {loteAbierto && !actaViva && !actaFirmada && faltaFirmante && (
                <p className="w-full text-sm text-red-700">
                  No se puede enviar a firma: falta registrar quién firma por Cofianza.{' '}
                  {esAdmin ? (
                    <Link href="/configuracion/empresa" className="font-semibold underline">
                      Completar en Datos de la empresa
                    </Link>
                  ) : (
                    'Pídale a un administrador que lo complete en Configuración › Datos de la empresa.'
                  )}
                </p>
              )}
              {loteAbierto && !actaViva && !actaFirmada && (
                <Button
                  onClick={() => accionActa('enviar', () => migracionService.enviarActa(id), 'Acta enviada a firma por Auco')}
                  disabled={!!ocupado || faltaFirmante === true}
                >
                  <IconScrollText size={16} /> {ocupado === 'enviar' ? 'Enviando…' : a ? 'Enviar de nuevo a firma' : 'Enviar a firma'}
                </Button>
              )}
              {a && (
                <Button
                  variante="secondary"
                  onClick={() => accionActa('actualizar', () => migracionService.actualizarActa(id), 'Estado del acta actualizado')}
                  disabled={!!ocupado}
                >
                  <IconRefresh size={16} /> {ocupado === 'actualizar' ? 'Consultando…' : 'Actualizar estado'}
                </Button>
              )}
              <Button
                variante="secondary"
                onClick={() =>
                  correr(
                    'ver-acta',
                    async () => {
                      await abrirEnPestana(async () => (await migracionService.actaPdf(id)).url)
                    },
                    'No se pudo abrir el acta',
                  )
                }
                disabled={!!ocupado}
              >
                <IconEye size={16} /> {a?.firmada ? 'Ver acta firmada' : 'Ver acta'}
              </Button>
              {loteAbierto && !actaFirmada && (
                <Button variante="danger" onClick={() => setDialogo({ tipo: 'cancelarLote' })} disabled={!!ocupado}>
                  <IconX size={16} /> Cancelar lote
                </Button>
              )}
            </div>
          </div>
        </SeccionEstado>
      </section>

      {(loteEstado === 'activo' || (correcciones.data?.length ?? 0) > 0) && (
        <section>
          <SeccionHeader
            title="Actas de corrección"
            subtitle="Un contrato ya activado solo se corrige con un acta nueva firmada por el representante legal y por Cofianza. Nada cambia hasta la firma."
            right={
              puedeCorregir && elegibles.length > 0 ? (
                <Button tamano="sm" onClick={() => setCorrigiendo({ inicial: null })} disabled={!!ocupado}>
                  <IconPencil size={14} /> Corregir con acta
                </Button>
              ) : undefined
            }
          />
          <SeccionEstado
            loading={correcciones.loading} datos={!!correcciones.data}
            error={correcciones.error}
            onRetry={correcciones.reload}
            vacio={(correcciones.data?.length ?? 0) === 0 && { icon: IconScrollText, titulo: 'Este lote no tiene correcciones' }}
          >
            {correccionPendiente && (
              <p className="mb-3 text-xs text-ink-600">Hay una corrección en curso. Para proponer otra, espere a que termine o cancélela.</p>
            )}
            <ul className="space-y-3">
              {(correcciones.data ?? []).map((c) => (
                <li key={c.id} className="space-y-3 rounded-xl border border-ink-200 bg-white p-4">
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-semibold text-ink-900">Corrección {c.numero}</span>
                    <Chip tone={ESTADO_CORRECCION_TONO[c.estado]}>{c.estado_etiqueta}</Chip>
                    <span className="text-ink-600">
                      Propuesta {fechaCorta(c.creada_en)}
                      {c.aplicada_en
                        ? ` · aplicada ${fechaCorta(c.aplicada_en)}`
                        : c.estado === 'en_firma' && c.acta
                          ? ` · vence ${fechaCorta(c.acta.expira_en)}`
                          : ''}
                    </span>
                  </div>
                  <p className="text-xs text-ink-600">Motivo: {c.motivo}</p>
                  {c.contratos.map((k) => (
                    <div key={k.fila_id}>
                      <p className="text-xs font-semibold text-ink-700">Contrato {k.contrato_numero ?? '—'}</p>
                      <CambiosCorreccion campos={k.campos} />
                    </div>
                  ))}
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variante="secondary"
                      tamano="sm"
                      disabled={!!ocupado}
                      onClick={() =>
                        correr(
                          `ver-corr-${c.id}`,
                          async () => {
                            await abrirEnPestana(async () => (await migracionService.actaCorreccionPdf(c.id)).url)
                          },
                          'No se pudo abrir el acta',
                        )
                      }
                    >
                      <IconEye size={14} /> {c.acta?.firmada ? 'Ver acta firmada' : 'Ver acta'}
                    </Button>
                    {(c.estado === 'en_firma' || c.estado === 'firmada') && (
                      <Button
                        variante="secondary"
                        tamano="sm"
                        disabled={!!ocupado}
                        onClick={() => accionCorreccion(`act-corr-${c.id}`, () => migracionService.actualizarCorreccion(c.id), 'Estado de la corrección actualizado')}
                      >
                        <IconRefresh size={14} /> {ocupado === `act-corr-${c.id}` ? 'Consultando…' : 'Actualizar estado'}
                      </Button>
                    )}
                    {c.estado === 'en_firma' && (
                      <Button
                        variante="danger"
                        tamano="sm"
                        disabled={!!ocupado}
                        onClick={() => setDialogo({ tipo: 'cancelarCorreccion', correccionId: c.id, numero: c.numero })}
                      >
                        <IconX size={14} /> Cancelar
                      </Button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </SeccionEstado>
        </section>
      )}

      <section>
        <SeccionHeader title="Contratos del lote" />
        <SeccionEstado
          loading={tablero.loading} datos={!!tablero.data}
          error={tablero.error}
          onRetry={tablero.reload}
          vacio={filas.length === 0 && { icon: IconFolderOpen, titulo: filtro ? 'No hay contratos en este estado' : 'El lote no tiene filas' }}
        >
          {filtro && (
            <FiltroBar count={`${filas.length} contratos`} onClear={() => setFiltro(null)}>
              <Chip tone={ESTADO[filtro].tone}>{ESTADO[filtro].label}</Chip>
            </FiltroBar>
          )}
          <Tabla head={['Fila', 'Inmueble', 'Arrendatario', 'Canon', 'Estado', 'Marca', 'Tarifa', 'Contrato', '']}>
            {filas.map((f) => (
              <tr key={f.fila_id}>
                <Td conRotulo>{f.n_fila}</Td>
                <Td>
                  {f.direccion ?? '—'}
                  {f.municipio && <span className="block text-[11px] text-ink-500">{f.municipio}</span>}
                </Td>
                <Td>
                  {f.arrendatario}
                  <span className="block text-[11px] text-ink-500">{f.documento || 'Sin documento'}</span>
                </Td>
                <Td className="whitespace-nowrap">{money(f.canon)}</Td>
                <Td>
                  <Chip tone={ESTADO[f.estado].tone}>{f.estado_etiqueta}</Chip>
                  {f.motivos.length > 0 && <span className="mt-1 block text-[11px] text-red-700">{f.motivos.join('; ')}</span>}
                  {f.en_revision_motivo && <span className="mt-1 block text-[11px] text-amber-700">{motivoRevision(f.en_revision_motivo)}</span>}
                  {f.estado === 'pendiente_identificacion' && (
                    <span className="mt-1 block text-[11px] text-amber-700">
                      {f.identificacion_vence_en
                        ? `Sin cobertura · documento hasta el ${fechaCorta(f.identificacion_vence_en)}`
                        : 'Sin cobertura hasta que se entregue el documento'}
                    </span>
                  )}
                </Td>
                <Td>
                  <Marca reportable={f.reportable} />
                </Td>
                <Td className="whitespace-nowrap">{pct(f.tarifa_pct)}</Td>
                <Td className="whitespace-nowrap">
                  {f.contrato_id ? (
                    <Link href={`/contratos/${f.contrato_id}`} className="font-semibold text-primary-700 hover:underline">
                      {f.contrato_numero ?? 'Ver'}
                    </Link>
                  ) : (
                    '—'
                  )}
                </Td>
                <Td className="text-right">
                  {f.estado !== 'rechazado_validacion' && (
                    <Button variante="secondary" tamano="sm" onClick={() => abrirDetalle(f.fila_id)}>
                      Detalle
                    </Button>
                  )}
                </Td>
              </tr>
            ))}
          </Tabla>
        </SeccionEstado>
      </section>

      <Modal isOpen={!!filaId} onClose={() => setFilaId(null)} title={det ? `Contrato migrado · fila ${det.n_fila}` : 'Contrato migrado'} size="xl" closeOnBackdrop>
        {detError ? (
          <div role="alert" className="text-center">
            <p className="text-sm text-red-700">{detError}</p>
            <Button variante="secondary" className="mt-3" onClick={() => filaId && abrirDetalle(filaId)}>
              <IconRefresh size={14} /> Reintentar
            </Button>
          </div>
        ) : !det ? (
          <SkeletonDetail bloques={2} etiqueta="Cargando el contrato migrado…" />
        ) : (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              <Chip tone={ESTADO[det.estado].tone}>{det.estado_etiqueta}</Chip>
              <Marca reportable={det.reportable} />
              {det.reportable_motivo === 'formato_anterior' && <Chip tone="gray">Firmado sobre formato anterior</Chip>}
              {det.reportable_motivo === 'sin_autorizacion_reporte' && <Chip tone="gray">El contrato no autoriza el reporte</Chip>}
              {det.contrato && (
                <Link href={`/contratos/${det.contrato.id}`} className="text-xs font-semibold text-primary-700 hover:underline">
                  Ver contrato {det.contrato.numero ?? ''}
                </Link>
              )}
            </div>
            {det.estado === 'pendiente_identificacion' && (
              <IdentificacionPendiente
                det={det}
                ocupado={ocupado}
                onRegistrar={(tipoDocumento, numero) => setDialogo({ tipo: 'identificar', tipoDocumento, numero })}
              />
            )}
            {det.estado === 'pendiente_identificacion' && listasIdent && (
              <CoincidenciasListas
                inmobiliariaId={listasIdent.inmobiliaria_id}
                persona={{ documento: listasIdent.documento, nombre: listasIdent.nombre, n_fila: det.n_fila }}
                listas={listasIdent}
                consecuencia="El contrato sigue sin cobertura."
                onDecidida={(decision) => {
                  setListasIdent(null)
                  // Confirmada: registrarlo de nuevo vuelve a negarse (409); el caso queda con los administradores.
                  if (decision === 'descartada') toast.info('Registre de nuevo el documento.')
                }}
              />
            )}
            {det.en_revision_motivo && <p className="text-sm text-amber-700">En revisión: {motivoRevision(det.en_revision_motivo)}</p>}
            {det.excluido_en &&
              (det.excluido_motivo === 'documento_no_entregado' ? (
                <p className="text-sm text-red-700">
                  No migrado el {fechaCorta(det.excluido_en)} · documento del arrendatario no entregado en el plazo. Nunca tuvo cobertura.
                </p>
              ) : (
                <p className="text-sm text-red-700">
                  Excluido el {fechaCorta(det.excluido_en)} ·{' '}
                  {det.excluido_motivo === 'auditoria_no_entregada' ? 'soportes de auditoría no entregados' : 'declaración falsa'}. Sin cobertura desde el origen.
                </p>
              ))}

            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <Dato label="Inmueble">
                {det.datos.direccion ?? '—'}
                {det.datos.municipio ? `, ${det.datos.municipio}` : ''}
              </Dato>
              <Dato label="Destinación">{det.datos.destinacion === 'comercial' ? 'Comercial' : 'Vivienda'}</Dato>
              <Dato label="Canon sin IVA">{money(det.datos.canon)}</Dato>
              <Dato label="Arrendatario">
                {[det.datos.arrendatario.nombre, det.datos.arrendatario.apellido].filter(Boolean).join(' ') || det.datos.arrendatario.razon_social}
                <span className="block text-xs text-ink-500">
                  {det.datos.arrendatario.numero_documento
                    ? `${det.datos.arrendatario.tipo_documento ?? ''} ${det.datos.arrendatario.numero_documento}`
                    : 'Sin documento'}
                </span>
              </Dato>
              <Dato label="Contacto">
                {det.contacto?.telefono || det.datos.arrendatario.celular || '—'}
                <span className="block text-xs text-ink-500">{det.contacto?.email || det.datos.arrendatario.email || ''}</span>
              </Dato>
              <Dato label="Coarrendatarios">
                {(det.coarrendatarios_entregados ?? det.datos.coarrendatarios).map((c) => c.nombre).join(', ') || 'Ninguno'}
              </Dato>
              <Dato label="Origen">
                {t?.lote.mapeo_aplicado
                  ? `Fila ${det.n_fila} de la hoja «${t.lote.mapeo_aplicado.hoja ?? 'la primera'}» del archivo original`
                  : `Fila ${det.n_fila} de la plantilla (hoja Contratos)`}
              </Dato>
              <Dato label="Vigencia">
                {fechaCorta(det.datos.fecha_inicio)} – {fechaCorta(det.datos.fecha_vencimiento)}
              </Dato>
              <Dato label="Activación">{fechaCorta(det.contrato?.fecha_firma)}</Dato>
              <Dato label="Declaraciones">
                Al día: {siNo(det.datos.declaraciones.al_dia)} · Mora {t?.lote.meses_sin_mora ?? 6} meses: {siNo(det.datos.declaraciones.mora_reciente)} ·{' '}
                {/* Adenda 1 §4: la autorización de reporte reemplaza a «plantilla entregada» (lotes anteriores). */}
                {'autoriza_reporte' in det.datos.declaraciones ? (
                  <>
                    Autoriza el reporte: {siNo(det.datos.declaraciones.autoriza_reporte ?? null)}
                    {det.datos.declaraciones.autoriza_reporte_excepcion && ' (excepción al lote)'}
                  </>
                ) : (
                  <>Plantilla entregada: {siNo(det.datos.declaraciones.plantilla_entregada ?? null)}</>
                )}
              </Dato>
              <Dato label="Tarifa en el acta">{pct(det.tarifa_acta_pct)}</Dato>
              <Dato label="Tarifa vigente">
                {pct(det.tarifa_vigente_pct)}
                {det.tarifa_desde && <span className="block text-xs text-ink-500">desde {fechaCorta(det.tarifa_desde)}</span>}
              </Dato>
              {det.verificacion_individual_en && <Dato label="Verificación individual">{fechaCorta(det.verificacion_individual_en)}</Dato>}
            </dl>

            {(det.advertencias.length > 0 || det.datos.observaciones) && (
              <div className="text-xs text-ink-600">
                {det.advertencias.map((w) => (
                  <p key={w} className="text-coral-700">
                    {w}
                  </p>
                ))}
                {det.datos.observaciones && <p>Observaciones: {det.datos.observaciones}</p>}
              </div>
            )}

            {migrado && (
              <div className="flex flex-wrap gap-2 border-t border-ink-100 pt-4">
                {vigente &&
                  (det.en_revision ? (
                    <Button variante="secondary" tamano="sm" onClick={() => setDialogo({ tipo: 'quitarRevision' })} disabled={!!ocupado}>
                      Quitar de revisión
                    </Button>
                  ) : (
                    <Button variante="secondary" tamano="sm" onClick={() => setDialogo({ tipo: 'revision' })} disabled={!!ocupado}>
                      Marcar en revisión
                    </Button>
                  ))}
                {vigente && det.reportable === false && ['formato_anterior', 'sin_autorizacion_reporte'].includes(det.reportable_motivo ?? '') && (
                  <Button variante="secondary" tamano="sm" onClick={() => setDialogo({ tipo: 'verificacion' })} disabled={!!ocupado}>
                    <IconFileCheck size={14} /> Verificación individual
                  </Button>
                )}
                {!auditoriaAbierta && (
                  <Button variante="secondary" tamano="sm" onClick={() => setDialogo({ tipo: 'auditoria' })} disabled={!!ocupado}>
                    Requerir auditoría
                  </Button>
                )}
                <Button variante="danger" tamano="sm" onClick={() => setDialogo({ tipo: 'excluirNota' })} disabled={!!ocupado}>
                  Excluir por declaración falsa
                </Button>
                {puedeCorregir && det.contrato?.estado === 'vigente' && vigente && (
                  <Button
                    variante="secondary"
                    tamano="sm"
                    disabled={!!ocupado}
                    onClick={() => {
                      setCorrigiendo({ inicial: det })
                      setFilaId(null)
                    }}
                  >
                    <IconPencil size={14} /> Corregir con acta
                  </Button>
                )}
              </div>
            )}

            {vigente && det.reportable === false && (
              <div className="rounded-lg border border-ink-200 p-3">
                <p className="text-sm font-semibold text-ink-900">Pasar a REPORTABLE por autorización del arrendatario</p>
                <p className="mt-0.5 text-xs text-ink-500">La tarifa baja a la base desde el mes siguiente a la autorización.</p>
                <div className="mt-2 flex flex-wrap items-end gap-2">
                  <label className="text-xs font-medium text-gray-700">
                    Fecha de la autorización
                    <input
                      type="date"
                      // §5.2.5 «con posterioridad»: no antes de la activación (la API responde 400).
                      min={det.contrato?.fecha_firma ? diaBogota(det.contrato.fecha_firma) : undefined}
                      max={hoy()}
                      value={fechaAut} onChange={(e) => setFechaAut(e.target.value)} className={`${INPUT} mt-1 block w-44`} />
                  </label>
                  <Button
                    tamano="sm"
                    disabled={!!ocupado || !fechaCompleta(fechaAut)}
                    onClick={() =>
                      accionFila(
                        'reportable',
                        () => migracionService.pasarAReportable(det.id, { motivo: 'autorizacion_arrendatario', fecha: fechaAut }),
                        'El contrato quedó REPORTABLE',
                      )
                    }
                  >
                    {ocupado === 'reportable' ? 'Guardando…' : 'Registrar autorización'}
                  </Button>
                </div>
              </div>
            )}

            {migrado && <PanelDiferidos key={det.id} det={det} ocupado={ocupado} onAccion={accionFila} />}

            {det.correcciones.length > 0 && (
              <div>
                <p className="mb-2 text-sm font-semibold text-ink-900">Correcciones</p>
                <ul className="space-y-2">
                  {det.correcciones.map((c) => (
                    <li key={c.id} className="rounded-lg border border-ink-200 p-3 text-xs text-ink-700">
                      <div className="mb-1 flex flex-wrap items-center gap-2">
                        <span className="font-semibold">Corrección {c.numero}</span>
                        <Chip tone={ESTADO_CORRECCION_TONO[c.estado]}>{c.estado_etiqueta}</Chip>
                        <span>{c.aplicada_en ? `aplicada ${fechaCorta(c.aplicada_en)}` : `propuesta ${fechaCorta(c.creada_en)}`}</span>
                      </div>
                      <CambiosCorreccion campos={c.campos} />
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div>
              <p className="mb-2 text-sm font-semibold text-ink-900">Auditorías</p>
              {det.auditorias.length === 0 ? (
                <p className="text-xs text-ink-500">Sin auditorías.</p>
              ) : (
                <ul className="space-y-2">
                  {det.auditorias.map((au) => (
                    <li key={au.id} className="rounded-lg border border-ink-200 p-3 text-xs text-ink-700">
                      <div className="flex flex-wrap items-center gap-2">
                        {au.resultado ? (
                          <Chip tone={RESULTADO_AUDITORIA[au.resultado].tone}>{RESULTADO_AUDITORIA[au.resultado].label}</Chip>
                        ) : (
                          // §7.3.3: vencido sin soportes dentro del plazo, procede «Soportes no entregados».
                          <Chip tone={plazoVencido(au) ? 'red' : 'yellow'}>
                            {respondidaTarde(au)
                              ? 'Respondida fuera de plazo'
                              : au.respuesta_en
                                ? 'Respondida'
                                : plazoVencido(au)
                                  ? 'Plazo vencido'
                                  : 'Pendiente de respuesta'}
                          </Chip>
                        )}
                        <span>
                          Requerida {fechaCorta(au.requerido_en)} · plazo {fechaCorta(au.vence_en)}
                          {au.respuesta_en && ` · respondida ${fechaCorta(au.respuesta_en)}`}
                          {au.soportes.length > 0 && ` · ${au.soportes.length} soporte(s)`}
                          {au.decidido_en && ` · decidida ${fechaCorta(au.decidido_en)}`}
                        </span>
                      </div>
                      {au.notas && <p className="mt-1 whitespace-pre-line">{au.notas}</p>}
                      {!au.resultado && (
                        <div className="mt-3 space-y-2">
                          <textarea
                            rows={2}
                            maxLength={2000}
                            value={notas}
                            onChange={(e) => setNotas(e.target.value)}
                            placeholder="Notas (opcional). Una nota sola no cuenta como respuesta: la respuesta es el soporte."
                            aria-label="Notas de la auditoría"
                            className={INPUT}
                          />
                          <div className="flex flex-wrap items-center gap-2">
                            <label
                              htmlFor={`soporte-${au.id}`}
                              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50 min-h-10 sm:min-h-8"
                            >
                              <IconUpload size={14} /> {soporte ? soporte.name : 'Adjuntar soporte PDF'}
                            </label>
                            <input
                              id={`soporte-${au.id}`}
                              type="file"
                              accept="application/pdf,.pdf"
                              className="sr-only"
                              onChange={(e) => {
                                const f = e.target.files?.[0]
                                e.target.value = ''
                                if (!f) return
                                const invalido = errorPdf(f)
                                if (invalido) return toast.error(invalido)
                                setSoporte(f)
                              }}
                            />
                            <Button
                              variante="secondary"
                              tamano="sm"
                              disabled={!!ocupado || (!soporte && !notas.trim())}
                              onClick={() =>
                                accionFila(
                                  'respuesta',
                                  () => migracionService.responderAuditoria(au.id, soporte, notas.trim() || null),
                                  soporte ? 'Respuesta registrada' : 'Nota guardada',
                                )
                              }
                            >
                              {/* §7.3.4: solo un soporte es respuesta; sin él se guarda la nota (§7.3.3 sigue disponible). */}
                              {ocupado === 'respuesta' ? 'Guardando…' : soporte ? 'Registrar respuesta' : 'Guardar nota'}
                            </Button>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-medium">Resultado:</span>
                            {/* «No entregado» solo procede vencido el plazo sin soportes dentro de él (misma regla que la API). */}
                            {(Object.keys(RESULTADO_AUDITORIA) as ResultadoAuditoria[])
                              .filter((r) => r !== 'no_entregado' || plazoVencido(au))
                              .map((r) => (
                              <Button
                                key={r}
                                variante={r === 'conforme' ? 'secondary' : 'danger'}
                                tamano="sm"
                                disabled={!!ocupado}
                                onClick={() => setDialogo({ tipo: 'decision', auditoriaId: au.id, resultado: r })}
                              >
                                {RESULTADO_AUDITORIA[r].label}
                              </Button>
                            ))}
                          </div>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Diálogos: van después del detalle para quedar encima de él. */}
      <MotivoDialog
        isOpen={dialogo?.tipo === 'revision'}
        onClose={() => setDialogo(null)}
        title="Marcar en revisión"
        descripcion="El contrato queda marcado para verificación posterior. La cobertura no se suspende."
        isLoading={ocupado === 'revision'}
        onConfirm={async (motivo) => {
          if (!det) return false
          const ok = await accionFila('revision', () => migracionService.marcarRevision(det.id, true, motivo), 'Contrato marcado en revisión')
          if (ok) setDialogo(null)
          return ok
        }}
      />
      <MotivoDialog
        isOpen={dialogo?.tipo === 'auditoria'}
        onClose={() => setDialogo(null)}
        title="Requerir auditoría"
        // §7.3.1-§7.3.2: los valores que firmó el acta del lote (no fijos en el texto).
        descripcion={`Se piden a la inmobiliaria los soportes de recaudo de los ${t?.lote.meses_sin_mora ?? 6} meses anteriores a la migración. Tiene ${t?.lote.dias_respuesta_auditoria ?? 5} días hábiles para entregarlos; si no los entrega dentro del plazo, el contrato se puede excluir.`}
        label="Notas (opcional)"
        minLength={0}
        confirmLabel="Requerir"
        isLoading={ocupado === 'auditoria'}
        onConfirm={async (n) => {
          if (!det) return false
          const ok = await accionFila('auditoria', () => migracionService.requerirAuditoria(det.id, n || null), 'Auditoría requerida')
          if (ok) setDialogo(null)
          return ok
        }}
      />
      <MotivoDialog
        // Al volver porque la exclusión falló, se remonta con el motivo ya escrito.
        key={dialogo?.tipo === 'excluirNota' ? (dialogo.nota ?? '') : ''}
        valorInicial={dialogo?.tipo === 'excluirNota' ? dialogo.nota : undefined}
        isOpen={dialogo?.tipo === 'excluirNota'}
        onClose={() => setDialogo(null)}
        title="Excluir por declaración falsa"
        descripcion="Describa qué se verificó. En el siguiente paso confirma la exclusión."
        label="Motivo"
        variant="danger"
        confirmLabel="Continuar"
        onConfirm={(nota) => setDialogo({ tipo: 'excluir', nota })}
      />
      <ConfirmDialog
        isOpen={dialogo?.tipo === 'excluir'}
        // Cierra solo si sigue en este paso: al fallar ya volvió al motivo.
        onClose={() => setDialogo((d) => (d?.tipo === 'excluir' ? null : d))}
        title="Confirmar exclusión"
        variant="danger"
        confirmLabel="Excluir contrato"
        message="El contrato queda excluido de la cobertura desde el origen, se cancela y se suspenden las nuevas migraciones de la inmobiliaria hasta decisión de la Gerencia General. Esta acción no se puede deshacer."
        onConfirm={async () => {
          if (det && dialogo?.tipo === 'excluir') {
            const nota = dialogo.nota
            const ok = await accionFila('excluir', () => migracionService.excluir(det.id, nota), 'Contrato excluido de la cobertura')
            // Antes el diálogo se cerraba y el motivo escrito se perdía.
            if (!ok) setDialogo({ tipo: 'excluirNota', nota })
          }
        }}
      />
      <ConfirmDialog
        isOpen={dialogo?.tipo === 'quitarRevision'}
        onClose={() => setDialogo(null)}
        title="Quitar de revisión"
        message="El contrato vuelve a fianza activa por migración."
        confirmLabel="Quitar"
        onConfirm={async () => {
          if (det) await accionFila('revision', () => migracionService.marcarRevision(det.id, false), 'El contrato salió de revisión')
        }}
      />
      <ConfirmDialog
        isOpen={dialogo?.tipo === 'verificacion'}
        onClose={() => setDialogo(null)}
        title="Registrar verificación individual"
        message="Confirme que un analista revisó el texto de este contrato y que autoriza el reporte a centrales de riesgo al acreedor o subrogatario. El contrato pasa a REPORTABLE y la tarifa baja a la base desde el mes siguiente."
        confirmLabel="Registrar"
        onConfirm={async () => {
          if (det)
            await accionFila(
              'verificacion',
              () => migracionService.pasarAReportable(det.id, { motivo: 'verificacion_individual' }),
              'El contrato quedó REPORTABLE',
            )
        }}
      />
      <ConfirmDialog
        isOpen={dialogo?.tipo === 'decision'}
        onClose={() => setDialogo(null)}
        title={dialogo?.tipo === 'decision' ? `Resultado: ${RESULTADO_AUDITORIA[dialogo.resultado].label}` : ''}
        variant={dialogo?.tipo === 'decision' && dialogo.resultado !== 'conforme' ? 'danger' : 'default'}
        confirmLabel="Registrar resultado"
        message={
          dialogo?.tipo === 'decision' && dialogo.resultado === 'conforme'
            ? 'Los soportes confirman la declaración. La auditoría se cierra sin cambios en la cobertura.'
            : dialogo?.tipo === 'decision' && dialogo.resultado === 'declaracion_falsa'
              ? 'El contrato queda excluido de la cobertura desde el origen y se suspenden las nuevas migraciones de la inmobiliaria. No se puede deshacer.'
              : 'Solo procede vencido el plazo y sin respuesta. El contrato queda excluido de la cobertura desde el origen. No se puede deshacer.'
        }
        onConfirm={async () => {
          if (dialogo?.tipo === 'decision')
            await accionFila(
              'decision',
              () => migracionService.decidirAuditoria(dialogo.auditoriaId, dialogo.resultado, notas.trim() || null),
              'Resultado registrado',
            )
        }}
      />
      <ConfirmDialog
        isOpen={dialogo?.tipo === 'identificar'}
        onClose={() => setDialogo(null)}
        title="Registrar el documento y activar la fianza"
        confirmLabel="Registrar y activar"
        message={
          dialogo?.tipo === 'identificar'
            ? `La fianza de este contrato queda activa desde ahora y cubre solo lo que se cause desde hoy. Verifique el documento: ${dialogo.tipoDocumento} ${dialogo.numero}.`
            : ''
        }
        onConfirm={async () => {
          if (det && dialogo?.tipo === 'identificar')
            await accionFila(
              'identificar',
              () => migracionService.identificar(det.id, { tipo_documento: dialogo.tipoDocumento, numero_documento: dialogo.numero }),
              'Documento registrado: la fianza quedó activa',
            )
        }}
      />
      {t?.lote.mapeo_aplicado && (
        <Modal isOpen={verMapeo} onClose={() => setVerMapeo(false)} title={`Mapeo aplicado al lote ${t.lote.numero}`} size="xl" closeOnBackdrop>
          <ResumenMapeo mapeo={t.lote.mapeo_aplicado} />
        </Modal>
      )}

      <CorreccionModal
        isOpen={!!corrigiendo}
        onClose={() => setCorrigiendo(null)}
        loteId={id}
        elegibles={elegibles}
        inicial={corrigiendo?.inicial ?? null}
        onEnviada={() => {
          setCorrigiendo(null)
          correcciones.reload()
        }}
      />
      <ConfirmDialog
        isOpen={dialogo?.tipo === 'cancelarCorreccion'}
        onClose={() => setDialogo(null)}
        title={dialogo?.tipo === 'cancelarCorreccion' ? `Cancelar la corrección ${dialogo.numero}` : ''}
        variant="danger"
        confirmLabel="Cancelar corrección"
        cancelLabel="Volver"
        message="Se anula el acta de corrección en Auco. Los contratos quedan como estaban."
        onConfirm={async () => {
          if (dialogo?.tipo === 'cancelarCorreccion')
            await accionCorreccion('cancelar-corr', () => migracionService.cancelarCorreccion(dialogo.correccionId), 'Corrección cancelada')
        }}
      />
      <ConfirmDialog
        isOpen={dialogo?.tipo === 'cancelarLote'}
        onClose={() => setDialogo(null)}
        title="Cancelar lote"
        variant="danger"
        confirmLabel="Cancelar lote"
        cancelLabel="Volver"
        message="Se anula el acta en Auco y los contratos en borrador no se activan. Los inmuebles quedan libres para cargarlos en un lote nuevo. No se puede deshacer."
        onConfirm={() => accionActa('cancelar', () => migracionService.cancelarLote(id), 'Lote cancelado')}
      />
    </div>
  )
}
