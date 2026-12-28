/**
 * Datos de la empresa (Cofianza) — edición por el administrador.
 * Nombre, NIT, dirección, teléfono, email y web, el firmante del acta de migración,
 * la cuenta para pagar la tarifa mensual por transferencia y quienes reciben los avisos internos por
 * WhatsApp (los de la campana de Cofianza). La vigencia del resultado NO se
 * edita aquí: es DIAS_VIGENCIA_RESULTADO (VIGENCIA_CRC_DIAS, la de los resultados anteriores) en /admin/calibracion.
 * Estos datos alimentan los certificados de estudio y la firma de Cofianza.
 */

'use client'

import { useEffect, useState, useCallback, useRef } from 'react'
import { toast } from 'sonner'
import { PageHeader } from '@/components/ui'
import { IconLoader, IconBuilding2, IconRefresh, IconPlus, IconTrash } from '@/components/icons'
import { SkeletonDetail } from '@/components/ui/Skeleton'
import { PhoneInput } from '@/components/ui/PhoneInput'
import { getEmpresa, updateEmpresa, type EmpresaInfo } from '@/services/empresaService'
import { TIPOS_DOCUMENTO } from '@/lib/constants'
import { MAX_AVISOS_WHATSAPP, validarAvisos, type DestinoAvisoInterno, type ErroresFila } from '@/lib/avisosInternos'
import { useFirmantePendienteStore } from '@/stores/firmantePendiente.store'
import { useAuthStore } from '@/stores/auth.store'

// Auco solo acepta documentos de persona natural: el NIT no sirve para firmar.
const TIPOS_FIRMANTE = (['CC', 'CE', 'PPT', 'PEP', 'PASAPORTE'] as const).map((k) => ({ value: k, label: TIPOS_DOCUMENTO[k] }))
const INPUT_CLS =
  'w-full px-3 py-2.5 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500'

const CAMPOS: Array<{ key: keyof EmpresaInfo; label: string; type?: string; help?: string; required?: boolean }> = [
  { key: 'name', label: 'Razón social', required: true, help: 'Nombre de Cofianza tal como firma en el contrato.' },
  { key: 'nit', label: 'NIT' },
  { key: 'address', label: 'Dirección' },
  {
    key: 'phone',
    label: 'Teléfono (WhatsApp de Cofianza)',
    required: true,
    help: 'Obligatorio. A este WhatsApp le llega el enlace para que Cofianza firme el contrato. Debe ser un número real con código de país (ej. +57…) y distinto al del arrendatario y el arrendador.',
  },
  {
    key: 'email',
    label: 'Correo',
    type: 'email',
    required: true,
    help: 'Correo de Cofianza para la firma, los certificados y los comprobantes de pago de la tarifa mensual.',
  },
  { key: 'website', label: 'Sitio web' },
]

// Errores de validación junto a cada campo (antes solo salían en un toast que
// no decía cuál de los cinco datos del firmante faltaba).
type Errores = Partial<Record<keyof EmpresaInfo, string>>

const FIRMANTE_KEYS = ['firmanteNombre', 'firmanteTipoDocumento', 'firmanteDocumento', 'firmanteEmail', 'firmanteCelular'] as const
const PAGO_KEYS = ['pagoBanco', 'pagoTipoCuenta', 'pagoNumeroCuenta'] as const

// Cada fila lleva una clave propia: con el índice, al quitar una el celular de la siguiente se pintaría en otra.
type FilaAviso = DestinoAvisoInterno & { k: number }

export default function EmpresaPage() {
  const esAdmin = useAuthStore((s) => s.user?.rol === 'administrador')
  const [form, setForm] = useState<EmpresaInfo | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [errorCarga, setErrorCarga] = useState<string | null>(null)
  const [errores, setErrores] = useState<Errores>({})
  // La API anterior no conoce la lista: sin el campo, la sección no sale y no se manda (su esquema lo rechazaría).
  const [avisosSoportados, setAvisosSoportados] = useState(false)
  const [avisos, setAvisos] = useState<FilaAviso[]>([])
  const [erroresAvisos, setErroresAvisos] = useState<Record<number, ErroresFila>>({})
  const siguienteK = useRef(0)
  const enfocarK = useRef<number | null>(null)
  const agregarRef = useRef<HTMLButtonElement>(null)

  const filasDe = (lista: DestinoAvisoInterno[] | undefined): FilaAviso[] =>
    (lista ?? []).map((d) => ({ nombre: d.nombre, telefono: d.telefono, k: siguienteK.current++ }))

  const cargar = useCallback(async () => {
    try {
      const data = await getEmpresa()
      setForm(data)
      setAvisosSoportados(Array.isArray(data.avisosWhatsapp))
      setAvisos((data.avisosWhatsapp ?? []).map((d) => ({ nombre: d.nombre, telefono: d.telefono, k: siguienteK.current++ })))
      setErrorCarga(null)
    } catch (err: unknown) {
      setErrorCarga((err as { message?: string }).message || 'No se pudieron cargar los datos de la empresa')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    cargar()
  }, [cargar])

  const setCampo = (key: keyof EmpresaInfo, value: string) => {
    setForm((f) => (f ? { ...f, [key]: value } : f))
    setErrores((e) => (e[key] ? { ...e, [key]: undefined } : e))
  }

  const setAviso = (k: number, campo: 'nombre' | 'telefono', valor: string) => {
    setAvisos((l) => l.map((f) => (f.k === k ? { ...f, [campo]: valor } : f)))
    setErroresAvisos((e) => (e[k]?.[campo] ? { ...e, [k]: { ...e[k], [campo]: undefined } } : e))
  }
  const agregarAviso = () => {
    const k = siguienteK.current++
    enfocarK.current = k
    setAvisos((l) => [...l, { nombre: '', telefono: '', k }])
  }
  const quitarAviso = (k: number) => {
    // El foco no se pierde con la fila: pasa al nombre de la siguiente (o la anterior) o a «Agregar persona».
    const i = avisos.findIndex((f) => f.k === k)
    const vecina = avisos[i + 1] ?? avisos[i - 1]
    if (vecina) enfocarK.current = vecina.k
    else requestAnimationFrame(() => agregarRef.current?.focus())
    setAvisos((l) => l.filter((f) => f.k !== k))
    setErroresAvisos((e) => Object.fromEntries(Object.entries(e).filter(([clave]) => Number(clave) !== k)))
  }

  const errorDe = (key: keyof EmpresaInfo) =>
    errores[key] ? <p className="text-xs text-red-600 mt-1">{errores[key]}</p> : null
  const inputCls = (key: keyof EmpresaInfo) => (errores[key] ? INPUT_CLS.replace('border-gray-300', 'border-red-400') : INPUT_CLS)

  const handleGuardar = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form) return
    const nuevos: Errores = {}
    if (!form.name?.trim()) nuevos.name = 'Escriba la razón social de Cofianza.'
    if (!form.email?.trim()) nuevos.email = 'Escriba el correo de Cofianza.'
    // PhoneInput emite "+57 301..."; validamos y guardamos sin espacios.
    const phone = (form.phone ?? '').replace(/\s+/g, '').trim()
    if (!phone || !/^\+?\d{7,15}$/.test(phone)) {
      nuevos.phone = 'Falta un WhatsApp válido de Cofianza: es donde recibe el enlace para firmar el contrato.'
    }
    // Firmante del Acta de Migración (spec migración §3.3): todo o nada.
    const firmante = {
      firmanteNombre: (form.firmanteNombre ?? '').trim(),
      firmanteTipoDocumento: form.firmanteTipoDocumento ?? '',
      firmanteDocumento: (form.firmanteDocumento ?? '').trim(),
      firmanteEmail: (form.firmanteEmail ?? '').trim(),
      // PhoneInput vacío emite solo el indicativo («+57 »): eso es «sin celular».
      firmanteCelular: (form.firmanteCelular ?? '').replace(/\s+/g, '').replace(/^\+\d{1,4}$/, ''),
    }
    const llenos = Object.values(firmante).filter(Boolean).length
    if (llenos > 0 && llenos < 5) {
      for (const k of FIRMANTE_KEYS) {
        if (!firmante[k]) nuevos[k] = 'Falta este dato (o deje vacíos todos los del firmante).'
      }
    }
    if (firmante.firmanteCelular && !/^\+?\d{7,15}$/.test(firmante.firmanteCelular)) {
      nuevos.firmanteCelular = 'Celular no válido: revise el número y el código del país.'
    }
    if (firmante.firmanteEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(firmante.firmanteEmail)) {
      nuevos.firmanteEmail = 'Correo no válido.'
    }
    // Cuenta para la tarifa mensual: todo o nada (sin los tres datos no se muestra en ningún lado).
    const pago = {
      pagoBanco: (form.pagoBanco ?? '').trim(),
      pagoTipoCuenta: form.pagoTipoCuenta ?? '',
      pagoNumeroCuenta: (form.pagoNumeroCuenta ?? '').trim(),
    }
    const pagoLlenos = Object.values(pago).filter(Boolean).length
    if (pagoLlenos > 0 && pagoLlenos < PAGO_KEYS.length) {
      for (const k of PAGO_KEYS) {
        if (!pago[k]) nuevos[k] = 'Falta este dato (o deje vacíos los tres de la cuenta).'
      }
    }
    if (pago.pagoNumeroCuenta && !/^[0-9 -]+$/.test(pago.pagoNumeroCuenta)) {
      nuevos.pagoNumeroCuenta = 'El número de cuenta solo lleva números, espacios o guiones.'
    }
    // Avisos internos por WhatsApp: errores por fila (por índice en la validación, por clave en pantalla).
    const avisosValidados = validarAvisos(avisosSoportados ? avisos : [])
    const erroresPorFila = Object.fromEntries(Object.entries(avisosValidados.errores).map(([i, e]) => [avisos[Number(i)].k, e]))
    setErrores(nuevos)
    setErroresAvisos(erroresPorFila)
    if (Object.keys(nuevos).length > 0 || Object.keys(erroresPorFila).length > 0) {
      toast.error('Revise los campos marcados en rojo.')
      return
    }
    setSaving(true)
    try {
      // Solo los campos de esta pantalla: `certificateValidityDays` ya no se
      // edita aquí (vive en /admin/calibracion) y no se reenvía para no pisarlo.
      const { name, nit, address, email, website } = form
      const updated = await updateEmpresa({
        name,
        nit,
        address,
        phone,
        email,
        website,
        ...firmante,
        ...pago,
        ...(avisosSoportados ? { avisosWhatsapp: avisosValidados.lista } : {}),
      })
      setForm(updated)
      setAvisosSoportados(Array.isArray(updated.avisosWhatsapp))
      setAvisos(filasDe(updated.avisosWhatsapp))
      void useFirmantePendienteStore.getState().cargar() // el aviso y el punto del menú se apagan al guardar
      toast.success('Datos de la empresa actualizados')
    } catch (err: unknown) {
      toast.error((err as { message?: string }).message || 'No se pudo guardar')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="max-w-2xl">
      <PageHeader
        title="Datos de la empresa (Cofianza)"
        subtitle="Identidad institucional de COFIANZA, no sus datos personales. Cofianza firma como tercero en cada contrato: a este WhatsApp/email le llega su enlace de firma, y estos datos salen en los certificados de estudio."
      />

      {loading ? (
        <SkeletonDetail bloques={2} etiqueta="Cargando los datos de la empresa…" />
      ) : !form ? (
        !esAdmin ? (
          <div className="bg-white rounded-xl border border-gray-200 p-8 text-center text-sm text-gray-600">
            Solo el administrador puede ver y editar esta sección.
          </div>
        ) : (
          <div className="bg-white rounded-xl border border-red-200 p-8 text-center">
            <p className="text-sm text-red-700">{errorCarga ?? 'No se pudieron cargar los datos de la empresa.'}</p>
            <button
              type="button"
              onClick={() => {
                setLoading(true)
                cargar()
              }}
              className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-primary-700 hover:text-primary-800"
            >
              <IconRefresh size={14} />
              Reintentar
            </button>
          </div>
        )
      ) : (
        <form onSubmit={handleGuardar} className="bg-white rounded-xl border border-gray-200 p-6 space-y-4">
          <div className="flex items-center gap-2 text-primary-700 mb-2">
            <IconBuilding2 size={18} />
            <h2 className="text-sm font-semibold">Información de la empresa</h2>
          </div>

          {CAMPOS.map((c) => (
            <div key={c.key}>
              {c.key === 'phone' ? (
                <PhoneInput
                  label={c.label}
                  required={c.required}
                  value={String(form[c.key] ?? '')}
                  onChange={(v) => setCampo(c.key, v)}
                  placeholder="300 123 4567"
                  error={errores[c.key]}
                />
              ) : (
                <>
                  <label htmlFor={`empresa-${c.key}`} className="block text-sm font-medium text-gray-700 mb-1">
                    {c.label}
                    {c.required && <span className="text-coral-700"> *</span>}
                  </label>
                  <input
                    id={`empresa-${c.key}`}
                    type={c.type ?? 'text'}
                    value={String(form[c.key] ?? '')}
                    onChange={(e) => setCampo(c.key, e.target.value)}
                    aria-invalid={!!errores[c.key]}
                    className={inputCls(c.key)}
                  />
                  {errorDe(c.key)}
                </>
              )}
              {c.help && <p className="text-xs text-gray-500 mt-1">{c.help}</p>}
            </div>
          ))}

          <div className="border-t border-gray-100 pt-4 space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-primary-700">Firmante del Acta de Migración</h2>
              <p className="text-xs text-gray-500 mt-1">
                Persona que suscribe por Cofianza el Acta de Migración de cartera en Auco. Le llega el enlace de firma a este
                correo y el código a este WhatsApp; deben ser distintos a los del representante legal de la inmobiliaria. Sin
                estos datos el acta no se puede enviar a firma.
              </p>
            </div>
            <div>
              <label htmlFor="empresa-firmanteNombre" className="block text-sm font-medium text-gray-700 mb-1">
                Nombre completo
              </label>
              <input
                id="empresa-firmanteNombre"
                value={form.firmanteNombre ?? ''}
                onChange={(e) => setCampo('firmanteNombre', e.target.value)}
                aria-invalid={!!errores.firmanteNombre}
                className={inputCls('firmanteNombre')}
              />
              {errorDe('firmanteNombre')}
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="empresa-firmanteTipoDocumento" className="block text-sm font-medium text-gray-700 mb-1">
                  Tipo de documento
                </label>
                <select
                  id="empresa-firmanteTipoDocumento"
                  value={form.firmanteTipoDocumento ?? ''}
                  onChange={(e) => setCampo('firmanteTipoDocumento', e.target.value)}
                  aria-invalid={!!errores.firmanteTipoDocumento}
                  className={inputCls('firmanteTipoDocumento')}
                >
                  <option value="">Seleccione…</option>
                  {TIPOS_FIRMANTE.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
                {errorDe('firmanteTipoDocumento')}
              </div>
              <div>
                <label htmlFor="empresa-firmanteDocumento" className="block text-sm font-medium text-gray-700 mb-1">
                  Número de documento
                </label>
                <input
                  id="empresa-firmanteDocumento"
                  value={form.firmanteDocumento ?? ''}
                  onChange={(e) => setCampo('firmanteDocumento', e.target.value)}
                  aria-invalid={!!errores.firmanteDocumento}
                  className={inputCls('firmanteDocumento')}
                />
                {errorDe('firmanteDocumento')}
              </div>
            </div>
            <div>
              <label htmlFor="empresa-firmanteEmail" className="block text-sm font-medium text-gray-700 mb-1">
                Correo
              </label>
              <input
                id="empresa-firmanteEmail"
                type="email"
                value={form.firmanteEmail ?? ''}
                onChange={(e) => setCampo('firmanteEmail', e.target.value)}
                aria-invalid={!!errores.firmanteEmail}
                className={inputCls('firmanteEmail')}
              />
              {errorDe('firmanteEmail')}
            </div>
            <PhoneInput
              label="Celular (WhatsApp)"
              value={form.firmanteCelular ?? ''}
              onChange={(v) => setCampo('firmanteCelular', v)}
              placeholder="300 123 4567"
              error={errores.firmanteCelular}
            />
          </div>

          <div className="border-t border-gray-100 pt-4 space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-primary-700">Cuenta para pagos por transferencia</h2>
              <p className="text-xs text-gray-500 mt-1">
                Cuenta a la que las inmobiliarias transfieren la tarifa mensual y la prima. Sale en la cuenta de cobro (PDF), en
                el aviso de cuenta emitida, en los recordatorios de pago, en la pestaña «Cuentas de cobro Cofianza» y en los
                avisos de la prima. La cuenta sale a nombre de la razón social y el NIT de arriba, y el comprobante se pide al
                correo de arriba. Si deja vacíos los tres datos, no se muestra.
              </p>
            </div>
            <div>
              <label htmlFor="empresa-pagoBanco" className="block text-sm font-medium text-gray-700 mb-1">
                Banco
              </label>
              <input
                id="empresa-pagoBanco"
                maxLength={100}
                value={form.pagoBanco ?? ''}
                onChange={(e) => setCampo('pagoBanco', e.target.value)}
                aria-invalid={!!errores.pagoBanco}
                className={inputCls('pagoBanco')}
              />
              {errorDe('pagoBanco')}
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="empresa-pagoTipoCuenta" className="block text-sm font-medium text-gray-700 mb-1">
                  Tipo de cuenta
                </label>
                <select
                  id="empresa-pagoTipoCuenta"
                  value={form.pagoTipoCuenta ?? ''}
                  onChange={(e) => setCampo('pagoTipoCuenta', e.target.value)}
                  aria-invalid={!!errores.pagoTipoCuenta}
                  className={inputCls('pagoTipoCuenta')}
                >
                  <option value="">Seleccione…</option>
                  <option value="ahorros">Ahorros</option>
                  <option value="corriente">Corriente</option>
                </select>
                {errorDe('pagoTipoCuenta')}
              </div>
              <div>
                <label htmlFor="empresa-pagoNumeroCuenta" className="block text-sm font-medium text-gray-700 mb-1">
                  Número de cuenta
                </label>
                <input
                  id="empresa-pagoNumeroCuenta"
                  inputMode="numeric"
                  maxLength={30}
                  value={form.pagoNumeroCuenta ?? ''}
                  onChange={(e) => setCampo('pagoNumeroCuenta', e.target.value)}
                  aria-invalid={!!errores.pagoNumeroCuenta}
                  className={inputCls('pagoNumeroCuenta')}
                />
                {errorDe('pagoNumeroCuenta')}
              </div>
            </div>
          </div>

          {avisosSoportados && (
            <div className="border-t border-gray-100 pt-4 space-y-4">
              <div>
                <h2 className="text-sm font-semibold text-primary-700">Avisos internos por WhatsApp</h2>
                <p className="text-xs text-gray-500 mt-1">
                  Personas de Cofianza que reciben por WhatsApp los avisos que llegan a la campana de los administradores y los
                  analistas: estudios por revisar, cuentas nuevas, pagos, facturas, firmas y los demás. Algunos mensajes solo dicen
                  de qué se trata: el detalle se lee en la plataforma. El mensaje las saluda por el nombre que escriba aquí y su
                  botón abre el aviso en Cofianza; algunas pantallas solo las ven los administradores. Si agrega personas, los
                  avisos les llegan solo a ellas. Si deja la lista vacía, salen a los números configurados en el servidor, si los
                  hay.
                </p>
              </div>
              {avisos.length === 0 ? (
                <p className="text-sm text-gray-500 rounded-lg border border-dashed border-gray-300 px-3 py-3">
                  Todavía no hay nadie en esta lista. Mientras siga vacía, los avisos salen a los números configurados en el
                  servidor, si los hay.
                </p>
              ) : (
                <ul className="space-y-3">
                  {avisos.map((f, i) => {
                    const err = erroresAvisos[f.k] ?? {}
                    return (
                      <li
                        key={f.k}
                        role="group"
                        aria-label={`Persona ${i + 1}`}
                        className="rounded-lg border border-gray-200 p-3 space-y-3 sm:space-y-0 sm:grid sm:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_auto] sm:gap-3 sm:items-start"
                      >
                        <div>
                          <label htmlFor={`aviso-nombre-${f.k}`} className="block text-sm font-medium text-gray-700 mb-1">
                            Nombre
                          </label>
                          <input
                            id={`aviso-nombre-${f.k}`}
                            ref={(el) => {
                              if (el && enfocarK.current === f.k) {
                                el.focus()
                                enfocarK.current = null
                              }
                            }}
                            maxLength={60}
                            value={f.nombre}
                            onChange={(e) => setAviso(f.k, 'nombre', e.target.value)}
                            aria-invalid={!!err.nombre}
                            aria-describedby={err.nombre ? `aviso-nombre-${f.k}-error` : undefined}
                            className={err.nombre ? INPUT_CLS.replace('border-gray-300', 'border-red-400') : INPUT_CLS}
                          />
                          {err.nombre && (
                            <p id={`aviso-nombre-${f.k}-error`} className="text-xs text-red-600 mt-1">
                              {err.nombre}
                            </p>
                          )}
                        </div>
                        <PhoneInput
                          label="Celular (WhatsApp)"
                          value={f.telefono}
                          onChange={(v) => setAviso(f.k, 'telefono', v)}
                          placeholder="300 123 4567"
                          error={err.telefono}
                        />
                        <div className="flex justify-end sm:pt-6">
                          <button
                            type="button"
                            onClick={() => quitarAviso(f.k)}
                            aria-label={`Quitar a ${f.nombre.trim() || `la persona ${i + 1}`} de la lista`}
                            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-gray-600 hover:bg-gray-100 hover:text-red-700"
                          >
                            <IconTrash size={16} />
                            Quitar
                          </button>
                        </div>
                      </li>
                    )
                  })}
                </ul>
              )}
              {avisos.length < MAX_AVISOS_WHATSAPP ? (
                <button
                  ref={agregarRef}
                  type="button"
                  onClick={agregarAviso}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-primary-200 px-3 text-sm font-semibold text-primary-700 hover:bg-primary-50"
                >
                  <IconPlus size={16} />
                  Agregar persona
                </button>
              ) : (
                <p className="text-xs text-gray-500">Máximo {MAX_AVISOS_WHATSAPP} personas.</p>
              )}
            </div>
          )}

          <div className="pt-2">
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-semibold text-white bg-primary-700 rounded-lg hover:bg-primary-800 disabled:bg-gray-300 disabled:cursor-not-allowed flex items-center justify-center gap-2 min-h-10"
            >
              {saving && <IconLoader size={16} className="animate-spin" />}
              Guardar cambios
            </button>
          </div>
        </form>
      )}
    </div>
  )
}
