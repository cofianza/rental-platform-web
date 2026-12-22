/**
 * Pagina publica de resultado del pago - HP-353
 * Accesible sin autenticacion (el arrendatario no tiene cuenta)
 * Muestra resultado del pago tras la redireccion de Mercado Pago
 */

'use client'

import { useState, useEffect, Suspense } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useAuthStore } from '@/stores/auth.store'
import { apiClient } from '@/lib/api'
import { getResultadoPagoPublico, type IPagoResultadoPublico } from '@/services/pagoEstudioService'
import { IconCheck, IconClock, IconX } from '@/components/icons'
import { formatNumeroEstudio, idDeUrl } from '@/lib/utils'
import { formatCurrency } from '@/lib/constants'
import { ContactoCofianza } from '@/components/public/ContactoCofianza'
import { EsqueletoFlujo } from '@/components/public/EsqueletoFlujo'

// Cuanto esperar antes de auto-cerrar/redirigir tras un pago exitoso. Da tiempo
// a leer "Pago exitoso" sin que el usuario sienta que se queda atorado.
const AUTO_CLOSE_SECONDS = 4

function PagoResultadoContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const status = searchParams.get('status')
  // Solo un id: arma la ruta /expedientes/<id> (si no, «Ir a mi panel»).
  const expedienteId = idDeUrl(searchParams.get('expediente'))
  // MP/pasarela agrega el id del pago a la URL de retorno; lo usamos para
  // confirmar el pago en el backend (red de seguridad por si el webhook no llega).
  const paymentId = searchParams.get('payment_id') || searchParams.get('collection_id')
  // El id del pago viaja en la URL de retorno (lo pone el backend al crear el
  // checkout): sin el, quien cancela y no tiene sesion se queda sin ninguna
  // accion posible en esta pantalla.
  const pagoId = idDeUrl(searchParams.get('pago'))
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated)
  const isAuthInitialized = useAuthStore((s) => s.isInitialized)
  const rol = useAuthStore((s) => s.user?.rol)

  const [loading, setLoading] = useState(true)
  const [secondsLeft, setSecondsLeft] = useState(AUTO_CLOSE_SECONDS)
  // El auto-cierre espera a que la reconciliación termine: cerrar la pestaña
  // a mitad del POST podía abortar la confirmación del pago.
  const [reconcileDone, setReconcileDone] = useState(false)
  const [resultado, setResultado] = useState<IPagoResultadoPublico | null>(null)

  // Tambien en exito: el monto y el concepto salen de aqui, y confirmar cuanto
  // se pago es justo lo que el usuario quiere ver.
  useEffect(() => {
    if (!pagoId) return
    let vivo = true
    getResultadoPagoPublico(pagoId)
      .then((r) => { if (vivo) setResultado(r) })
      .catch(() => { /* la pantalla ya funciona sin esto */ })
    return () => { vivo = false }
  }, [pagoId, status])

  useEffect(() => {
    // Small delay to let the page render with branding before showing result
    const timer = setTimeout(() => setLoading(false), 600)
    return () => clearTimeout(timer)
  }, [])

  // Reconciliación: confirma el pago en el backend consultando la pasarela con el
  // payment_id de la URL. Red de seguridad por si el webhook no llega — sin esto,
  // el pago podría quedar 'pendiente' aunque la pasarela lo haya aprobado.
  // También corre para 'pending' (PSE/efectivo): si MP ya lo aprobó, confirma.
  useEffect(() => {
    if ((status !== 'success' && status !== 'pending') || !paymentId) {
      setReconcileDone(true)
      return
    }
    apiClient
      .post('/publico/pago-resultado/reconciliar', { payment_id: paymentId })
      .catch(() => { /* el webhook es el camino primario; esto es solo respaldo */ })
      .finally(() => setReconcileDone(true))
  }, [status, paymentId])

  // Auto-cierre tras pago exitoso. Mercado Pago se abrio en una pestaña nueva
  // (target="_blank" rel="noopener noreferrer" desde el CTA "Pagar ahora"), asi que `window.close()`
  // nos devuelve a la pestaña original donde el usuario tenia su expediente.
  // Si el browser bloquea el close (politica de seguridad cuando no podemos
  // probar window.opener) y hay sesion activa, hacemos fallback a redirect.
  useEffect(() => {
    if (loading || !reconcileDone) return
    // Solo con sesion: un invitado abrio esto desde WhatsApp/correo y el
    // browser movil no deja cerrar esa pestaña por script (se quedaba en
    // "Cerrando..." para siempre).
    if (status !== 'success' || !isAuthenticated) return

    setSecondsLeft(AUTO_CLOSE_SECONDS)
    const tick = setInterval(() => {
      setSecondsLeft((s) => (s > 0 ? s - 1 : 0))
    }, 1000)

    const closeTimer = setTimeout(() => {
      window.close()
      // Fallback: si seguimos aqui despues de intentar cerrar, redirigir
      // (solo tiene sentido cuando hay sesion — invitados no tienen panel).
      setTimeout(() => {
        if (typeof window !== 'undefined' && !window.closed && isAuthenticated) {
          router.push(expedienteId ? `/expedientes/${expedienteId}` : '/dashboard')
        }
      }, 600)
    }, AUTO_CLOSE_SECONDS * 1000)

    return () => {
      clearInterval(tick)
      clearTimeout(closeTimer)
    }
  }, [loading, reconcileDone, status, isAuthenticated, expedienteId, router])

  if (loading) {
    return (
      <EsqueletoFlujo variante="resultado" etiqueta="Procesando resultado del pago…" />
    )
  }

  // El concepto estaba quemado: para garantia, canon y deposito la pantalla
  // decia "Estudio de arrendamiento" igual.
  const CONCEPTO_LABEL: Record<string, string> = {
    estudio: 'Estudio de arrendamiento',
    garantia: 'Prima de vinculación de la fianza',
    primer_canon: 'Primer canon de arrendamiento',
    deposito: 'Depósito de garantía',
    otro: 'Pago a Cofianza',
  }

  const isSuccess = status === 'success'
  const isCancelled = status === 'cancelled'
  // PSE/efectivo: el pago quedó en proceso en la pasarela — NO es éxito todavía.
  const isPending = status === 'pending'
  // La única acción posible para el invitado sin sesión que canceló o al que
  // le rechazaron el pago: el checkout sigue vivo y el backend lo devuelve
  // mientras el pago no esté completado ni cancelado. Nunca con el pago en
  // proceso (PSE/efectivo): el texto dice "no necesitas volver a pagar" y el
  // botón era una invitación a un cobro doble.
  const enProceso = isPending || resultado?.estado === 'procesando'
  const retryHref = !isSuccess && !enProceso ? resultado?.payment_link_url ?? null : null
  // La pantalla sirve para cualquier concepto: "consultamos centrales" solo
  // aplica al estudio (sin pagoId en la URL se asume estudio, como siempre).
  const esEstudio = !resultado?.concepto || resultado.concepto === 'estudio'
  const conceptoLabel = resultado?.concepto ? CONCEPTO_LABEL[resultado.concepto] ?? 'Pago a Cofianza' : 'Estudio de arrendamiento'
  // Quien paga el estudio sin ser el arrendatario (el gestor) puede pagarlo
  // antes de que el arrendatario firme la autorización.
  const esArrendatario = !isAuthenticated || rol === 'solicitante'
  const textoExito = !esEstudio
    ? `Su pago (${conceptoLabel.toLowerCase()}) quedó registrado.`
    : esArrendatario
      ? 'Su pago del estudio quedó registrado y su evaluación ya está en marcha.'
      : 'El pago del estudio quedó registrado. La evaluación inicia en cuanto el arrendatario firme la autorización de consulta; si ya la firmó, ya está en marcha.'

  return (
    <div className="max-w-md mx-auto py-8">
      {/* Status icon */}
      <div className="text-center mb-8">
        <div
          className={`w-20 h-20 mx-auto mb-5 rounded-full flex items-center justify-center ${
            isSuccess ? 'bg-green-100' : isPending ? 'bg-amber-100' : 'bg-red-100'
          }`}
        >
          {isSuccess ? (
            <IconCheck size={40} className="text-green-600" />
          ) : isPending ? (
            <IconClock size={40} className="text-amber-600" />
          ) : (
            <IconX size={40} className="text-red-600" />
          )}
        </div>

        <h1 className="text-2xl font-semibold text-gray-900 mb-2">
          {isSuccess ? 'Pago exitoso' : isPending ? 'Pago en proceso' : isCancelled ? 'Pago cancelado' : 'Pago fallido'}
        </h1>

        <p className="text-sm text-gray-600 max-w-sm mx-auto">
          {isSuccess
            ? textoExito
            : isPending
              ? 'Su pago está siendo procesado por el medio de pago (puede tardar desde minutos hasta horas según el método). Le avisaremos cuando se confirme — no necesita volver a pagar.'
              : isCancelled
                ? `Usted canceló el proceso de pago. ${retryHref ? 'Puede volver a intentarlo con el botón de abajo.' : 'Puede volver a intentarlo usando el enlace que recibió por correo.'}`
                : `Hubo un problema al procesar su pago. ${retryHref ? 'Puede volver a intentarlo con el botón de abajo.' : 'Por favor intente nuevamente usando el enlace que recibió por correo.'}`}
        </p>
      </div>

      {/* Info card */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-100">
          <p className="text-sm font-medium text-gray-700">Detalle</p>
        </div>
        <div className="px-5 py-3 space-y-0">
          <div className="flex justify-between gap-4 py-2.5 border-b border-gray-100">
            <span className="shrink-0 text-sm text-gray-500">Concepto</span>
            <span className="min-w-0 text-right text-sm font-medium text-gray-900">{conceptoLabel}</span>
          </div>
          {resultado?.monto_formateado && (
            <div className="flex justify-between gap-4 py-2.5 border-b border-gray-100">
              <span className="shrink-0 text-sm text-gray-500">Monto</span>
              {/* monto_formateado ya trae el signo: antes salía "$$150.000 COP".
                  Y, si el cobro lleva IVA, «(IVA incluido)» (Adenda de precios §1.2). */}
              <span className="text-sm font-semibold text-gray-900">
                {resultado.monto_formateado.replace(/^(\$[\d.]+)/, '$1 COP')}
              </span>
            </div>
          )}
          {/* Adenda 6.1 §6: lo que se descontó de su saldo a favor (el monto de arriba es lo que se paga en dinero). */}
          {!!resultado?.saldo_aplicado_cop && resultado.saldo_aplicado_cop > 0 && (
            <div className="flex justify-between gap-4 py-2.5 border-b border-gray-100">
              <span className="shrink-0 text-sm text-gray-500">Descontado de su saldo a favor</span>
              <span className="text-sm font-medium text-gray-900 tabular-nums">{formatCurrency(resultado.saldo_aplicado_cop)} COP</span>
            </div>
          )}
          <div className="flex justify-between gap-4 py-2.5 border-b border-gray-100">
            <span className="shrink-0 text-sm text-gray-500">Estado</span>
            <span
              className={`inline-flex px-2.5 py-0.5 text-xs font-semibold rounded-full ${
                isSuccess
                  ? 'bg-green-100 text-green-800'
                  : isPending
                    ? 'bg-amber-100 text-amber-800'
                    : isCancelled
                      ? 'bg-gray-100 text-gray-800'
                      : 'bg-red-100 text-red-800'
              }`}
            >
              {isSuccess ? 'Completado' : isPending ? 'En proceso' : isCancelled ? 'Cancelado' : 'Fallido'}
            </span>
          </div>
          {/* Antes se mostraba `expedienteId.slice(0,8)`: un pedazo de uuid que
              el arrendatario no reconoce ni puede citarle a nadie. Si no
              tenemos el número real del estudio, mejor no mostrar la fila. */}
          {resultado?.expediente_numero && (
            <div className="flex justify-between gap-4 py-2.5">
              <span className="shrink-0 text-sm text-gray-500">Estudio</span>
              <span className="text-sm font-medium text-gray-900">
                {formatNumeroEstudio(resultado.expediente_numero)}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Help text. Sin sesión, el "¿Qué sigue?" de abajo ya lo dice (antes
          este recuadro y aquel se contradecían sobre quién avisa el resultado). */}
      {isSuccess ? (
        isAuthenticated && (
          <div className="mt-6 p-4 bg-green-50 border border-green-200 rounded-lg">
            <p className="text-sm text-green-800">
              {esEstudio
                ? 'Ya puede regresar a su panel para ver el avance de la evaluación.'
                : 'Ya puede regresar a su panel.'}
            </p>
          </div>
        )
      ) : (
        <div className="mt-6 p-4 bg-amber-50 border border-amber-200 rounded-lg">
          <p className="text-sm text-amber-800">
            Si tiene dudas o necesita ayuda, comuníquese con quien le envió el enlace de pago.
          </p>
        </div>
      )}

      {/* CTA en pago exitoso: countdown de auto-cierre + boton "Cerrar ahora".
          Si el browser bloquea window.close() y hay sesion, el effect hace
          fallback a redirect al expediente. */}
      {isSuccess && (
        <div className="mt-6 flex flex-col items-center gap-3">
          {/* Sin sesión el navegador no deja cerrar por script la pestaña que
              abrió el enlace: el botón no hacía nada. Se dice en texto. */}
          {isAuthenticated ? (
            <button
              type="button"
              onClick={() => {
                window.close()
                setTimeout(() => {
                  if (typeof window !== 'undefined' && !window.closed) {
                    window.location.href = expedienteId ? `/expedientes/${expedienteId}` : '/dashboard'
                  }
                }, 300)
              }}
              className="inline-flex min-h-11 w-full items-center justify-center px-5 py-2.5 text-sm font-semibold text-white bg-primary-700 rounded-lg hover:bg-primary-800 transition-colors shadow-sm sm:w-auto"
            >
              {expedienteId ? 'Cerrar y volver al estudio' : 'Cerrar e ir a mi panel'}
            </button>
          ) : (
            <p className="text-sm font-medium text-gray-700">Ya puede cerrar esta página.</p>
          )}
          {isAuthenticated ? (
            <p className="text-xs text-gray-500">
              {secondsLeft > 0
                ? `Esta ventana se cerrará automáticamente en ${secondsLeft} ${secondsLeft === 1 ? 'segundo' : 'segundos'}.`
                : 'Cerrando...'}
            </p>
          ) : (
            <div className="w-full rounded-lg border border-gray-200 bg-gray-50 p-4 text-left text-sm text-gray-700">
              <p className="mb-1 font-semibold text-gray-900">¿Qué sigue?</p>
              {esEstudio ? (
                <ol className="list-decimal space-y-1 pl-4">
                  <li>Cofianza consulta las centrales de riesgo (suele tardar unos minutos).</li>
                  <li>Le avisamos el resultado por correo.</li>
                  <li>Si tiene dudas, escríbale a quien le envió el enlace.</li>
                </ol>
              ) : (
                <p>No tiene que hacer nada más. Si tiene dudas sobre este pago, escríbale a quien le envió el enlace.</p>
              )}
              <Link href="/" className="mt-3 inline-block font-medium text-primary-700 hover:underline">
                Ir a cofianza.co
              </Link>
            </div>
          )}
        </div>
      )}

      {/* Sin este botón la pantalla decía "intenta con el link del correo" y no
          ofrecía nada más: el prospecto no tiene sesión y quedaba sin salida. */}
      {retryHref && (
        <div className="mt-6">
          <a
            href={retryHref}
            className="inline-flex w-full items-center justify-center px-5 py-3 text-base font-semibold text-white bg-primary-700 rounded-lg hover:bg-primary-800 transition-colors shadow-sm"
          >
            Volver a intentar el pago
          </a>
        </div>
      )}

      {/* CTA en pago cancelado/fallido (sin auto-cierre): permitir volver al
          expediente si hay sesion, para reintentar el pago. Pasa a secundario
          cuando el checkout sigue vivo: ahi la accion principal es reintentar. */}
      {!isSuccess && isAuthInitialized && isAuthenticated && (
        <div className="mt-4 flex justify-center">
          <Link
            href={expedienteId ? `/expedientes/${expedienteId}` : '/dashboard'}
            className={`inline-flex min-h-11 w-full items-center justify-center px-5 py-2.5 text-sm font-semibold rounded-lg transition-colors sm:w-auto ${
              retryHref
                ? 'text-gray-700 bg-white border border-gray-300 hover:bg-gray-50'
                : 'text-white bg-primary-700 hover:bg-primary-800 shadow-sm'
            }`}
          >
            {expedienteId ? 'Ver mi estudio' : 'Ir a mi panel'}
          </Link>
        </div>
      )}

      {/* Footer — solo cuando no hay auto-cierre activo */}
      {!isSuccess && (
        <p className="text-xs text-gray-500 text-center mt-8">
          {isAuthInitialized && isAuthenticated
            ? 'También puede cerrar esta ventana — el estado quedó guardado.'
            : 'Puede cerrar esta ventana de forma segura.'}
        </p>
      )}
      <ContactoCofianza />
    </div>
  )
}

export default function PagoResultadoPage() {
  return (
    <Suspense
      fallback={
        <EsqueletoFlujo variante="resultado" etiqueta="Cargando…" />
      }
    >
      <PagoResultadoContent />
    </Suspense>
  )
}
