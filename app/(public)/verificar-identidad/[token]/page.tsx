/**
 * Verificación de identidad antes de firmar el contrato — Adenda 2 §9.
 *
 * Adenda 6.1 §3: con la 6.1 la verificación de la §9 se elimina y esta misma página sirve para el COTEJO DE IDENTIDAD
 * AL FIRMAR (la API marca el enlace con `regla: 'adenda61'`): lo arma CotejoFirmaPublico, con la casilla 4A, los
 * intentos y el resultado de la persona (aprobado = firma digital; si no, notaría). Lo de abajo es la §9.
 *
 * El arrendatario llega aquí por correo cuando le envían el contrato a firma.
 * §9.2: el texto de consentimiento se muestra COMPLETO en pantalla (no detrás
 * de un enlace). §9.3: dos casillas separadas y excluyentes, ninguna marcada.
 * La API registra la opción con fecha, hora, IP, dispositivo y versión del
 * texto.
 *
 * NUNCA BLOQUEA. "Prefiero que un analista…", un cotejo que no coincide o un
 * error de red terminan igual: el trámite sigue, al arrendatario le llega el
 * enlace de Auco por WhatsApp y un analista de Cofianza verifica por otro
 * medio.
 */

'use client'

import { useCallback, useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import { firmaService } from '@/services/firmaService'
import { ConsejosFoto, Ranura, nombreDocumento } from '@/components/public/CapturaBiometrica'
import { ContactoCofianza } from '@/components/public/ContactoCofianza'
import { esErrorTransitorio, mensajeParaProspecto } from '@/lib/errorMessages'
import type { IVerificacionIdentidadPublica } from '@/types/firma'
import {
  IconAlertTriangle,
  IconArrowRight,
  IconCheck,
  IconId,
  IconLoader,
  IconRefresh,
  IconShieldCheck,
  IconUser,
} from '@/components/icons'
import { EsqueletoFlujo } from '@/components/public/EsqueletoFlujo'
import { CotejoFirmaPublico } from '@/components/public/CotejoFirmaPublico'

type Paso = 'cargando' | 'error' | 'consentimiento' | 'fotos' | 'listo'
type Opcion = 'autoriza' | 'analista'

export default function VerificarIdentidadPage() {
  const token = useParams().token as string

  const [paso, setPaso] = useState<Paso>('cargando')
  const [data, setData] = useState<IVerificacionIdentidadPublica | null>(null)
  const [error, setError] = useState('')
  // Adenda 6.1 / decisión del 30-nov-2026: el contrato se firmará en notaría y el cotejo ya no se pide (410
  // COTEJO_NO_REQUERIDO). No es un error de la persona: se dice sin el rojo de «No pudimos abrir este enlace».
  const [noRequerido, setNoRequerido] = useState(false)
  const [reintentable, setReintentable] = useState(false)
  const [opcion, setOpcion] = useState<Opcion | null>(null)
  const [documento, setDocumento] = useState<string | null>(null)
  const [selfie, setSelfie] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const [aviso, setAviso] = useState('')

  const cargar = useCallback(() => {
    setPaso('cargando')
    firmaService
      .getVerificacionIdentidad(token)
      .then((d) => {
        setData(d)
        setPaso(d.completada ? 'listo' : 'consentimiento')
      })
      .catch((e) => {
        setError(mensajeParaProspecto(e, 'Este enlace no es válido.'))
        setNoRequerido((e as { code?: string }).code === 'COTEJO_NO_REQUERIDO')
        setReintentable(esErrorTransitorio(e))
        setPaso('error')
      })
  }, [token])

  useEffect(() => {
    cargar()
  }, [cargar])

  // Otra pestaña ya terminó (409): no es un error para la persona.
  async function ejecutar(fn: () => Promise<void>) {
    setEnviando(true)
    setAviso('')
    try {
      await fn()
    } catch (e) {
      if ((e as { code?: string }).code === 'VERIFICACION_COMPLETADA') setPaso('listo')
      else setAviso(mensajeParaProspecto(e, 'Algo falló. Intente de nuevo.'))
    } finally {
      setEnviando(false)
    }
  }

  const confirmarOpcion = () =>
    ejecutar(async () => {
      if (!opcion) return
      const r = await firmaService.consentimientoIdentidad(token, opcion)
      setPaso(r.completada ? 'listo' : 'fotos')
    })

  // Cada cotejo se factura en Auco y la misma selfie da el mismo resultado:
  // para reintentar se pide una nueva (como en /autorizar).
  const verificar = () =>
    ejecutar(async () => {
      if (!documento || !selfie) return
      try {
        const r = await firmaService.biometriaIdentidad(token, { documentImage: documento, photo: selfie })
        if (r.completada) return setPaso('listo')
        setSelfie(null)
        setAviso(r.motivo || 'No pudimos confirmar su identidad con estas fotos.')
      } catch (e) {
        // Sin veredicto no se sabe si Auco cobró el cotejo.
        setSelfie(null)
        throw e
      }
    })

  const continuar = () =>
    ejecutar(async () => {
      await firmaService.continuarIdentidad(token)
      setPaso('listo')
    })

  if (paso === 'cargando') {
    return (
      <EsqueletoFlujo campos={2} etiqueta="Cargando la verificación de identidad…" />
    )
  }

  if (paso === 'error' || !data) {
    return (
      <div>
        <div className={`rounded-xl border bg-white p-5 sm:p-8 text-center ${noRequerido ? 'border-amber-200' : 'border-red-200'}`}>
          <h1 className="text-xl font-bold text-gray-900">{noRequerido ? 'Ya no hace falta el cotejo de identidad' : 'No pudimos abrir este enlace'}</h1>
          <p className="mx-auto mt-2 max-w-sm text-sm text-gray-500">{error}</p>
          {reintentable && (
            <button
              type="button"
              onClick={cargar}
              className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-lg bg-primary-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-primary-800"
            >
              <IconRefresh size={16} /> Reintentar
            </button>
          )}
        </div>
        <ContactoCofianza />
      </div>
    )
  }

  // Adenda 6.1 §3: el cotejo al firmar (otra regla, su propio flujo).
  if (data.regla === 'adenda61') {
    return (
      <div>
        <CotejoFirmaPublico
          token={token}
          data={data}
          recargar={cargar}
          onError={(m, codigo) => {
            setError(m)
            setNoRequerido(codigo === 'COTEJO_NO_REQUERIDO')
            setReintentable(false)
            setPaso('error')
          }}
        />
        <ContactoCofianza />
      </div>
    )
  }

  const consentimiento = data.consentimiento

  if (paso === 'listo' || !consentimiento) {
    return (
      <div className="rounded-xl border border-primary-200 bg-white p-5 sm:p-8 text-center">
        <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-primary-50 text-primary-700">
          <IconCheck size={28} />
        </div>
        <h1 className="text-xl font-extrabold tracking-tight text-gray-900">Listo, {data.nombre.split(' ')[0]}</h1>
        <p className="mx-auto mt-2 max-w-md text-sm text-gray-600">
          Le llegará por WhatsApp el enlace para firmar el contrato cuando sea su turno. Si otra persona también
          debe confirmar su identidad, el envío sale cuando ella termine. Si hace falta confirmar su identidad por
          otro medio, un analista de Cofianza se comunicará con usted; su trámite sigue igual.
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-5 rounded-xl border border-gray-200 bg-white p-5 sm:p-8">
      <div className="text-center">
        <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-primary-50 text-primary-700">
          <IconShieldCheck size={28} />
        </div>
        <h1 className="text-xl font-extrabold tracking-tight text-gray-900">
          {paso === 'consentimiento' ? 'Antes de firmar, confirmemos que es usted' : 'Tome las dos fotos'}
        </h1>
        {data.inmueble && <p className="mt-1 break-words text-sm text-gray-500">Contrato de arrendamiento · {data.inmueble}</p>}
      </div>

      {paso === 'consentimiento' ? (
        <>
          <div className="space-y-3 rounded-lg bg-gray-50 p-4 text-sm leading-relaxed text-gray-700">
            {consentimiento.parrafos.map((p) => (
              <p key={p}>{p}</p>
            ))}
          </div>

          {/* §9.3: dos casillas separadas y excluyentes; ninguna viene marcada. */}
          <fieldset className="space-y-2">
            <legend className="sr-only">Elija una opción</legend>
            {(['autoriza', 'analista'] as const).map((k) => (
              <label
                key={k}
                className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors ${
                  opcion === k ? 'border-primary-400 bg-primary-50/60' : 'border-gray-200 hover:bg-gray-50'
                }`}
              >
                <input
                  type="checkbox"
                  checked={opcion === k}
                  onChange={(e) => setOpcion(e.target.checked ? k : null)}
                  disabled={enviando}
                  className="mt-0.5 h-5 w-5 shrink-0 accent-primary-600"
                />
                <span className="text-sm font-medium text-gray-800">{consentimiento.opciones[k]}</span>
              </label>
            ))}
          </fieldset>

          {aviso && <Aviso texto={aviso} />}

          <button
            type="button"
            onClick={confirmarOpcion}
            disabled={!opcion || enviando}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary-700 px-6 py-3 text-base font-semibold text-white transition-colors hover:bg-primary-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {enviando ? <IconLoader size={20} className="animate-spin" /> : <IconArrowRight size={18} />}
            Continuar
          </button>
        </>
      ) : (
        <>
          <ConsejosFoto documentoNombre={nombreDocumento(data?.tipo_documento, 'documento de identidad')} />
          <div className="space-y-3">
            <Ranura
              titulo={`Foto de su ${nombreDocumento(data?.tipo_documento, 'documento de identidad')}`}
              ayuda="El lado con su foto, sobre una superficie plana"
              icono={<IconId size={22} />}
              capture="environment"
              valor={documento}
              onChange={setDocumento}
              disabled={enviando}
            />
            <Ranura
              titulo="Selfie"
              ayuda="De frente, con buena luz, sin gorra ni gafas"
              icono={<IconUser size={22} />}
              capture="user"
              valor={selfie}
              onChange={setSelfie}
              disabled={enviando}
            />
          </div>

          {aviso && <Aviso texto={aviso} />}

          <button
            type="button"
            onClick={verificar}
            disabled={!documento || !selfie || enviando}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary-700 px-6 py-3 text-base font-semibold text-white transition-colors hover:bg-primary-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {enviando && <IconLoader size={20} className="animate-spin" />}
            {enviando ? 'Verificando…' : aviso ? 'Verificar con la nueva selfie' : 'Verificar mi identidad'}
          </button>
          {aviso && !selfie && !enviando && (
            <p className="-mt-2 text-center text-xs text-gray-500">Para intentar de nuevo, tome otra selfie con mejor luz.</p>
          )}

          {/* Siempre visible: nadie queda atrapado por una cámara mala o un
              cotejo que no coincide (Adenda 2 §9: nunca se rechaza). */}
          <button
            type="button"
            onClick={continuar}
            disabled={enviando}
            className="min-h-11 w-full rounded-lg border border-gray-200 bg-white px-6 py-3 text-sm font-bold text-gray-600 transition-colors hover:bg-gray-50 disabled:opacity-50"
          >
            Continuar sin la verificación con foto
          </button>
          <p className="text-center text-xs text-gray-500">
            Si continúa sin la foto, un analista de Cofianza verificará su identidad por otro medio. Su trámite
            sigue igual.
          </p>
        </>
      )}
    </div>
  )
}

function Aviso({ texto }: { texto: string }) {
  return (
    <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3">
      <IconAlertTriangle size={16} className="mt-0.5 shrink-0 text-amber-600" />
      <p className="text-sm text-amber-800">{texto}</p>
    </div>
  )
}
