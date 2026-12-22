/**
 * Contrato V3 fuera de borrador (Entregas 5 y 6): EN FIRMA, FIRMA INCOMPLETA,
 * FIANZA ACTIVA o TERMINADO. Todo sale de `estado.enviado`; la verdad la tiene
 * Auco y el API la reconcilia (webhook, barrido y "Actualizar estado"). Aquí ya
 * no se edita nada: se sigue la firma, se reenvía, se reintenta, se cancela, se
 * termina y se carga el acta de entrega e inventario (§12).
 * ponytail: sin sondeo (se refresca al cargar y con el botón); sondeo cada 30 s si en QA se siente lento.
 */

'use client'

import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import { Button } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { CargaContratoNotaria } from '@/components/contratos/CargaContratoNotaria'
import { MotivoDialog } from '@/components/ui/MotivoDialog'
import {
  IconAlertTriangle,
  IconArrowRight,
  IconCheck,
  IconClock,
  IconFileText,
  IconLoader,
  IconMail,
  IconRefresh,
  IconRotateCw,
  IconUpload,
} from '@/components/icons'
import { etiquetaContrato, formatDate, formatDateTime, tonoContrato } from '@/lib/constants'
import { abrirEnPestana, cn } from '@/lib/utils'
import { alertaActa, textoActa } from '@/lib/actaEntrega'
import { textoAvanceCotejo } from '@/lib/cotejoFirma'
import { avisoNotariaSinMargen, avisoNotariaSinMargenSoloLectura, textoCotejoYaNoHaceFalta } from '@/lib/notariaSinMargen'
import { VerificacionIdentidadFirma } from '@/components/expedientes/VerificacionIdentidadFirma'
import { CobroTarifaContrato } from '@/components/contratos/CobroTarifaContrato'
import { contratoService } from '@/services/contratoService'
import { firmaService } from '@/services/firmaService'
import { useUsuarioVista } from '@/components/expedientes/VerComo'
import { esRolInterno } from '@/components/expedientes/textoVisible'
import type { useContratoV3 } from '@/hooks/useContratoV3'
import { useInventarioAcceso } from '@/hooks/useInventarioAcceso'
import type { EnvioV3, EstadoFirmanteV3, EstadoSobreV3 } from '@/types/contratoV3'
import type { IVerificacionIdentidad } from '@/types/firma'
import { Aviso, Dato } from './campos'
import { ROL_FIRMANTE, VisorDocumentos, useVisor, type DocVisor } from './Paso5Notificaciones'

type Firmante = NonNullable<EnvioV3['sobre']>['firmantes'][number]


/** Lo que acepta el API para archivos del contrato (middleware uploadDoc). */
const TIPOS_ACTA = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
const MAX_BYTES_ACTA = 20 * 1024 * 1024

/** 'AAAA-MM-DD' → '15/01/2027' sin pasar por Date (no corre el día por zona horaria). */
const dia = (iso: string) => iso.split('-').reverse().join('/')

const CHIP: Record<EstadoFirmanteV3, { texto: string; tono: string }> = {
  pendiente: { texto: 'En espera', tono: 'bg-gray-100 text-gray-600' },
  notificado: { texto: 'Su turno', tono: 'bg-purple-100 text-purple-700' },
  firmado: { texto: 'Firmó', tono: 'bg-green-100 text-green-700' },
  rechazado: { texto: 'Rechazó', tono: 'bg-red-100 text-red-700' },
  bloqueado: { texto: 'Bloqueado', tono: 'bg-amber-100 text-amber-800' },
}

/** EN FIRMA con el proceso a medio registrar: lo que el API todavía está haciendo. */
const NOTA_SOBRE: Partial<Record<EstadoSobreV3, string>> = {
  creando: 'Estamos creando el proceso de firma electrónica.',
  completo: 'Firmaron todas las partes: la fianza se activa en unos minutos.',
  incompleto: 'El proceso terminó sin todas las firmas: en unos minutos queda como firma incompleta.',
}

/** Por qué terminó (o no salió) el último proceso de firma. */
/** Cofianza lee el nombre del proveedor de firma; la inmobiliaria y el propietario, «firma electrónica». */
const NOTA_CREANDO_INTERNO = 'Estamos creando el proceso de firma en Auco.'

function motivoDe(s: EnvioV3['sobre'], interno: boolean, notaria: boolean): string | null {
  if (!s) return null
  switch (s.motivo) {
    case 'EXPIRED':
      // Adenda 6.1 §4: el plazo de registro llegaba hasta el fin de la vigencia del resultado (no se puede reabrir).
      return notaria
        ? 'Venció el plazo para registrar el contrato firmado en notaría, que llegaba hasta el fin de la vigencia del resultado del estudio.'
        : 'Venció el plazo para firmar.'
    case 'IDENTIDAD':
      return `Venció el plazo para firmar sin que se completara la verificación de identidad${s.motivoDetalle ? ` (${s.motivoDetalle})` : ''}.`
    case 'FUERA_PLAZO':
      return `Las firmas se completaron después del plazo para firmar${s.motivoDetalle ? ` (${s.motivoDetalle})` : ''}: no cuentan.`
    case 'REJECTED':
      return s.motivoDetalle ? `Rechazó: ${s.motivoDetalle}` : 'Una de las partes rechazó la firma.'
    case 'CANCELADO':
      return 'El proceso de firma se anuló.'
    case 'AUCO_DATOS':
      return s.motivoDetalle ?? (interno ? 'Auco rechazó los datos del envío.' : 'La plataforma de firma electrónica rechazó los datos del envío.')
    case 'AUCO_UPLOAD':
    case 'HUERFANO':
      return `El proceso de firma no se creó${interno ? ' en Auco' : ''}${s.motivoDetalle ? `: ${s.motivoDetalle}` : '.'}`
    default:
      return null
  }
}

interface Props {
  enviado: EnvioV3
  expedienteId: string
  /** false para Gerencia, el miembro de solo lectura o el perfil incompleto: sin acciones. */
  editable: boolean
  banner: ReactNode
  v3: ReturnType<typeof useContratoV3>
}

export function EstadoFirma({ enviado: e, expedienteId, editable, banner, v3 }: Props) {
  const [confirmarReenvio, setConfirmarReenvio] = useState(false)
  const [descargandoNotaria, setDescargandoNotaria] = useState(false)
  const [pedirMotivo, setPedirMotivo] = useState(false)
  const [confirmarReintento, setConfirmarReintento] = useState(false)
  const [pedirMotivoTerminar, setPedirMotivoTerminar] = useState(false)
  // Terminar no cierra la mora (el cobro sigue): se avisa, como en el flujo anterior.
  const [morasActivas, setMorasActivas] = useState(0)
  const [confirmarProrroga, setConfirmarProrroga] = useState(false)
  const actaRef = useRef<HTMLInputElement>(null)
  const visor = useVisor()
  const reenvioId = useId()
  const { accion } = v3
  const ocupado = accion !== null
  // Adenda 1 contratos (respuesta 21): el acta la carga la inmobiliaria; Cofianza no la carga en su nombre.
  // Si un administrador cerró el estudio sin acta, ya no se pide.
  const rol = useUsuarioVista()?.rol
  const interno = esRolInterno(rol)
  const sinActa = e.acta?.cierreSinActa ?? null
  const cargaActa = editable && rol === 'inmobiliaria' && !sinActa

  const enFirma = e.estado === 'pendiente_firma'
  const incompleta = e.estado === 'firma_incompleta'
  const activa = e.estado === 'vigente'
  const terminado = e.estado === 'finalizado'
  // Con el módulo de inventarios, el de entrada en firme queda como acta sin cargar nada (documento técnico V3, §9.5).
  // Solo con el contrato vigente: a uno terminado ya no se le puede anexar un inventario.
  const conInventarios = useInventarioAcceso(undefined, cargaActa && activa && !!e.acta?.pendiente).habilitado === true
  const firmado = activa || terminado
  // Reenviado con la biometría de firma: mientras alguien verifica su identidad, el último proceso es el anterior (ya cerrado).
  const esperaIdentidad =
    enFirma && e.identidadPendientes > 0 && !!e.sobre && !['creando', 'en_firma', 'completo'].includes(e.sobre.estado)
  const s = esperaIdentidad ? null : e.sobre
  // Adenda 6.1 §4: el contrato se firma en notaría (sin proceso en Auco): la inmobiliaria lo registra.
  // Lo registra y carga el PDF la inmobiliaria (o Cofianza); no quien solo mira.
  const notaria = e.notaria ?? null
  // Un proceso que no se creó en Auco (fallido), o el cierre sin proceso por el plazo vencido, no tiene firmantes ni plazo que mostrar.
  const creado = !!s && s.estado !== 'fallido' && s.firmantes.length > 0
  // Adenda 2 §9: la revisión biométrica la registra el analista de Cofianza.
  const esAnalista = rol === 'administrador' || rol === 'operador_analista'
  const firmantes = creado ? [...s.firmantes].sort((a, b) => a.orden - b.orden) : []
  // Auco notifica en orden: el turno es del primero que no ha firmado (en notaría no hay turnos).
  const turno = s?.estado === 'en_firma' && !notaria ? firmantes.find((f) => f.estado !== 'firmado') : undefined
  const bloqueados = s?.estado === 'en_firma' ? firmantes.filter((f) => f.estado === 'bloqueado') : []
  // Las partes están congeladas: reintentar daría el mismo rechazo (la API tampoco lo deja). Sin margen para la firma
  // digital el contrato va a notaría, donde ese rechazo no aplica: no se le pide cancelar (se ofrece «Preparar para notaría»).
  const rechazoDatos = (enFirma || incompleta) && s?.estado === 'fallido' && s.motivo === 'AUCO_DATOS' && !e.notariaSinMargenHasta
  const notaBase = !enFirma || e.reintento || rechazoDatos ? undefined : s ? NOTA_SOBRE[s.estado] : e.identidadPendientes === 0 ? NOTA_SOBRE.creando : undefined
  const nota = notaria ? undefined : interno && notaBase === NOTA_SOBRE.creando ? NOTA_CREANDO_INTERNO : notaBase
  const motivo = motivoDe(s, interno, !!notaria)
  // Adenda 1 (respuesta 11): el aviso lo acepta la inmobiliaria y, hasta entonces, ella no reenvía ni cancela (el API igual).
  // Sin el acuse disponible (falta la migración) el API no lo exige: aquí tampoco.
  const acuse = e.aviso?.aceptado ?? null
  const bloqueoAcuse =
    incompleta && rol === 'inmobiliaria' && e.acuseDisponible && !acuse
      ? e.aviso
        ? 'Primero lea y acepte el aviso de firma incompleta.'
        : 'Estamos entregando el aviso de firma incompleta: en unos minutos podrá aceptarlo aquí.'
      : null

  // Adenda 6.1 §4: registrado en notaría sin el PDF autenticado, no hay versión firmada que esperar: se muestra el
  // contrato que se llevó a la notaría, dicho así (el autenticado lo custodia la inmobiliaria hasta que lo cargue).
  const sinAutenticado = firmado && !!notaria?.registro && !notaria.registro.documento
  const urlContrato = async (inline: boolean) => {
    const r = await contratoService.descargarContrato(e.id, { inline })
    // Firmado, "Documento firmado" nunca muestra el PDF sin firmas (salvo el de notaría sin cargar, que lo dice).
    if (firmado && r.firmado === false && !sinAutenticado)
      throw new Error(`La versión firmada todavía se está archivando${interno ? ' desde Auco' : ''}. Intente de nuevo en unos minutos.`)
    return r.url
  }

  const abrirTerminar = () => {
    setMorasActivas(0)
    setPedirMotivoTerminar(true)
    contratoService
      .getTransicionesDisponibles(e.id)
      .then((t) => setMorasActivas(t.moras_activas ?? 0))
      .catch(() => {}) // best-effort: sin el conteo, el diálogo sigue igual
  }

  const docs: DocVisor[] = [
    {
      clave: 'contrato',
      etiqueta: sinAutenticado
        ? 'Contrato llevado a la notaría (sin firmas)'
        : firmado
          ? notaria?.registro
            ? 'Contrato autenticado en notaría'
            : 'Documento firmado'
          : notaria
            ? 'Contrato para firmar en notaría'
            : 'Documento enviado a firma',
      cargar: () => urlContrato(true),
      descargar: {
        etiqueta: firmado && !sinAutenticado ? (notaria?.registro ? 'Descargar contrato autenticado' : 'Descargar contrato firmado') : 'Descargar contrato',
        url: () => urlContrato(false),
      },
    },
    { clave: 'crc', etiqueta: 'Certificado del estudio', cargar: v3.crcUrl },
    ...(e.ruta === 'B' ? [{ clave: 'propio', etiqueta: 'Contrato original de la inmobiliaria', cargar: v3.propioUrl }] : []),
    ...(e.acta?.archivos ?? []).map((a, i) => ({
      clave: `acta-${a.id}`,
      etiqueta: i === 0 ? 'Acta de entrega' : `Acta anterior (${formatDateTime(a.subidoEn)})`,
      imagen: /\.(jpe?g|png|webp)$/i.test(a.nombre),
      cargar: () => v3.archivoUrl(e.id, a.id),
    })),
  ]

  const subirActa = async (archivo: File | undefined) => {
    if (!archivo) return
    if (!TIPOS_ACTA.includes(archivo.type)) {
      toast.error('El acta debe ser un PDF o una imagen (JPG, PNG o WebP).')
      return
    }
    if (archivo.size > MAX_BYTES_ACTA) {
      toast.error('El archivo pesa más de 20 MB.')
      return
    }
    if (await v3.subirActa(e.id, archivo)) toast.success('Acta de entrega cargada')
  }

  const actualizar = async () => {
    if (await v3.actualizarFirma()) toast.success(interno ? 'Estado actualizado con Auco' : 'Estado de la firma actualizado')
  }
  // Decisión del 30-nov-2026: sin proceso vivo, el próximo envío va a notaría porque ya no queda margen para la firma
  // digital (con el cotejo aprobado o sin hacer: ya no se pide). El texto dice por qué, qué hacer y hasta cuándo.
  const notariaSinMargen = e.notariaSinMargenHasta ? avisoNotariaSinMargen(formatDateTime(e.notariaSinMargenHasta)) : null
  // Con cotejos pendientes cuando se acabó el margen: no se muestran el avance ni «Reenviar enlace» (ya no se piden).
  const cotejoYaNoSePide = !!e.notariaSinMargenHasta && e.identidadPendientes > 0
  const faltanIdentidades = enFirma && e.identidadPendientes > 0 && !notaria && !cotejoYaNoSePide
  const reintentar = async () => {
    if (await v3.reintentar()) toast.success(notariaSinMargen ? `Contrato ${e.numero} listo para firma en notaría` : `Contrato ${e.numero} enviado a firma`)
  }
  const reenviarIdentidad = async () => {
    if (await v3.reenviarIdentidad()) toast.success(e.cotejo ? 'Enlace del cotejo reenviado' : 'Enlace de verificación reenviado')
  }
  const aceptarAviso = async () => {
    if (await v3.aceptarAviso()) toast.success('Aviso aceptado')
  }

  return (
    <>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 className="flex flex-wrap items-center gap-x-3 gap-y-1 text-2xl font-bold text-gray-900 md:text-3xl">
            <span>Contrato N° {e.numero}</span>
            <span className={cn('rounded-full border px-2.5 py-0.5 text-sm font-semibold', tonoContrato(e.estado, true))}>
              {etiquetaContrato(e.estado, true)}
            </span>
          </h1>
          <p className="mt-1 text-sm text-gray-600">
            {e.ruta === 'B' ? 'Ruta B: contrato de la inmobiliaria con el Anexo de condiciones' : 'Ruta A: contrato de Cofianza'}
          </p>
        </div>
        {editable && activa && (
          <div className="flex flex-wrap gap-2">
            <Button variante="secondary" onClick={abrirTerminar} disabled={ocupado}>
              {accion === 'terminar' && <IconLoader size={16} className="animate-spin" />}
              Terminar contrato
            </Button>
          </div>
        )}
        {editable && !firmado && (
          <div className="flex flex-wrap gap-2">
            {enFirma && creado && !notaria && (
              <Button variante="secondary" onClick={actualizar} disabled={ocupado}>
                {accion === 'actualizar' ? <IconLoader size={16} className="animate-spin" /> : <IconRefresh size={16} />}
                Actualizar estado
              </Button>
            )}
            {/* Con todas las firmas ya no se cancela (§11.5): el API respondería FIRMA_COMPLETA. */}
            {s?.estado !== 'completo' && (
              <Button
                variante="secondary"
                onClick={() => setPedirMotivo(true)}
                disabled={ocupado || !!bloqueoAcuse}
                title={bloqueoAcuse ?? undefined}
              >
                Cancelar contrato
              </Button>
            )}
          </div>
        )}
      </div>
      {banner}

      {e.acta?.pendiente && (
        // §12.1: alerta visible hasta que se cargue el acta; sin ella no se cierra el estudio (§12.2).
        <div role="alert" className="flex items-start gap-3 rounded-xl border-2 border-amber-300 bg-amber-50 p-4">
          <IconAlertTriangle size={22} className="mt-0.5 shrink-0 text-amber-600" />
          <div className="min-w-0 space-y-1">
            <p className="font-semibold text-amber-900">Falta el acta de entrega e inventario</p>
            <p className="text-sm text-amber-800">
              {alertaActa({ cargaActa, conInventarios })}
              {editable && rol === 'administrador' &&
                ' Si no la va a cargar, puede cerrar el estudio sin acta, con motivo, desde su página («Cambiar estado»).'}
            </p>
          </div>
        </div>
      )}

      {sinActa && (
        <Aviso tono="aviso">
          Estudio cerrado sin acta de entrega por {sinActa.porNombre ?? 'un administrador de Cofianza'} el{' '}
          {formatDate(sinActa.en)}. Motivo: {sinActa.motivo}
        </Aviso>
      )}

      {incompleta && (
        // Aviso §11.7.4: no se puede cerrar mientras la firma siga incompleta.
        <div role="alert" className="flex items-start gap-3 rounded-xl border-2 border-red-300 bg-red-50 p-4">
          <IconAlertTriangle size={22} className="mt-0.5 shrink-0 text-red-600" />
          <div className="min-w-0 space-y-2">
            <p className="font-semibold text-red-900">La fianza de Cofianza no está operando</p>
            <p className="text-sm text-red-800">
              {e.aviso?.texto ??
                'La firma quedó incompleta. Mientras no firmen todas las partes, la fianza no opera y Cofianza no responde por este inmueble.'}
            </p>
            {e.aviso && <p className="text-xs text-red-700">Aviso entregado el {formatDateTime(e.aviso.entregadoEn)}.</p>}
            {acuse ? (
              <p className="flex items-center gap-1.5 text-sm font-medium text-red-900">
                <IconCheck size={16} className="shrink-0" />
                Aviso aceptado por {acuse.nombre} el {formatDateTime(acuse.en)}.
              </p>
            ) : !e.aviso || !e.acuseDisponible ? null : rol === 'inmobiliaria' && editable ? (
              // El texto del aviso ya dice que hay que aceptarlo para reenviar o cancelar (e5-11.7.4-v3).
              <Button variante="primary" tamano="sm" onClick={aceptarAviso} disabled={ocupado}>
                {accion === 'aceptarAviso' ? <IconLoader size={14} className="animate-spin" /> : <IconCheck size={14} />}
                Acepto el aviso
              </Button>
            ) : (
              <p className="text-xs text-red-700">Pendiente de que la inmobiliaria acepte el aviso.</p>
            )}
          </div>
        </div>
      )}

      <section className="space-y-4 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm sm:p-7">
        <h2 className="font-display text-lg font-bold text-gray-900">Proceso de firma</h2>

        {activa && (
          <Aviso tono="exito">
            {notaria?.registro
              ? `Fianza activa desde el ${formatDateTime(notaria.registro.en)} (hora de Colombia): se registró el contrato con firma autenticada en notaría.`
              : e.fechaActivacion
                ? `Fianza activa desde el ${formatDateTime(e.fechaActivacion)} (hora de Colombia): la última firma registrada${interno ? ' por Auco' : ''}.`
                : 'Fianza activa: firmaron todas las partes.'}
          </Aviso>
        )}
        {/* Adenda 6.1 §4: ya registrado, la constancia y, si falta, la carga del contrato autenticado (no cambia la fianza). */}
        {(enFirma || firmado) && notaria?.registro && (
          <CargaContratoNotaria
            motivo={notaria.motivo}
            aviso={notaria.aviso}
            registro={notaria.registro}
            // En firma, el registro quedó y la activación la termina el barrido (o está en curso).
            estadoFianza={enFirma ? 'pendiente' : terminado ? 'terminada' : 'activa'}
            puedeRegistrar={editable && (rol === 'inmobiliaria' || rol === 'administrador')}
            quienCarga={
              rol === 'inmobiliaria'
                ? 'Lo carga un miembro de su inmobiliaria con permiso de edición.'
                : 'La inmobiliaria carga el contrato autenticado.'
            }
            cargandoDocumento={accion === 'cargarDocumentoNotaria'}
            onCargarDocumento={async (archivo) => {
              const ok = await v3.cargarDocumentoNotaria(archivo)
              if (ok) toast.success(`Contrato ${e.numero} autenticado cargado`)
              return ok
            }}
          />
        )}
        {/* Solo con el plazo de registro vivo: un último proceso cancelado o incompleto no espera el registro. */}
        {enFirma && notaria && !notaria.registro && s?.estado === 'en_firma' && (
          <CargaContratoNotaria
            motivo={notaria.motivo}
            aviso={notaria.aviso}
            vence={s.expiraEn}
            rango={notaria.rango}
            puedeRegistrar={editable && (rol === 'inmobiliaria' || rol === 'administrador')}
            quienRegistra={
              rol === 'inmobiliaria'
                ? 'Lo registra un miembro de su inmobiliaria con permiso de edición.'
                : 'La inmobiliaria registra el contrato autenticado.'
            }
            registrando={accion === 'registrarNotaria'}
            descargando={descargandoNotaria}
            onDescargar={() => {
              // abrirEnPestana: Safari de iPhone bloquea el window.open que llega después de un await.
              setDescargandoNotaria(true)
              void abrirEnPestana(() => urlContrato(false))
                .catch((err: unknown) => toast.error(err instanceof Error ? err.message : 'No se pudo descargar el contrato.'))
                .finally(() => setDescargandoNotaria(false))
            }}
            onRegistrar={async (datos) => {
              const ok = await v3.registrarNotaria(datos)
              if (ok) toast.success(`Contrato ${e.numero} registrado`)
              return ok
            }}
          />
        )}
        {activa && e.vigencia && (
          <p className="text-sm text-gray-700">
            Término inicial del {dia(e.vigencia.inicio)} al {dia(e.vigencia.vencimientoInicial)}.{' '}
            {e.vigencia.prorrogas > 0
              ? `Prorrogado automáticamente ${e.vigencia.prorrogas === 1 ? 'una vez' : `${e.vigencia.prorrogas} veces`}: el período actual vence el ${dia(e.vigencia.venceEl)}.`
              : 'Si ninguna de las partes da aviso, al vencer se prorroga automáticamente por el mismo término.'}
          </p>
        )}
        {terminado && (
          <Aviso>
            {e.fechaTerminacion ? `Contrato terminado el ${formatDateTime(e.fechaTerminacion)}. ` : 'Contrato terminado. '}
            {e.fechaActivacion ? `La fianza operó desde el ${formatDateTime(e.fechaActivacion)}; ya no opera.` : 'La fianza ya no opera.'}
          </Aviso>
        )}

        {s && creado && !firmado && !notaria && (
          <dl className="grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-3">
            <Dato
              label="Enviado a firma"
              valor={`${formatDateTime(s.enviadoEn)}${s.intento > 1 ? ` (envío ${s.intento})` : ''}`}
            />
            {enFirma && <Dato label="Vence el" valor={formatDateTime(s.expiraEn)} />}
            {turno && <Dato label="Turno de" valor={turno.nombre} />}
          </dl>
        )}

        {enFirma && e.prorroga && (
          // Adenda 1 (respuesta 10): una sola prórroga por proceso, nunca más allá de la vigencia del CRC.
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            {e.prorroga.usadaEn ? (
              <p className="text-sm text-gray-600">
                Plazo prorrogado el {formatDateTime(e.prorroga.usadaEn)}: era la única prórroga de este proceso de firma.
              </p>
            ) : e.prorroga.puede ? (
              editable && (
                <Button variante="secondary" tamano="sm" onClick={() => setConfirmarProrroga(true)} disabled={ocupado}>
                  {accion === 'prorrogar' ? <IconLoader size={14} className="animate-spin" /> : <IconClock size={14} />}
                  Prorrogar plazo
                </Button>
              )
            ) : (
              e.prorroga.motivo && (
                <p className="text-sm text-gray-600">{e.prorroga.motivo}</p>
              )
            )}
          </div>
        )}

        {incompleta && motivo && !rechazoDatos && <p className="text-sm font-medium text-gray-900">{motivo}</p>}
        {nota && <Aviso>{nota}</Aviso>}
        {faltanIdentidades && (
          <Aviso>
            {e.cotejo ? (
              // Adenda 6.1 §3: el avance, sin el resultado de nadie.
              <>
                <p className="font-semibold text-gray-900">{textoAvanceCotejo(e.cotejo)}</p>
                <p className="mt-1">
                  Cada persona arrendataria hace su cotejo de identidad con el enlace que le llegó por correo. Cuando todas lo
                  aprueben, el contrato sale a firma digital por WhatsApp; si alguna no lo completa, se firma en notaría, a costo
                  del arrendatario. Si al resultado del estudio le quedan menos de tres días antes de que todas terminen, el
                  cotejo ya no se pide y el contrato se firma en notaría, también a costo del arrendatario, sin estudio nuevo.
                </p>
              </>
            ) : (
              <p>
                Esperando que {e.identidadPendientes === 1 ? '1 firmante verifique' : `${e.identidadPendientes} firmantes verifiquen`} su
                identidad con el enlace que les llegó por correo (vence a las 72 horas). El proceso de firma sale cuando todos terminen;
                si no lo hacen dentro del plazo para firmar, el contrato queda con la firma incompleta.
              </p>
            )}
            {/* El analista los ve con su resultado en RevisionIdentidad, justo debajo. */}
            {!esAnalista && <FaltaIdentidad contratoId={e.id} pendientes={e.identidadPendientes} />}
            {editable && (
              <Button variante="secondary" tamano="sm" className="mt-2 min-h-10" onClick={reenviarIdentidad} disabled={ocupado}>
                {accion === 'reenviarIdentidad' ? <IconLoader size={14} className="animate-spin" /> : <IconMail size={14} />}
                {e.cotejo ? 'Reenviar enlace del cotejo' : 'Reenviar enlace de verificación'}
              </Button>
            )}
          </Aviso>
        )}
        {esAnalista && <RevisionIdentidad contratoId={e.id} onCambio={() => void v3.recargar()} />}
        {bloqueados.length > 0 && (
          <Aviso tono="aviso">
            {bloqueados.map((f) => f.nombre).join(', ')} {bloqueados.length === 1 ? 'quedó bloqueado' : 'quedaron bloqueados'}
            {interno ? ' en Auco' : ''} por intentos fallidos con el código. Cofianza debe desbloquearlo; ya le avisamos al equipo.
          </Aviso>
        )}

        {rechazoDatos && (
          <Aviso tono="error">
            <p>{motivo}</p>
            <p className="mt-1">
              {editable
                ? 'Si el problema es el correo o el celular, cancele el contrato y corríjalo al crearlo de nuevo. Si es el nombre o el documento, comuníquese con Cofianza antes de cancelar.'
                : 'La inmobiliaria debe revisar el dato con Cofianza.'}
            </p>
          </Aviso>
        )}

        {enFirma && notariaSinMargen && e.notariaSinMargenHasta && (
          <Aviso tono="aviso">
            {cotejoYaNoSePide && <p className="mb-1 font-semibold text-gray-900">{textoCotejoYaNoHaceFalta(e.identidadPendientes)}</p>}
            <p>{editable ? notariaSinMargen : avisoNotariaSinMargenSoloLectura(formatDateTime(e.notariaSinMargenHasta))}</p>
            {/* Sin «Reintentar» habilitado (p. ej. Ruta B sin firma habilitada) se dice igual, sin botón. */}
            {editable && e.reintento && (
              <div className="mt-2 flex flex-wrap items-center gap-3">
                <Button variante="primary" tamano="sm" className="min-h-10" onClick={() => setConfirmarReintento(true)} disabled={ocupado}>
                  {accion === 'reintentar' ? <IconLoader size={14} className="animate-spin" /> : <IconFileText size={14} />}
                  Preparar para notaría
                </Button>
              </div>
            )}
          </Aviso>
        )}
        {enFirma && e.reintento && !notariaSinMargen && (
          <Aviso tono="error">
            <p>{motivo ?? (interno ? 'El proceso de firma no se creó en Auco.' : 'El proceso de firma no se creó.')}</p>
            {editable && (
              <div className="mt-2 flex flex-wrap items-center gap-3">
                <Button variante="primary" tamano="sm" onClick={() => setConfirmarReintento(true)} disabled={ocupado}>
                  {accion === 'reintentar' ? <IconLoader size={14} className="animate-spin" /> : <IconRotateCw size={14} />}
                  Reintentar envío
                </Button>
                <span className="text-xs">Consume un crédito de firma.</span>
              </div>
            )}
          </Aviso>
        )}

        {incompleta && editable && notaria && (
          // Adenda 6 §2: vencido el plazo de carga, también venció el resultado: no hay plazo que reabrir (la API
          // tampoco lo deja). El motivo, arriba, ya dice hasta cuándo iba.
          <p className="text-sm text-gray-600">Para seguir, cancele el contrato y cree un estudio nuevo (con su propio cobro).</p>
        )}
        {incompleta && editable && !notaria && (
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <Button
              variante="accent"
              onClick={() => setConfirmarReenvio(true)}
              disabled={ocupado || !e.reenvio.puede || !!bloqueoAcuse}
              aria-describedby={e.reenvio.motivo || bloqueoAcuse ? reenvioId : undefined}
            >
              {accion === 'reenviar' ? (
                <IconLoader size={16} className="animate-spin" />
              ) : notariaSinMargen ? (
                <IconFileText size={16} />
              ) : (
                <IconRotateCw size={16} />
              )}
              {notariaSinMargen ? 'Preparar para notaría' : 'Reenviar a firma'}
            </Button>
            {(e.reenvio.motivo || bloqueoAcuse) ? (
              <p id={reenvioId} className="text-sm text-gray-600">
                {e.reenvio.motivo ?? bloqueoAcuse}
              </p>
            ) : (
              // Decisión del 30-nov-2026: el porqué y la fecha límite, antes de hacer clic.
              notariaSinMargen && <p className="text-sm text-gray-600">{notariaSinMargen}</p>
            )}
          </div>
        )}

        {firmantes.length > 0 && !notaria && <ListaFirmantes firmantes={firmantes} cerrado={s?.estado !== 'en_firma'} />}
        {editable && (enFirma || incompleta) && (firmantes.length > 0 || faltanIdentidades) && !notaria && (
          <p className="text-xs text-gray-500">
            ¿Un celular o un correo está mal? Cancele el contrato y créelo de nuevo desde el estudio: el asistente trae lo que
            usted ya llenó. Corrija el dato y vuelva a enviarlo.
          </p>
        )}
      </section>

      <CobroTarifaContrato
        contratoId={e.id}
        estado={e.estado}
        fechaInicio={e.vigencia?.inicio}
        causaTarifa={firmado}
        editable={editable}
      />

      {e.acta && (
        <section className="space-y-4 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm sm:p-7">
          <div>
            <h2 className="font-display text-lg font-bold text-gray-900">Acta de entrega e inventario</h2>
            <p className="mt-1 text-sm text-gray-500">
              {textoActa({
                ultima: e.acta.archivos[0]
                  ? { fecha: formatDateTime(e.acta.archivos[0].subidoEn), deInventario: e.acta.archivos[0].deInventario }
                  : null,
                cerradoSinActa: !!sinActa,
                cargaActa,
                conInventarios,
              })}
            </p>
          </div>
          {!e.acta.pendiente && !sinActa && editable && (
            // §12.2: con el acta cargada ya se puede cerrar el estudio; es lo que sigue.
            <Aviso tono="exito">
              <p>
                Siguiente paso: abra el estudio y ciérrelo.
              </p>
              <Link
                href={`/expedientes/${expedienteId}`}
                className="mt-1 inline-flex items-center gap-1 font-semibold underline hover:no-underline"
              >
                Ir al estudio <IconArrowRight size={14} />
              </Link>
            </Aviso>
          )}
          <dl className="grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2">
            <Dato label="Inmueble" valor={[e.acta.datos.inmueble.direccion, e.acta.datos.inmueble.municipio].filter(Boolean).join(', ') || '—'} />
            <Dato label="Entrega material" valor={e.acta.datos.fechaEntrega ? dia(e.acta.datos.fechaEntrega) : '—'} />
            <Dato label="Amoblado" valor={e.acta.datos.amoblado == null ? '—' : e.acta.datos.amoblado ? 'Sí' : 'No'} />
            <Dato
              label="Partes"
              valor={e.acta.datos.partes.map((p) => `${ROL_FIRMANTE[p.rol] ?? p.rol}: ${p.nombre}`).join(' · ') || '—'}
            />
          </dl>
          {cargaActa && (
            <div>
              <Button variante={e.acta.pendiente ? 'primary' : 'secondary'} onClick={() => actaRef.current?.click()} disabled={ocupado}>
                {accion === 'acta' ? <IconLoader size={16} className="animate-spin" /> : <IconUpload size={16} />}
                {e.acta.pendiente ? 'Cargar el acta firmada' : 'Cargar otra versión'}
              </Button>
              <p className="mt-1 text-xs text-gray-500">PDF o imagen, máximo 20 MB.</p>
              {/* sr-only y no `hidden`: Safari de iOS no abre el selector de un input con display:none. */}
              <input
                ref={actaRef}
                type="file"
                accept={TIPOS_ACTA.join(',')}
                className="sr-only"
                tabIndex={-1}
                aria-hidden
                onChange={(ev) => {
                  void subirActa(ev.target.files?.[0])
                  ev.target.value = ''
                }}
              />
            </div>
          )}
        </section>
      )}

      <section className="space-y-4 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm sm:p-7">
        <div>
          <h2 className="font-display text-lg font-bold text-gray-900">Documentos</h2>
          <p className="mt-1 text-sm text-gray-500">
            {e.ruta === 'B'
              ? 'Lo que se firma es un solo PDF: el contrato de la inmobiliaria sin modificaciones, una página divisoria, el Anexo de condiciones y el certificado del estudio.'
              : 'Lo que se firma es un solo PDF: el contrato y el certificado del estudio.'}
          </p>
        </div>
        <VisorDocumentos docs={docs} visor={visor} />
      </section>

      <ConfirmDialog
        isOpen={confirmarReenvio}
        onClose={() => setConfirmarReenvio(false)}
        onConfirm={async () => {
          if (await v3.reenviar())
            toast.success(notariaSinMargen ? `Contrato ${e.numero} listo para firma en notaría` : `Contrato ${e.numero} reenviado a firma`)
        }}
        title={notariaSinMargen ? '¿Preparar el contrato para firma en notaría?' : '¿Reenviar a firma?'}
        message={
          notariaSinMargen ??
          // A la inmobiliaria y al propietario, sin el proveedor ni el crédito de firma (costo de Cofianza).
          `${e.identidadPendientes > 0 ? `Primero le llega un correo nuevo ${e.cotejo ? 'para el cotejo de identidad a quien no lo ha hecho' : 'para verificar su identidad a quien no lo ha hecho'}. Cuando todos terminen, se crea` : 'Se crea'} un proceso de firma nuevo${interno ? ' en Auco' : ''} con el mismo documento: todas las partes vuelven a firmar, en el mismo orden.${interno ? ' Cada envío consume un crédito de firma.' : ''}`
        }
        confirmLabel={notariaSinMargen ? 'Preparar para notaría' : 'Reenviar a firma'}
        isLoading={accion === 'reenviar'}
      />
      <ConfirmDialog
        isOpen={confirmarProrroga && !!s && !!e.prorroga?.hasta}
        onClose={() => setConfirmarProrroga(false)}
        onConfirm={async () => {
          if (await v3.prorrogarPlazo()) toast.success('Plazo para firmar prorrogado')
        }}
        title="¿Prorrogar el plazo para firmar?"
        message={
          s && e.prorroga?.hasta
            ? `El plazo pasa del ${formatDateTime(s.expiraEn)} al ${formatDateTime(e.prorroga.hasta)}. Es la única prórroga de este proceso de firma y nunca va más allá de la vigencia del certificado del estudio.`
            : ''
        }
        confirmLabel="Prorrogar plazo"
        isLoading={accion === 'prorrogar'}
      />
      <ConfirmDialog
        isOpen={confirmarReintento}
        onClose={() => setConfirmarReintento(false)}
        onConfirm={reintentar}
        title={notariaSinMargen ? '¿Preparar el contrato para firma en notaría?' : '¿Reintentar el envío a firma?'}
        message={
          notariaSinMargen ??
          (interno
            ? 'Se crea el proceso de firma en Auco con el documento enviado y se notifica a todas las partes. Consume un crédito de firma.'
            : 'Se crea el proceso de firma electrónica con el documento enviado y se notifica a todas las partes.')
        }
        confirmLabel={notariaSinMargen ? 'Preparar para notaría' : 'Reintentar envío'}
        isLoading={accion === 'reintentar'}
      />
      <MotivoDialog
        isOpen={pedirMotivoTerminar}
        onClose={() => setPedirMotivoTerminar(false)}
        onConfirm={async (texto) => {
          // Si falla, el diálogo sigue abierto con el motivo escrito.
          if (!(await v3.terminar(e.id, texto))) return false
          setPedirMotivoTerminar(false)
          toast.success(`Contrato ${e.numero} terminado`)
        }}
        title="¿Terminar el contrato?"
        descripcion={
          <>
            <p>
              No se puede deshacer. La fianza deja de operar y el inmueble queda disponible (fuera de la vitrina). El estudio se
              cierra aparte, con el acta de entrega.
            </p>
            {morasActivas > 0 && (
              <p role="alert" className="mt-2 flex items-start gap-1.5 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-amber-800">
                <IconAlertTriangle size={16} className="mt-0.5 shrink-0" />
                Este contrato tiene {morasActivas === 1 ? 'una mora activa' : `${morasActivas} moras activas`}. Terminarlo no cierra
                la mora: el cobro sigue su curso.
              </p>
            )}
          </>
        }
        label="Motivo de la terminación"
        confirmLabel="Terminar contrato"
        variant="danger"
        isLoading={accion === 'terminar'}
      />
      <MotivoDialog
        isOpen={pedirMotivo}
        onClose={() => setPedirMotivo(false)}
        onConfirm={async (texto) => {
          if (!(await v3.cancelar(e.id, texto, e.estado))) return false
          setPedirMotivo(false)
          toast.success(`Contrato ${e.numero} cancelado`)
        }}
        title="¿Cancelar el contrato?"
        descripcion={
          enFirma && notaria
            ? `Se cierra el plazo para registrar el contrato firmado en notaría, el número ${e.numero} queda anulado y el inmueble se libera.`
            : enFirma && creado
            ? `Se anula el proceso de firma${interno ? ' en Auco' : ''}, el número ${e.numero} queda anulado y el inmueble se libera.`
            : `El número ${e.numero} queda anulado y el inmueble se libera.`
        }
        label="Motivo de la cancelación"
        confirmLabel="Cancelar contrato"
        variant="danger"
        isLoading={accion === 'cancelar'}
      />
    </>
  )
}

/**
 * Adenda 2 §9: resultado del cotejo biométrico y «Identidad confirmada / Suplantación»
 * para el analista. El API solo le da el resultado a Cofianza.
 */
function RevisionIdentidad({ contratoId, onCambio }: { contratoId: string; onCambio: () => void }) {
  const [verificaciones, setVerificaciones] = useState<IVerificacionIdentidad[]>([])
  const cargar = useCallback(async () => {
    try {
      setVerificaciones((await firmaService.listarFirmantes(contratoId)).verificaciones)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No pudimos cargar la verificación de identidad.')
    }
  }, [contratoId])
  useEffect(() => {
    void cargar()
  }, [cargar])
  if (!verificaciones.length) return null
  return (
    <VerificacionIdentidadFirma
      contratoId={contratoId}
      verificaciones={verificaciones}
      hayFirmantes
      canManage={false}
      onChange={() => {
        void cargar()
        onCambio()
      }}
    />
  )
}

/**
 * Quién falta por verificar su identidad y a qué correo le llegó el enlace. Solo si terminó o no: el resultado del
 * cotejo es de Cofianza y la API no se lo manda a quien gestiona.
 */
function FaltaIdentidad({ contratoId, pendientes }: { contratoId: string; pendientes: number }) {
  const [faltan, setFaltan] = useState<IVerificacionIdentidad[]>([])
  const [error, setError] = useState(false)
  const cargar = useCallback(async () => {
    try {
      const { verificaciones } = await firmaService.listarFirmantes(contratoId)
      setFaltan(verificaciones.filter((v) => v.estado === 'pendiente' && !v.no_requerida))
      setError(false)
    } catch {
      setError(true)
    }
  }, [contratoId])
  // `pendientes`: al terminar alguien, la lista se vuelve a leer.
  useEffect(() => {
    void cargar()
  }, [cargar, pendientes])

  if (error && faltan.length === 0) {
    return (
      <p className="mt-2">
        No pudimos leer quién falta.{' '}
        <button type="button" onClick={() => void cargar()} className="inline-flex min-h-10 items-center font-semibold underline underline-offset-2">
          Reintentar
        </button>
      </p>
    )
  }
  if (faltan.length === 0) return null
  return (
    <div className="mt-2">
      <p className="font-semibold text-gray-900">{faltan.length === 1 ? 'Falta' : 'Faltan'}:</p>
      <ul className="mt-0.5 space-y-0.5">
        {faltan.map((v) => (
          <li key={v.id} className="break-words">
            <span className="font-medium text-gray-900">{v.nombre}</span>
            {v.email && <span className="break-all text-gray-600"> · {v.email}</span>}
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Con el proceso cerrado (vencido, rechazado, anulado) nadie tiene "su turno": quien no firmó, no firmó. */
const NO_FIRMO = { texto: 'No firmó', tono: 'bg-gray-100 text-gray-600' }

function ListaFirmantes({ firmantes, cerrado }: { firmantes: Firmante[]; cerrado: boolean }) {
  return (
    <ol aria-label="Firmantes en orden de firma" className="divide-y divide-gray-100 rounded-xl border border-gray-200">
      {firmantes.map((f) => (
        <li key={f.orden} className="flex flex-wrap items-center gap-3 p-3">
          <span
            aria-hidden
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gray-100 text-xs font-bold text-gray-600"
          >
            {f.orden}
          </span>
          <div className="min-w-0 flex-1">
            <p className="break-words text-sm font-medium text-gray-900">{f.nombre}</p>
            <p className="text-xs text-gray-500">
              {ROL_FIRMANTE[f.rol] ?? f.rol}
              {f.firmadoEn && ` · firmó el ${formatDateTime(f.firmadoEn)}`}
            </p>
            {/* A donde Auco manda el enlace: si la firma no llega, lo primero es revisar estos datos. */}
            {f.estado !== 'firmado' && (f.telefono || f.email) && (
              <p className="break-all text-xs text-gray-500">
                {[f.telefono && `WhatsApp ${f.telefono}`, f.email].filter(Boolean).join(' · ')}
              </p>
            )}
          </div>
          {(() => {
            const chip = cerrado && f.estado !== 'firmado' && f.estado !== 'rechazado' ? NO_FIRMO : CHIP[f.estado]
            return <span className={cn('rounded-full px-2 py-0.5 text-xs font-semibold', chip.tono)}>{chip.texto}</span>
          })()}
        </li>
      ))}
    </ol>
  )
}
