/**
 * Aceptación de invitación de miembro a una inmobiliaria (multi-tenant Fase 2).
 * El invitado llega con el enlace del email. Según su estado:
 *  - sin cuenta  -> formulario de registro (/registrar crea cuenta + lo une).
 *  - con cuenta, no autenticado -> iniciar sesión y volver.
 *  - autenticado y coincide el email -> botón aceptar. Si es titular único de
 *    otra inmobiliaria vacía, el API lo dice (puede_cerrar) y aquí puede
 *    cerrarla y aceptar en un paso, con confirmación.
 *  - el correo ya tiene una cuenta que no es de inmobiliaria -> no puede
 *    unirse: se explica y se pide otro correo (la cuenta no cambia de rol; no
 *    se dice qué cuenta es).
 */

'use client'

import { useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import { toast } from 'sonner'
import { IconLoader, IconHome, IconX, IconCheck, IconShield } from '@/components/icons'
import { PhoneInput } from '@/components/ui/PhoneInput'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { avisoCierreInmobiliaria } from '@/components/equipo/avisoCierreInmobiliaria'
import { useAuthStore } from '@/stores/auth.store'
import { useAuth } from '@/hooks/useAuth'
import { ApiClientError } from '@/lib/api'
import { authService } from '@/services/authService'
import {
  getInvitacionMiembro,
  aceptarInvitacionMiembro,
  registrarMiembro,
  salirDeMiInmobiliaria,
  type InvitacionMiembroInfo,
} from '@/services/miembrosService'
import { EsqueletoFlujo } from '@/components/public/EsqueletoFlujo'

type Status = 'loading' | 'error' | 'ready' | 'registrado'

// Cómo se nombra la sesión abierta: el rol interno ("solicitante") no le dice
// nada a quien llegó por un correo.
const CUENTA_ABIERTA: Record<string, string> = {
  propietario: 'un propietario',
  solicitante: 'un arrendatario',
  administrador: 'un usuario del equipo de Cofianza',
  operador_analista: 'un usuario del equipo de Cofianza',
  gerencia_consulta: 'un usuario del equipo de Cofianza',
}

export default function InvitacionMiembroPage() {
  const params = useParams()
  const router = useRouter()
  const token = (params?.token as string) || ''

  const user = useAuthStore((s) => s.user)
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated)
  const isInitialized = useAuthStore((s) => s.isInitialized)
  const { logout } = useAuth()

  const [status, setStatus] = useState<Status>('loading')
  const [info, setInfo] = useState<InvitacionMiembroInfo | null>(null)
  const [errorCode, setErrorCode] = useState('')
  const [errorMsg, setErrorMsg] = useState('')

  // Form de registro
  const [nombre, setNombre] = useState('')
  const [apellido, setApellido] = useState('')
  const [telefono, setTelefono] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  // Titular único de otra inmobiliaria vacía: el 409 del API trae su nombre.
  const [cierre, setCierre] = useState<{ nombre: string; mensaje: string } | null>(null)
  const [confirmarCierre, setConfirmarCierre] = useState(false)

  useEffect(() => {
    if (!token) {
      setStatus('error')
      setErrorCode('TOKEN_MISSING')
      setErrorMsg('No se proporcionó un token de invitación.')
      return
    }
    getInvitacionMiembro(token)
      .then((data) => {
        setInfo(data)
        setStatus('ready')
      })
      .catch((err: unknown) => {
        const e = err as { code?: string; message?: string }
        setStatus('error')
        setErrorCode(e.code || 'UNKNOWN_ERROR')
        setErrorMsg(e.message || 'No se pudo cargar la invitación.')
      })
  }, [token])

  const saveTokenAndGo = (dest: string) => {
    sessionStorage.setItem('invitacion_miembro_token', token)
    router.push(dest)
  }

  const aceptarYEntrar = async () => {
    const res = await aceptarInvitacionMiembro(token)
    sessionStorage.removeItem('invitacion_miembro_token')
    // La sesión trae el rol en el equipo nuevo antes de entrar al panel.
    await authService.checkSession().catch(() => {})
    toast.success(res.message || 'Se unió a la inmobiliaria')
    router.push(res.redirect || '/dashboard')
  }

  const handleAceptar = async () => {
    setSubmitting(true)
    try {
      await aceptarYEntrar()
    } catch (err: unknown) {
      const detalles =
        err instanceof ApiClientError
          ? (err.details as unknown as { puede_cerrar?: boolean; inmobiliaria?: string } | undefined)
          : undefined
      if (err instanceof ApiClientError && err.code === 'TITULAR_DE_OTRA_INMOBILIARIA' && detalles?.puede_cerrar) {
        setCierre({ nombre: detalles.inmobiliaria || 'su inmobiliaria', mensaje: err.message })
      } else {
        toast.error((err as { message?: string }).message || 'No se pudo aceptar la invitación')
      }
      setSubmitting(false)
    }
  }

  // Salir la cierra (el API vuelve a revisar que esté vacía) y luego se acepta.
  const cerrarYAceptar = async () => {
    try {
      await salirDeMiInmobiliaria()
    } catch (err: unknown) {
      toast.error((err as { message?: string }).message || 'No se pudo cerrar su inmobiliaria')
      return
    }
    // Ya cerrada: si aceptar falla, queda el botón de aceptar para reintentar.
    setCierre(null)
    try {
      await aceptarYEntrar()
    } catch (err: unknown) {
      toast.error((err as { message?: string }).message || 'No se pudo aceptar la invitación')
    }
  }

  const handleRegistrar = async (e: React.FormEvent) => {
    e.preventDefault()
    // El telefono es obligatorio: es el WhatsApp de contacto y el respaldo
    // para la firma de contratos. PhoneInput emite "+57 301..."; validamos
    // sin espacios.
    const tel = telefono.replace(/\s+/g, '').trim()
    if (!tel || !/^\+?\d{7,15}$/.test(tel)) {
      toast.error('Ingrese un teléfono válido (con código de país, ej. +57…). Es su WhatsApp de contacto.')
      return
    }
    if (!/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/.test(password)) {
      toast.error('La contraseña debe tener al menos una mayúscula, una minúscula y un número.')
      return
    }
    setSubmitting(true)
    try {
      await registrarMiembro(token, {
        nombre: nombre.trim(),
        apellido: apellido.trim(),
        telefono: tel,
        password,
      })
      setStatus('registrado')
    } catch (err: unknown) {
      const ex = err as { message?: string }
      toast.error(ex.message || 'No se pudo crear la cuenta')
      setSubmitting(false)
    }
  }

  const handleLogout = async () => {
    await logout()
    sessionStorage.setItem('invitacion_miembro_token', token)
    router.push('/login')
  }

  if (status === 'loading' || !isInitialized) {
    return (
      <EsqueletoFlujo campos={3} etiqueta="Cargando la invitación…" />
    )
  }

  if (status === 'error') {
    const titulo =
      errorCode === 'INVITACION_YA_ACEPTADA'
        ? 'Esta invitación ya fue aceptada'
        : errorCode === 'INVITACION_REVOCADA'
          ? 'Esta invitación fue revocada'
          : errorCode === 'INVITACION_EXPIRADA'
            ? 'El enlace expiró'
            : errorCode === 'INVITACION_NOT_FOUND'
              ? 'Invitación no encontrada'
              : 'No se pudo cargar la invitación'
    return (
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5 sm:p-8 text-center">
        <div className="w-16 h-16 rounded-full bg-red-100 flex items-center justify-center mx-auto mb-4">
          <IconX size={32} className="text-red-600" />
        </div>
        <h1 className="text-xl font-bold text-gray-900 mb-2">{titulo}</h1>
        <p className="text-sm text-gray-600 mb-6">{errorMsg}</p>
        <Link
          href="/"
          className="inline-flex min-h-11 items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-primary-700 rounded-lg hover:bg-primary-800"
        >
          <IconHome size={16} />
          Volver al inicio
        </Link>
      </div>
    )
  }

  if (status === 'registrado' && info) {
    return (
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5 sm:p-8 text-center">
        <div className="w-16 h-16 rounded-full bg-green-100 flex items-center justify-center mx-auto mb-4">
          <IconCheck size={32} className="text-green-600" />
        </div>
        <h1 className="text-xl font-bold text-gray-900 mb-2">¡Listo! Se unió a {info.organizacion}</h1>
        <p className="text-sm text-gray-600 mb-6 break-words">
          Su cuenta fue creada con el correo <strong>{info.email}</strong>. Inicie sesión para
          empezar a gestionar la cartera de la inmobiliaria.
        </p>
        <Link
          href="/login"
          className="inline-flex min-h-11 items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-primary-700 rounded-lg hover:bg-primary-800"
        >
          Iniciar sesión
        </Link>
      </div>
    )
  }

  if (!info) return null

  const emailMatch = isAuthenticated && user?.email?.toLowerCase() === info.email.toLowerCase()
  const wrongRole = isAuthenticated && user?.rol !== 'inmobiliaria'

  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5 sm:p-8">
      <div className="flex items-center gap-3 mb-2">
        <div className="w-10 h-10 rounded-lg bg-primary-50 flex items-center justify-center">
          <IconShield size={20} className="text-primary-600" />
        </div>
        <h1 className="text-2xl font-bold text-gray-900">Invitación a un equipo</h1>
      </div>
      <p className="text-sm text-gray-600 mb-6 break-words">
        {info.invitador ? <strong>{info.invitador}</strong> : 'Una inmobiliaria'} lo invitó a unirse a{' '}
        <strong>{info.organizacion}</strong> en Cofianza para gestionar inmuebles y estudios en
        equipo.
      </p>

      <p className="text-xs text-gray-500 mb-6 break-words">
        Invitación enviada a: <strong className="text-gray-700">{info.email}</strong>
      </p>

      {/* El correo ya tiene otra cuenta: ni iniciar sesión ni aceptar lo
          resuelven, hace falta otro correo. */}
      {info.cuenta_otro_rol && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
          <p className="text-sm text-amber-900">
            Ese correo ya tiene una cuenta en Cofianza que no es de inmobiliaria y no puede unirse a un
            equipo. Pídale a {info.invitador ? <strong>{info.invitador}</strong> : 'quien lo invitó'} que le
            envíe la invitación a otro correo.
          </p>
        </div>
      )}

      {/* No autenticado + ya tiene cuenta -> iniciar sesión */}
      {!info.cuenta_otro_rol && !isAuthenticated && info.tiene_cuenta && (
        <div className="space-y-3">
          <p className="text-sm text-gray-700">
            Ya tiene una cuenta con este correo. Inicie sesión y vuelva a este enlace para aceptar.
          </p>
          <button
            onClick={() => saveTokenAndGo('/login')}
            className="w-full min-h-11 px-4 py-2.5 text-sm font-semibold text-white bg-primary-700 rounded-lg hover:bg-primary-800"
          >
            Iniciar sesión
          </button>
        </div>
      )}

      {/* No autenticado + sin cuenta -> registro inline */}
      {!info.cuenta_otro_rol && !isAuthenticated && !info.tiene_cuenta && (
        <form onSubmit={handleRegistrar} className="space-y-4">
          <p className="text-sm text-gray-700 font-medium">Cree su cuenta para unirse</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="token-nombre" className="block text-xs font-medium text-gray-600 mb-1">Nombre</label>
              <input id="token-nombre"
                type="text"
                required
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                className="w-full min-h-11 px-3 py-2.5 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
              />
            </div>
            <div>
              <label htmlFor="token-apellido" className="block text-xs font-medium text-gray-600 mb-1">Apellido</label>
              <input id="token-apellido"
                type="text"
                required
                value={apellido}
                onChange={(e) => setApellido(e.target.value)}
                className="w-full min-h-11 px-3 py-2.5 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
              />
            </div>
          </div>
          <div>
            <PhoneInput
              label="Teléfono (WhatsApp)"
              value={telefono}
              onChange={setTelefono}
              placeholder="300 123 4567"
              required
            />
            <p className="mt-1 text-xs text-gray-500">
              Su WhatsApp de contacto y respaldo para la firma de contratos. Con código de país (ej. +57…).
            </p>
          </div>
          <div>
            <label htmlFor="token-contrasena" className="block text-xs font-medium text-gray-600 mb-1">Contraseña</label>
            <input id="token-contrasena"
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Mínimo 8 caracteres, con mayúscula, minúscula y número"
              className="w-full min-h-11 px-3 py-2.5 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-11 px-4 py-3 text-sm font-semibold text-white bg-primary-700 rounded-lg hover:bg-primary-800 disabled:bg-gray-300 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            {submitting ? <IconLoader size={16} className="animate-spin" /> : null}
            Crear cuenta y unirme
          </button>
          <p className="text-xs text-gray-500">
            Su cuenta usará el correo <strong>{info.email}</strong> de la invitación.
          </p>
        </form>
      )}

      {/* Autenticado con rol equivocado */}
      {!info.cuenta_otro_rol && isAuthenticated && wrongRole && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
          <p className="text-sm text-amber-900">
            Tiene abierta la sesión de {CUENTA_ABIERTA[user?.rol ?? ''] ?? 'otra cuenta'}. Esta
            invitación es para unirse como inmobiliaria: cierre sesión e ingrese con el correo invitado.
          </p>
          <button
            onClick={handleLogout}
            className="mt-3 min-h-11 w-full px-4 py-2 text-sm font-semibold text-white bg-primary-700 sm:w-auto rounded-lg hover:bg-primary-800"
          >
            Cerrar sesión
          </button>
        </div>
      )}

      {/* Autenticado, rol correcto, email no coincide */}
      {!info.cuenta_otro_rol && isAuthenticated && !wrongRole && !emailMatch && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
          <p className="text-sm text-amber-900 break-words">
            Su cuenta está asociada al email <strong>{user?.email}</strong>, pero esta invitación fue
            enviada a <strong>{info.email}</strong>. Inicie sesión con el email invitado.
          </p>
          <button
            onClick={handleLogout}
            className="mt-3 min-h-11 w-full px-4 py-2 text-sm font-semibold text-white bg-primary-700 sm:w-auto rounded-lg hover:bg-primary-800"
          >
            Cerrar sesión
          </button>
        </div>
      )}

      {/* Titular único de otra inmobiliaria vacía: la cierra y acepta */}
      {!info.cuenta_otro_rol && isAuthenticated && !wrongRole && emailMatch && cierre && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
          <p className="text-sm text-amber-900">{cierre.mensaje}</p>
          <button
            onClick={() => setConfirmarCierre(true)}
            className="mt-3 min-h-11 w-full px-4 py-2 text-sm font-semibold text-white bg-primary-700 sm:w-auto rounded-lg hover:bg-primary-800"
          >
            Cerrar mi inmobiliaria y aceptar
          </button>
        </div>
      )}

      {/* Autenticado, rol correcto, email coincide -> aceptar */}
      {!info.cuenta_otro_rol && isAuthenticated && !wrongRole && emailMatch && !cierre && (
        <div>
          <div className="bg-green-50 border border-green-200 rounded-lg p-4 mb-4">
            <div className="flex items-start gap-3">
              <IconCheck size={20} className="text-green-600 mt-0.5 flex-shrink-0" />
              <p className="text-sm text-green-900">
                Su cuenta coincide con la invitación. Al aceptar, tendrá acceso a la cartera de{' '}
                {info.organizacion}.
              </p>
            </div>
          </div>
          <button
            onClick={handleAceptar}
            disabled={submitting}
            className="w-full min-h-11 px-4 py-3 text-sm font-semibold text-white bg-primary-700 rounded-lg hover:bg-primary-800 disabled:bg-gray-300 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            {submitting ? <IconLoader size={16} className="animate-spin" /> : null}
            Aceptar invitación
          </button>
        </div>
      )}

      {cierre && (
        <ConfirmDialog
          isOpen={confirmarCierre}
          onClose={() => setConfirmarCierre(false)}
          onConfirm={cerrarYAceptar}
          {...avisoCierreInmobiliaria(cierre.nombre)}
          confirmLabel="Cerrar y aceptar"
          variant="danger"
        />
      )}
    </div>
  )
}
