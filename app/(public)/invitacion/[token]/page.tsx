/**
 * Canje de invitación externa — sección 5.4 minuta 8-abr
 * El cliente llega aquí con el link del email que envió el propietario.
 * Decide UX según el estado de auth (useAuthStore, local al cliente).
 */

'use client'

import { useCallback, useEffect, useState } from 'react'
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
  type InvitacionInfo,
} from '@/services/invitacionService'
import { esErrorTransitorio, mensajeParaProspecto } from '@/lib/errorMessages'
import { formatNumeroEstudio } from '@/lib/utils'
import { EsqueletoFlujo } from '@/components/public/EsqueletoFlujo'

type Status = 'loading' | 'error' | 'ready'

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

  const saveTokenAndGo = (dest: string) => {
    sessionStorage.setItem('invitacion_token', token)
    router.push(dest)
  }

  const handleCanjear = async () => {
    if (!info) return
    setCanjeando(true)
    try {
      const result = await canjearInvitacion(token)
      sessionStorage.removeItem('invitacion_token')
      toast.success('Su estudio está listo. El siguiente paso es autorizar la consulta en centrales')
      router.push(result.redirect)
    } catch (err: unknown) {
      toast.error(mensajeParaProspecto(err, 'No se pudo canjear la invitación'))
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
        <div>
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
          <button
            onClick={handleCanjear}
            disabled={canjeando}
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
        </div>
      )}
    </div>
  )
}
