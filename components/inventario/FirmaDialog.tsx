'use client'

/**
 * Datos de la firma del inventario (módulo de inventario v1.1, numeral 6.2): de qué contrato es anexo (número y fecha)
 * y quién firma con el asesor. Se piden al cerrarlo (CAPTACION y ENTRADA) y en «Cambiar datos y reenviar». En ENTRADA se
 * elige uno de los contratos firmados del inmueble y uno de sus arrendatarios; si el contrato no está en la plataforma,
 * se escriben su número y su fecha. El contrato no cambia al reenviar una ENTRADA ni al cerrar una corrección (6.1 y
 * 6.2): la API lo exige (409 CONTRATO_NO_CAMBIA / CONTRATO_DE_LA_VERSION_ANTERIOR) y aquí queda fijo el que trae
 * `anterior` (el contrato y su número; la fecha escrita a mano se puede corregir).
 */

import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { toast } from 'sonner'
import { IconAlertTriangle, IconLoader, IconRefresh } from '@/components/icons'
import { Modal, ModalAcciones, botonModal } from '@/components/ui/Modal'
import { formatDate, formatDateTime } from '@/lib/constants'
import { mensajeErrorFirma } from '@/hooks/useCapturaInventario'
import { SIN_LLAVES_ENTRADA } from '@/lib/inventario/reglas'
import { cn } from '@/lib/utils'
import type { IContratoCandidato, IDatosParaFirmar, IFirmaPorEnviar, IPersonaFirma, TipoDocumentoFirmante } from '@/types/inventario'

export const claseCampo =
  'mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2 text-base focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/30 disabled:bg-gray-50 sm:text-sm'

export const TIPOS_DOCUMENTO: Array<{ id: TipoDocumentoFirmante; nombre: string }> = [
  { id: 'cc', nombre: 'Cédula de ciudadanía' },
  { id: 'ce', nombre: 'Cédula de extranjería' },
  { id: 'ppt', nombre: 'Permiso por Protección Temporal (PPT)' },
  { id: 'pep', nombre: 'Permiso Especial de Permanencia (PEP)' },
  { id: 'pasaporte', nombre: 'Pasaporte' },
]

const NOMBRE_ESTADO_CONTRATO: Record<string, string> = { firmado: 'firmado', vigente: 'vigente', finalizado: 'finalizado' }

/** «a», «a y b», «a, b y c». */
export const enumerar = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1]}` : (xs[0] ?? ''))

/** Hoy en Colombia (AAAA-MM-DD): la fecha del contrato no puede ser posterior. */
const hoyColombia = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(new Date())

export interface Persona {
  nombre: string
  tipo_documento: TipoDocumentoFirmante | ''
  numero_documento: string
  email: string
  celular: string
}

export const VACIA: Persona = { nombre: '', tipo_documento: '', numero_documento: '', email: '', celular: '' }

export function deLaApi(p: IPersonaFirma): Persona {
  const tipo = (p.tipo_documento ?? '').toLowerCase()
  return {
    nombre: p.nombre ?? '',
    tipo_documento: TIPOS_DOCUMENTO.some((t) => t.id === tipo) ? (tipo as TipoDocumentoFirmante) : '',
    numero_documento: (p.numero_documento ?? '').replace(/[^0-9A-Za-z-]/g, ''),
    email: p.email ?? '',
    celular: (p.telefono ?? '').slice(0, 20),
  }
}

const mismoDocumento = (a: string | null | undefined, b: string | null | undefined) =>
  (a ?? '').replace(/[^0-9A-Za-z]/g, '').toUpperCase() === (b ?? '').replace(/[^0-9A-Za-z]/g, '').toUpperCase()

type Errores = Partial<Record<'contrato' | 'numero' | 'fecha' | keyof Persona, string>>

function validar(p: Persona, conContrato: boolean, numero: string, fecha: string): Errores {
  const e: Errores = {}
  if (!conContrato) {
    if (!numero.trim()) e.numero = 'Escriba el número del contrato.'
    else if (numero.trim().length > 60) e.numero = 'El número del contrato admite hasta 60 caracteres.'
    if (!fecha) e.fecha = 'Escriba la fecha del contrato.'
    else if (fecha > hoyColombia()) e.fecha = 'La fecha del contrato no puede ser posterior a hoy.'
  }
  if (p.nombre.trim().length < 3) e.nombre = 'Escriba el nombre completo de quien firma.'
  if (!p.tipo_documento) e.tipo_documento = 'Elija el tipo de documento.'
  if (!/^[0-9A-Za-z-]{3,20}$/.test(p.numero_documento.trim())) e.numero_documento = 'Escriba el número de documento sin puntos ni espacios.'
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.email.trim())) e.email = 'Escriba un correo válido.'
  const digitos = p.celular.replace(/\D/g, '')
  if (digitos.length < 7 || p.celular.trim().length > 20) e.celular = 'Escriba un celular válido.'
  return e
}

export function Campo({
  id,
  etiqueta,
  error,
  ayuda,
  children,
}: {
  id: string
  etiqueta: string
  error?: string
  ayuda?: string
  children: ReactNode
}) {
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-gray-700">
        {etiqueta}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="mt-1 text-xs text-red-700">
          {error}
        </p>
      ) : (
        ayuda && (
          <p id={`${id}-ayuda`} className="mt-1 text-xs text-gray-500">
            {ayuda}
          </p>
        )
      )}
    </div>
  )
}

/** «Mi cuenta» en otra pestaña: salir de esta página perdería lo escrito en el diálogo. */
export function AvisoMiCuenta({ inicio, faltan }: { inicio: string; faltan: string[] }) {
  return (
    <p className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-amber-900" role="alert">
      <IconAlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      <span>
        {inicio}: complete {enumerar(faltan)} en{' '}
        <a href="/configuracion/cuenta" target="_blank" rel="noopener" className="font-medium underline underline-offset-2">
          Mi cuenta (se abre en otra pestaña)
        </a>{' '}
        y vuelva a esta. Lo que escribió aquí no se borra.
      </span>
    </p>
  )
}

/** Al volver de «Mi cuenta» se leen otra vez los datos del asesor, sin tocar lo escrito. */
export function useAlVolverDeMiCuenta(activo: boolean, refrescar: () => Promise<void>) {
  useEffect(() => {
    if (!activo) return
    const alVolver = () => {
      if (document.visibilityState !== 'visible') return
      refrescar().catch(() => toast.error('No se pudieron leer sus datos de «Mi cuenta». Revise la conexión y vuelva a entrar a esta pestaña.'))
    }
    document.addEventListener('visibilitychange', alVolver)
    return () => document.removeEventListener('visibilitychange', alVolver)
  }, [activo, refrescar])
}

interface Props {
  isOpen: boolean
  onClose: () => void
  /** 'cerrar': cierra el inventario y lo envía a firmar; 'reenviar': anula el envío y envía otro. */
  modo: 'cerrar' | 'reenviar'
  /** Qué pasa al cerrar (`avisosDeCierre`). Solo en 'cerrar'. */
  avisos: { cambio: string; otroCelular: string }
  /** 7.4: una ENTRADA sin llaves registradas (se avisa al cerrar; no lo impide). */
  sinLlaves: boolean
  /** El plazo que ya corre (lo fijó el primer envío que salió). Solo en 'reenviar'; null si ninguno salió. */
  plazoHasta?: string | null
  cargarDatos: () => Promise<IDatosParaFirmar>
  /** true si salió (el diálogo se cierra); false = se queda con lo escrito. */
  onEnviar: (firma: IFirmaPorEnviar) => Promise<boolean>
}

export function FirmaDialog({ isOpen, onClose, modo, avisos, sinLlaves, plazoHasta, cargarDatos, onEnviar }: Props) {
  const base = useId()
  const [datos, setDatos] = useState<IDatosParaFirmar | null>(null)
  const [errorCarga, setErrorCarga] = useState<string | null>(null)
  const [cargando, setCargando] = useState(false)
  // '' = sin elegir; 'otro' = número y fecha escritos.
  const [contratoId, setContratoId] = useState('')
  const [numero, setNumero] = useState('')
  const [fecha, setFecha] = useState('')
  const [persona, setPersona] = useState<Persona>(VACIA)
  const [errores, setErrores] = useState<Errores>({})
  const [enviando, setEnviando] = useState(false)
  const enCurso = useRef(false)

  const cargar = useCallback(async () => {
    setCargando(true)
    setErrorCarga(null)
    try {
      const d = await cargarDatos()
      setDatos(d)
      setErrores({})
      // Precarga: lo del último envío (al corregir) o, en ENTRADA con un solo contrato, ese y su arrendatario.
      if (d.anterior) {
        const elegido = d.anterior.contrato_id && d.contratos.some((c) => c.id === d.anterior?.contrato_id)
        setContratoId(elegido ? (d.anterior.contrato_id as string) : d.contrato === 'arrendamiento' ? 'otro' : '')
        setNumero(elegido ? '' : d.anterior.numero)
        setFecha(elegido ? '' : d.anterior.fecha)
        setPersona(deLaApi(d.anterior.firmante))
      } else if (d.contrato === 'arrendamiento' && d.contratos.length === 1 && d.contratos[0].fecha) {
        setContratoId(d.contratos[0].id)
        setNumero('')
        setFecha('')
        setPersona(d.contratos[0].arrendatarios[0] ? deLaApi(d.contratos[0].arrendatarios[0]) : VACIA)
      } else {
        setContratoId(d.contrato === 'arrendamiento' && d.contratos.length === 0 ? 'otro' : '')
        setNumero('')
        setFecha('')
        setPersona(VACIA)
      }
    } catch (e) {
      setErrorCarga(mensajeErrorFirma(e, 'No se pudieron cargar los datos para firmar. Intente de nuevo.'))
    } finally {
      setCargando(false)
    }
  }, [cargarDatos])

  useEffect(() => {
    if (isOpen) void cargar()
  }, [isOpen, cargar])

  const refrescarAsesor = useCallback(async () => {
    const { asesor } = await cargarDatos()
    setDatos((d) => d && { ...d, asesor })
  }, [cargarDatos])
  useAlVolverDeMiCuenta(isOpen && (datos?.asesor.faltan.length ?? 0) > 0, refrescarAsesor)

  const mandato = datos?.contrato === 'mandato'
  const quien = !datos ? 'la otra parte' : datos.calidad_firmante === 'propietario' ? 'el propietario' : 'el arrendatario'
  const contrato: IContratoCandidato | null = datos?.contratos.find((c) => c.id === contratoId) ?? null
  const conContrato = Boolean(contrato)
  // Lo decide la API; sin el campo (API anterior) no se dice nada.
  const sinValorDeActa =
    contrato?.arrendatarios.find((a) => mismoDocumento(a.numero_documento, persona.numero_documento))?.vale_como_acta === false
  const escribeContrato = mandato || contratoId === 'otro'
  const faltanAsesor = datos?.asesor.faltan ?? []
  // El contrato del anexo queda fijo al reenviar una ENTRADA y al cerrar una corrección: lo dice la API en `contrato_fijo`.
  // Sin el campo (API anterior) se deduce: al cerrar, `anterior` solo llega en una corrección (el anexo de la versión que
  // corrige).
  const fijoDeLaApi = datos?.contrato_fijo
  const contratoFijo = Boolean(datos?.anterior) && (fijoDeLaApi ?? (modo === 'cerrar' || !mandato))
  const idFijo = `${base}-contrato-fijo`
  // El contrato fijo (el del envío anterior) ya no aparece entre los firmados o vigentes del inmueble: la API respondería
  // CONTRATO_NO_VALIDO o CONTRATO_DE_LA_VERSION_ANTERIOR con cualquier dato, así que no se ofrece el formulario.
  const anteriorId = datos?.anterior?.contrato_id ?? null
  const contratoFijoNoDisponible =
    contratoFijo && !mandato && anteriorId !== null && !(datos?.contratos ?? []).some((c) => c.id === anteriorId)
  const describirContrato = (campo: string) => [describir(campo), contratoFijo ? idFijo : undefined].filter(Boolean).join(' ') || undefined

  const elegirContrato = (id: string) => {
    setContratoId(id)
    setErrores({})
    const c = datos?.contratos.find((k) => k.id === id)
    if (c) setPersona(c.arrendatarios[0] ? deLaApi(c.arrendatarios[0]) : VACIA)
  }

  const cambiar = (campo: keyof Persona, valor: string) => {
    setPersona((p) => ({ ...p, [campo]: valor }))
    setErrores((e) => ({ ...e, [campo]: undefined }))
  }

  const enviar = async () => {
    if (!datos || enCurso.current) return
    if (!mandato && !contratoId) {
      setErrores({ contrato: 'Elija el contrato del que este inventario es anexo.' })
      document.getElementById(`${base}-contrato`)?.focus()
      return
    }
    const e = validar(persona, conContrato, numero, fecha)
    setErrores(e)
    if (Object.keys(e).length) {
      // Con un contrato elegido, el documento no se escribe: el foco va al contrato.
      const primero = Object.keys(e)[0]
      const campo = conContrato && ['tipo_documento', 'numero_documento'].includes(primero) ? 'contrato' : primero
      document.getElementById(`${base}-${campo}`)?.focus()
      return
    }
    enCurso.current = true
    setEnviando(true)
    try {
      const firma: IFirmaPorEnviar = {
        ...(conContrato ? { contrato_id: contratoId } : { numero: numero.trim(), fecha }),
        firmante: {
          nombre: persona.nombre.trim(),
          tipo_documento: persona.tipo_documento as TipoDocumentoFirmante,
          numero_documento: persona.numero_documento.trim(),
          email: persona.email.trim(),
          celular: persona.celular.trim(),
        },
      }
      if (await onEnviar(firma)) onClose()
    } finally {
      enCurso.current = false
      setEnviando(false)
    }
  }

  const describir = (campo: string, ayuda?: boolean) =>
    errores[campo as keyof Errores] ? `${base}-${campo}-error` : ayuda ? `${base}-${campo}-ayuda` : undefined

  const titulo = modo === 'cerrar' ? 'Cerrar y enviar a firmar' : 'Cambiar datos y reenviar a firmar'
  const accion = modo === 'cerrar' ? 'Cerrar y enviar a firmar' : 'Reenviar a firmar'

  return (
    <Modal
      isOpen={isOpen}
      onClose={enviando ? () => {} : onClose}
      title={titulo}
      size="md"
      footer={
        <ModalAcciones>
          <button type="button" onClick={onClose} disabled={enviando} className={botonModal('secondary')}>
            Volver
          </button>
          <button
            type="button"
            onClick={() => void enviar()}
            disabled={!datos || enviando || faltanAsesor.length > 0 || contratoFijoNoDisponible}
            aria-busy={enviando || undefined}
            className={botonModal('primary')}
          >
            {enviando && <IconLoader size={16} className="animate-spin" />}
            {enviando ? 'Enviando…' : accion}
          </button>
        </ModalAcciones>
      }
    >
      <div className="space-y-4 text-sm text-gray-800">
        {modo === 'cerrar' ? (
          <ul className="list-disc space-y-1.5 pl-5">
            <li>{avisos.cambio}</li>
            <li>
              Al cerrarlo se envía a firmar. Primero firma {quien}: le llega por WhatsApp el enlace de Auco (la plataforma de
              firma) y por correo el de Cofianza, para revisarlo y agregar observaciones con fotos dentro del plazo. Cuando
              firme, a usted le llega por WhatsApp su enlace para firmar por la inmobiliaria.
            </li>
            <li>{avisos.otroCelular}</li>
            {sinLlaves && <li>{SIN_LLAVES_ENTRADA}</li>}
          </ul>
        ) : (
          <p className="leading-relaxed">
            Se anula el envío anterior (sus enlaces dejan de servir) y se envía uno nuevo con estos datos. Usted firma por la
            inmobiliaria.{' '}
            {plazoHasta
              ? `El plazo para firmar y agregar observaciones sigue siendo hasta el ${formatDateTime(plazoHasta)} (hora de Colombia).`
              : 'El plazo para firmar y agregar observaciones corre desde este envío.'}
          </p>
        )}

        {cargando && !datos && (
          <p className="flex items-center gap-2 text-gray-600" role="status">
            <IconLoader className="h-4 w-4 animate-spin" aria-hidden />
            Cargando los datos para firmar…
          </p>
        )}
        {errorCarga && (
          <div className="space-y-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-red-800" role="alert">
            <p>{errorCarga}</p>
            <button type="button" onClick={() => void cargar()} className={botonModal('secondary')}>
              <IconRefresh className="h-4 w-4" aria-hidden />
              Reintentar
            </button>
          </div>
        )}

        {datos && contratoFijoNoDisponible && (
          <p className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-amber-900" role="alert">
            <IconAlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            <span>
              {modo === 'reenviar'
                ? `El contrato ${datos.anterior?.numero ? `${datos.anterior.numero} ` : ''}de este inventario ya no aparece entre los contratos firmados o vigentes del inmueble, y al reenviar el contrato no se cambia: no se puede reenviar. Si hace falta, inicie un inventario nuevo.`
                : `El contrato ${datos.anterior?.numero ? `${datos.anterior.numero} ` : ''}de la versión que esta corrige ya no aparece entre los contratos firmados o vigentes del inmueble, y una corrección va anexa a ese mismo contrato: no se puede enviar a firmar. Si hace falta, descarte esta corrección e inicie un inventario nuevo.`}
            </span>
          </p>
        )}

        {datos && !contratoFijoNoDisponible && (
          <>
            {faltanAsesor.length > 0 && (
              <AvisoMiCuenta inicio="Usted firma por la inmobiliaria" faltan={faltanAsesor} />
            )}

            <fieldset className="space-y-3">
              <legend className="font-medium text-gray-900">
                {mandato ? 'Contrato de mandato del que es anexo' : 'Contrato de arrendamiento del que es anexo'}
              </legend>
              {!mandato && (
                <Campo id={`${base}-contrato`} etiqueta="Contrato" error={errores.contrato}>
                  <select
                    id={`${base}-contrato`}
                    value={contratoId}
                    onChange={(e) => elegirContrato(e.target.value)}
                    disabled={contratoFijo}
                    aria-invalid={Boolean(errores.contrato) || undefined}
                    aria-describedby={describirContrato('contrato')}
                    className={claseCampo}
                  >
                    <option value="" disabled>
                      Elija el contrato
                    </option>
                    {datos.contratos.map((c) => (
                      <option key={c.id} value={c.id} disabled={!c.fecha}>
                        {`${c.numero}${c.fecha ? ` · ${formatDate(c.fecha)}` : ' · sin fecha'}${NOMBRE_ESTADO_CONTRATO[c.estado] ? ` · ${NOMBRE_ESTADO_CONTRATO[c.estado]}` : ''}`}
                      </option>
                    ))}
                    <option value="otro">Otro contrato (escribir número y fecha)</option>
                  </select>
                </Campo>
              )}
              {escribeContrato && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <Campo id={`${base}-numero`} etiqueta="Número del contrato" error={errores.numero}>
                    <input
                      id={`${base}-numero`}
                      value={numero}
                      maxLength={60}
                      disabled={contratoFijo}
                      onChange={(e) => {
                        setNumero(e.target.value)
                        setErrores((x) => ({ ...x, numero: undefined }))
                      }}
                      aria-invalid={Boolean(errores.numero) || undefined}
                      aria-describedby={describirContrato('numero')}
                      className={claseCampo}
                    />
                  </Campo>
                  <Campo id={`${base}-fecha`} etiqueta="Fecha del contrato" error={errores.fecha}>
                    <input
                      id={`${base}-fecha`}
                      type="date"
                      value={fecha}
                      max={hoyColombia()}
                      onChange={(e) => {
                        setFecha(e.target.value)
                        setErrores((x) => ({ ...x, fecha: undefined }))
                      }}
                      aria-invalid={Boolean(errores.fecha) || undefined}
                      aria-describedby={describir('fecha')}
                      className={claseCampo}
                    />
                  </Campo>
                </div>
              )}
              {contratoFijo && (
                <p id={idFijo} className="text-xs text-gray-600">
                  {/* Una corrección tampoco cambia el contrato (409 CONTRATO_DE_LA_VERSION_ANTERIOR): con otro, es un inventario nuevo. */}
                  {modo === 'reenviar'
                    ? 'El contrato no se cambia al reenviar. Si este inventario es de otro contrato, inicie un inventario nuevo.'
                    : 'Una corrección va anexa al mismo contrato que la versión que corrige. Si es otro contrato, descarte esta corrección e inicie un inventario nuevo.'}
                </p>
              )}
            </fieldset>

            {(mandato || contratoId) && (
              <fieldset className="space-y-3">
                <legend className="font-medium text-gray-900">
                  Quién firma con usted
                  {/* Con varios para elegir, el papel de cada uno va en su opción. */}
                  {!(contrato && contrato.arrendatarios.length > 1) &&
                    ` (${datos.calidad_firmante === 'propietario' ? 'propietario' : 'arrendatario'})`}
                </legend>
                {contrato && contrato.arrendatarios.length > 1 && (
                  <div className="space-y-1.5">
                    {contrato.arrendatarios.map((a, i) => {
                      const elegida = mismoDocumento(a.numero_documento, persona.numero_documento)
                      return (
                        <label
                          key={`${a.numero_documento ?? ''}-${i}`}
                          className={cn(
                            'flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-3 py-2',
                            elegida ? 'border-primary-500 bg-primary-50' : 'border-gray-300',
                          )}
                        >
                          <input
                            type="radio"
                            name={`${base}-persona`}
                            checked={elegida}
                            onChange={() => {
                              setPersona(deLaApi(a))
                              setErrores({})
                            }}
                            className="h-4 w-4 accent-primary-600"
                          />
                          <span className="min-w-0 break-words">
                            {a.nombre}
                            {a.numero_documento ? ` · ${(a.tipo_documento ?? '').toUpperCase()} ${a.numero_documento}` : ''}
                            {a.vale_como_acta !== undefined && (a.vale_como_acta ? ' · Arrendatario' : ' · Segundo firmante')}
                          </span>
                        </label>
                      )
                    })}
                  </div>
                )}
                {/* La región ya está en la página cuando cambia: así el lector de pantalla anuncia el aviso al elegir. */}
                <div role="status" className={cn(!sinValorDeActa && 'sr-only')}>
                  {sinValorDeActa && (
                    <p className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-amber-900">
                      <IconAlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                      <span>
                        Si firma el segundo firmante, este inventario no queda como acta de entrega del contrato. Para que
                        quede, elija al arrendatario. Si no, cargue después el acta firmada desde la página del contrato. Si el
                        contrato ya tiene un acta, seguirá siendo esa hasta que cargue otra; si no tiene, no se puede cerrar el
                        estudio.
                      </span>
                    </p>
                  )}
                </div>
                <Campo
                  id={`${base}-nombre`}
                  etiqueta="Nombre completo"
                  error={errores.nombre}
                  ayuda={contrato ? 'Como aparece en su documento de identidad. Si en el contrato figura distinto, corríjalo aquí.' : undefined}
                >
                  <input
                    id={`${base}-nombre`}
                    value={persona.nombre}
                    maxLength={150}
                    autoComplete="off"
                    onChange={(e) => cambiar('nombre', e.target.value)}
                    aria-invalid={Boolean(errores.nombre) || undefined}
                    aria-describedby={describir('nombre', Boolean(contrato))}
                    className={claseCampo}
                  />
                </Campo>
                {contrato ? (
                  <p className="rounded-lg bg-gray-50 px-3 py-2 text-gray-700">
                    Documento:{' '}
                    {persona.numero_documento ? `${persona.tipo_documento.toUpperCase()} ${persona.numero_documento}`.trim() : 'sin número'}
                    <span className="block text-xs text-gray-500">Como figura en el contrato: no se cambia aquí. Revise el correo y el celular.</span>
                  </p>
                ) : (
                  <>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Campo id={`${base}-tipo_documento`} etiqueta="Tipo de documento" error={errores.tipo_documento}>
                        <select
                          id={`${base}-tipo_documento`}
                          value={persona.tipo_documento}
                          onChange={(e) => cambiar('tipo_documento', e.target.value)}
                          aria-invalid={Boolean(errores.tipo_documento) || undefined}
                          aria-describedby={describir('tipo_documento')}
                          className={claseCampo}
                        >
                          <option value="" disabled>
                            Elija
                          </option>
                          {TIPOS_DOCUMENTO.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.nombre}
                            </option>
                          ))}
                        </select>
                      </Campo>
                      <Campo id={`${base}-numero_documento`} etiqueta="Número de documento" error={errores.numero_documento}>
                        <input
                          id={`${base}-numero_documento`}
                          value={persona.numero_documento}
                          maxLength={20}
                          autoComplete="off"
                          onChange={(e) => cambiar('numero_documento', e.target.value)}
                          aria-invalid={Boolean(errores.numero_documento) || undefined}
                          aria-describedby={describir('numero_documento')}
                          className={claseCampo}
                        />
                      </Campo>
                    </div>
                  </>
                )}
                <div className="grid gap-3 sm:grid-cols-2">
                  <Campo
                    id={`${base}-email`}
                    etiqueta="Correo"
                    error={errores.email}
                    ayuda="Aquí le llega el enlace de Cofianza para revisar el inventario y agregar observaciones."
                  >
                    <input
                      id={`${base}-email`}
                      type="email"
                      inputMode="email"
                      autoComplete="off"
                      value={persona.email}
                      maxLength={254}
                      onChange={(e) => cambiar('email', e.target.value)}
                      aria-invalid={Boolean(errores.email) || undefined}
                      aria-describedby={describir('email', true)}
                      className={claseCampo}
                    />
                  </Campo>
                  <Campo
                    id={`${base}-celular`}
                    etiqueta="Celular"
                    error={errores.celular}
                    ayuda="Aquí le llegan por WhatsApp el enlace para firmar y el código."
                  >
                    <input
                      id={`${base}-celular`}
                      type="tel"
                      inputMode="tel"
                      autoComplete="off"
                      value={persona.celular}
                      maxLength={20}
                      onChange={(e) => cambiar('celular', e.target.value)}
                      aria-invalid={Boolean(errores.celular) || undefined}
                      aria-describedby={describir('celular', true)}
                      className={claseCampo}
                    />
                  </Campo>
                </div>
                {contrato && (errores.tipo_documento || errores.numero_documento) && (
                  <p className="text-xs text-red-700" role="alert">
                    {errores.tipo_documento ?? errores.numero_documento} El documento del contrato no sirve para
                    firmar: elija «Otro contrato» y escriba los datos.
                  </p>
                )}
              </fieldset>
            )}
          </>
        )}
      </div>
    </Modal>
  )
}
