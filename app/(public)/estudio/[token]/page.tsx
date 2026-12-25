/**
 * Pagina publica de formulario self-service para estudio de riesgo crediticio
 * Accesible sin autenticacion via token unico
 */

'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { estudioPublicService } from '@/services/estudioService'
import type { IEstudioPublicForm, ISubmitFormularioInput } from '@/types/estudio'
import { esErrorTransitorio, mensajeParaProspecto } from '@/lib/errorMessages'
import { IconCheck, IconRefresh, IconX } from '@/components/icons'
import { formatNumeroEstudio } from '@/lib/utils'
import { TIPOS_DOCUMENTO } from '@/lib/constants'
import { ContactoCofianza } from '@/components/public/ContactoCofianza'
import { EsqueletoFlujo } from '@/components/public/EsqueletoFlujo'

const nombreTipoDocumento = (t: unknown) =>
  TIPOS_DOCUMENTO[String(t ?? '').toUpperCase() as keyof typeof TIPOS_DOCUMENTO] ?? String(t ?? '')

// ============================================
// Types
// ============================================

type PageState = 'loading' | 'form' | 'submitted' | 'completed' | 'error'

// ============================================
// Page Component
// ============================================

export default function EstudioFormularioPage() {
  const params = useParams()
  const token = params.token as string

  const [pageState, setPageState] = useState<PageState>('loading')
  const [formInfo, setFormInfo] = useState<IEstudioPublicForm | null>(null)
  const [errorMessage, setErrorMessage] = useState('')
  const [submitting, setSubmitting] = useState(false)

  // Form fields
  const [nombre, setNombre] = useState('')
  const [tipoDoc, setTipoDoc] = useState('CC')
  const [numDoc, setNumDoc] = useState('')
  const [email, setEmail] = useState('')
  const [telefono, setTelefono] = useState('')
  const [ingresos, setIngresos] = useState('')
  const [ocupacion, setOcupacion] = useState('')
  const [empresa, setEmpresa] = useState('')
  const [direccion, setDireccion] = useState('')
  const [acepta, setAcepta] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [reintentable, setReintentable] = useState(false)
  // El error va junto al botón y se trae a la vista: arriba del formulario
  // quedaba fuera de pantalla en el celular y el botón "no hacía nada".
  const formErrorRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (formError) formErrorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }, [formError])

  // Load form info
  const load = useCallback(async () => {
    setPageState('loading')
    setReintentable(false)
    try {
      const data = await estudioPublicService.getFormulario(token)
      setFormInfo(data)
      // El enlace nace del expediente, donde la inmobiliaria ya registro
      // estos datos: llegaba en blanco y el solicitante tenia que volver a
      // teclear su propio nombre, cedula, correo y telefono.
      if (!data.ya_completado) {
        setNombre(data.solicitante_nombre || '')
        setEmail(data.solicitante?.email ?? '')
        setTelefono(data.solicitante?.telefono ?? '')
        const t = (data.solicitante?.tipo_documento ?? '').toUpperCase()
        // Sin TI: el servicio es solo para mayores de edad. Sin NIT: la Adenda
        // de precios §6.1 no admite estudios de arrendatarios con NIT.
        const consultable = ['CC', 'CE', 'PPT', 'PEP'].includes(t)
        // Si el tipo guardado no se puede consultar (pasaporte: los burós
        // colombianos no lo tienen), NO se degrada a CC arrastrando el
        // número. Eso dejaba un par (cc, número-de-pasaporte) que no es de
        // nadie, y el gate 8.4 lo rechazaba con "El documento que se va a
        // consultar no coincide con el de quien firmó" — que suena a
        // suplantación — con el prospecto ya habiendo pagado.
        setNumDoc(consultable ? (data.solicitante?.numero_documento ?? '') : '')
        setTipoDoc(consultable ? t : '')
      }
      setPageState(data.ya_completado ? 'completed' : 'form')
    } catch (err) {
      const e = err as { statusCode?: number; code?: string; message?: string }
      const transitorio = esErrorTransitorio(err)
      const msg = transitorio
        ? mensajeParaProspecto(err, 'No pudimos abrir su estudio en este momento.')
        : e.statusCode === 404 || e.code === 'NOT_FOUND'
          ? 'Este enlace no existe o ya fue usado. Pida que se lo reenvíen.'
          : e.statusCode === 410 || /expir|vencid/i.test(e.code ?? '') || /expir|vencid/i.test(e.message ?? '')
            ? 'Este enlace venció. Pida que le envíen uno nuevo.'
            : 'No pudimos abrir su estudio. Pida que le reenvíen el enlace.'
      setReintentable(transitorio)
      setErrorMessage(msg)
      setPageState('error')
    }
  }, [token])

  useEffect(() => {
    load()
  }, [load])

  // Submit form
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setFormError(null)

    if (!numDoc.trim() || !tipoDoc) {
      setFormError('Falta su documento. Pídale a quien tramita su arriendo que lo registre.')
      return
    }
    if (!nombre.trim() || !email.trim() || !telefono.trim()) {
      setFormError('Complete su nombre, su correo y su teléfono.')
      return
    }

    if (!acepta) {
      setFormError('Debe aceptar los términos y condiciones')
      return
    }

    setSubmitting(true)
    try {
      const data: ISubmitFormularioInput = {
        nombre_completo: nombre.trim(),
        tipo_documento: tipoDoc,
        numero_documento: numDoc.trim(),
        email: email.trim(),
        telefono: telefono.trim(),
        ingresos_mensuales: ingresos ? Number(ingresos.replace(/\D/g, '')) || undefined : undefined,
        ocupacion: ocupacion.trim() || undefined,
        empresa: empresa.trim() || undefined,
        direccion_residencia: direccion.trim() || undefined,
        acepta_terminos: true,
      }
      await estudioPublicService.submitFormulario(token, data)
      setPageState('submitted')
    } catch (err) {
      setFormError(mensajeParaProspecto(err, 'No pudimos enviar el formulario. Inténtelo de nuevo.'))
    } finally {
      setSubmitting(false)
    }
  }

  // ============================================
  // Render states
  // ============================================

  if (pageState === 'loading') {
    return (
      <EsqueletoFlujo bloques={1} campos={4} etiqueta="Cargando formulario…" />
    )
  }

  if (pageState === 'error') {
    return (
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-5 sm:p-8 text-center">
        <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-red-100 flex items-center justify-center">
          <IconX size={32} className="text-red-500" />
        </div>
        <h2 className="text-xl font-semibold text-gray-900 mb-2">
          {reintentable ? 'No pudimos cargar la página' : 'Enlace no disponible'}
        </h2>
        <p className="text-gray-500">{errorMessage}</p>
        {reintentable ? (
          <button
            type="button"
            onClick={load}
            className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-lg bg-primary-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-primary-800"
          >
            <IconRefresh size={16} /> Reintentar
          </button>
        ) : (
          <p className="text-sm text-gray-500 mt-4">
            Si necesita un nuevo enlace, pídaselo a quien tramita su arriendo.
          </p>
        )}
        <ContactoCofianza />
      </div>
    )
  }

  if (pageState === 'submitted') {
    return (
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-5 sm:p-8 text-center">
        <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-green-100 flex items-center justify-center">
          <IconCheck size={32} className="text-green-500" />
        </div>
        <h2 className="text-xl font-semibold text-gray-900 mb-2">Formulario enviado</h2>
        <p className="text-gray-500">
          Gracias, recibimos sus datos. Su evaluación inicia cuando firme la autorización de consulta,
          que le llega en otro enlace por correo o WhatsApp. Si ya la firmó, no tiene que hacer nada más.
        </p>
        <p className="text-sm text-gray-500 mt-4">
          Puede cerrar esta ventana.
        </p>
      </div>
    )
  }

  // ============================================
  // Already completed — read-only summary
  // ============================================

  if (pageState === 'completed' && formInfo) {
    const datos = (formInfo.datos_formulario || {}) as Record<string, string | number | undefined>
    return (
      <div className="space-y-6">
        {/* Info banner */}
        <div className="bg-primary-50 border border-primary-200 rounded-lg p-4">
          <h2 className="text-lg font-semibold text-primary-900 mb-1">
            Su estudio
          </h2>
          <p className="text-sm text-primary-700 break-words">
            Estudio <strong>{formatNumeroEstudio(formInfo.expediente_numero)}</strong>
            {formInfo.inmueble_direccion && (
              <> &middot; {formInfo.inmueble_direccion}, {formInfo.inmueble_ciudad}</>
            )}
          </p>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 sm:p-6 space-y-5">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-10 h-10 rounded-full bg-green-100 flex items-center justify-center shrink-0">
              <IconCheck size={20} className="text-green-600" />
            </div>
            <div>
              <h3 className="text-lg font-semibold text-gray-900">Formulario completado</h3>
              <p className="text-sm text-gray-500">
                {Object.keys(datos).length > 0
                  ? 'Su información fue enviada exitosamente. A continuación un resumen de los datos registrados.'
                  : 'Ya recibimos su información.'}
              </p>
            </div>
          </div>

          <div className="border-t border-gray-100 pt-4 space-y-3">
            {datos.nombre_completo && (
              <div className="grid grid-cols-3 gap-2">
                <span className="text-sm text-gray-500">Nombre</span>
                <span className="text-sm text-gray-900 col-span-2 min-w-0 break-words">{datos.nombre_completo}</span>
              </div>
            )}
            {datos.tipo_documento && (
              <div className="grid grid-cols-3 gap-2">
                <span className="text-sm text-gray-500">Documento</span>
                <span className="text-sm text-gray-900 col-span-2 min-w-0 break-words">{nombreTipoDocumento(datos.tipo_documento)} {datos.numero_documento}</span>
              </div>
            )}
            {datos.email && (
              <div className="grid grid-cols-3 gap-2">
                <span className="text-sm text-gray-500">Correo</span>
                <span className="text-sm text-gray-900 col-span-2 min-w-0 break-words">{datos.email}</span>
              </div>
            )}
            {datos.telefono && (
              <div className="grid grid-cols-3 gap-2">
                <span className="text-sm text-gray-500">Teléfono</span>
                <span className="text-sm text-gray-900 col-span-2 min-w-0 break-words">{datos.telefono}</span>
              </div>
            )}
            {datos.ingresos_mensuales && (
              <div className="grid grid-cols-3 gap-2">
                <span className="text-sm text-gray-500">Ingresos</span>
                <span className="text-sm text-gray-900 col-span-2 min-w-0 break-words">
                  ${Number(datos.ingresos_mensuales).toLocaleString('es-CO')}
                </span>
              </div>
            )}
            {datos.ocupacion && (
              <div className="grid grid-cols-3 gap-2">
                <span className="text-sm text-gray-500">Ocupación</span>
                <span className="text-sm text-gray-900 col-span-2 min-w-0 break-words">{datos.ocupacion}</span>
              </div>
            )}
            {datos.empresa && (
              <div className="grid grid-cols-3 gap-2">
                <span className="text-sm text-gray-500">Empresa</span>
                <span className="text-sm text-gray-900 col-span-2 min-w-0 break-words">{datos.empresa}</span>
              </div>
            )}
            {datos.direccion_residencia && (
              <div className="grid grid-cols-3 gap-2">
                <span className="text-sm text-gray-500">Dirección</span>
                <span className="text-sm text-gray-900 col-span-2 min-w-0 break-words">{datos.direccion_residencia}</span>
              </div>
            )}
          </div>

          <p className="text-xs text-gray-500 pt-2">
            No tiene que volver a enviarlo. Si todavía no firmó la autorización de consulta, búsquela en su
            correo o WhatsApp: sin ella no podemos evaluar su estudio. Puede cerrar esta ventana.
          </p>
        </div>
      </div>
    )
  }

  // ============================================
  // Form
  // ============================================

  // Sin tipo o sin número: se dice desde el principio, no al enviar.
  const sinDocumento = !numDoc.trim() || !tipoDoc

  return (
    <div className="space-y-6">
      {/* Info banner */}
      {formInfo && (
        <div className="bg-primary-50 border border-primary-200 rounded-lg p-4">
          {/* "Estudio de Riesgo Crediticio" suena a juicio sobre la persona;
              esto es un tramite y asi se nombra. */}
          <h2 className="text-lg font-semibold text-primary-900 mb-1">
            Complete sus datos para su estudio
          </h2>
          <p className="text-sm text-primary-700 break-words">
            Estudio <strong>{formatNumeroEstudio(formInfo.expediente_numero)}</strong>
            {formInfo.inmueble_direccion && (
              <> &middot; {formInfo.inmueble_direccion}, {formInfo.inmueble_ciudad}</>
            )}
          </p>
        </div>
      )}

      {/* Form */}
      <form onSubmit={handleSubmit} className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 sm:p-6 space-y-5">
        <h3 className="text-lg font-semibold text-gray-900">Confirme sus datos</h3>

        {/* Nombre */}
        <div>
          <label htmlFor="estudio-nombre" className="block text-sm font-medium text-gray-700 mb-1">
            Nombre completo <span className="text-red-500">*</span>
          </label>
          <input id="estudio-nombre"
            type="text"
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            required
            className="w-full min-h-11 px-3 py-2 border border-gray-300 rounded-lg text-base focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
            placeholder="Su nombre completo"
          />
        </div>

        {/* BLQ §3.5: el documento solo lo corrige quien tramita el arriendo
            (como en EstudioSolicitanteCard). Si el prospecto lo cambiaba aquí,
            la compuerta 8.4 bloqueaba la evaluación por no coincidir con el de
            quien firmó la autorización, muchas veces con el pago ya hecho. */}
        <div className="rounded-lg border border-gray-200 bg-gray-50 p-4">
          <p className="text-sm font-medium text-gray-700 mb-1">Documento que se consultará</p>
          <p className="text-base font-semibold text-gray-900">
            {sinDocumento ? 'Sin un documento que se pueda consultar' : `${nombreTipoDocumento(tipoDoc)} ${numDoc}`}
          </p>
          {sinDocumento ? (
            <>
              {/* Los mismos que ofrece el asistente y consulta la API (los proveedores mapean CC, CE, PPT, PEP y pasaporte): TI y NIT no aplican. */}
              <p role="alert" className="mt-2 text-sm text-amber-800">
                Las centrales de riesgo solo consultan cédula de ciudadanía, cédula de extranjería, PPT, PEP o pasaporte.
                Pídale a quien tramita su arriendo que registre uno de ellos; mientras tanto no podemos recibir
                este formulario.
              </p>
              <ContactoCofianza />
            </>
          ) : (
            <p className="text-xs text-gray-500 mt-2">
              Si está mal o falta, pídale a quien tramita su arriendo que lo corrija.
            </p>
          )}
        </div>

        {/* Email y telefono */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="estudio-email" className="block text-sm font-medium text-gray-700 mb-1">
              Correo electrónico <span className="text-red-500">*</span>
            </label>
            <input id="estudio-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="w-full min-h-11 px-3 py-2 border border-gray-300 rounded-lg text-base focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
              placeholder="correo@ejemplo.com"
            />
          </div>
          <div>
            <label htmlFor="estudio-telefono" className="block text-sm font-medium text-gray-700 mb-1">
              Teléfono <span className="text-red-500">*</span>
            </label>
            <input id="estudio-telefono"
              type="tel"
              value={telefono}
              onChange={(e) => setTelefono(e.target.value)}
              required
              className="w-full min-h-11 px-3 py-2 border border-gray-300 rounded-lg text-base focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
              placeholder="3001234567"
              inputMode="tel"
              autoComplete="tel"
            />
          </div>
        </div>

        {/* Ingresos y ocupacion */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="estudio-ingresos" className="block text-sm font-medium text-gray-700 mb-1">
              Ingresos mensuales <span className="text-gray-500">(opcional)</span>
            </label>
            {/* Texto con separador de miles, no type="number": "2.500.000"
                tecleado en un celular es-CO quedaba en blanco. */}
            <input id="estudio-ingresos"
              type="text"
              value={ingresos}
              onChange={(e) => {
                const digits = e.target.value.replace(/\D/g, '').slice(0, 10)
                setIngresos(digits ? Number(digits).toLocaleString('es-CO') : '')
              }}
              className="w-full min-h-11 px-3 py-2 border border-gray-300 rounded-lg text-base focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
              placeholder="$ 0"
              inputMode="numeric"
            />
          </div>
          <div>
            <label htmlFor="estudio-ocupacion" className="block text-sm font-medium text-gray-700 mb-1">
              Ocupación <span className="text-gray-500">(opcional)</span>
            </label>
            <input id="estudio-ocupacion"
              type="text"
              value={ocupacion}
              onChange={(e) => setOcupacion(e.target.value)}
              className="w-full min-h-11 px-3 py-2 border border-gray-300 rounded-lg text-base focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
              placeholder="Empleado, independiente, etc."
            />
          </div>
        </div>

        {/* Empresa */}
        <div>
          <label htmlFor="estudio-empresa" className="block text-sm font-medium text-gray-700 mb-1">
            Empresa donde trabaja <span className="text-gray-500">(opcional)</span>
          </label>
          <input id="estudio-empresa"
            type="text"
            value={empresa}
            onChange={(e) => setEmpresa(e.target.value)}
            className="w-full min-h-11 px-3 py-2 border border-gray-300 rounded-lg text-base focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
            placeholder="Nombre de la empresa"
          />
        </div>

        {/* Direccion */}
        <div>
          <label htmlFor="estudio-direccion" className="block text-sm font-medium text-gray-700 mb-1">
            Dirección de residencia <span className="text-gray-500">(opcional)</span>
          </label>
          <input id="estudio-direccion"
            type="text"
            value={direccion}
            onChange={(e) => setDireccion(e.target.value)}
            className="w-full min-h-11 px-3 py-2 border border-gray-300 rounded-lg text-base focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
            placeholder="Calle, número, barrio, ciudad"
          />
        </div>

        {/* Terminos del servicio.
            OJO: esta casilla NO es la autorizacion de habeas data. Antes decia
            "Autorizo el tratamiento de mis datos personales para la realizacion
            del estudio de riesgo crediticio", pero esta pantalla no presenta el
            texto de esa autorizacion (ni completo ni tras un enlace), no guarda
            su version, ni deja evidencia en autorizaciones_habeas_data: solo
            escribe acepta_terminos en datos_formulario. El §8.4 exige el texto
            integro VISIBLE y evidencia demostrable, y eso solo ocurre en el
            enlace de autorizacion (/autorizar/:token), que es ademas lo unico
            que el gate acepta para consultar centrales de riesgo. Por eso aqui
            la casilla se limita a lo que de verdad recoge. */}
        <div className="flex items-start gap-3 pt-2">
          <input
            id="acepta_terminos"
            type="checkbox"
            checked={acepta}
            onChange={(e) => setAcepta(e.target.checked)}
            className="mt-0.5 h-5 w-5 shrink-0 rounded border-gray-300 text-primary-600 focus:ring-primary-500"
          />
          <label htmlFor="acepta_terminos" className="text-sm text-gray-600">
            Acepto los{' '}
            <Link href="/terminos" target="_blank" rel="noopener noreferrer" className="text-primary-600 underline">
              términos y condiciones
            </Link>{' '}
            del servicio.
          </label>
        </div>
        <p className="text-xs text-gray-500 -mt-1">
          Enviar este formulario no autoriza la consulta en centrales de riesgo. Esa autorización se
          firma aparte, en el enlace de autorización que le enviamos: allí verá el texto completo
          antes de aceptarlo.
        </p>

        {formError && (
          <div ref={formErrorRef} role="alert" className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
            {formError}
          </div>
        )}

        {/* Submit */}
        <div className="pt-2">
          <button
            type="submit"
            disabled={submitting || sinDocumento}
            className="w-full py-3 px-4 bg-primary-700 text-white font-semibold rounded-lg hover:bg-primary-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {submitting ? 'Enviando...' : 'Enviar formulario'}
          </button>
        </div>
      </form>
    </div>
  )
}
