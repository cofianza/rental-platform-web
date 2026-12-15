'use client'

/**
 * Página pública para verificar el PDF definitivo de un inventario (módulo de inventario v1.1, numeral 8.2). Cualquiera
 * con el enlace impreso en el PDF carga el archivo y la página compara su huella SHA-256 con la que Cofianza guardó al
 * generarlo. No muestra personas, dirección ni fotos, y no permite descargar el documento: solo compararlo.
 */

import { useId, useState } from 'react'
import { IconAlertTriangle, IconCheck, IconLoader, IconRefresh, IconShieldCheck, IconUpload, IconX } from '@/components/icons'
import { Button } from '@/components/ui/Button'
import { ContactoCofianza } from '@/components/public/ContactoCofianza'
import { EsqueletoFlujo } from '@/components/public/EsqueletoFlujo'
import { useVerificacionInventario, type ComparacionInventario } from '@/hooks/useVerificacionInventario'
import { formatDateTime } from '@/lib/constants'
import { NOMBRE_TIPO_INVENTARIO } from '@/lib/inventario/reglas'
import { cn } from '@/lib/utils'

const enColombia = (iso: string) => `${formatDateTime(iso)} (hora de Colombia)`

function Fila({ etiqueta, valor }: { etiqueta: string; valor: string }) {
  return (
    <div className="flex flex-col gap-0.5 border-b border-gray-100 py-2.5 last:border-0 sm:flex-row sm:justify-between sm:gap-4">
      <dt className="shrink-0 text-sm text-gray-600">{etiqueta}</dt>
      <dd className="min-w-0 break-words text-sm font-medium text-gray-900 sm:text-right">{valor}</dd>
    </div>
  )
}

export function VerificacionInventario({ codigo }: { codigo: string }) {
  const v = useVerificacionInventario(codigo)
  const campo = useId()
  const [comparando, setComparando] = useState(false)
  const [resultado, setResultado] = useState<ComparacionInventario | null>(null)
  const [fallo, setFallo] = useState<string | null>(null)

  if (v.cargando) return <EsqueletoFlujo variante="resultado" etiqueta="Buscando el documento…" />

  if (!v.datos) {
    return (
      <div className="mx-auto max-w-md space-y-4 rounded-xl border border-gray-200 bg-white p-6 text-center shadow-sm">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-red-100">
          <IconX className="h-7 w-7 text-red-600" aria-hidden />
        </div>
        <h1 className="font-display text-xl font-semibold text-gray-900">
          {v.error?.reintentable ? 'No se pudo buscar el documento' : 'Documento no encontrado'}
        </h1>
        <p className="text-sm text-gray-700">{v.error?.mensaje ?? 'No se pudo buscar el documento.'}</p>
        <p className="break-all font-mono text-xs text-gray-600">{codigo}</p>
        {v.error?.reintentable && (
          <Button variante="secondary" className="min-h-11" onClick={() => void v.cargar()}>
            <IconRefresh className="h-4 w-4" aria-hidden />
            Reintentar
          </Button>
        )}
        <ContactoCofianza />
      </div>
    )
  }

  const d = v.datos
  const tipo = NOMBRE_TIPO_INVENTARIO[d.tipo]?.toLowerCase().replace('cofianza', 'Cofianza') ?? 'inmueble'

  const cargar = async (archivo: File | undefined) => {
    if (!archivo) return
    setComparando(true)
    setFallo(null)
    setResultado(null)
    try {
      setResultado(await v.comparar(archivo))
    } catch (e) {
      setFallo(e instanceof Error ? e.message : 'No se pudo leer el archivo. Intente de nuevo.')
    } finally {
      setComparando(false)
    }
  }

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <div className="text-center">
        <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-primary-100">
          <IconShieldCheck className="h-7 w-7 text-primary-700" aria-hidden />
        </div>
        <h1 className="font-display text-xl font-semibold text-gray-900">Verificar un inventario</h1>
        <p className="mt-1 text-sm text-gray-700">
          Cargue el PDF definitivo del inventario para comprobar que es el que generó Cofianza y que no fue alterado.
        </p>
      </div>

      <section aria-labelledby="titulo-documento" className="rounded-xl border border-gray-200 bg-white px-5 py-3 shadow-sm">
        <h2 id="titulo-documento" className="sr-only">
          Documento registrado
        </h2>
        <dl>
          <Fila etiqueta="Inventario" valor={`De ${tipo}${d.version > 1 ? ` · versión ${d.version}` : ''}`} />
          <Fila etiqueta="Inmobiliaria" valor={d.inmobiliaria} />
          {d.ciudad && <Fila etiqueta="Ciudad" valor={d.ciudad} />}
          {d.en_firme_en && <Fila etiqueta="En firme desde" valor={enColombia(d.en_firme_en)} />}
          {!d.en_firme_en && d.cerrado_en && <Fila etiqueta="Cerrado" valor={enColombia(d.cerrado_en)} />}
          <Fila etiqueta="PDF generado" valor={enColombia(d.generado_en)} />
        </dl>
      </section>

      {!d.vigente && (
        <p className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <IconAlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span>
            Una versión nueva corrigió este inventario{d.reemplazado_en ? ` el ${enColombia(d.reemplazado_en)}` : ''}. Este PDF
            es el de la versión que {d.en_firme_en ? 'estuvo en firme' : 'se cerró'}.
          </span>
        </p>
      )}

      <section aria-labelledby="titulo-comparar" className="space-y-3 rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
        <h2 id="titulo-comparar" className="text-base font-semibold text-gray-900">
          Comparar el archivo
        </h2>
        <label
          htmlFor={campo}
          className={cn(
            'flex min-h-24 cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-gray-300 px-4 py-5 text-center text-sm text-gray-700 hover:border-primary-400 hover:bg-primary-50 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary-500',
            comparando && 'pointer-events-none opacity-60',
          )}
        >
          {comparando ? (
            <IconLoader className="h-6 w-6 animate-spin text-gray-500" aria-hidden />
          ) : (
            <IconUpload className="h-6 w-6 text-gray-500" aria-hidden />
          )}
          <span className="font-medium text-primary-700">{comparando ? 'Calculando la huella…' : 'Elegir el PDF'}</span>
          <input
            id={campo}
            type="file"
            accept="application/pdf,.pdf"
            className="sr-only"
            disabled={comparando}
            onChange={(e) => {
              void cargar(e.target.files?.[0])
              // Así se puede volver a elegir el mismo archivo.
              e.target.value = ''
            }}
          />
        </label>
        <p className="text-xs text-gray-600">
          El archivo no sale de su dispositivo: la huella se calcula en este navegador y solo se compara.
        </p>

        <div aria-live="polite">
          {fallo && (
            <p className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
              <IconAlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              {fallo}
            </p>
          )}
          {resultado && (
            <div
              className={cn(
                'space-y-2 rounded-lg border px-3 py-3 text-sm',
                resultado.coincide ? 'border-primary-200 bg-primary-50 text-primary-900' : 'border-red-200 bg-red-50 text-red-900',
              )}
            >
              <p className="flex items-start gap-2 font-medium">
                {resultado.coincide ? (
                  <IconCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                ) : (
                  <IconX className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                )}
                <span className="min-w-0 break-words">
                  {resultado.coincide
                    ? `Coincide: «${resultado.nombre}» es idéntico al PDF que generó Cofianza para este inventario.`
                    : `No coincide: «${resultado.nombre}» no es el PDF que generó Cofianza para este inventario, o fue modificado.`}
                </span>
              </p>
              {!resultado.coincide && (
                <p className="text-red-800">
                  Un PDF impreso, escaneado o guardado de nuevo con otro programa tampoco coincide, aunque se vea igual.
                  Pruebe con el archivo tal como lo descargó.
                </p>
              )}
              <dl className="space-y-1 text-xs text-gray-700">
                <div>
                  <dt className="inline">Huella del archivo: </dt>
                  <dd className="inline break-all font-mono">{resultado.huella}</dd>
                </div>
                <div>
                  <dt className="inline">Huella registrada: </dt>
                  <dd className="inline break-all font-mono">{d.sha256}</dd>
                </div>
              </dl>
            </div>
          )}
        </div>
      </section>

      <p className="px-2 text-center text-xs text-gray-600">
        Por privacidad, esta página no muestra las personas, la dirección ni las fotos del inventario.
      </p>
      <ContactoCofianza />
    </div>
  )
}
