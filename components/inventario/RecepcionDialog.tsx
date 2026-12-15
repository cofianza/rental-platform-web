'use client'

/**
 * Firma de la SALIDA (módulo de inventario v1.1, numeral 7.6): «Firma quien recibe. Si el arrendatario está presente,
 * firma también; si no, recibe el enlace a la SALIDA para su conocimiento.» Quien recibe es el asesor que la cierra. Se
 * pide al cerrarla y en «Cambiar datos y reenviar»: si el arrendatario está presente (sus datos completos, para que la
 * plataforma de firma le escriba) o no (su nombre y el correo al que le llega el enlace).
 */

import { useCallback, useEffect, useId, useRef, useState } from 'react'
import Link from 'next/link'
import { IconAlertTriangle, IconLoader, IconRefresh } from '@/components/icons'
import { Campo, TIPOS_DOCUMENTO, VACIA, claseCampo, deLaApi, enumerar, type Persona } from '@/components/inventario/FirmaDialog'
import { Modal, ModalAcciones, botonModal } from '@/components/ui/Modal'
import { mensajeErrorFirma } from '@/hooks/useCapturaInventario'
import { formatDateTime } from '@/lib/constants'
import { cn } from '@/lib/utils'
import type { IDatosRecepcion, IRecepcionPorEnviar, TipoDocumentoFirmante } from '@/types/inventario'

type Errores = Partial<Record<'presente' | keyof Persona, string>>

/** Las mismas reglas que la API (recepcionSchema): presente pide todos los datos; ausente, nombre y correo. */
function validar(presente: boolean | null, p: Persona): Errores {
  const e: Errores = {}
  if (presente === null) {
    e.presente = 'Indique si el arrendatario está presente.'
    return e
  }
  if (p.nombre.trim().length < 3) e.nombre = 'Escriba el nombre completo del arrendatario.'
  if (presente) {
    if (!p.tipo_documento) e.tipo_documento = 'Elija el tipo de documento.'
    if (!/^[0-9A-Za-z-]{3,20}$/.test(p.numero_documento.trim())) e.numero_documento = 'Escriba el número de documento sin puntos ni espacios.'
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.email.trim())) e.email = 'Escriba un correo válido.'
  if (presente) {
    const digitos = p.celular.replace(/\D/g, '')
    if (digitos.length < 7 || p.celular.trim().length > 20) e.celular = 'Escriba un celular válido.'
  }
  return e
}

interface Props {
  isOpen: boolean
  onClose: () => void
  /** 'cerrar': cierra la salida y la envía a firmar; 'reenviar': anula el envío y envía otro. */
  modo: 'cerrar' | 'reenviar'
  /** Qué pasa al cerrar (el PDF, las diferencias y la versión que reemplaza, si aplica). Solo en 'cerrar'. */
  avisoCierre?: string
  /** Hasta cuándo se puede reenviar: después el PDF se genera con las firmas que haya. Solo en 'reenviar'. */
  reenviarHasta?: string | null
  cargarDatos: () => Promise<IDatosRecepcion>
  /** true si salió (el diálogo se cierra); false = se queda con lo escrito. */
  onEnviar: (recepcion: IRecepcionPorEnviar) => Promise<boolean>
}

export function RecepcionDialog({ isOpen, onClose, modo, avisoCierre, reenviarHasta, cargarDatos, onEnviar }: Props) {
  const base = useId()
  const [datos, setDatos] = useState<IDatosRecepcion | null>(null)
  const [errorCarga, setErrorCarga] = useState<string | null>(null)
  const [cargando, setCargando] = useState(false)
  // null = sin elegir: no se supone si el arrendatario está.
  const [presente, setPresente] = useState<boolean | null>(null)
  const [persona, setPersona] = useState<Persona>(VACIA)
  const [errores, setErrores] = useState<Errores>({})
  const [enviando, setEnviando] = useState(false)
  const enCurso = useRef(false)

  const cargar = useCallback(async () => {
    setCargando(true)
    setErrorCarga(null)
    // Cada apertura parte de lo que hay en Cofianza: mientras carga no se muestra el formulario anterior (lo pisaría).
    setDatos(null)
    try {
      const d = await cargarDatos()
      setDatos(d)
      setErrores({})
      // Precarga: lo del último envío (al corregir) o el arrendatario que firmó la entrada.
      setPresente(d.presente)
      setPersona(d.arrendatario ? deLaApi(d.arrendatario) : VACIA)
    } catch (e) {
      setErrorCarga(mensajeErrorFirma(e, 'No se pudieron cargar los datos para firmar. Intente de nuevo.'))
    } finally {
      setCargando(false)
    }
  }, [cargarDatos])

  useEffect(() => {
    if (isOpen) void cargar()
  }, [isOpen, cargar])

  const faltanAsesor = datos?.asesor.faltan ?? []

  const elegir = (valor: boolean) => {
    setPresente(valor)
    setErrores({})
  }

  const cambiar = (campo: keyof Persona, valor: string) => {
    setPersona((p) => ({ ...p, [campo]: valor }))
    setErrores((e) => ({ ...e, [campo]: undefined }))
  }

  const enviar = async () => {
    if (!datos || enCurso.current) return
    const e = validar(presente, persona)
    setErrores(e)
    if (Object.keys(e).length) {
      const primero = Object.keys(e)[0]
      document.getElementById(primero === 'presente' ? `${base}-presente-si` : `${base}-${primero}`)?.focus()
      return
    }
    enCurso.current = true
    setEnviando(true)
    try {
      const recepcion: IRecepcionPorEnviar = presente
        ? {
            presente: true,
            arrendatario: {
              nombre: persona.nombre.trim(),
              tipo_documento: persona.tipo_documento as TipoDocumentoFirmante,
              numero_documento: persona.numero_documento.trim(),
              email: persona.email.trim(),
              celular: persona.celular.trim(),
            },
          }
        : { presente: false, arrendatario: { nombre: persona.nombre.trim(), email: persona.email.trim() } }
      if (await onEnviar(recepcion)) onClose()
    } finally {
      enCurso.current = false
      setEnviando(false)
    }
  }

  const describir = (campo: keyof Persona, ayuda?: boolean) =>
    errores[campo] ? `${base}-${campo}-error` : ayuda ? `${base}-${campo}-ayuda` : undefined

  const titulo = modo === 'cerrar' ? 'Cerrar y enviar a firmar' : 'Cambiar datos y reenviar a firmar'
  const accion = modo === 'cerrar' ? 'Cerrar y enviar a firmar' : 'Reenviar a firmar'
  const opciones: Array<{ valor: boolean; id: string; nombre: string; detalle: string }> = [
    {
      valor: true,
      id: `${base}-presente-si`,
      nombre: 'Sí, está presente y firma',
      detalle:
        'Usted firma primero, con el enlace que le llega enseguida por WhatsApp desde Auco (la plataforma de firma). Cuando usted firme, al arrendatario le llegan por WhatsApp su enlace y el código.',
    },
    {
      valor: false,
      id: `${base}-presente-no`,
      nombre: 'No está presente',
      detalle: 'No firma: le llega por correo el enlace de Cofianza para ver la salida. A usted le llega enseguida el enlace para firmar.',
    },
  ]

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
            disabled={!datos || enviando || faltanAsesor.length > 0}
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
          <p className="leading-relaxed">
            {avisoCierre ?? 'Después de cerrarlo ya no se puede cambiar.'} Al cerrarlo se envía a firmar: lo firma usted, que
            recibe el inmueble, y el arrendatario si está presente. Usted firma primero, con el enlace que le llega por WhatsApp
            desde Auco, la plataforma de firma.
          </p>
        ) : (
          <p className="leading-relaxed">
            Se anula el envío anterior: sus enlaces dejan de servir y, si alguien ya había firmado, tiene que firmar de nuevo.
            Se envía uno nuevo con estos datos.
            {reenviarHasta
              ? ` Puede reenviarlo hasta el ${formatDateTime(reenviarHasta)} (hora de Colombia); después, el PDF de la salida se genera con las firmas que haya.`
              : ''}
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

        {datos && (
          <>
            {faltanAsesor.length > 0 ? (
              <p className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-amber-900" role="alert">
                <IconAlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                <span>
                  Usted firma la salida como quien recibe el inmueble: complete {enumerar(faltanAsesor)} en{' '}
                  <Link href="/configuracion/cuenta" className="font-medium underline underline-offset-2">
                    Mi cuenta
                  </Link>{' '}
                  y vuelva aquí.
                </span>
              </p>
            ) : (
              <p className="break-words rounded-lg bg-gray-50 px-3 py-2 text-gray-700">
                Recibe el inmueble y firma: <span className="font-medium text-gray-900">{datos.asesor.nombre || 'usted'}</span>.
              </p>
            )}

            <fieldset className="space-y-2" aria-describedby={errores.presente ? `${base}-presente-error` : undefined}>
              <legend className="font-medium text-gray-900">¿El arrendatario está presente?</legend>
              {opciones.map((o) => {
                const elegida = presente === o.valor
                return (
                  <label
                    key={o.id}
                    className={cn(
                      'flex min-h-11 cursor-pointer items-start gap-2 rounded-lg border px-3 py-2',
                      elegida ? 'border-primary-500 bg-primary-50' : 'border-gray-300',
                    )}
                  >
                    <input
                      id={o.id}
                      type="radio"
                      name={`${base}-presente`}
                      checked={elegida}
                      onChange={() => elegir(o.valor)}
                      className="mt-0.5 h-4 w-4 shrink-0 accent-primary-600"
                    />
                    <span className="min-w-0">
                      <span className="font-medium text-gray-900">{o.nombre}</span>
                      <span className="block text-xs text-gray-600">{o.detalle}</span>
                    </span>
                  </label>
                )
              })}
              {errores.presente && (
                <p id={`${base}-presente-error`} className="text-xs text-red-700" role="alert">
                  {errores.presente}
                </p>
              )}
            </fieldset>

            {presente !== null && (
              <fieldset className="space-y-3">
                <legend className="font-medium text-gray-900">{presente ? 'Arrendatario que firma' : 'Arrendatario que recibe el enlace por correo'}</legend>
                {presente && (
                  <p className="text-xs text-gray-600">
                    Tiene que ser un arrendatario del contrato de la entrada. Si quien entrega el inmueble es otra persona, marque
                    que el arrendatario no está presente.
                  </p>
                )}
                <Campo id={`${base}-nombre`} etiqueta="Nombre completo" error={errores.nombre}>
                  <input
                    id={`${base}-nombre`}
                    value={persona.nombre}
                    maxLength={150}
                    autoComplete="off"
                    onChange={(e) => cambiar('nombre', e.target.value)}
                    aria-invalid={Boolean(errores.nombre) || undefined}
                    aria-describedby={describir('nombre')}
                    className={claseCampo}
                  />
                </Campo>
                {presente && (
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
                )}
                <div className={cn('grid gap-3', presente && 'sm:grid-cols-2')}>
                  <Campo
                    id={`${base}-email`}
                    etiqueta="Correo"
                    error={errores.email}
                    ayuda="Aquí le llega el enlace de Cofianza para ver la salida y descargar su PDF."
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
                  {presente && (
                    <Campo
                      id={`${base}-celular`}
                      etiqueta="Celular"
                      error={errores.celular}
                      ayuda="Aquí le llegan por WhatsApp el enlace para firmar y el código, cuando usted ya haya firmado."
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
                  )}
                </div>
              </fieldset>
            )}
          </>
        )}
      </div>
    </Modal>
  )
}
