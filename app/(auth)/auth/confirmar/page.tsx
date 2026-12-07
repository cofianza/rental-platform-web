'use client'

/**
 * Enlace mágico (H44). Con #token_hash (el enlace del correo) muestra «Entrar»
 * y SOLO al tocarlo lo canjea: los antivirus de correo abren los enlaces y, si
 * se validara al cargar, gastarían el enlace de un solo uso. El token viaja en
 * el fragmento (#), que el navegador no manda a ningún servidor.
 *
 * Canjearlo NO abre la sesión (auditoría 4-dic, #8): un enlace reenviado lo
 * puede abrir otra persona. La página muestra el correo de la cuenta, el que
 * devuelve la API y nunca el de la URL, y pide confirmarlo:
 * - «Sí, soy yo»: si el navegador tenía abierta OTRA cuenta, se cierra recién
 *   ahora; se adopta la sesión y la API registra la aceptación de términos
 *   (M7) de quien confirmó.
 * - «No soy yo»: se cierra en la API la sesión recién emitida, sin tocar la del
 *   navegador (ni el store ni hp-rt).
 * La comparación espera a que el store de auth esté inicializado (checkSession
 * ya leyó la sesión que hubiera abierta). La sesión pendiente vive solo en la
 * memoria de la página.
 * Sin token (o si el enlace ya no sirve), deja pedir uno nuevo.
 */

import { useEffect, useRef, useState, FormEvent } from 'react'
import Link from 'next/link'
import { IconAlertTriangle, IconArrowLeft, IconArrowRight, IconCheck, IconLoader, IconMail } from '@/components/icons'
import { Button } from '@/components/ui/Button'
import { cn, isValidEmail } from '@/lib/utils'
import { authService } from '@/services/authService'
import { useAuthStore, useUser } from '@/stores/auth.store'
import { ApiClientError } from '@/lib/api'
import { AUTH_ROUTES } from '@/lib/constants'
import { mensajeParaProspecto } from '@/lib/errorMessages'
import { EsqueletoFlujo } from '@/components/public/EsqueletoFlujo'
import type { IEnlaceMagicoCanje } from '@/types/auth'

type Vista = 'cargando' | 'entrar' | 'confirmar' | 'pedir' | 'enviado'

export default function ConfirmarEnlacePage() {
  const [vista, setVista] = useState<Vista>('cargando')
  const [tokenHash, setTokenHash] = useState('')
  const [entrando, setEntrando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [email, setEmail] = useState('')
  const [enviando, setEnviando] = useState(false)
  // Sesión que emitió el enlace, aún sin adoptar (solo en memoria).
  const [pendiente, setPendiente] = useState<IEnlaceMagicoCanje | null>(null)
  const [confirmando, setConfirmando] = useState(false)
  const [descartando, setDescartando] = useState(false)
  // La sesión que ya tenía abierta este navegador, si hay; solo vale una vez inicializado el store.
  const abierta = useUser()
  const listo = useAuthStore((s) => s.isInitialized)
  // Al cambiar de vista por una acción, el foco va al título nuevo (el botón tocado desaparece).
  const tituloRef = useRef<HTMLHeadingElement>(null)
  const focoAlTitulo = useRef(false)

  useEffect(() => {
    const token = new URLSearchParams(window.location.hash.slice(1)).get('token_hash') ?? ''
    setTokenHash(token)
    setVista(token ? 'entrar' : 'pedir')
  }, [])

  useEffect(() => {
    if (!focoAlTitulo.current || (vista === 'confirmar' && !listo)) return
    focoAlTitulo.current = false
    tituloRef.current?.focus()
  }, [vista, listo])

  const irA = (siguiente: Vista) => {
    focoAlTitulo.current = true
    setVista(siguiente)
  }

  const entrar = async () => {
    setEntrando(true)
    setError(null)
    setAviso(null)
    try {
      const canje = await authService.canjearEnlaceMagico(tokenHash)
      // El enlace ya se gastó: si se recarga la página, que no ofrezca «Entrar» otra vez.
      window.history.replaceState(null, '', window.location.pathname)
      if (!canje.user?.email) {
        // Sin correo no hay qué mostrar: la sesión no se abre.
        await authService.descartarSesionEmitida(canje.session.access_token)
        setError('No pudimos abrir su sesión. Pida un enlace nuevo con su correo.')
        irA('pedir')
        return
      }
      setPendiente(canje)
      irA('confirmar')
    } catch (err) {
      if (err instanceof ApiClientError && (err.statusCode === 401 || err.statusCode === 400)) {
        setError('Este enlace ya se usó o venció. Pida uno nuevo con su correo.')
        irA('pedir')
        return
      }
      setError(mensajeParaProspecto(err, 'No pudimos abrir su sesión. Inténtelo de nuevo.'))
    } finally {
      setEntrando(false)
    }
  }

  const confirmar = async () => {
    if (!pendiente || !listo || confirmando || descartando) return
    setConfirmando(true)
    setError(null)
    const { user, session, redirect } = pendiente
    // Otra cuenta abierta en este navegador: se cierra solo ahora, con el sí.
    const actual = useAuthStore.getState().user
    if (actual && actual.id !== user.id) await authService.logout()
    authService.adoptarSesion({ id: user.id, email: user.email, rol: user.rol }, session)
    // M7: la aceptación queda con la IP y el navegador de quien confirmó.
    await authService.registrarAceptacionEnlaceMagico()
    try {
      sessionStorage.removeItem('invitacion_token')
    } catch {
      // sin sessionStorage: nada que limpiar
    }
    window.location.href = redirect || '/dashboard'
  }

  const noSoyYo = async () => {
    if (!pendiente || confirmando || descartando) return
    setDescartando(true)
    await authService.descartarSesionEmitida(pendiente.session.access_token)
    setPendiente(null)
    setDescartando(false)
    setError(null)
    setAviso('No se abrió ninguna sesión. Si quiere entrar a su estudio, pida un enlace con su correo.')
    irA('pedir')
  }

  const pedir = async (e: FormEvent) => {
    e.preventDefault()
    if (!isValidEmail(email)) {
      setError('Ingrese un correo electrónico válido')
      return
    }
    setEnviando(true)
    setError(null)
    setAviso(null)
    try {
      await authService.solicitarEnlaceMagico(email.trim())
      setVista('enviado')
    } catch (err) {
      setError(mensajeParaProspecto(err, 'Ocurrió un error. Por favor, intente de nuevo más tarde.'))
    } finally {
      setEnviando(false)
    }
  }

  // Sin el store inicializado no se sabe si hay otra sesión abierta: no se ofrece confirmar todavía.
  if (vista === 'cargando' || (vista === 'confirmar' && !listo)) {
    return (
      <EsqueletoFlujo variante="resultado" etiqueta="Cargando…" />
    )
  }

  if (vista === 'confirmar' && pendiente) {
    const otraCuenta = abierta && abierta.id !== pendiente.user.id ? abierta : null
    const ocupado = confirmando || descartando
    return (
      <div className="bg-white rounded-xl shadow-lg p-5 sm:p-8 w-full text-center">
        <h2 ref={tituloRef} tabIndex={-1} className="text-2xl font-bold text-gray-900 mb-2 focus:outline-none">
          Confirme que es usted
        </h2>
        <p id="cuenta-del-enlace" className="text-gray-500 mb-6">
          Va a entrar como{' '}
          <strong className="block mt-1 text-base font-semibold text-gray-900 break-all">{pendiente.user.email}</strong>
        </p>
        {otraCuenta && (
          <div
            id="otra-sesion-abierta"
            className="mb-6 p-4 bg-amber-50 border border-amber-300 rounded-xl flex items-start gap-3 text-left"
          >
            <span aria-hidden="true" className="shrink-0 mt-0.5">
              <IconAlertTriangle size={20} className="text-amber-700" />
            </span>
            <p className="min-w-0 text-sm text-amber-900">
              En este navegador está abierta la sesión de{' '}
              <strong className="font-semibold break-all">{otraCuenta.email}</strong>. Si continúa, esa sesión se
              cerrará.
            </p>
          </div>
        )}
        {error && (
          <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg" role="alert">
            <p className="text-sm text-red-600">{error}</p>
          </div>
        )}
        <div className="flex flex-col gap-3">
          <Button
            variante="accent"
            tamano="lg"
            className="w-full"
            onClick={confirmar}
            disabled={ocupado}
            aria-busy={confirmando}
            aria-describedby={otraCuenta ? 'cuenta-del-enlace otra-sesion-abierta' : 'cuenta-del-enlace'}
          >
            {confirmando ? (
              <>
                <IconLoader size={18} className="animate-spin" />
                Entrando…
              </>
            ) : (
              'Sí, soy yo'
            )}
          </Button>
          <Button variante="secondary" tamano="lg" className="w-full" onClick={noSoyYo} disabled={ocupado} aria-busy={descartando}>
            {descartando && <IconLoader size={18} className="animate-spin" />}
            No soy yo
          </Button>
        </div>
        <p className="mt-4 text-sm text-gray-500">Si este correo no es suyo, toque «No soy yo».</p>
        {/* M7: la API registra la aceptación al confirmar, con la sesión ya abierta (no al canjear el enlace). */}
        <p className="mt-4 text-xs text-gray-500">
          Al tocar «Sí, soy yo», usted acepta los{' '}
          <Link href="/terminos" target="_blank" rel="noopener noreferrer" className="text-primary-600 underline hover:text-primary-700">
            términos y condiciones
          </Link>{' '}
          del servicio y autoriza el{' '}
          <Link href="/privacidad" target="_blank" rel="noopener noreferrer" className="text-primary-600 underline hover:text-primary-700">
            tratamiento de sus datos personales
          </Link>{' '}
          conforme a la Ley 1581 de 2012.
        </p>
      </div>
    )
  }

  if (vista === 'enviado') {
    return (
      <div className="bg-white rounded-xl shadow-lg p-5 sm:p-8 w-full text-center">
        <div className="mx-auto w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mb-6">
          <IconCheck size={32} className="text-green-600" />
        </div>
        <h2 className="text-2xl font-bold text-gray-900 mb-2">Revise su correo</h2>
        <p className="text-gray-500 mb-6">
          Si su correo tiene una invitación a un estudio, recibirá un enlace para entrar en los próximos minutos.
          Vence en una hora y sirve una sola vez.
        </p>
        <p className="text-sm text-gray-500">
          Revise también su carpeta de spam. Si es la primera vez que entra, abra el enlace de la invitación que le
          llegó y elija «Entrar con un enlace a mi correo».
        </p>
      </div>
    )
  }

  if (vista === 'entrar') {
    return (
      <div className="bg-white rounded-xl shadow-lg p-5 sm:p-8 w-full text-center">
        <h2 className="text-2xl font-bold text-gray-900 mb-2">Entre a su estudio</h2>
        <p className="text-gray-500 mb-6">Toque el botón para abrir su sesión. No necesita contraseña.</p>
        {error && (
          <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg" role="alert">
            <p className="text-sm text-red-600">{error}</p>
          </div>
        )}
        <button
          type="button"
          onClick={entrar}
          disabled={entrando}
          className={cn(
            'w-full py-3.5 rounded-xl text-ink-900 font-bold text-[15px] flex items-center justify-center gap-2',
            'bg-coral-500 hover:bg-coral-400 transition-all',
            'disabled:opacity-50 disabled:cursor-not-allowed',
          )}
        >
          {entrando ? (
            <>
              <IconLoader size={18} className="animate-spin" />
              Entrando…
            </>
          ) : (
            <>
              Entrar
              <IconArrowRight size={16} />
            </>
          )}
        </button>
      </div>
    )
  }

  return (
    <div className="bg-white rounded-xl shadow-lg p-5 sm:p-8 w-full">
      <div className="text-center mb-8">
        <h2 ref={tituloRef} tabIndex={-1} className="text-2xl font-bold text-gray-900 focus:outline-none">
          Entre sin contraseña
        </h2>
        <p className="text-gray-500 mt-1">
          Si lo invitaron a un estudio, le enviamos un enlace a su correo para entrar.
        </p>
      </div>

      {aviso && (
        <div className="mb-6 p-4 bg-gray-50 border border-gray-200 rounded-lg" role="status">
          <p className="text-sm text-gray-700">{aviso}</p>
        </div>
      )}

      {error && (
        <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg" role="alert">
          <p className="text-sm text-red-600">{error}</p>
        </div>
      )}

      <form onSubmit={pedir} className="space-y-5">
        <div>
          <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-1.5">
            Correo electrónico
          </label>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              <IconMail size={18} className="text-gray-500" />
            </div>
            <input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nombre@correo.com"
              disabled={enviando}
              autoComplete="email"
              className="block w-full pl-10 pr-4 py-2.5 border border-gray-300 bg-white rounded-lg text-base focus:outline-hidden focus:ring-2 focus:ring-primary-500 focus:border-transparent disabled:opacity-50"
            />
          </div>
        </div>
        <button
          type="submit"
          disabled={enviando}
          className="w-full min-h-11 py-2.5 px-4 rounded-lg text-white font-medium text-sm bg-primary-700 hover:bg-primary-800 transition-colors flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {enviando ? (
            <>
              <IconLoader size={18} className="animate-spin" />
              Enviando...
            </>
          ) : (
            'Enviarme el enlace'
          )}
        </button>
      </form>

      <div className="mt-6 text-center">
        <Link
          href={AUTH_ROUTES.LOGIN}
          className="inline-flex items-center gap-1.5 text-sm text-primary-600 hover:text-primary-700 font-medium hover:underline"
        >
          <IconArrowLeft size={16} />
          Entrar con contraseña
        </Link>
      </div>
    </div>
  )
}
