'use client'

import { useState, useEffect, Suspense, useCallback } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { IconCheck, IconX, IconLoader, IconMail, IconRefresh, IconAlertTriangle } from '@/components/icons'
import { esErrorTransitorio, mensajeParaProspecto } from '@/lib/errorMessages'
import { authService } from '@/services/authService'
import { AUTH_ROUTES } from '@/lib/constants'
import { leerDestinoTrasVerificar, olvidarDestinoTrasVerificar } from '@/lib/destinoTrasVerificar'

// 'sin_verificar': no se pudo LLEGAR a verificar (sin conexión, 5xx, 429). El
// enlace puede estar bien: se ofrece reintentar, no pedir uno nuevo.
type VerifyState = 'verifying' | 'success' | 'error' | 'sin_verificar'

function VerifyEmailContent() {
  const searchParams = useSearchParams()
  const token = searchParams.get('token') || ''
  const [state, setState] = useState<VerifyState>('verifying')
  const [errorMessage, setErrorMessage] = useState('')
  const [resendEmail, setResendEmail] = useState('')
  const [resending, setResending] = useState(false)
  const [resendMessage, setResendMessage] = useState<string | null>(null)
  // Arrendatario (registro de la vitrina): su siguiente paso es volver a su
  // estudio, no la oficina virtual del propietario o la inmobiliaria.
  const [esArrendatario, setEsArrendatario] = useState(false)
  const [destino, setDestino] = useState<string | null>(null)

  const verify = useCallback(async () => {
    if (!token) {
      setState('error')
      setErrorMessage('El enlace de verificación está incompleto. Ábralo de nuevo desde el correo.')
      return
    }

    setState('verifying')
    try {
      const { rol } = await authService.verifyEmail(token)
      const guardado = leerDestinoTrasVerificar()
      setEsArrendatario(rol === 'solicitante' || (!rol && !!guardado))
      setDestino(guardado)
      setState('success')
    } catch (err) {
      if (esErrorTransitorio(err)) {
        setState('sin_verificar')
        setErrorMessage(mensajeParaProspecto(err, 'No pudimos verificar su correo en este momento.'))
        return
      }
      setState('error')
      setErrorMessage('El enlace de verificación es inválido o ha expirado.')
    }
  }, [token])

  useEffect(() => {
    verify()
  }, [verify])

  const handleResend = async () => {
    if (!resendEmail.trim() || resending) return
    setResending(true)
    setResendMessage(null)

    try {
      await authService.resendVerification(resendEmail)
      setResendMessage('Si el email está registrado, recibirá un nuevo enlace de verificación.')
    } catch (err) {
      setResendMessage(mensajeParaProspecto(err, 'No se pudo enviar el correo. Intente de nuevo más tarde.'))
    } finally {
      setResending(false)
    }
  }

  return (
    <div className="bg-white rounded-xl shadow-lg p-5 sm:p-8 w-full text-center">
      {/* Logo mobile */}

      {state === 'verifying' && (
        <div className="space-y-4">
          <div className="flex justify-center">
            <IconLoader size={40} className="animate-spin text-primary-600" />
          </div>
          <h1 className="text-xl font-bold text-gray-900">Verificando su email...</h1>
          <p className="text-sm text-gray-500">Esto solo tomará un momento.</p>
        </div>
      )}

      {state === 'success' && esArrendatario && (
        <div className="space-y-5">
          <div className="flex justify-center">
            <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center">
              <IconCheck size={32} className="text-green-600" />
            </div>
          </div>
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-gray-900">
              Su correo quedó confirmado
            </h1>
            <p className="mt-1 text-sm text-gray-600">
              Su cuenta ya está activa. Inicie sesión con su correo y su contraseña
              {destino ? ' y lo llevamos a donde iba.' : ' para entrar a su cuenta.'}
            </p>
          </div>
          <Link
            href={destino ? `${AUTH_ROUTES.LOGIN}?redirect=${encodeURIComponent(destino)}` : AUTH_ROUTES.LOGIN}
            onClick={olvidarDestinoTrasVerificar}
            className="inline-flex min-h-11 w-full items-center justify-center gap-2 px-6 py-2.5 bg-primary-700 text-white text-sm font-semibold rounded-lg hover:bg-primary-800 transition-colors"
          >
            Iniciar sesión y continuar
          </Link>
        </div>
      )}

      {state === 'success' && !esArrendatario && (
        <div className="space-y-5">
          <div className="flex justify-center">
            <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center">
              <IconCheck size={32} className="text-green-600" />
            </div>
          </div>
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-gray-900">
              ¡Bienvenido a Cofianza!
            </h1>
            <p className="mt-1 text-sm text-gray-600">
              Verificamos su correo y su cuenta ya está activa. Cofianza reemplaza la
              fianza tradicional: <span className="font-semibold text-gray-800">nosotros
              respaldamos el contrato como fiador</span> y, si hay mora, pagamos y
              gestionamos el cobro — usted se enfoca en arrendar.
            </p>
          </div>

          {/* Explicación breve de cómo funciona (onboarding inmobiliaria/propietario) */}
          <div className="rounded-xl border border-gray-200 bg-gray-50 p-4 text-left">
            <p className="mb-3 text-[11px] font-bold uppercase tracking-wide text-gray-500">
              Cómo funciona su Oficina Virtual
            </p>
            <ul className="space-y-3">
              {[
                {
                  titulo: 'Publica sus inmuebles',
                  detalle: 'Los sube a la vitrina de Cofianza sin costo y recibe interesados por la web y por WhatsApp.',
                },
                {
                  titulo: 'Estudia al candidato',
                  detalle: 'El candidato paga su estudio y recibe el resultado de la evaluación crediticia (aprobado, condicionado o no aprobable por ahora) en minutos; si un analista debe revisarlo o se espera la autorización de un coarrendatario, puede tardar más.',
                },
                {
                  titulo: 'Genera y firman el contrato',
                  detalle: 'Se genera automático con sus datos y Cofianza como fiador; la firma es 100% digital con validez legal (Ley 527 de 1999).',
                },
                {
                  titulo: 'Queda respaldado ante la mora',
                  detalle: 'Si el inquilino se atrasa, reporta la mora y Cofianza cubre el canon y gestiona el cobro por usted.',
                },
              ].map((paso, i) => (
                <li key={i} className="flex items-start gap-2.5">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary-100 text-[11px] font-bold text-primary-700">
                    {i + 1}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-gray-800">{paso.titulo}</span>
                    <span className="block text-xs leading-relaxed text-gray-500">{paso.detalle}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>

          {/* Primeros pasos concretos al entrar por primera vez */}
          <div className="rounded-xl border border-primary-100 bg-primary-50/60 p-4 text-left">
            <p className="mb-3 text-[11px] font-bold uppercase tracking-wide text-primary-700">
              Sus primeros pasos
            </p>
            <ul className="space-y-2.5">
              {[
                'Complete sus datos para el contrato en Configuración.',
                'Publique su primer inmueble en la vitrina.',
                'Cuando tenga un interesado, cree su estudio y solicite la evaluación.',
              ].map((paso, i) => (
                <li key={i} className="flex items-start gap-2.5">
                  <IconCheck size={16} className="mt-0.5 shrink-0 text-primary-600" />
                  <span className="text-sm text-gray-700">{paso}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="space-y-2">
            <Link
              href={AUTH_ROUTES.LOGIN}
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 px-6 py-2.5 bg-primary-700 text-white text-sm font-semibold rounded-lg hover:bg-primary-800 transition-colors"
            >
              Iniciar sesión y empezar
            </Link>
            <p className="text-xs text-gray-500">
              ¿Dudas? Escríbanos a{' '}
              <a href="mailto:hola@cofianza.co" className="font-medium text-primary-600 hover:text-primary-700">
                hola@cofianza.co
              </a>
            </p>
          </div>
        </div>
      )}

      {state === 'sin_verificar' && (
        <div className="space-y-4">
          <div className="flex justify-center">
            <div className="w-16 h-16 bg-amber-100 rounded-full flex items-center justify-center">
              <IconAlertTriangle size={32} className="text-amber-600" />
            </div>
          </div>
          <h1 className="text-xl font-bold text-gray-900">No pudimos verificar su correo</h1>
          <p className="text-sm text-gray-600">{errorMessage}</p>
          <button
            type="button"
            onClick={verify}
            className="inline-flex min-h-11 w-full items-center justify-center gap-2 px-6 py-2.5 bg-primary-700 text-white text-sm font-semibold rounded-lg hover:bg-primary-800 transition-colors"
          >
            <IconRefresh size={16} /> Reintentar
          </button>
        </div>
      )}

      {state === 'error' && (
        <div className="space-y-4">
          <div className="flex justify-center">
            <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center">
              <IconX size={32} className="text-red-600" />
            </div>
          </div>
          <h1 className="text-xl font-bold text-gray-900">Verificación fallida</h1>
          <p className="text-sm text-gray-600">{errorMessage}</p>

          <div className="bg-gray-50 rounded-lg p-4 space-y-3">
            <p className="text-sm text-gray-600">Ingrese su email para solicitar un nuevo enlace:</p>
            <div className="flex gap-2">
              <div className="relative min-w-0 flex-1">
                <IconMail size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
                <input
                  type="email"
                  aria-label="Correo electrónico"
                  value={resendEmail}
                  onChange={(e) => { setResendEmail(e.target.value); setResendMessage(null) }}
                  className="w-full pl-10 pr-4 py-2.5 border border-gray-300 rounded-lg text-base focus:outline-hidden focus:ring-2 focus:ring-primary-500"
                  placeholder="nombre@correo.com"
                />
              </div>
              <button
                onClick={handleResend}
                disabled={resending || !resendEmail.trim()}
                className="min-h-11 shrink-0 px-4 py-2.5 bg-primary-700 text-white text-sm font-semibold rounded-lg hover:bg-primary-800 transition-colors disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
              >
                {resending ? <IconLoader size={16} className="animate-spin" /> : 'Enviar'}
              </button>
            </div>
            {resendMessage && (
              <p className="text-xs text-gray-600">{resendMessage}</p>
            )}
          </div>

          <div className="pt-2">
            <Link
              href={AUTH_ROUTES.LOGIN}
              className="text-sm font-medium text-primary-600 hover:text-primary-700 transition-colors"
            >
              Volver a inicio de sesión
            </Link>
          </div>
        </div>
      )}
    </div>
  )
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={
      <div className="bg-white rounded-xl shadow-lg p-5 sm:p-8 w-full flex justify-center">
        <IconLoader size={24} className="animate-spin text-primary-600" />
      </div>
    }>
      <VerifyEmailContent />
    </Suspense>
  )
}
