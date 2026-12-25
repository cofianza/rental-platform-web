/**
 * Canje de invitación externa — sección 5.4 minuta 8-abr
 * El cliente llega aquí con el link del email que envió el propietario.
 * Decide UX según el estado de auth (useAuthStore, local al cliente).
 */

'use client'

import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import { toast } from 'sonner'
import { IconLoader, IconHome, IconX, IconCheck, IconRefresh, IconMail } from '@/components/icons'
import { useAuthStore } from '@/stores/auth.store'
import { useAuth } from '@/hooks/useAuth'
import { formatCurrency } from '@/lib/constants'
import {
  getInvitacionInfo,
  canjearInvitacion,
  type ContactoInvitado,
  type InvitacionInfo,
} from '@/services/invitacionService'
import { esErrorTransitorio, mensajeParaProspecto } from '@/lib/errorMessages'
import { formatNumeroEstudio } from '@/lib/utils'
import { MENSAJE_NO_ES_CELULAR, noEsCelularColombiano, problemaCelular } from '@/lib/telefono'
import { authService } from '@/services/authService'
import { EsqueletoFlujo } from '@/components/public/EsqueletoFlujo'
import { PhoneInput } from '@/components/ui/PhoneInput'
import { esNombreValido } from '@/components/expedientes/CoarrendatarioInviteForm'
import { enfocarPrimerError } from '@/components/contratos/v3/campos'

type Status = 'loading' | 'error' | 'ready'
type ErroresContacto = Partial<Record<keyof ContactoInvitado, string>>

const SOLO_LETRAS = 'solo puede tener letras; si lleva un punto, deje un espacio después (Ma. Fernanda).'

function erroresDe(c: ContactoInvitado): ErroresContacto {
  const e: ErroresContacto = {}
  if (!c.nombre.trim()) e.nombre = 'Escriba su nombre'
  else if (!esNombreValido(c.nombre.trim())) e.nombre = `El nombre ${SOLO_LETRAS}`
  if (!c.apellido.trim()) e.apellido = 'Escriba su apellido'
  else if (!esNombreValido(c.apellido.trim())) e.apellido = `El apellido ${SOLO_LETRAS}`
  const celular = problemaCelular(c.telefono) ?? (noEsCelularColombiano(c.telefono) ? MENSAJE_NO_ES_CELULAR : null)
  if (celular) e.telefono = celular
  return e
}

// Cómo se nombra la cuenta abierta: el rol interno ("operador_analista") no le
// dice nada a quien llegó por un correo.
const CUENTA_ABIERTA: Record<string, string> = {
  propietario: 'un propietario',
  inmobiliaria: 'una inmobiliaria',
  administrador: 'un usuario del equipo de Cofianza',
  operador_analista: 'un usuario del equipo de Cofianza',
  gerencia_consulta: 'un usuario del equipo de Cofianza',
}

export default function InvitacionPage() {
  const params = useParams()
  const router = useRouter()
  const token = (params?.token as string) || ''

  const user = useAuthStore((s) => s.user)
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated)
  const isInitialized = useAuthStore((s) => s.isInitialized)
  const { logout } = useAuth()

  const [status, setStatus] = useState<Status>('loading')
  const [info, setInfo] = useState<InvitacionInfo | null>(null)
  const [errorCode, setErrorCode] = useState<string>('')
  const [errorMsg, setErrorMsg] = useState<string>('')
  const [canjeando, setCanjeando] = useState(false)
  const [reintentable, setReintentable] = useState(false)
  // Quien entró con el enlace a su correo no tiene celular en su cuenta: lo escribe aquí (null = no hace falta).
  const [contacto, setContacto] = useState<ContactoInvitado | null>(null)
  const [erroresContacto, setErroresContacto] = useState<ErroresContacto>({})
  const [errorContacto, setErrorContacto] = useState<string | null>(null)
  // Hasta saber si falta el celular no se puede aceptar: los campos aparecen encima del botón.
  const [leyendoPerfil, setLeyendoPerfil] = useState(true)

  const cargar = useCallback(() => {
    if (!token) {
      setStatus('error')
      setErrorCode('TOKEN_MISSING')
      setErrorMsg('No se proporcionó un token de invitación.')
      return
    }

    setStatus('loading')
    getInvitacionInfo(token)
      .then((data) => {
        setInfo(data)
        setStatus('ready')
      })
      .catch((err: unknown) => {
        setStatus('error')
        const errObj = err as { code?: string; message?: string }
        setErrorCode(errObj.code || 'UNKNOWN_ERROR')
        setReintentable(esErrorTransitorio(err))
        // Quien llega por el correo del propietario no tiene cuenta ni a quien
        // preguntarle: 'Too many requests' aqui es un callejon sin salida.
        setErrorMsg(mensajeParaProspecto(err, 'No se pudo cargar la invitación.'))
      })
  }, [token])

  useEffect(() => {
    cargar()
  }, [cargar])

  const puedeCanjear =
    isAuthenticated &&
    user?.rol === 'solicitante' &&
    !!info &&
    user.email?.toLowerCase() === info.email_invitacion.toLowerCase()

  useEffect(() => {
    if (!puedeCanjear) return
    let vigente = true
    authService
      .getMyProfile()
      .then((perfil) => {
        if (!vigente || perfil.telefono?.trim()) return
        setContacto((c) => c ?? { nombre: perfil.nombre ?? '', apellido: perfil.apellido ?? '', telefono: '' })
      })
      // Sin el perfil no se sabe si falta: si falta, la API lo pide al aceptar.
      .catch(() => {})
      .finally(() => {
        if (vigente) setLeyendoPerfil(false)
      })
    return () => {
      vigente = false
    }
  }, [puedeCanjear])

  const editarContacto = (campo: keyof ContactoInvitado, valor: string) => {
    setContacto((c) => (c ? { ...c, [campo]: valor } : c))
    setErroresContacto((e) => ({ ...e, [campo]: undefined }))
  }

  const saveTokenAndGo = (dest: string) => {
    sessionStorage.setItem('invitacion_token', token)
    router.push(dest)
  }

  const handleCanjear = async (e: FormEvent) => {
    e.preventDefault()
    if (!info || canjeando || leyendoPerfil) return
    setErrorContacto(null)
    if (contacto) {
      const errores = erroresDe(contacto)
      setErroresContacto(errores)
      if (Object.keys(errores).length > 0) {
        enfocarPrimerError()
        return
      }
    }
    setCanjeando(true)
    try {
      const result = await canjearInvitacion(
        token,
        contacto
          ? { nombre: contacto.nombre.trim(), apellido: contacto.apellido.trim(), telefono: contacto.telefono }
          : undefined,
      )
      sessionStorage.removeItem('invitacion_token')
      toast.success('Su estudio está listo. El siguiente paso es autorizar la consulta en centrales')
      router.push(result.redirect)
    } catch (err: unknown) {
      const mensaje = mensajeParaProspecto(err, 'No se pudo canjear la invitación')
      if ((err as { code?: string }).code === 'CONTACTO_REQUERIDO') {
        // Los campos aparecen ahora: el motivo queda fijo sobre ellos y el foco va al primero.
        setContacto((c) => c ?? { nombre: '', apellido: '', telefono: '' })
        setErrorContacto(mensaje)
        requestAnimationFrame(() => document.getElementById('contacto-nombre')?.focus())
      } else {
        toast.error(mensaje)
      }
      setCanjeando(false)
    }
  }

  const handleLogout = async () => {
    await logout()
    // Al cerrar sesión el usuario puede ingresar con el email correcto.
    // El token sigue válido (no canjeado) — lo preservamos en sessionStorage.
    sessionStorage.setItem('invitacion_token', token)
    router.push('/login')
  }

  if (status === 'loading' || !isInitialized) {
    return (
      <EsqueletoFlujo variante="resultado" etiqueta="Cargando la invitación…" />
    )
  }

  // Reabrir el correo después de aceptar es lo normal: no es un error, es
  // "tu estudio ya está en tu cuenta".
  if (status === 'error' && errorCode === 'INVITACION_YA_CANJEADA') {
    return (
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5 sm:p-8 text-center">
        <div className="w-16 h-16 rounded-full bg-primary-50 flex items-center justify-center mx-auto mb-4">
          <IconCheck size={32} className="text-primary-600" />
        </div>
        <h1 className="text-xl font-bold text-gray-900 mb-2">Esta invitación ya se usó</h1>
        <p className="text-sm text-gray-600 mb-6">
          Si fue usted, su estudio ya está en su cuenta: ingrese para ver cómo va.
        </p>
        <Link
          href={isAuthenticated ? '/dashboard' : '/login'}
          className="inline-flex min-h-11 items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-primary-700 rounded-lg hover:bg-primary-800"
        >
          {isAuthenticated ? 'Ir a mi cuenta' : 'Ingresar'}
        </Link>
      </div>
    )
  }

  if (status === 'error') {
    const titulo =
      errorCode === 'INVITACION_NOT_FOUND'
        ? 'Invitación no encontrada'
        : 'No se pudo cargar la invitación'

    return (
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5 sm:p-8 text-center">
        <div className="w-16 h-16 rounded-full bg-red-100 flex items-center justify-center mx-auto mb-4">
          <IconX size={32} className="text-red-600" />
        </div>
        <h1 className="text-xl font-bold text-gray-900 mb-2">{titulo}</h1>
        <p className="text-sm text-gray-600 mb-6">{errorMsg}</p>
        {reintentable ? (
          <button
            type="button"
            onClick={cargar}
            className="inline-flex min-h-11 items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-primary-700 rounded-lg hover:bg-primary-800"
          >
            <IconRefresh size={16} />
            Reintentar
          </button>
        ) : (
          <Link
            href="/"
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-primary-700 rounded-lg hover:bg-primary-800"
          >
            <IconHome size={16} />
            Volver al inicio
          </Link>
        )}
      </div>
    )
  }

  if (!info) return null

  const emailInvitacion = info.email_invitacion
  const emailMatch =
    isAuthenticated && user?.email?.toLowerCase() === emailInvitacion.toLowerCase()
  const wrongRole = isAuthenticated && user?.rol !== 'solicitante'

  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5 sm:p-8">
      <h1 className="text-2xl font-bold text-gray-900 mb-2">Tiene una invitación</h1>
      <p className="text-sm text-gray-600 mb-6">
        <strong>{info.propietario_invitante.nombre_publico}</strong> lo invitó a iniciar su
        estudio de arrendamiento para el siguiente inmueble:
      </p>

      {/* Tarjeta del inmueble */}
      <div className="bg-gray-50 border border-gray-200 rounded-xl p-4 sm:p-5 mb-6">
        <div className="flex flex-col gap-3 mb-2 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
          <div className="min-w-0">
            <p className="text-xs text-gray-500 font-mono">{info.inmueble.codigo}</p>
            <p className="text-base font-semibold text-gray-900 mt-1 break-words">
              {info.inmueble.direccion}
            </p>
            <p className="text-sm text-gray-600">{info.inmueble.ciudad}</p>
          </div>
          <div className="sm:text-right">
            <p className="text-xs text-gray-500">Canon mensual</p>
            <p className="text-lg font-bold text-primary-700">
              {formatCurrency(info.inmueble.valor_arriendo)}
            </p>
          </div>
        </div>
        <p className="text-xs text-gray-500 mt-3 pt-3 border-t border-gray-200">
          Estudio <span className="tabular-nums">{formatNumeroEstudio(info.expediente.numero)}</span>
        </p>
      </div>

      <p className="text-xs text-gray-500 mb-6 break-words">
        Invitación enviada a: <strong className="text-gray-700">{emailInvitacion}</strong>
      </p>

      {/* Decisión UX por estado de auth */}
      {!isAuthenticated && (
        <div className="space-y-3">
          <p className="text-sm text-gray-700 font-medium">
            Para continuar, inicie sesión o cree una cuenta.
          </p>
          <div className="flex flex-col sm:flex-row gap-3">
            <button
              onClick={() => saveTokenAndGo('/login')}
              className="flex-1 min-h-11 px-4 py-2.5 text-sm font-medium text-primary-700 bg-white border-2 border-primary-600 rounded-lg hover:bg-primary-50"
            >
              Iniciar sesión
            </button>
            <button
              onClick={() => saveTokenAndGo('/registro/solicitante')}
              className="flex-1 min-h-11 px-4 py-2.5 text-sm font-semibold text-white bg-primary-700 rounded-lg hover:bg-primary-800"
            >
              Crear cuenta
            </button>
          </div>
          {/* H44: sin contraseña. Si ya tiene cuenta de arrendatario basta el
              correo; si no, el registro pide los datos y la crea sin contraseña. */}
          <button
            onClick={() => saveTokenAndGo('/registro/solicitante?enlace=1')}
            className="w-full inline-flex min-h-11 items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-primary-700 hover:bg-primary-50 rounded-lg"
          >
            <IconMail size={16} />
            Entrar con un enlace a mi correo (sin contraseña)
          </button>
        </div>
      )}

      {isAuthenticated && wrongRole && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
          <p className="text-sm text-amber-900">
            Tiene abierta la sesión de {CUENTA_ABIERTA[user?.rol ?? ''] ?? 'otra cuenta'}. Esta
            invitación se acepta con una cuenta de arrendatario: cierre sesión e ingrese (o cree su
            cuenta) con el correo al que llegó la invitación.
          </p>
          <button
            onClick={handleLogout}
            className="mt-3 min-h-11 w-full px-4 py-2 text-sm font-semibold text-white bg-primary-700 sm:w-auto rounded-lg hover:bg-primary-800"
          >
            Cerrar sesión
          </button>
        </div>
      )}

      {isAuthenticated && !wrongRole && !emailMatch && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
          <p className="text-sm text-amber-900 break-words">
            Su cuenta está asociada al email <strong>{user?.email}</strong>, pero esta
            invitación fue enviada a <strong>{emailInvitacion}</strong>. Debe iniciar sesión
            con el email al que se envió la invitación.
          </p>
          <button
            onClick={handleLogout}
            className="mt-3 min-h-11 w-full px-4 py-2 text-sm font-semibold text-white bg-primary-700 sm:w-auto rounded-lg hover:bg-primary-800"
          >
            Cerrar sesión
          </button>
        </div>
      )}

      {isAuthenticated && !wrongRole && emailMatch && (
        <form onSubmit={handleCanjear} noValidate>
          <div className="bg-green-50 border border-green-200 rounded-lg p-4 mb-4">
            <div className="flex items-start gap-3">
              <IconCheck size={20} className="text-green-600 mt-0.5 flex-shrink-0" />
              <p className="text-sm text-green-900">
                Su cuenta coincide con la invitación. Al canjear, se vinculará este estudio
                a su perfil y podrá autorizar la consulta en centrales de riesgo. Si el estudio
                tiene costo para usted, se lo mostramos antes de pagar.
              </p>
            </div>
          </div>
          {contacto && (
            <fieldset className="mb-4 space-y-4" disabled={canjeando}>
              <legend className="mb-1 text-sm font-semibold text-gray-900">Sus datos de contacto</legend>
              <p className="text-sm text-gray-600">
                Escriba su propio celular: ahí le llegan por WhatsApp los mensajes de su estudio, como el enlace para
                autorizar la consulta.
              </p>
              {errorContacto && (
                <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
                  {errorContacto}
                </p>
              )}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <CampoTexto
                  id="contacto-nombre"
                  label="Nombre"
                  autoComplete="given-name"
                  value={contacto.nombre}
                  onChange={(v) => editarContacto('nombre', v)}
                  error={erroresContacto.nombre}
                />
                <CampoTexto
                  id="contacto-apellido"
                  label="Apellido"
                  autoComplete="family-name"
                  value={contacto.apellido}
                  onChange={(v) => editarContacto('apellido', v)}
                  error={erroresContacto.apellido}
                />
              </div>
              <PhoneInput
                id="contacto-telefono"
                label="Celular"
                value={contacto.telefono}
                onChange={(v) => editarContacto('telefono', v)}
                error={erroresContacto.telefono}
                disabled={canjeando}
              />
            </fieldset>
          )}
          <button
            type="submit"
            disabled={canjeando || leyendoPerfil}
            aria-busy={canjeando || leyendoPerfil || undefined}
            className="w-full min-h-11 px-4 py-3 text-sm font-semibold text-white bg-primary-700 rounded-lg hover:bg-primary-800 disabled:bg-gray-300 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            {canjeando ? (
              <>
                <IconLoader size={16} className="animate-spin" />
                Canjeando...
              </>
            ) : (
              'Canjear invitación'
            )}
          </button>
        </form>
      )}
    </div>
  )
}

function CampoTexto({
  id, label, value, onChange, error, autoComplete,
}: {
  id: string; label: string; value: string; onChange: (v: string) => void; error?: string; autoComplete: string
}) {
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-gray-700 mb-1">{label}</label>
      <input
        id={id}
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete={autoComplete}
        maxLength={100}
        aria-invalid={!!error}
        aria-describedby={error ? `${id}-error` : undefined}
        className={`w-full min-h-11 px-3 py-2.5 border rounded-lg text-base focus:outline-none focus:ring-2 focus:ring-primary-500 ${
          error ? 'border-red-300 bg-red-50' : 'border-gray-300'
        }`}
      />
      {error && <p id={`${id}-error`} role="alert" className="mt-1.5 text-sm text-red-600">{error}</p>}
    </div>
  )
}
