/**
 * Paso 5 del asistente de contratos V3: datos de notificación de cada parte y
 * ciudad de suscripción, más la vista previa del contrato (modo revisión, D6)
 * y el envío a firma (Entrega 5). En la Ruta B, aquí se carga el contrato de la
 * inmobiliaria, se ubica dónde firma cada parte sobre él y se genera el Anexo.
 * Los PDF los sirve el API con URL firmada.
 */

'use client'

import { useUsuarioVista } from '@/components/expedientes/VerComo'
import { esRolInterno } from '@/components/expedientes/textoVisible'
import { useCallback, useId, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import { toast } from 'sonner'
import { Button } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { PhoneInput } from '@/components/ui/PhoneInput'
import {
  IconAlertTriangle,
  IconDownload,
  IconExternalLink,
  IconEye,
  IconFileText,
  IconLoader,
  IconRefresh,
  IconScrollText,
  IconUpload,
} from '@/components/icons'
import { formatDateTime } from '@/lib/constants'
import { correoEnmascarado } from '@/lib/correoParecido'
import { abrirEnPestana, cn } from '@/lib/utils'
import { SkeletonText } from '@/components/ui/Skeleton'
import { SugerenciaCorreo } from '@/components/ui/SugerenciaCorreo'
import { contratoService } from '@/services/contratoService'
import type { Borrador, ErroresPaso, useContratoV3 } from '@/hooks/useContratoV3'
import type { Contacto, EstadoAsistente, MarcaFirma, NumeroPaso, Paso5 } from '@/types/contratoV3'
import { AvisosContrato, BloqueosContrato } from './BloqueosContrato'
import { Aviso, Campo, EncabezadoPaso, rutaBFirmaNoHabilitada } from './campos'
import type { ParteFirma } from './UbicarFirmas'

const PdfViewer = dynamic(() => import('@/components/ui/PdfViewer').then((m) => ({ default: m.PdfViewer })), {
  ssr: false,
})
const UbicarFirmas = dynamic(() => import('./UbicarFirmas').then((m) => ({ default: m.UbicarFirmas })), {
  ssr: false,
})

type Parte = keyof Paso5['contactos']

interface Props {
  value: Borrador<Paso5>
  onChange: (v: Borrador<Paso5>) => void
  errores: ErroresPaso
  conCoarrendatario: boolean
  /** Correos (en minúsculas) a los que ya no se pudo entregar algo de este estudio (API). */
  correosSinEntrega?: string[]
  /** Guardando o solo lectura: no se sugiere una corrección que no quedaría guardada. */
  bloqueado: boolean
}

export function Paso5Notificaciones({ value, onChange, errores, conCoarrendatario, correosSinEntrega, bloqueado }: Props) {
  const contactos = value.contactos ?? {}
  const partes: { clave: Parte; titulo: string }[] = [
    { clave: 'arrendador', titulo: 'Arrendador' },
    { clave: 'arrendatario', titulo: 'Arrendatario' },
    // «Segundo firmante» es como se le dice en el estudio; el contrato lo nombra coarrendatario (solo en pantalla).
    ...(conCoarrendatario ? [{ clave: 'coarrendatario' as const, titulo: 'Coarrendatario (segundo firmante)' }] : []),
  ]

  const poner = (parte: Parte, patch: Borrador<Contacto>) =>
    onChange({ ...value, contactos: { ...contactos, [parte]: { ...(contactos[parte] ?? {}), ...patch } } })

  return (
    <div className="space-y-6">
      <EncabezadoPaso titulo="Notificaciones y firma" subtitulo="Dónde recibe notificaciones cada parte del contrato." />

      {partes.map(({ clave, titulo }) => {
        const c = contactos[clave] ?? {}
        const err = (campo: keyof Contacto) => errores[`contactos.${clave}.${campo}`]
        return (
          <fieldset key={clave} className="space-y-4 rounded-xl border border-gray-200 p-4">
            <legend className="px-1 text-sm font-semibold text-gray-900">{titulo}</legend>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Campo
                label="Dirección física"
                requerido
                maxLength={300}
                autoComplete="off"
                value={c.direccion ?? ''}
                onChange={(e) => poner(clave, { direccion: e.target.value })}
                error={err('direccion')}
              />
              <Campo
                label="Municipio"
                requerido
                maxLength={120}
                autoComplete="off"
                value={c.municipio ?? ''}
                onChange={(e) => poner(clave, { municipio: e.target.value })}
                error={err('municipio')}
              />
              <div>
                <Campo
                  label="Correo electrónico"
                  requerido
                  type="email"
                  maxLength={254}
                  autoComplete="off"
                  value={c.email ?? ''}
                  onChange={(e) => poner(clave, { email: e.target.value })}
                  error={err('email')}
                />
                <SugerenciaCorreo correo={c.email} onUsar={(email) => poner(clave, { email })} disabled={bloqueado} />
                {/* Con la máscara: es lo que se guarda de cada envío, y el correo pudo corregirse después del rebote. */}
                <div role="status">
                  {c.email && correosSinEntrega?.includes(c.email.trim().toLowerCase()) && (
                    <div className="mt-2">
                      <Aviso tono="aviso">
                        Un mensaje de este estudio a un correo como este (
                        <span className="break-words">{correoEnmascarado(c.email)}</span>) no se pudo entregar. Si ya lo
                        corrigió, puede seguir; si no, confirme que esté bien escrito: ahí llegan los avisos del contrato.
                      </Aviso>
                    </div>
                  )}
                </div>
              </div>
              <PhoneInput
                label="Celular"
                required
                value={c.telefono ?? ''}
                onChange={(telefono) => poner(clave, { telefono })}
                error={err('telefono')}
              />
            </div>
          </fieldset>
        )
      })}

      <div className="sm:max-w-sm">
        <Campo
          label="Ciudad de suscripción"
          requerido
          maxLength={120}
          value={value.ciudadFirma ?? ''}
          onChange={(e) => onChange({ ...value, ciudadFirma: e.target.value })}
          error={errores.ciudadFirma}
        />
      </div>

      <Aviso tono="aviso">
        Estas direcciones producen efectos legales de notificación. Cada parte debe mantenerlas actualizadas.
      </Aviso>
    </div>
  )
}

type Contrato = NonNullable<EstadoAsistente['contrato']>
type V3 = ReturnType<typeof useContratoV3>

/** Mismo tope que el API (PDF_PROPIO_INVALIDO 'peso'); las páginas las cuenta el API. */
const MAX_BYTES_PROPIO = 6 * 1024 * 1024

export const ROL_FIRMANTE: Record<string, string> = {
  arrendatario: 'Arrendatario',
  coarrendatario: 'Coarrendatario (segundo firmante)',
  arrendador: 'Arrendador (representante legal)',
}

const megas = (bytes: number) => `${(bytes / (1024 * 1024)).toLocaleString('es-CO', { maximumFractionDigits: 1 })} MB`

interface VistaPreviaProps {
  contrato: Contrato
  /** Ruta guardada en el paso 1: el API decide con ella. */
  rutaB: boolean
  editable: boolean
  v3: V3
  /** Faltantes que se corrigen en otros pasos (cada uno con "Ir al paso N"). */
  pendientes: { paso: NumeroPaso; mensaje: string }[]
  onIrPaso: (paso: NumeroPaso) => void
  /** null = se puede generar; texto = por qué no. */
  motivoNoGenerar: string | null
  /** Abre la confirmación del envío (la arma la página: tiene el resumen y el paso 5). */
  onEnviar: () => void
  /** Ruta B: quién firma (para ubicar sus firmas sobre el PDF propio). */
  partesFirma: ParteFirma[]
  /** Ruta B: las firmas ubicadas y sin guardar (null = las guardadas). Las guarda la página. */
  borradorFirmas: MarcaFirma[] | null
  onBorradorFirmas: (marcas: MarcaFirma[] | null) => void
}

/** Fuera del <fieldset disabled>: el de solo lectura también puede ver los PDF. */
export function VistaPreviaContrato({
  contrato,
  rutaB,
  editable,
  v3,
  pendientes,
  onIrPaso,
  motivoNoGenerar,
  onEnviar,
  partesFirma,
  borradorFirmas,
  onBorradorFirmas,
}: VistaPreviaProps) {
  const { documento, propio } = contrato
  const visor = useVisor()
  // Cofianza lee el nombre del proveedor de firma; la inmobiliaria y el propietario, «firma electrónica».
  const interno = esRolInterno(useUsuarioVista()?.rol)
  const archivoRef = useRef<HTMLInputElement>(null)
  const [arrastrando, setArrastrando] = useState(false)
  // Rechazo del PDF aquí mismo (tipo o peso); el del API llega en v3.errorPropio. Los dos quedan a la vista.
  const [errorArchivo, setErrorArchivo] = useState<string | null>(null)
  const errorPdf = errorArchivo ?? v3.errorPropio
  const motivoId = useId()
  const ocupado = v3.accion !== null
  // Las firmas ubicadas son de ESTE PDF: reemplazarlo las borra, así que se confirma.
  const [confirmarReemplazo, setConfirmarReemplazo] = useState(false)
  // P10: número propio de la inmobiliaria; va en «Contrato asociado N°» del Anexo. Se guarda al cargar el PDF.
  const [numeroPropio, setNumeroPropio] = useState(propio?.numeroContrato ?? '')
  const conFirmas = (propio?.firmas?.length ?? 0) > 0 || !!borradorFirmas?.length

  const cargarDocumento = async () => (await contratoService.descargarContrato(contrato.id, { inline: true })).url
  const docs: DocVisor[] = [
    ...(rutaB && propio ? [{ clave: 'propio', etiqueta: 'Contrato de la inmobiliaria', cargar: v3.propioUrl }] : []),
    ...(documento
      ? [{ clave: 'documento', etiqueta: rutaB ? 'Anexo de condiciones' : 'Vista previa del contrato', cargar: cargarDocumento }]
      : []),
  ]

  const generar = async () => {
    if (!(await v3.generar())) return
    toast.success(rutaB ? 'Anexo generado' : 'Vista previa generada')
    void visor.abrir('documento', cargarDocumento)
  }

  const subir = async (archivo: File | undefined) => {
    if (!archivo) return
    setErrorArchivo(null)
    if (archivo.type !== 'application/pdf') {
      setErrorArchivo(`«${archivo.name}» no es un PDF.`)
      return
    }
    if (archivo.size > MAX_BYTES_PROPIO) {
      setErrorArchivo(
        `«${archivo.name}» pesa ${megas(archivo.size)}: el máximo es 6 MB. Redúzcalo (por ejemplo, imprimiéndolo de nuevo a PDF) y súbalo otra vez.`,
      )
      return
    }
    if (!(await v3.subirPropio(archivo, numeroPropio.trim() || undefined))) return
    toast.success('Contrato de la inmobiliaria cargado: ahora ubique dónde firma cada parte.')
  }

  const guardarFirmas = async () => {
    if (!propio || !borradorFirmas) return
    if (!(await v3.guardarFirmasPropio(propio.sha256, borradorFirmas))) return
    onBorradorFirmas(null)
    toast.success('Ubicación de las firmas guardada')
  }

  // Lo que se firma es lo que se revisó: documento vigente, sin textos pendientes y, en B, con el PDF
  // cargado y dónde firma cada parte sobre él, guardado.
  const motivoNoEnviar =
    motivoNoGenerar ??
    (!documento
      ? rutaB
        ? 'Genere el Anexo y revíselo antes de enviar a firma.'
        : 'Genere la vista previa y revísela antes de enviar a firma.'
      : documento.desactualizado
        ? `Hay cambios desde que se generó ${rutaB ? 'el Anexo: vuelva a generarlo' : 'la vista previa: vuelva a generarla'} antes de enviar.`
        : documento.pendientes.length > 0
          ? 'El documento tiene textos pendientes de aprobación de Cofianza: todavía no se puede enviar a firma.'
          : rutaB && !propio
            ? 'Cargue el contrato de la inmobiliaria en PDF para enviarlo a firma.'
            : rutaB && borradorFirmas
              ? 'Guarde la ubicación de las firmas antes de enviar a firma.'
              : rutaB && propio && !propio.firmasCompletas
                ? `Ubique en el contrato de la inmobiliaria dónde firma: ${(propio.partesSinFirma ?? []).join(', ')}.`
                : rutaB && contrato.rutaBFirmaHabilitada === false
                  ? rutaBFirmaNoHabilitada(interno)
                  : null)

  return (
    <section id="vista-previa" className="scroll-mt-20 space-y-4 rounded-xl border border-gray-200 bg-white p-4 sm:p-7">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-lg font-bold text-gray-900">
            {rutaB ? 'Documentos del contrato' : 'Vista previa del contrato'}
          </h2>
          <p className="mt-1 text-sm text-gray-500">
            {rutaB
              ? 'Cargue el contrato de la inmobiliaria y genere el Anexo de condiciones para revisarlos antes de enviarlos a firma.'
              : documento
                ? 'Documento de revisión: todavía no es el contrato para firmar.'
                : 'Genere el documento para revisarlo antes de enviarlo a firma.'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variante={documento && !documento.desactualizado ? 'secondary' : 'primary'} onClick={generar} disabled={ocupado || motivoNoGenerar !== null}>
            {v3.accion === 'generar' ? <IconLoader size={16} className="animate-spin" /> : <IconFileText size={16} />}
            {v3.accion === 'generar' ? 'Generando…' : rutaB ? 'Generar Anexo' : 'Generar vista previa'}
          </Button>
          <Button
            onClick={onEnviar}
            disabled={ocupado || motivoNoEnviar !== null}
            aria-describedby={motivoNoEnviar ? motivoId : undefined}
          >
            {v3.accion === 'enviar' && <IconLoader size={16} className="animate-spin" />}
            {v3.accion === 'enviar'
              ? contrato.firmaNotaria
                ? 'Preparando…'
                : 'Enviando…'
              : contrato.firmaNotaria
                ? 'Preparar para notaría'
                : 'Enviar a firma'}
          </Button>
        </div>
      </div>

      {motivoNoEnviar && (
        <p id={motivoId} className="flex items-start gap-1.5 text-sm text-amber-800">
          <IconAlertTriangle size={16} className="mt-0.5 shrink-0 text-amber-600" />
          {motivoNoEnviar}
        </p>
      )}

      {v3.fallasEnvio.length > 0 && (
        <Aviso tono="error">
          <p className="font-medium">
            {interno ? 'Auco no acepta' : 'La plataforma de firma electrónica no acepta'} estos datos de firma. Corríjalos y vuelva a intentarlo:
          </p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">
            {v3.fallasEnvio.map((f, i) => (
              <li key={i}>
                <span className="font-medium">{ROL_FIRMANTE[f.rol] ?? f.rol}:</span> {f.motivo}
              </li>
            ))}
          </ul>
        </Aviso>
      )}

      <BloqueosContrato bloqueos={[]} faltantes={pendientes} onIrPaso={onIrPaso} />

      {documento?.desactualizado && (
        // No siempre es un cambio del usuario: también el estudio, el CRC, los Datos para contrato o un
        // texto nuevo o aprobado de la plantilla de Cofianza.
        <Aviso tono="aviso">
          {rutaB
            ? 'Hay cambios desde que se generó el Anexo (en los pasos, el estudio, los datos de la inmobiliaria o el texto de Cofianza). Vuelva a generarlo.'
            : 'Hay cambios desde que se generó la vista previa (en los pasos, el estudio, los datos de la inmobiliaria o el texto de Cofianza). Vuelva a generarla.'}
        </Aviso>
      )}

      {/* Con textos pendientes el documento no se puede enviar: en ámbar, no en azul. */}
      {documento && (
        <AvisosContrato avisos={documento.avisos} tono={documento.pendientes.length > 0 ? 'aviso' : 'info'} />
      )}

      {rutaB && (
        <div className="space-y-3 rounded-xl border border-gray-200 p-4">
          <div className="flex items-center gap-2">
            <IconScrollText size={18} className="text-primary-600" />
            <h3 className="text-sm font-semibold text-gray-900">Contrato de la inmobiliaria (PDF)</h3>
          </div>
          {/* Compuerta del API: se puede cargar el PDF y ubicar las firmas, pero todavía no enviar. */}
          {contrato.rutaBFirmaHabilitada === false && <Aviso tono="aviso">{rutaBFirmaNoHabilitada(interno)}</Aviso>}
          {propio ? (
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="break-all text-sm font-medium text-gray-900">{propio.nombre}</p>
                <p className="text-xs text-gray-500">
                  {propio.paginas} {propio.paginas === 1 ? 'página' : 'páginas'} · {megas(propio.bytes)} · cargado el{' '}
                  {formatDateTime(propio.subidoEn)}
                </p>
                <p className="text-xs text-gray-500">
                  Contrato asociado N° en el Anexo: {propio.numeroContrato || `${contrato.numero} (de Cofianza)`}
                </p>
              </div>
              <div className="flex shrink-0 gap-2">
                <Button variante="secondary" tamano="sm" onClick={() => void visor.abrir('propio', v3.propioUrl)}>
                  <IconEye size={14} /> Ver
                </Button>
                {editable && (
                  <Button
                    variante="secondary"
                    tamano="sm"
                    onClick={() => (conFirmas ? setConfirmarReemplazo(true) : archivoRef.current?.click())}
                    disabled={ocupado}
                  >
                    {v3.accion === 'propio' ? <IconLoader size={14} className="animate-spin" /> : <IconUpload size={14} />}
                    {v3.accion === 'propio' ? 'Cargando…' : 'Reemplazar'}
                  </Button>
                )}
              </div>
            </div>
          ) : editable ? (
            <button
              type="button"
              onClick={() => archivoRef.current?.click()}
              disabled={ocupado}
              onDragOver={(e) => {
                e.preventDefault()
                setArrastrando(true)
              }}
              onDragLeave={() => setArrastrando(false)}
              onDrop={(e) => {
                e.preventDefault()
                setArrastrando(false)
                void subir(e.dataTransfer.files[0])
              }}
              className={cn(
                'flex w-full flex-col items-center gap-1 rounded-lg border-2 border-dashed p-6 text-center transition-colors',
                'disabled:cursor-not-allowed disabled:opacity-60',
                arrastrando ? 'border-primary-500 bg-primary-50' : 'border-gray-300 hover:border-gray-400',
              )}
            >
              {v3.accion === 'propio' ? (
                <IconLoader size={28} className="animate-spin text-gray-500" />
              ) : (
                <IconUpload size={28} className="text-gray-500" />
              )}
              <span className="text-sm font-medium text-gray-900">
                {v3.accion === 'propio' ? 'Cargando…' : 'Arrastre el PDF aquí o haga clic para elegirlo'}
              </span>
              <span className="text-xs text-gray-500">
                Solo PDF, máximo 6 MB y 60 páginas. Se firma tal como lo cargue, sin modificaciones.
              </span>
            </button>
          ) : (
            <p className="text-sm text-gray-500">Todavía no se ha cargado el contrato de la inmobiliaria.</p>
          )}
          {editable && (
            <Campo
              label="Número del contrato de la inmobiliaria (opcional)"
              value={numeroPropio}
              maxLength={40}
              onChange={(e) => setNumeroPropio(e.target.value)}
              placeholder={contrato.numero}
              help={`El Anexo lo imprime en «Contrato asociado N°»; si lo deja vacío, va el número de Cofianza (${contrato.numero}). Se guarda al ${propio ? 'reemplazar' : 'cargar'} el PDF.`}
            />
          )}
          {errorPdf && (
            <Aviso tono="error">
              <p className="font-medium">No se cargó el PDF.</p>
              <p>{errorPdf}</p>
            </Aviso>
          )}
          {propio && (
            // Por PDF: cargar otro borra sus marcas (también en el API).
            <UbicarFirmas
              key={propio.sha256}
              propio={propio}
              partes={partesFirma}
              marcas={borradorFirmas ?? propio.firmas ?? []}
              sinGuardar={borradorFirmas !== null}
              editable={editable}
              ocupado={ocupado}
              guardando={v3.accion === 'firmas'}
              cargarUrl={v3.propioUrl}
              onCambiar={onBorradorFirmas}
              onGuardar={() => void guardarFirmas()}
              onDescartar={() => onBorradorFirmas(null)}
            />
          )}
          {editable && (
            // sr-only y no `hidden`: Safari de iOS no abre el selector de un input con display:none.
            // Se maneja con la zona de arrastre o "Reemplazar"; por eso queda fuera del tabulador.
            <input
              ref={archivoRef}
              type="file"
              accept="application/pdf"
              className="sr-only"
              tabIndex={-1}
              aria-hidden
              onChange={(e) => {
                void subir(e.target.files?.[0])
                e.target.value = ''
              }}
            />
          )}
        </div>
      )}

      <VisorDocumentos docs={docs} visor={visor} />

      <ConfirmDialog
        isOpen={confirmarReemplazo}
        onClose={() => setConfirmarReemplazo(false)}
        // En el mismo clic: Safari de iOS solo abre el selector de archivos dentro de un gesto del usuario.
        onConfirm={() => archivoRef.current?.click()}
        title="¿Reemplazar el contrato de la inmobiliaria?"
        message="Las firmas que ubicó son de este PDF: con el nuevo tendrá que ubicarlas otra vez."
        confirmLabel="Elegir otro PDF"
        cancelLabel="Volver"
      />
    </section>
  )
}

// ============================================
// Visor de documentos (vista previa y contrato enviado)
// ============================================

export interface DocVisor {
  clave: string
  etiqueta: string
  /** Una imagen (p. ej. la foto del acta firmada): se muestra tal cual, no con el visor de PDF. */
  imagen?: boolean
  /** Pide la URL (firmada, de vida corta) del PDF al abrirlo. */
  cargar: () => Promise<string>
  /** URL que fuerza la descarga; sin ella, el documento abierto se ofrece en otra pestaña (descargar o imprimir desde el navegador). */
  descargar?: { etiqueta: string; url: () => Promise<string> }
}

/** Un documento abierto a la vez; su URL se pide al abrirlo (no al cargar la página). */
export function useVisor() {
  const [abierto, setAbierto] = useState<{ clave: string; url?: string; error?: string } | null>(null)
  // Una respuesta tardía de un pedido anterior no pisa la del actual.
  const pedido = useRef(0)
  const abrir = useCallback(async (clave: string, cargar: () => Promise<string>) => {
    const n = ++pedido.current
    setAbierto({ clave })
    try {
      const url = await cargar()
      if (n === pedido.current) setAbierto({ clave, url })
    } catch (err) {
      if (n === pedido.current) {
        setAbierto({ clave, error: err instanceof Error ? err.message : 'No pudimos abrir el documento.' })
      }
    }
  }, [])
  const cerrar = useCallback(() => {
    pedido.current++
    setAbierto(null)
  }, [])
  return { abierto, abrir, cerrar }
}

/** Botones de documento (con aria-pressed) y el visor del que esté abierto. */
export function VisorDocumentos({ docs, visor }: { docs: DocVisor[]; visor: ReturnType<typeof useVisor> }) {
  const { abierto, abrir, cerrar } = visor
  const [bajando, setBajando] = useState(false)
  const doc = docs.find((d) => d.clave === abierto?.clave)
  if (docs.length === 0) return null

  // PdfViewer no trae descarga ni impresión: el documento abierto se baja o se abre en otra pestaña.
  const bajar = async (d: DocVisor) => {
    setBajando(true)
    try {
      if (!(await abrirEnPestana(d.descargar?.url ?? d.cargar))) toast.error('No pudimos abrir el documento.')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No pudimos abrir el documento.')
    } finally {
      setBajando(false)
    }
  }

  return (
    <div className="space-y-3">
      <div role="group" aria-label="Documentos" className="flex flex-wrap gap-2">
        {docs.map((d) => {
          const activo = d.clave === abierto?.clave
          return (
            <Button
              key={d.clave}
              variante={activo ? 'primary' : 'secondary'}
              tamano="sm"
              aria-pressed={activo}
              onClick={() => (activo ? cerrar() : void abrir(d.clave, d.cargar))}
            >
              <IconEye size={14} /> {d.etiqueta}
            </Button>
          )
        })}
      </div>
      {abierto?.url && doc && (
        <Button variante="secondary" tamano="sm" onClick={() => void bajar(doc)} disabled={bajando}>
          {bajando ? (
            <IconLoader size={14} className="animate-spin" />
          ) : doc.descargar ? (
            <IconDownload size={14} />
          ) : (
            <IconExternalLink size={14} />
          )}
          {doc.descargar?.etiqueta ?? 'Abrir en otra pestaña'}
        </Button>
      )}
      {abierto && doc &&
        (abierto.url ? (
          doc.imagen ? (
            <div className="overflow-hidden rounded-lg border border-gray-200 bg-gray-50 p-2">
              {/* eslint-disable-next-line @next/next/no-img-element -- URL firmada de vida corta de Storage, sin dimensiones conocidas */}
              <img src={abierto.url} alt={doc.etiqueta} className="mx-auto max-h-[85vh] object-contain" />
            </div>
          ) : (
            <div className="h-[85vh] min-h-150 overflow-hidden rounded-lg border border-gray-200">
              <PdfViewer url={abierto.url} />
            </div>
          )
        ) : abierto.error ? (
          <div className="flex flex-col items-center gap-3 rounded-lg border border-red-200 bg-red-50 p-6 text-center">
            <IconAlertTriangle size={24} className="text-red-500" />
            <p className="text-sm text-red-800">{abierto.error}</p>
            <Button variante="secondary" tamano="sm" onClick={() => void abrir(doc.clave, doc.cargar)}>
              <IconRefresh size={14} /> Reintentar
            </Button>
          </div>
        ) : (
          <div role="status" aria-live="polite" className="space-y-4 rounded-lg border border-gray-200 p-4 sm:p-8">
            <span className="sr-only">Cargando documento…</span>
            <SkeletonText lineas={3} />
            <SkeletonText lineas={5} />
            <SkeletonText lineas={4} />
          </div>
        ))}
    </div>
  )
}
