'use client'

/**
 * Pantalla de resultado del estudio (Adenda 7 §5, diseño de Gerencia) para
 * quien lo gestiona: la inmobiliaria y el propietario (y un administrador en
 * «ver como»). Una sola tarjeta arriba con el resultado, dicho una vez (§5.1-
 * §5.2); las opciones solo en «alcanza hasta», «requiere segundo firmante» y
 * «no aprobado» (§5.3); luego quién firma, lo que paga el inquilino y los
 * detalles del estudio, cerrados (§5.4), con las autorizaciones en PDF.
 *
 * Sin las pestañas de antes (§5.5): los contratos y los pagos tienen su
 * sección en el menú; los documentos, las visitas y el historial siguen en
 * «Ver el estudio completo». Todo texto y cifra viene de la API.
 */

import { useCallback, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { buttonClasses } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { IconAlertTriangle, IconArrowLeft, IconBuilding2, IconChevronRight, IconDownload, IconFileText, IconLoader } from '@/components/icons'
import { cn, formatNumeroEstudio } from '@/lib/utils'
import { rutaDeLaLista } from '@/lib/listaResultado'
import { useAuthStore } from '@/stores/auth.store'
import { usePuedeEditar } from '@/hooks/usePuedeEditar'
import { useDocumentosResultado, useTarifaAlta } from '@/hooks/useResultadoEstudio'
import { useRecargaDiferida } from '@/hooks/useRecargaDiferida'
import { useUsuarioVista } from '@/components/expedientes/VerComo'
import { CoarrendatarioPropietarioCard } from '@/components/expedientes/CoarrendatarioPropietarioCard'
import { SustitucionesEstudio } from '@/components/expedientes/SustitucionesEstudio'
import { GenerarContratoModal } from '@/components/expedientes/GenerarContratoModal'
import { EvaluarEnEstudioNuevo } from '@/components/expedientes/EvaluarEnEstudioNuevo'
import { ReevaluarCanon } from '@/components/contratos/v3/BloqueosContrato'
import type { IResultadoEstudio } from '@/types/resultado'
import { OpcionesResultado, PortabilidadModal, rutaDelContrato } from './OpcionesResultado'
import { PASTILLA_TONO, TARJETA, fechaLarga, pesos } from './formato'

interface Props {
  expedienteId: string
  resultado: IResultadoEstudio
  recargar: () => void
  recargando: boolean
  /** La página del estudio de antes (documentos, visitas, historial). */
  hrefCompleta: string
}

export function PantallaResultado({ expedienteId, resultado: r, recargar, recargando, hrefCompleta }: Props) {
  const user = useUsuarioVista()
  const usuarioId = useAuthStore((s) => s.user?.id)
  const puedeEditar = usePuedeEditar()
  const docs = useDocumentosResultado(expedienteId)
  const [generar, setGenerar] = useState(false)
  const [portabilidad, setPortabilidad] = useState(false)
  const [ahora] = useState(() => Date.now())
  // El segundo firmante terminó: la API decide con las dos personas un momento después.
  const recargarLuego = useRecargaDiferida(recargar)
  const segundoTermino = useCallback(() => recargarLuego([2500, 10_000]), [recargarLuego])

  const arrendatario = r.firman.filas.find((f) => f.papel === 'Arrendatario')?.nombre ?? r.firman.filas[0]?.nombre ?? 'El arrendatario'
  const numero = r.numero ? formatNumeroEstudio(r.numero) : null
  // La vigencia es la del resultado que sirve para firmar: no se dice de un estudio no aprobado ni cerrado.
  const vigencia = ['aprobado', 'alcanza_hasta', 'requiere_segundo_firmante'].includes(r.estado) ? fechaLarga(r.vigencia.hasta) : null
  const yaPaso = !!r.vigencia.hasta && Date.parse(r.vigencia.hasta) <= ahora
  const conCertificado = r.estado === 'aprobado' && !!r.estudio_id && !!r.detalles.certificado

  return (
    <div className="mx-auto max-w-[1040px] space-y-5 pb-12 sm:space-y-6" aria-busy={recargando || undefined}>
      {numero && <title>{`Estudio ${numero} — Cofianza`}</title>}

      <nav className="flex flex-col gap-1 border-b border-gray-200 pb-3 sm:flex-row sm:items-center sm:justify-between" aria-label="Estudio">
        <Link
          href={rutaDeLaLista(usuarioId)}
          className="inline-flex min-h-10 items-center gap-1.5 self-start rounded-lg text-sm font-semibold text-primary-700 hover:text-primary-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
        >
          <IconArrowLeft size={16} aria-hidden="true" />
          Estudios
        </Link>
        <p className="text-sm text-gray-600">
          {numero && <>Estudio {numero}</>}
          {vigencia && (
            <>
              {numero && ' · '}
              {/* Sin margen para firmar también es «vencido», unos días antes de la fecha. */}
              {r.vigencia.vencido ? `${yaPaso ? 'venció' : 'vence'} el ${vigencia}` : `vigente hasta el ${vigencia}`}
            </>
          )}
          {recargando && (
            <span role="status" className="ml-2 inline-flex align-middle">
              <IconLoader size={14} className="animate-spin text-gray-400" aria-hidden="true" />
              <span className="sr-only">Actualizando</span>
            </span>
          )}
        </p>
      </nav>

      <TarjetaPrincipal
        expedienteId={expedienteId}
        resultado={r}
        puedeEditar={puedeEditar}
        esPropietario={user?.rol === 'propietario'}
        recargar={recargar}
        onGenerar={() => setGenerar(true)}
        onPortabilidad={() => setPortabilidad(true)}
        certificado={
          conCertificado ? (
            <button
              type="button"
              onClick={() => void docs.certificado(r.estudio_id as string)}
              disabled={docs.abriendo === 'certificado'}
              aria-busy={docs.abriendo === 'certificado' || undefined}
              className={buttonClasses('secondary', 'md', 'min-h-11')}
            >
              {docs.abriendo === 'certificado' ? <IconLoader size={16} className="animate-spin" aria-hidden="true" /> : <IconDownload size={16} aria-hidden="true" />}
              Descargar certificado
            </button>
          ) : null
        }
      />

      {/* El segundo firmante que todavía no responde o no tiene resultado: se reenvía o se sigue sin él desde su tarjeta. */}
      {r.pendiente && r.estado_expediente && (
        <section className={TARJETA} aria-label="Segundo firmante">
          <CoarrendatarioPropietarioCard
            expedienteId={expedienteId}
            expedienteEstado={r.estado_expediente}
            userRol={user?.rol}
            conCondicion={r.estado === 'requiere_segundo_firmante'}
            pideSegundoFirmante
            onExpedienteCambio={recargar}
            onEstudioCompletado={segundoTermino}
            vocabularioA7
          />
        </section>
      )}

      {/* Un cambio de persona abierto (pagar, cargar a la persona) o alguien que debe salir: el bloque de siempre. */}
      {r.cambios_en_curso && r.sustituciones_estudio_id && (
        <section className={TARJETA} aria-label="Cambio de persona en curso">
          <SustitucionesEstudio
            estudioId={r.sustituciones_estudio_id}
            expedienteId={expedienteId}
            activo
            puedeEditar={puedeEditar}
            onCambio={recargar}
            estudioRechazado={r.estado === 'no_aprobado'}
            segundoOpcional={r.estado === 'aprobado'}
            vocabularioA7
          />
        </section>
      )}

      <OpcionesResultado
        expedienteId={expedienteId}
        resultado={r}
        puedeEditar={puedeEditar}
        arrendatario={arrendatario}
        recargar={recargar}
        onPortabilidad={() => setPortabilidad(true)}
      />

      {/* Cerrado o no aprobado: nadie va a firmar (la tarjeta ya dice quién no puede). */}
      {r.firman.filas.length > 0 && r.estado !== 'cerrado' && r.estado !== 'no_aprobado' && (
        <section className={TARJETA} aria-labelledby="quien-firma">
          <h2 id="quien-firma" className="font-display text-lg font-semibold text-gray-900">
            Quién firma
          </h2>
          <ul className="mt-4 space-y-2.5">
            {r.firman.filas.map((f) => (
              <li key={`${f.nombre}-${f.documento ?? ''}`} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-gray-50 px-4 py-3">
                <div className="min-w-0">
                  <p className="font-semibold text-gray-900">{f.nombre}</p>
                  {(f.papel || f.documento) && <p className="text-xs text-gray-600">{[f.papel, f.documento].filter(Boolean).join(' · ')}</p>}
                </div>
                <span className={cn('rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset', PASTILLA_TONO[f.tono])}>{f.estado}</span>
              </li>
            ))}
          </ul>
          {r.firman.nota && <p className="mt-3 text-sm text-gray-600">{r.firman.nota}</p>}
        </section>
      )}

      {r.pagos && (
        <section className={TARJETA} aria-labelledby="lo-que-paga">
          <h2 id="lo-que-paga" className="font-display text-lg font-semibold text-gray-900">
            {r.pagos.titulo}
          </h2>
          <dl className="mt-4 grid gap-4 sm:grid-cols-3">
            {r.pagos.filas.map((f) => (
              <div key={f.etiqueta}>
                <dt className="text-xs text-gray-600">
                  {f.etiqueta} ({f.detalle})
                </dt>
                <dd className="mt-0.5 font-display text-xl font-semibold tabular-nums text-gray-900">{f.valor}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      <DetallesDelEstudio resultado={r} abrir={docs} conCertificado={!!r.estudio_id && !!r.detalles.certificado} hrefCompleta={hrefCompleta} />

      {generar && (
        <GenerarContratoModal
          isOpen
          expedienteId={expedienteId}
          conComision={r.con_inmobiliaria}
          onClose={() => setGenerar(false)}
          onGenerated={() => {
            setGenerar(false)
            recargar()
          }}
          onEvaluacionVencida={() => {
            setGenerar(false)
            recargar()
          }}
        />
      )}
      <PortabilidadModal isOpen={portabilidad} onClose={() => setPortabilidad(false)} expedienteId={expedienteId} resultado={r} recargar={recargar} />
    </div>
  )
}

/** La tarjeta de arriba: etiqueta, resultado, cifras, por qué, lo que frena el contrato y la acción principal. */
function TarjetaPrincipal({
  expedienteId,
  resultado: r,
  puedeEditar,
  esPropietario,
  recargar,
  onGenerar,
  onPortabilidad,
  certificado,
}: {
  expedienteId: string
  resultado: IResultadoEstudio
  puedeEditar: boolean
  esPropietario: boolean
  recargar: () => void
  onGenerar: () => void
  onPortabilidad: () => void
  certificado: ReactNode
}) {
  const tarifa = useTarifaAlta(r.estudio_id, recargar)
  const [deshacer, setDeshacer] = useState(false)
  const elegida = r.tarifa_alta?.elegida ?? null

  const cifras: Array<{ etiqueta: string; valor: string; falta?: boolean; texto?: boolean }> = []
  if (r.canon.pedido_cop !== null) cifras.push({ etiqueta: r.sin_inmueble ? 'Canon solicitado' : 'Canon del inmueble', valor: pesos(r.canon.pedido_cop) })
  if (r.canon.falta_cop !== null) cifras.push({ etiqueta: 'Faltan', valor: pesos(r.canon.falta_cop), falta: true })
  if (r.inmueble?.direccion) cifras.push({ etiqueta: 'Inmueble', valor: [r.inmueble.direccion, r.inmueble.ciudad].filter(Boolean).join(', '), texto: true })

  const principal = (() => {
    const a = r.accion
    if (!a) {
      // El resultado venció y no hay contrato en firma: lo único que sigue es evaluar de nuevo.
      return r.vigencia.vencido && puedeEditar && r.estado !== 'cerrado' ? (
        <EvaluarEnEstudioNuevo expedienteId={expedienteId} conBorrador={!!r.contrato} sinInmueble={r.sin_inmueble} principal />
      ) : null
    }
    const clase = buttonClasses('accent', 'md', 'min-h-11 font-semibold')
    switch (a.tipo) {
      case 'continuar_contrato':
      case 'ver_contrato':
        return r.contrato ? (
          <Link href={rutaDelContrato(expedienteId, r.contrato)} className={clase}>
            <IconFileText size={16} aria-hidden="true" />
            {a.texto}
          </Link>
        ) : null
      case 'crear_contrato':
        if (!puedeEditar) return null
        // El asistente es de la inmobiliaria; sin él, el contrato se genera con el flujo anterior.
        if (r.contrato_con_asistente) {
          return esPropietario ? null : (
            // El asistente abre con el canon del botón (solo si el paso 1 no se guardó todavía).
            <Link href={`/expedientes/${expedienteId}/contrato${a.canon_cop ? `?canon=${a.canon_cop}` : ''}`} className={clase}>
              {a.texto}
            </Link>
          )
        }
        return (
          <button type="button" className={clase} onClick={onGenerar}>
            {a.texto}
          </button>
        )
      case 'vincular_inmueble':
        return puedeEditar && r.portabilidad ? (
          <button type="button" className={clase} onClick={onPortabilidad}>
            {a.texto}
          </button>
        ) : null
      case 'reevaluar': {
        const estudio = r.portabilidad?.estudio_id ?? r.estudio_id
        return puedeEditar && estudio && r.inmueble ? <ReevaluarCanon estudioId={estudio} inmuebleId={r.inmueble.id} onCambio={recargar} /> : null
      }
    }
  })()

  // «Alcanza hasta» lo ofrece en sus opciones y sin propiedad ya es la acción principal. Con un contrato (también
  // en borrador) la API no deja mover el estudio.
  const reasignar =
    r.estado === 'aprobado' && puedeEditar && r.portabilidad && !r.sin_inmueble && !r.contrato ? (
      <button type="button" className={buttonClasses('secondary', 'md', 'min-h-11')} onClick={onPortabilidad}>
        <IconBuilding2 size={16} aria-hidden="true" />
        Usar en otro inmueble
      </button>
    ) : null

  return (
    <section className={TARJETA} aria-labelledby="resultado-titulo">
      <span className={cn('inline-flex rounded-full px-3 py-1 text-xs font-semibold ring-1 ring-inset', PASTILLA_TONO[r.tono])}>{r.etiqueta}</span>
      <h1 id="resultado-titulo" className="mt-3 font-display text-2xl font-bold leading-tight text-gray-900 sm:text-4xl">
        {r.titulo}
      </h1>

      {cifras.length > 0 && (
        <dl className="mt-5 flex flex-wrap gap-x-10 gap-y-3">
          {cifras.map((c) => (
            <div key={c.etiqueta} className="min-w-0">
              <dt className="text-xs text-gray-600">{c.etiqueta}</dt>
              <dd
                className={cn(
                  'mt-0.5 tabular-nums',
                  c.texto ? 'text-sm font-semibold text-gray-900 sm:pt-1.5' : 'font-display text-xl font-bold sm:text-2xl',
                  c.falta ? 'text-coral-700' : !c.texto && 'text-gray-900',
                )}
              >
                {c.valor}
              </dd>
            </div>
          ))}
        </dl>
      )}

      {r.por_que && (
        <p className="mt-5 text-sm leading-relaxed text-gray-800 sm:text-base">
          <strong>Por qué:</strong> {r.por_que}
        </p>
      )}
      {r.nota && <p className="mt-3 text-sm leading-relaxed text-gray-800 sm:text-base">{r.nota}</p>}

      {/* §5.2: la tarifa elegida ya la dice el «Por qué»; aquí solo cómo deshacerla, sin otro recuadro. */}
      {elegida &&
        (elegida.puede_deshacer && puedeEditar ? (
          <button
            type="button"
            onClick={() => setDeshacer(true)}
            className="mt-1 min-h-10 text-sm font-semibold text-coral-800 underline underline-offset-2 hover:text-coral-900"
          >
            Deshacer la tarifa alta
          </button>
        ) : (
          elegida.motivo_no_deshacer && <p className="mt-2 text-sm text-gray-600">{elegida.motivo_no_deshacer}</p>
        ))}

      {/* §5.2: lo que frena el contrato es una línea más de la tarjeta, sin recuadro amarillo. */}
      {r.aviso && (
        <p role="status" className="mt-4 flex items-start gap-2 text-sm leading-relaxed text-gray-800 sm:text-base">
          <IconAlertTriangle size={16} className="mt-0.5 shrink-0 text-amber-600 sm:mt-1" aria-hidden="true" />
          {r.aviso}
        </p>
      )}

      {(principal || certificado || reasignar) && (
        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-start [&>*]:w-full sm:[&>*]:w-auto">
          {principal}
          {certificado}
          {reasignar}
        </div>
      )}

      <ConfirmDialog
        isOpen={deshacer}
        onClose={() => setDeshacer(false)}
        onConfirm={async () => {
          await tarifa.deshacer()
        }}
        title="Deshacer la tarifa alta"
        message="El estudio vuelve a su resultado de antes, con la tarifa mensual normal."
        confirmLabel="Deshacer"
        cancelLabel="Volver"
        isLoading={tarifa.ocupado}
      />
    </section>
  )
}

/** «Detalles del estudio», cerrado por defecto (§5.3-§5.4). */
function DetallesDelEstudio({
  resultado: r,
  abrir,
  conCertificado,
  hrefCompleta,
}: {
  resultado: IResultadoEstudio
  abrir: ReturnType<typeof useDocumentosResultado>
  conCertificado: boolean
  hrefCompleta: string
}) {
  const d = r.detalles
  const fila = (etiqueta: string, valor: string | null) =>
    valor ? (
      <div key={etiqueta} className="flex flex-col gap-0.5 sm:flex-row sm:gap-3">
        <dt className="text-gray-600 sm:w-48 sm:shrink-0">{etiqueta}</dt>
        <dd className="text-gray-900">{valor}</dd>
      </div>
    ) : null

  return (
    <details className={cn(TARJETA, 'group p-0 sm:p-0')}>
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-2 rounded-2xl px-5 font-display text-base font-semibold text-gray-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 sm:px-7 [&::-webkit-details-marker]:hidden">
        <IconChevronRight size={16} aria-hidden="true" className="shrink-0 transition-transform group-open:rotate-90" />
        Detalles del estudio
      </summary>
      <div className="space-y-5 border-t border-gray-100 px-5 pb-6 pt-4 text-sm sm:px-7">
        <dl className="space-y-2">
          {fila('Solicitado por', d.solicitado_por)}
          {fila('Creado', fechaLarga(d.creado))}
          {fila('Resultado', fechaLarga(d.resultado_en))}
          {d.cambios && fila('Cambios de persona', `${d.cambios.usadas} de ${d.cambios.maximo}`)}
        </dl>

        {d.autorizaciones.length > 0 && (
          <div>
            <h3 className="font-semibold text-gray-900">Autorizaciones</h3>
            <ul className="mt-2 divide-y divide-gray-100">
              {d.autorizaciones.map((a) => (
                <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <p className="text-gray-800">
                    {a.nombre}
                    {a.papel ? ` · ${a.papel}` : ''} · autorizó el {fechaLarga(a.autorizado_en)}
                  </p>
                  <button
                    type="button"
                    onClick={() => void abrir.autorizacion(a.id)}
                    disabled={abrir.abriendo === a.id}
                    aria-busy={abrir.abriendo === a.id || undefined}
                    className={buttonClasses('secondary', 'sm', 'min-h-10')}
                  >
                    {abrir.abriendo === a.id ? <IconLoader size={14} className="animate-spin" aria-hidden="true" /> : <IconFileText size={14} aria-hidden="true" />}
                    Ver PDF<span className="sr-only"> de la autorización de {a.nombre} (se abre en una pestaña nueva)</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        {d.certificado && (
          <div>
            <h3 className="font-semibold text-gray-900">Certificado</h3>
            <dl className="mt-2 space-y-2">
              {fila('Código', d.certificado.codigo)}
              {fila('Emitido', fechaLarga(d.certificado.emitido))}
              {fila('Vence', fechaLarga(d.certificado.vence))}
            </dl>
            {conCertificado && r.estado === 'aprobado' && (
              <button
                type="button"
                onClick={() => void abrir.certificado(r.estudio_id as string)}
                disabled={abrir.abriendo === 'certificado'}
                className={buttonClasses('secondary', 'sm', 'mt-3 min-h-10')}
              >
                <IconDownload size={14} aria-hidden="true" />
                Descargar certificado
              </button>
            )}
          </div>
        )}

        <p className="border-t border-gray-100 pt-4">
          <Link href={hrefCompleta} className="inline-flex min-h-10 items-center font-semibold text-primary-700 underline underline-offset-2 hover:text-primary-800">
            Ver el estudio completo: documentos, visitas e historial
          </Link>
        </p>
      </div>
    </details>
  )
}
