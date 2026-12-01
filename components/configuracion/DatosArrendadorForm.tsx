/**
 * Datos del arrendador para contratos y facturas (antes la página «Datos para contrato»).
 *
 * Reporte de la Oficina Virtual (25-nov), punto 13: va dentro de «Datos de mi inmobiliaria»
 * (/configuracion/datos-inmobiliaria), el único lugar con los datos de la inmobiliaria. Aquí la
 * inmobiliaria/propietario completa lo que aparece en el contrato de arrendamiento y en las facturas de
 * Cofianza: razón social, NIT y municipio (DIAN), domicilio, cuenta de recaudo del canon, contacto para
 * notificar pagos, y (solo inmobiliaria) logo + matrícula de arrendador. Los mismos datos los lee el
 * formulario de cupos y solo pide los que falten.
 */

'use client'

import { useEffect, useState, useRef, useId } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { toast } from 'sonner'
import { useAuth } from '@/hooks/useAuth'
import {
  perfilArrendadorService,
  type IPerfilArrendador,
  type IUpdatePerfilArrendadorInput,
  type TipoDocumentoRepresentante,
} from '@/services/perfilArrendadorService'
import { IconLoader, IconCheck, IconUpload, IconTrash, IconInfo, IconAlertTriangle } from '@/components/icons'
import { SkeletonDetail } from '@/components/ui/Skeleton'
import { PhoneInput } from '@/components/ui/PhoneInput'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { rutaInterna } from '@/lib/utils'
import { problemaNit } from '@/lib/nit'
import { MunicipioCombobox } from '@/components/registro/MunicipioCombobox'
import {
  AUTORIZACION_NO_VERIFICADA,
  NOTA_SIN_MATRICULA,
  NOTA_SIN_MATRICULA_LECTURA,
  ayudaMatriculaExpedidaPor,
  faltaDeMatriculaAutorizada,
  notaValorNoEsMatricula,
} from '@/lib/matriculaArrendador'

const ROL_LABELS: Record<string, string> = {
  inmobiliaria: 'Inmobiliaria',
  propietario: 'Propietario',
  administrador: 'Administrador',
}

export function DatosArrendadorForm() {
  const { user } = useAuth()
  const isInmobiliaria = user?.rol === 'inmobiliaria'
  // Los datos para contrato son de la ORGANIZACIÓN: solo el titular los edita.
  // Un miembro no-titular los ve en modo lectura (el backend también lo bloquea).
  const soloLectura = isInmobiliaria && user?.rol_miembro !== 'owner'
  const router = useRouter()
  const searchParams = useSearchParams()
  // Si vinimos redirigidos desde otra pantalla (banner perfil incompleto),
  // al guardar volvemos a donde estabamos (la ruta vieja /configuracion/datos-contrato
  // redirige con su returnTo). Validamos que sea un path
  // interno seguro para evitar open-redirect.
  const returnToParam = searchParams?.get('returnTo')
  const returnTo = rutaInterna(returnToParam)

  const [perfil, setPerfil] = useState<IPerfilArrendador | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [uploadingLogo, setUploadingLogo] = useState(false)
  const [deletingLogo, setDeletingLogo] = useState(false)
  const [form, setForm] = useState<IUpdatePerfilArrendadorInput>({})
  const fileInputRef = useRef<HTMLInputElement>(null)
  // Lo que falta para guardar, a la vista junto al botón (antes: un toast de
  // hasta 12 campos que desaparecía en segundos).
  const [problemas, setProblemas] = useState<string[]>([])
  const problemasRef = useRef<HTMLDivElement>(null)
  const [errorCarga, setErrorCarga] = useState(false)
  const [recarga, setRecarga] = useState(0)
  // Cofianza autorizó a la inmobiliaria a contratar sin matrícula de arrendador: la matrícula es opcional. Solo la
  // trae GET /me (guardar devuelve el perfil sin este dato), así que se guarda aparte.
  const [sinMatricula, setSinMatricula] = useState(false)
  // No se pudo leer la autorización: se avisa y la matrícula no frena el guardado de los demás datos.
  const [autorizacionNoLeida, setAutorizacionNoLeida] = useState(false)
  const idNotaMatricula = useId()

  useEffect(() => {
    setLoading(true)
    setErrorCarga(false)
    perfilArrendadorService
      .getMe()
      .then((data) => {
        setPerfil(data)
        setSinMatricula(data.contratos_sin_matricula === true)
        setAutorizacionNoLeida(data.contratos_sin_matricula_no_leida === true)
        setForm({
          razon_social: data.razon_social,
          nit: data.nit,
          representante_legal: data.representante_legal,
          // Siempre se envían los dos: el API exige ambos o ninguno.
          representante_legal_tipo_documento: data.representante_legal_tipo_documento ?? null,
          representante_legal_documento: data.representante_legal_documento ?? null,
          domicilio_direccion: data.domicilio_direccion,
          domicilio_ciudad: data.domicilio_ciudad,
          municipio_codigo: data.municipio_codigo ?? null,
          municipio_nombre: data.municipio_nombre ?? null,
          matricula_arrendador: data.matricula_arrendador,
          matricula_expedida_por: data.matricula_expedida_por,
          matricula_fecha: data.matricula_fecha,
          // Sin guardar todavía, propone el celular del registro: es el mismo casi siempre.
          whatsapp_recaudo: data.whatsapp_recaudo || data.telefono,
          email_recaudo: data.email_recaudo,
          cuenta_recaudo_banco: data.cuenta_recaudo_banco,
          cuenta_recaudo_tipo: data.cuenta_recaudo_tipo,
          cuenta_recaudo_numero: data.cuenta_recaudo_numero,
          cuenta_recaudo_titular_nombre: data.cuenta_recaudo_titular_nombre,
          cuenta_recaudo_titular_nit: data.cuenta_recaudo_titular_nit,
        })
      })
      .catch(() => setErrorCarga(true))
      .finally(() => setLoading(false))
  }, [recarga])

  const onChange = (field: keyof IUpdatePerfilArrendadorInput, value: string | null) => {
    setForm((prev) => ({ ...prev, [field]: value }))
  }

  const handleSave = async () => {
    // El WhatsApp del arrendador es obligatorio: es a donde llega el enlace de
    // firma del contrato. PhoneInput emite "+57 301..."; validamos sin espacios.
    const waRecaudo = (form.whatsapp_recaudo ?? '').replace(/\s+/g, '').trim()
    const lista: string[] = []
    if (!waRecaudo || !/^\+?\d{7,15}$/.test(waRecaudo)) {
      lista.push('WhatsApp del arrendador (válido): es donde recibe el enlace para firmar el contrato')
    }
    // Todos estos datos salen impresos en el contrato. Si falta cualquiera, el
    // PDF queda con campos en blanco, asi que son obligatorios al guardar.
    // (El mismo set se valida en el backend al generar el contrato.)
    const requeridos: { valor: string | null | undefined; etiqueta: string }[] = [
      { valor: form.domicilio_direccion, etiqueta: 'Domicilio (dirección)' },
      { valor: form.domicilio_ciudad, etiqueta: 'Domicilio (ciudad)' },
      { valor: form.cuenta_recaudo_banco, etiqueta: 'Banco de la cuenta de recaudo' },
      { valor: form.cuenta_recaudo_tipo, etiqueta: 'Tipo de cuenta' },
      { valor: form.cuenta_recaudo_numero, etiqueta: 'Número de cuenta' },
      { valor: form.cuenta_recaudo_titular_nombre, etiqueta: 'Titular de la cuenta' },
      { valor: form.cuenta_recaudo_titular_nit, etiqueta: 'NIT/CC del titular' },
      { valor: form.email_recaudo, etiqueta: 'Email de recaudo' },
    ]
    if (isInmobiliaria) {
      requeridos.push(
        { valor: form.razon_social, etiqueta: 'Nombre comercial / Razón social' },
        { valor: form.nit, etiqueta: 'NIT' },
        { valor: form.representante_legal, etiqueta: 'Representante legal' },
      )
      if (!sinMatricula && !autorizacionNoLeida) requeridos.push({ valor: form.matricula_arrendador, etiqueta: 'Matrícula de arrendador' })
    }
    lista.push(
      ...requeridos.filter((r) => !r.valor || String(r.valor).trim().length === 0).map((r) => r.etiqueta),
    )
    // Un NIT con el dígito equivocado se guardaba y solo aparecía al crear el contrato.
    const nit = isInmobiliaria && form.nit?.trim() ? problemaNit(form.nit) : null
    if (nit) lista.push(nit)
    // Con la autorización la matrícula es opcional, pero un número sin entidad no se imprime: el contrato la pediría.
    const faltaEntidad = isInmobiliaria && sinMatricula ? faltaDeMatriculaAutorizada(form.matricula_arrendador, form.matricula_expedida_por) : null
    if (faltaEntidad) lista.push(faltaEntidad)
    // Documento del representante legal: opcional aquí (solo lo exige el
    // asistente de contratos), pero tipo y número van juntos.
    const tieneTipoRep = !!form.representante_legal_tipo_documento
    const tieneDocRep = !!form.representante_legal_documento?.trim()
    if (tieneTipoRep !== tieneDocRep) {
      lista.push('Documento del representante legal: tipo y número juntos, o ninguno de los dos')
    }
    setProblemas(lista)
    if (lista.length > 0) {
      setTimeout(() => problemasRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 0)
      return
    }
    setSaving(true)
    try {
      const updated = await perfilArrendadorService.updateMe({ ...form, whatsapp_recaudo: waRecaudo })
      setPerfil(updated)
      toast.success('Datos actualizados')
      // Si vinimos desde otro flujo (banner perfil incompleto), volvemos
      // ahi para que el usuario continue lo que estaba haciendo.
      if (returnTo) {
        router.push(returnTo)
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Error al guardar')
    } finally {
      setSaving(false)
    }
  }

  const handleLogoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) void subirLogo(file)
  }

  // «Arrastra una imagen aquí» no aceptaba soltar: el navegador abría la
  // imagen y se perdía lo escrito en el formulario.
  const [arrastrando, setArrastrando] = useState(false)
  const handleLogoDrop = (e: React.DragEvent) => {
    e.preventDefault()
    setArrastrando(false)
    const file = e.dataTransfer.files?.[0]
    if (!file) return
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      toast.error('El logo debe ser PNG, JPG o WebP')
      return
    }
    void subirLogo(file)
  }

  const subirLogo = async (file: File) => {
    if (file.size > 2 * 1024 * 1024) {
      toast.error('El logo no puede superar 2 MB')
      return
    }
    setUploadingLogo(true)
    try {
      const updated = await perfilArrendadorService.uploadLogo(file)
      setPerfil(updated)
      toast.success('Logo actualizado')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Error al subir el logo')
    } finally {
      setUploadingLogo(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  const [confirmarBorrarLogo, setConfirmarBorrarLogo] = useState(false)
  const handleLogoDelete = () => setConfirmarBorrarLogo(true)
  const borrarLogo = async () => {
    setDeletingLogo(true)
    try {
      const updated = await perfilArrendadorService.deleteLogo()
      setPerfil(updated)
      toast.success('Logo eliminado')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo eliminar el logo')
    } finally {
      setDeletingLogo(false)
    }
  }

  if (loading && !perfil) {
    return <SkeletonDetail bloques={3} etiqueta="Cargando sus datos para contratos y facturas…" />
  }

  if (!perfil || errorCarga) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 p-6 text-center">
        <p className="text-sm text-red-700 mb-3">No pudimos cargar sus datos para contratos y facturas. Puede ser un problema de conexión.</p>
        <button
          type="button"
          onClick={() => setRecarga((n) => n + 1)}
          className="inline-flex items-center gap-2 rounded-lg border border-red-300 bg-white px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-100"
        >
          Reintentar
        </button>
      </div>
    )
  }

  const rolLabel = ROL_LABELS[perfil.rol] ?? perfil.rol

  return (
    <section aria-labelledby="datos-arrendador-titulo" className="space-y-6">
      <div>
        <h2 id="datos-arrendador-titulo" className="text-lg font-semibold text-gray-900">
          Datos para contratos y facturas
        </h2>
        <p className="mt-0.5 text-sm text-gray-500">
          Aparecen en los contratos de arrendamiento que se generan a su nombre como {rolLabel.toLowerCase()} y en las
          facturas que Cofianza le emite.
        </p>
      </div>

      <fieldset disabled={soloLectura} className="space-y-6 border-0 p-0 m-0 disabled:opacity-70">
      {/* Logo (solo inmobiliaria) */}
      {isInmobiliaria && (
        <div className="bg-white rounded-lg border border-gray-200 p-4 sm:p-6">
          <h3 className="text-base font-semibold text-gray-900 mb-1">Logo de la inmobiliaria</h3>
          <p className="text-sm text-gray-500 mb-4">
            Aparecerá en la esquina superior derecha de cada contrato. PNG, JPG o WebP. Máx 2 MB.
          </p>

          {perfil.logo_url ? (
            <div className="flex flex-wrap items-center gap-4 sm:gap-6">
              <div className="border border-gray-200 rounded-lg p-3 bg-gray-50">
                <img
                  src={perfil.logo_url}
                  alt="Logo actual"
                  className="h-24 w-auto object-contain"
                />
              </div>
              <div className="flex flex-col gap-2">
                <button
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploadingLogo}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm bg-primary-700 text-white rounded-lg hover:bg-primary-800 disabled:opacity-50"
                >
                  {uploadingLogo ? (
                    <IconLoader size={16} className="animate-spin" />
                  ) : (
                    <IconUpload size={16} />
                  )}
                  Reemplazar
                </button>
                <button
                  onClick={handleLogoDelete}
                  disabled={deletingLogo || uploadingLogo}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm text-red-600 border border-red-200 rounded-lg hover:bg-red-50 disabled:opacity-50"
                >
                  {deletingLogo ? (
                    <IconLoader size={16} className="animate-spin" />
                  ) : (
                    <IconTrash size={16} />
                  )}
                  Eliminar
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault()
                setArrastrando(true)
              }}
              onDragLeave={() => setArrastrando(false)}
              onDrop={handleLogoDrop}
              disabled={uploadingLogo}
              className={`w-full border-2 border-dashed rounded-lg p-8 text-center hover:border-primary-400 hover:bg-primary-50 transition-colors disabled:opacity-50 ${arrastrando ? 'border-primary-500 bg-primary-50' : 'border-gray-300'}`}
            >
              <IconUpload size={32} className="mx-auto text-gray-500 mb-2" />
              <p className="text-sm font-medium text-gray-700">
                {uploadingLogo ? 'Subiendo…' : 'Subir logo'}
              </p>
              <p className="text-xs text-gray-500 mt-1">
                Haga clic o arrastre una imagen aquí (PNG, JPG o WebP, máx 2 MB)
              </p>
            </button>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={handleLogoSelect}
            className="hidden"
          />
        </div>
      )}

      {/* Datos generales del arrendador */}
      <div className="bg-white rounded-lg border border-gray-200 p-6 space-y-4">
        <h3 className="text-base font-semibold text-gray-900">Datos generales</h3>

        {perfil.rol === 'inmobiliaria' && (
          <Field
            label="Nombre comercial / Razón social"
            value={form.razon_social}
            onChange={(v) => onChange('razon_social', v)}
            placeholder="Ej. Inmobiliaria del Valle S.A.S"
            help="El nombre de la inmobiliaria que aparece en el contrato y en la app."
            required
          />
        )}

        {perfil.rol === 'inmobiliaria' && (
          <Field
            label="NIT"
            value={form.nit}
            onChange={(v) => onChange('nit', v)}
            placeholder="Ej. 900123456-8"
            help="Con dígito de verificación, ej. 900123456-8"
            required
          />
        )}

        {perfil.rol === 'inmobiliaria' && (
          <Field
            label="Representante legal"
            value={form.representante_legal}
            onChange={(v) => onChange('representante_legal', v)}
            placeholder="Ej. Juan Pérez Gómez"
            help="Quien firma el contrato a nombre de la inmobiliaria."
            required
          />
        )}

        {perfil.rol === 'inmobiliaria' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="datos-contrato-rep-tipo-doc" className="block text-sm font-medium text-gray-700 mb-1">
                Tipo de documento del representante legal
              </label>
              <select id="datos-contrato-rep-tipo-doc"
                value={form.representante_legal_tipo_documento ?? ''}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    representante_legal_tipo_documento: (e.target.value || null) as TipoDocumentoRepresentante | null,
                  }))
                }
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-primary-500 focus:ring-1 focus:ring-primary-500"
              >
                <option value="">Seleccionar…</option>
                <option value="cc">C.C.</option>
                <option value="ce">C.E.</option>
                <option value="pasaporte">Pasaporte</option>
              </select>
            </div>
            <Field
              label="Número de documento del representante legal"
              value={form.representante_legal_documento}
              onChange={(v) => onChange('representante_legal_documento', v)}
              placeholder="Ej. 1020304050"
              help="Requerido para crear contratos con el asistente."
            />
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field
            label="Domicilio (dirección)"
            value={form.domicilio_direccion}
            onChange={(v) => onChange('domicilio_direccion', v)}
            placeholder="Ej. Calle 10 # 20-30 Of. 301"
            required
          />
          <Field
            label="Domicilio (ciudad)"
            value={form.domicilio_ciudad}
            onChange={(v) => onChange('domicilio_ciudad', v)}
            placeholder="Ej. Medellín, Antioquia"
            required
          />
        </div>

        {/* Adenda 2 §7: cuando pagas un estudio con Mercado Pago, la factura
            electrónica sale a tu nombre y la DIAN exige el código del municipio. */}
        <div>
          <MunicipioCombobox
            value={form.municipio_codigo ? { codigo: form.municipio_codigo, nombre: form.municipio_nombre ?? '' } : null}
            onChange={(m) => setForm((prev) => ({ ...prev, municipio_codigo: m?.codigo ?? null, municipio_nombre: m?.nombre ?? null }))}
          />
          <p className="mt-1 text-xs text-gray-500">
            Con él, la factura de los estudios que paga con Mercado Pago sale sola a su nombre.
          </p>
        </div>

        {isInmobiliaria && autorizacionNoLeida && (
          <div role="alert" className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3">
            <IconAlertTriangle size={16} className="mt-0.5 shrink-0 text-amber-600" />
            <p id={idNotaMatricula} className="text-sm text-amber-800">{AUTORIZACION_NO_VERIFICADA}</p>
          </div>
        )}

        {isInmobiliaria && sinMatricula && (
          <div className="flex items-start gap-2 rounded-lg border border-blue-200 bg-blue-50 p-3">
            <IconInfo size={16} className="mt-0.5 shrink-0 text-blue-600" />
            {/* Quien la ve en modo lectura no recibe instrucciones de edición. */}
            <p id={idNotaMatricula} className="text-sm text-blue-800">
              {soloLectura ? NOTA_SIN_MATRICULA_LECTURA : NOTA_SIN_MATRICULA}
            </p>
          </div>
        )}

        {isInmobiliaria && (
          <Field
            label="Matrícula de arrendador"
            value={form.matricula_arrendador}
            onChange={(v) => onChange('matricula_arrendador', v)}
            placeholder="Ej. 12345"
            help={
              sinMatricula
                ? 'Número de matrícula expedido por la alcaldía. Para su inmobiliaria es opcional.'
                : 'Número de matrícula expedido por la alcaldía. Solo aplica a inmobiliarias.'
            }
            required={!sinMatricula && !autorizacionNoLeida}
            describedBy={sinMatricula || autorizacionNoLeida ? idNotaMatricula : undefined}
          />
        )}

        {/* Autorizada y con un valor que no es número («000», «N/A»…): en el contrato saldrá «Pendiente». Solo para quien
            puede editar (pide escribir el número real); en modo lectura ya lo dice la nota de arriba. */}
        {isInmobiliaria && sinMatricula && !soloLectura && notaValorNoEsMatricula(form.matricula_arrendador) && (
          <p role="status" className="-mt-2 text-xs text-amber-800">
            {notaValorNoEsMatricula(form.matricula_arrendador)}
          </p>
        )}

        {isInmobiliaria && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field
              label="Matrícula expedida por"
              value={form.matricula_expedida_por}
              onChange={(v) => onChange('matricula_expedida_por', v)}
              placeholder="Ej. Cámara de Comercio de Medellín"
              help={ayudaMatriculaExpedidaPor(sinMatricula)}
            />
            <Field
              label="Fecha de expedición de la matrícula"
              type="date"
              value={form.matricula_fecha}
              onChange={(v) => onChange('matricula_fecha', v)}
              help="Fecha en que se expidió la matrícula."
            />
          </div>
        )}
      </div>

      {/* Cuenta de recaudo */}
      <div className="bg-white rounded-lg border border-gray-200 p-6 space-y-4">
        <h3 className="text-base font-semibold text-gray-900">Cuenta de recaudo del canon</h3>
        <p className="text-sm text-gray-500 -mt-2">
          Datos donde el arrendatario debe consignar el canon mensual (parágrafo 1, cláusula CUARTA).
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field
            label="Banco"
            value={form.cuenta_recaudo_banco}
            onChange={(v) => onChange('cuenta_recaudo_banco', v)}
            placeholder="Ej. Bancolombia"
            required
          />
          <div>
            <label htmlFor="datos-contrato-tipo-de-cuenta" className="block text-sm font-medium text-gray-700 mb-1">
              Tipo de cuenta<span className="text-coral-700"> *</span>
            </label>
            <select id="datos-contrato-tipo-de-cuenta"
              value={form.cuenta_recaudo_tipo ?? ''}
              onChange={(e) =>
                onChange('cuenta_recaudo_tipo', (e.target.value || null) as 'ahorros' | 'corriente' | null)
              }
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-primary-500 focus:ring-1 focus:ring-primary-500"
            >
              <option value="">Seleccionar…</option>
              <option value="ahorros">Ahorros</option>
              <option value="corriente">Corriente</option>
            </select>
          </div>
          <Field
            label="Número de cuenta"
            value={form.cuenta_recaudo_numero}
            onChange={(v) => onChange('cuenta_recaudo_numero', v)}
            placeholder="Ej. 1234567890"
            required
          />
          <Field
            label="Titular (nombre/razón social)"
            value={form.cuenta_recaudo_titular_nombre}
            onChange={(v) => onChange('cuenta_recaudo_titular_nombre', v)}
            placeholder="Ej. Inmobiliaria XYZ S.A.S."
            required
          />
          <Field
            label="Titular (NIT/CC)"
            value={form.cuenta_recaudo_titular_nit}
            onChange={(v) => onChange('cuenta_recaudo_titular_nit', v)}
            placeholder="Ej. 900123456-7"
            required
          />
        </div>
      </div>

      {/* WhatsApp del arrendador: firma + aviso de pagos */}
      <div className="bg-white rounded-lg border border-gray-200 p-6 space-y-4">
        <h3 className="text-base font-semibold text-gray-900">WhatsApp del arrendador (firma y pagos)</h3>
        <p className="text-sm text-gray-500 -mt-2">
          A este WhatsApp <strong>le llega el enlace para firmar el contrato</strong> como arrendador.
          También es el canal donde el arrendatario le avisa de los pagos y que aparece impreso en el contrato.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <PhoneInput
              label="WhatsApp"
              required
              value={form.whatsapp_recaudo ?? ''}
              onChange={(v) => onChange('whatsapp_recaudo', v)}
              placeholder="300 123 4567"
            />
            <p className="mt-1 text-xs text-gray-500">
              Obligatorio. Aquí recibe el enlace de firma del contrato. Debe ser un WhatsApp real.
            </p>
          </div>
          <Field
            label="Email"
            type="email"
            value={form.email_recaudo}
            onChange={(v) => onChange('email_recaudo', v)}
            placeholder="recaudo@empresa.com"
            help="Para avisos de pago y respaldo de notificaciones."
            required
          />
        </div>
      </div>

      {/* Botón guardar — solo el titular (los miembros ven en modo lectura) */}
      {!soloLectura && problemas.length > 0 && (
        <div ref={problemasRef} role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4">
          <p className="text-sm font-semibold text-red-800">Para guardar, complete o corrija:</p>
          <ul className="mt-2 list-disc space-y-0.5 pl-5 text-sm text-red-700">
            {problemas.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </div>
      )}

      {!soloLectura && (
        <div className="flex justify-end">
          <button
            onClick={handleSave}
            disabled={saving}
            className="inline-flex w-full sm:w-auto justify-center items-center gap-2 px-6 py-2.5 bg-primary-700 text-white text-sm font-medium rounded-lg hover:bg-primary-800 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {saving ? (
              <IconLoader size={16} className="animate-spin" />
            ) : (
              <IconCheck size={16} />
            )}
            {saving ? 'Guardando…' : 'Guardar datos'}
          </button>
        </div>
      )}
      </fieldset>
      <ConfirmDialog
        isOpen={confirmarBorrarLogo}
        onClose={() => setConfirmarBorrarLogo(false)}
        onConfirm={borrarLogo}
        title="¿Eliminar el logo?"
        message="Los próximos contratos saldrán sin logo hasta que suba uno nuevo."
        confirmLabel="Eliminar logo"
        variant="danger"
      />
    </section>
  )
}

interface FieldProps {
  label: string
  value: string | null | undefined
  onChange: (v: string | null) => void
  placeholder?: string
  help?: string
  type?: string
  required?: boolean
  /** Otro texto que describe el campo (p. ej. la nota de la matrícula autorizada). */
  describedBy?: string
}

function Field({ label, value, onChange, placeholder, help, type = 'text', required = false, describedBy }: FieldProps) {
  // useId y no un slug del label: este componente se renderiza muchas veces en
  // la pantalla y dos inputs con el mismo id romperian la asociacion.
  const id = useId()
  const idAyuda = `${id}-ayuda`
  const descritoPor = [help ? idAyuda : null, describedBy].filter(Boolean).join(' ') || undefined
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-gray-700 mb-1">
        {label}
        {required && <span className="text-coral-700"> *</span>}
      </label>
      <input
        id={id}
        type={type}
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value || null)}
        placeholder={placeholder}
        aria-describedby={descritoPor}
        className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-primary-500 focus:ring-1 focus:ring-primary-500"
      />
      {help && <p id={idAyuda} className="text-xs text-gray-500 mt-1">{help}</p>}
    </div>
  )
}
