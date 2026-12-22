/**
 * Admin de plataforma: gestión de miembros de CUALQUIER inmobiliaria.
 * Lista las organizaciones y, al expandir una, permite cambiar el rol de sus
 * miembros (promover a co-titular, degradar, sólo lectura) o revocarlos.
 * Reutiliza /api/v1/admin/inmobiliarias (rol administrador).
 */

'use client'

import { useEffect, useState, useCallback } from 'react'
import { toast } from 'sonner'
import { PageHeader, ConfirmDialog } from '@/components/ui'
import {
  IconUsers,
  IconLoader,
  IconShield,
  IconUser,
  IconEye,
  IconTrash,
  IconChevronDown,
  IconChevronRight,
  IconRefresh,
} from '@/components/icons'
import {
  adminActualizarConvenio,
  adminCambiarContratosSinMatricula,
  adminCambiarInventarios,
  adminListBeneficios,
  adminListInmobiliarias,
  adminListMiembros,
  adminCambiarRolMiembro,
  adminRevocarMiembro,
  type AutorizacionSinMatricula,
  type InmobiliariaAdmin,
  type PilotoInventarios,
  type AdminMiembrosResponse,
  type BeneficiosResponse,
  type Miembro,
  type ModalidadFianza,
  type RolMiembro,
} from '@/services/miembrosService'
import { formatCurrency, formatDate } from '@/lib/constants'
import { Skeleton, SkeletonText } from '@/components/ui/Skeleton'
import { AccesoNubyAdmin } from '@/components/integraciones/AccesoNubyAdmin'
import {
  AUTORIZACION_CAMBIO_EN_OTRA_SESION,
  AUTORIZACION_CAMBIO_SIN_RELEER,
  RESUMEN_SIN_MATRICULA_AUTORIZADA,
  SIN_MATRICULA_ORG_CERRADA,
  avisoCambioSinMatricula,
  estadoAutorizacionSinMatricula,
  mensajeCambioSinMatricula,
  puedeCambiarSinMatricula,
} from '@/lib/matriculaArrendador'
import {
  INVENTARIOS_CAMBIO_EN_OTRA_SESION,
  INVENTARIOS_CAMBIO_FALLIDO,
  INVENTARIOS_CAMBIO_SIN_RELEER,
  INVENTARIOS_ORG_CERRADA,
  RESUMEN_INVENTARIOS_ENCENDIDOS,
  accionPilotoInventarios,
  avisoPilotoInventarios,
  dialogoPilotoInventarios,
  estadoPilotoInventarios,
} from '@/lib/inventario/acceso'
import { RESUMEN_NUBY_ENCENDIDA } from '@/lib/integracionNuby'

const MODALIDAD_LABEL: Record<ModalidadFianza, string> = {
  trasladada: 'Trasladada (la paga el arrendatario)',
  tradicional: 'Tradicional (la asume la inmobiliaria)',
}

/**
 * Convenio de Cofianza con la inmobiliaria (Contratos V3 §7.2): la modalidad de
 * la fianza que el asistente de contratos le presenta preseleccionada. La
 * inmobiliaria la puede cambiar contrato por contrato.
 */
function ConvenioPanel({ org, onGuardado }: { org: InmobiliariaAdmin; onGuardado: (m: ModalidadFianza | null) => void }) {
  const actual = org.modalidad_fianza_defecto ?? null
  const [valor, setValor] = useState<ModalidadFianza | ''>(actual ?? '')
  const [guardando, setGuardando] = useState(false)
  const cambio = (valor || null) !== actual

  const guardar = async () => {
    setGuardando(true)
    try {
      const r = await adminActualizarConvenio(org.id, valor || null)
      onGuardado(r.modalidad_fianza_defecto)
      toast.success('Convenio guardado. Aplica a los contratos que se inicien desde ahora.')
    } catch (err: unknown) {
      toast.error((err as { message?: string }).message || 'No se pudo guardar el convenio')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <div className="px-4 sm:px-5 py-4 border-b border-gray-100 bg-gray-50/60">
      <label htmlFor={`convenio-${org.id}`} className="block text-sm font-medium text-gray-900">
        Modalidad de la fianza por defecto
      </label>
      <p className="mt-0.5 text-xs text-gray-500">
        La que fija el convenio con esta inmobiliaria. Sale preseleccionada al crear un contrato y se puede cambiar en cada uno.
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <select
          id={`convenio-${org.id}`}
          value={valor}
          onChange={(e) => setValor(e.target.value as ModalidadFianza | '')}
          disabled={guardando}
          className="min-w-0 flex-1 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 sm:flex-none"
        >
          <option value="">Sin modalidad por defecto</option>
          <option value="trasladada">{MODALIDAD_LABEL.trasladada}</option>
          <option value="tradicional">{MODALIDAD_LABEL.tradicional}</option>
        </select>
        <button
          type="button"
          onClick={guardar}
          disabled={!cambio || guardando}
          className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-primary-700 px-4 py-2 text-sm font-medium text-white hover:bg-primary-800 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {guardando && <IconLoader size={14} className="animate-spin" />}
          Guardar
        </button>
      </div>
    </div>
  )
}

/**
 * Contratos sin matrícula de arrendador (pedido de Gerencia del 30-nov-2026): Cofianza autoriza a una inmobiliaria
 * sin matrícula (p. ej. una fundación que arrienda) a generar contratos con la matrícula pendiente. Solo el
 * administrador; queda en la bitácora. Los contratos ya generados no cambian.
 */
function SinMatriculaPanel({
  org,
  onGuardado,
  onRecargar,
}: {
  org: InmobiliariaAdmin
  onGuardado: (a: AutorizacionSinMatricula) => void
  /** Vuelve a leer las inmobiliarias sin esqueletos (el interruptor no se desmonta y conserva el foco); null si falla. */
  onRecargar: () => Promise<InmobiliariaAdmin[] | null>
}) {
  const autorizada = org.contratos_sin_matricula === true
  // Sin poder leer la autorización no se ofrece cambiarla (no se sabe cómo está).
  const noLeida = org.contratos_sin_matricula_no_leida === true
  // Cerrada: la API no la autoriza (409 INMOBILIARIA_CERRADA). Se ve cómo está, sin poder cambiarla.
  const cerrada = !noLeida && !puedeCambiarSinMatricula(org)
  const [confirmar, setConfirmar] = useState(false)
  const [guardando, setGuardando] = useState(false)

  const cambiar = async () => {
    setGuardando(true)
    try {
      const r = await adminCambiarContratosSinMatricula(org.id, !autorizada)
      onGuardado(r)
      toast.success(avisoCambioSinMatricula(org.nombre, r.contratos_sin_matricula === true))
    } catch (err: unknown) {
      // Otro administrador la cambió entre tanto: se muestra cómo quedó, sin recargar la página con esqueletos.
      if ((err as { code?: string }).code === 'SIN_MATRICULA_CAMBIADA') {
        // El aviso dice lo que de verdad se ve: solo «ya se muestra» si la relectura trajo la autorización.
        const releida = (await onRecargar())?.find((x) => x.id === org.id)
        toast.error(releida && !releida.contratos_sin_matricula_no_leida ? AUTORIZACION_CAMBIO_EN_OTRA_SESION : AUTORIZACION_CAMBIO_SIN_RELEER)
      } else {
        toast.error((err as { message?: string }).message || 'No se pudo cambiar la autorización')
        // Se cerró entre tanto: al releer, el interruptor queda desactivado con su explicación.
        if ((err as { code?: string }).code === 'INMOBILIARIA_CERRADA') void onRecargar()
      }
    } finally {
      setGuardando(false)
    }
  }

  return (
    <div className="px-4 sm:px-5 py-4 border-b border-gray-100">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p id={`sin-matricula-${org.id}`} className="text-sm font-medium text-gray-900">
            Contratos sin matrícula de arrendador
          </p>
          <p
            id={`sin-matricula-estado-${org.id}`}
            role={noLeida ? 'alert' : undefined}
            className={`mt-0.5 text-xs ${noLeida ? 'text-red-700' : 'text-gray-500'}`}
          >
            {estadoAutorizacionSinMatricula(org, formatDate)}
          </p>
          {cerrada && (
            <p id={`sin-matricula-cerrada-${org.id}`} className="mt-1 text-xs text-gray-600">
              {SIN_MATRICULA_ORG_CERRADA}
            </p>
          )}
        </div>
        {/* Área de toque de 40 px (p-2 -m-2) alrededor del interruptor de 24 px. Sin poder leer la autorización no
            se muestra (apagado se confundiría con «No autorizada»). Cerrada: aria-disabled y no disabled, para que
            el teclado lo alcance y el lector anuncie que está desactivado y por qué (aria-describedby); el clic y
            Enter/Espacio no hacen nada. */}
        {!noLeida && (
          <button
            type="button"
            role="switch"
            aria-checked={autorizada}
            aria-labelledby={`sin-matricula-${org.id}`}
            aria-describedby={`sin-matricula-estado-${org.id}${cerrada ? ` sin-matricula-cerrada-${org.id}` : ''}`}
            aria-disabled={cerrada || undefined}
            disabled={guardando}
            onClick={() => {
              if (!cerrada) setConfirmar(true)
            }}
            className="-m-2 flex-shrink-0 rounded-full p-2 disabled:cursor-not-allowed disabled:opacity-50 aria-disabled:cursor-not-allowed"
          >
            {/* Cerrada: se atenúa el interruptor y no el botón, para que el anillo de foco se vea completo. */}
            <span
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${autorizada ? 'bg-primary-600' : 'bg-gray-300'}${cerrada ? ' opacity-50' : ''}`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${autorizada ? 'translate-x-6' : 'translate-x-1'}`}
              />
            </span>
          </button>
        )}
      </div>
      <ConfirmDialog
        isOpen={confirmar}
        onClose={() => setConfirmar(false)}
        onConfirm={cambiar}
        title={autorizada ? '¿Quitar la autorización de contratos sin matrícula?' : '¿Autorizar contratos sin matrícula?'}
        message={
          <div className="space-y-2">
            {mensajeCambioSinMatricula(org.nombre, autorizada).map((parrafo) => (
              <p key={parrafo}>{parrafo}</p>
            ))}
          </div>
        }
        confirmLabel={autorizada ? 'Quitar la autorización' : 'Autorizar'}
        variant={autorizada ? 'danger' : 'default'}
        isLoading={guardando}
      />
    </div>
  )
}

/**
 * Piloto del módulo de inventario: Cofianza lo enciende inmobiliaria por inmobiliaria. Solo el administrador; queda en
 * la bitácora. Apagarlo no corta las firmas en curso ni borra los inventarios hechos. A una cerrada no se le enciende
 * (409 INMOBILIARIA_CERRADA); si lo tiene encendido, sí se puede apagar.
 */
function InventariosPanel({
  org,
  onGuardado,
  onRecargar,
}: {
  org: InmobiliariaAdmin
  onGuardado: (p: PilotoInventarios) => void
  /** Vuelve a leer las inmobiliarias sin esqueletos; null si falla. */
  onRecargar: () => Promise<InmobiliariaAdmin[] | null>
}) {
  const encendido = org.inventario_habilitado === true
  // Sin poder leerlo no se ofrece cambiarlo (no se sabe cómo está).
  const noLeido = org.inventario_habilitado_no_leido === true
  const accion = accionPilotoInventarios(org)
  const cerradaSinEncender = !noLeido && !encendido && org.estado === 'cerrada'
  // Lo que se confirma (true = encender), fijado al abrir: el diálogo no cambia de texto al guardar mientras se cierra.
  const [confirmar, setConfirmar] = useState<boolean | null>(null)
  const [guardando, setGuardando] = useState(false)
  const encender = confirmar ?? !encendido
  const dialogo = dialogoPilotoInventarios(org.nombre, encender)

  const cambiar = async () => {
    setGuardando(true)
    try {
      const r = await adminCambiarInventarios(org.id, encender)
      onGuardado(r)
      toast.success(avisoPilotoInventarios(org.nombre, r.inventario_habilitado === true))
    } catch (err: unknown) {
      const code = (err as { code?: string }).code
      // Otro administrador lo cambió entre tanto: se muestra cómo quedó, sin recargar la página con esqueletos.
      if (code === 'INVENTARIO_PILOTO_CAMBIADO') {
        const releida = (await onRecargar())?.find((x) => x.id === org.id)
        toast.error(releida && !releida.inventario_habilitado_no_leido ? INVENTARIOS_CAMBIO_EN_OTRA_SESION : INVENTARIOS_CAMBIO_SIN_RELEER)
      } else {
        toast.error((err as { message?: string }).message || INVENTARIOS_CAMBIO_FALLIDO)
        // Se cerró entre tanto: al releer, ya no se ofrece encenderlos.
        if (code === 'INMOBILIARIA_CERRADA') void onRecargar()
      }
    } finally {
      setGuardando(false)
    }
  }

  return (
    <div className="px-4 sm:px-5 py-4 border-b border-gray-100">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
        <div className="min-w-0">
          <p className="text-sm font-medium text-gray-900">Inventarios</p>
          <p role={noLeido ? 'alert' : undefined} className={`mt-0.5 text-xs ${noLeido ? 'text-red-700' : 'text-gray-500'}`}>
            {estadoPilotoInventarios(org, formatDate)}
          </p>
          {cerradaSinEncender && <p className="mt-1 text-xs text-gray-600">{INVENTARIOS_ORG_CERRADA}</p>}
        </div>
        {accion && (
          <button
            type="button"
            onClick={() => setConfirmar(accion === 'encender')}
            disabled={guardando}
            className={
              accion === 'encender'
                ? 'inline-flex min-h-10 flex-shrink-0 items-center justify-center gap-2 self-start rounded-lg bg-primary-700 px-4 py-2 text-sm font-medium text-white hover:bg-primary-800 disabled:cursor-not-allowed disabled:opacity-50'
                : 'inline-flex min-h-10 flex-shrink-0 items-center justify-center gap-2 self-start rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50'
            }
          >
            {guardando && <IconLoader size={14} className="animate-spin" />}
            {accion === 'encender' ? 'Encender inventarios' : 'Apagar inventarios'}
          </button>
        )}
      </div>
      <ConfirmDialog
        isOpen={confirmar !== null}
        onClose={() => setConfirmar(null)}
        onConfirm={cambiar}
        title={dialogo.titulo}
        message={dialogo.mensaje}
        confirmLabel={encender ? 'Encender inventarios' : 'Apagar inventarios'}
        variant={encender ? 'default' : 'danger'}
        isLoading={guardando}
      />
    </div>
  )
}

/**
 * Adenda de precios §4.3: beneficio del 50 % en modalidad Tradicional,
 * acumulado sin liquidar hasta que la Gerencia General defina la forma de pago.
 * Solo lectura; la inmobiliaria no lo ve.
 */
function BeneficioPanel({ orgId }: { orgId: string }) {
  const [data, setData] = useState<BeneficiosResponse | null>(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    adminListBeneficios(orgId)
      .then(setData)
      .catch(() => setError(true))
  }, [orgId])

  if (error) return <p className="px-4 sm:px-5 py-3 text-xs text-red-700 border-b border-gray-100">No se pudo cargar el beneficio acumulado.</p>
  if (!data)
    return (
      <div aria-hidden="true" className="px-4 sm:px-5 py-4 border-b border-gray-100">
        <Skeleton className="h-4 w-2/3" />
      </div>
    )
  const total = data.totales[0]?.total_cop ?? 0

  return (
    <div className="px-4 sm:px-5 py-4 border-b border-gray-100">
      <p className="text-sm font-medium text-gray-900">Beneficio Tradicional acumulado: {formatCurrency(total)}</p>
      <p className="mt-0.5 text-xs text-gray-500">
        Porcentaje de calibración sobre lo pagado por cada estudio, sin IVA, cuando el contrato en modalidad Tradicional queda vigente. Sin liquidar: la forma de pago está pendiente.
      </p>
      {data.detalle.length > 0 && (
        <div className="mt-2 overflow-x-auto">
          <table className="min-w-full text-xs">
            <thead className="text-left text-gray-500">
              <tr>
                <th className="py-1 pr-3 font-medium">Estudio</th>
                <th className="py-1 pr-3 font-medium">Contrato</th>
                <th className="py-1 pr-3 font-medium">Base</th>
                <th className="py-1 pr-3 font-medium">Beneficio</th>
                <th className="py-1 pr-3 font-medium">Causado</th>
              </tr>
            </thead>
            <tbody className="text-gray-700">
              {data.detalle.map((b) => (
                <tr key={b.id} className="border-t border-gray-100">
                  <td className="py-1 pr-3">{b.expediente_numero ?? '—'}</td>
                  <td className="py-1 pr-3">{b.contrato_numero ?? '—'}</td>
                  <td className="py-1 pr-3">
                    {formatCurrency(b.base_cop)} {b.origen === 'credito' ? '(paquete)' : '(pago directo)'}
                    {b.compra_contracargada && <span className="ml-1 text-amber-700">· compra contracargada</span>}
                  </td>
                  <td className="py-1 pr-3">{formatCurrency(b.valor_cop)}</td>
                  <td className="py-1 pr-3">{formatDate(b.causado_en)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

const ROL_LABEL: Record<RolMiembro, string> = {
  owner: 'Titular',
  miembro: 'Miembro',
  solo_lectura: 'Solo lectura',
}

function RolBadge({ rol }: { rol: RolMiembro }) {
  if (rol === 'owner') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-primary-700 bg-primary-50 px-2 py-0.5 rounded-full">
        <IconShield size={12} />
        Titular
      </span>
    )
  }
  if (rol === 'solo_lectura') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-gray-600 bg-gray-100 px-2 py-0.5 rounded-full">
        <IconEye size={12} />
        Solo lectura
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 bg-blue-50 px-2 py-0.5 rounded-full">
      <IconUser size={12} />
      Miembro
    </span>
  )
}

function MiembrosPanel({ orgId }: { orgId: string }) {
  const [data, setData] = useState<AdminMiembrosResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [revocarTarget, setRevocarTarget] = useState<Miembro | null>(null)
  // Cambio de rol pendiente de confirmar (antes se aplicaba al instante, incluso «Titular»).
  const [rolTarget, setRolTarget] = useState<{ m: Miembro; rol: RolMiembro } | null>(null)
  const [errorCarga, setErrorCarga] = useState(false)

  const cargar = useCallback(async () => {
    try {
      const res = await adminListMiembros(orgId)
      setData(res)
      setErrorCarga(false)
    } catch {
      setErrorCarga(true)
    } finally {
      setLoading(false)
    }
  }, [orgId])

  useEffect(() => {
    cargar()
  }, [cargar])

  const doCambiarRol = async (m: Miembro, nuevoRol: RolMiembro) => {
    setBusyId(m.id)
    try {
      await adminCambiarRolMiembro(orgId, m.id, nuevoRol)
      toast.success(`Rol actualizado a ${ROL_LABEL[nuevoRol]}`)
      await cargar()
    } catch (err: unknown) {
      toast.error((err as { message?: string }).message || 'No se pudo cambiar el rol')
    } finally {
      setBusyId(null)
    }
  }

  const doRevocar = async (m: Miembro) => {
    setBusyId(m.id)
    try {
      await adminRevocarMiembro(orgId, m.id)
      toast.success('Miembro removido')
      await cargar()
    } catch (err: unknown) {
      toast.error((err as { message?: string }).message || 'No se pudo revocar')
    } finally {
      setBusyId(null)
    }
  }

  if (loading) {
    return (
      <div role="status" aria-live="polite" className="px-4 sm:px-5 py-4">
        <span className="sr-only">Cargando miembros…</span>
        <SkeletonText lineas={3} />
      </div>
    )
  }
  if (errorCarga && !data) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
        <p className="text-sm text-red-700">No se pudieron cargar los miembros.</p>
        <button
          type="button"
          onClick={() => {
            setLoading(true)
            void cargar()
          }}
          className="inline-flex items-center gap-2 rounded-lg border border-red-300 bg-white px-3 py-1.5 text-sm font-medium text-red-700 hover:bg-red-50"
        >
          <IconRefresh size={14} /> Reintentar
        </button>
      </div>
    )
  }
  if (!data || data.miembros.length === 0) {
    return <p className="px-5 py-4 text-sm text-gray-500">Sin miembros.</p>
  }

  return (
    <>
    <ul className="divide-y divide-gray-100 bg-gray-50/50">
      {data.miembros.map((m) => (
        <li key={m.id} className="px-4 sm:px-5 py-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <p className="text-sm font-medium text-gray-900 break-all">
                {m.nombre ? `${m.nombre} ${m.apellido ?? ''}`.trim() : m.email}
              </p>
              <RolBadge rol={m.rol_miembro} />
              {m.estado === 'invitado' && (
                <span className="text-xs text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full">Pendiente</span>
              )}
            </div>
            {m.nombre && m.email && <p className="text-xs text-gray-500 break-all">{m.email}</p>}
          </div>

          {m.estado === 'activo' && (
            <div className="flex items-center gap-2 flex-shrink-0">
              <select
                value={m.rol_miembro}
                disabled={busyId === m.id}
                onChange={(e) => {
                  const rol = e.target.value as RolMiembro
                  if (rol !== m.rol_miembro) setRolTarget({ m, rol })
                }}
                title="Cambiar rol"
                aria-label={`Rol de ${m.nombre || m.email}`}
                className="text-sm border border-gray-300 rounded-lg px-2 py-2 bg-white focus:ring-2 focus:ring-primary-500 focus:border-primary-500 disabled:opacity-50"
              >
                <option value="owner">Titular</option>
                <option value="miembro">Miembro</option>
                <option value="solo_lectura">Solo lectura</option>
              </select>
              <button
                onClick={() => setRevocarTarget(m)}
                disabled={busyId === m.id}
                title="Quitar miembro"
                aria-label={`Quitar a ${m.nombre || m.email}`}
                className="p-2.5 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded-lg disabled:opacity-50"
              >
                <IconTrash size={16} />
              </button>
            </div>
          )}
        </li>
      ))}
    </ul>
    <ConfirmDialog
      isOpen={!!rolTarget}
      onClose={() => setRolTarget(null)}
      onConfirm={async () => {
        if (rolTarget) await doCambiarRol(rolTarget.m, rolTarget.rol)
      }}
      title={`Cambiar el rol a ${rolTarget ? ROL_LABEL[rolTarget.rol] : ''}`}
      message={`${rolTarget?.m.nombre || rolTarget?.m.email || 'Este miembro'} pasará a ${rolTarget ? ROL_LABEL[rolTarget.rol] : ''} en esta inmobiliaria.`}
      confirmLabel="Cambiar rol"
      isLoading={!!rolTarget && busyId === rolTarget.m.id}
    />
    <ConfirmDialog
      isOpen={!!revocarTarget}
      onClose={() => setRevocarTarget(null)}
      onConfirm={async () => {
        if (revocarTarget) await doRevocar(revocarTarget)
      }}
      title="Quitar miembro"
      message={`¿Quitar a ${revocarTarget?.nombre || revocarTarget?.email || 'este miembro'} de la inmobiliaria? Perderá el acceso a la cartera.`}
      confirmLabel="Quitar"
      variant="danger"
      isLoading={!!revocarTarget && busyId === revocarTarget.id}
    />
    </>
  )
}

export default function AdminInmobiliariasPage() {
  const [orgs, setOrgs] = useState<InmobiliariaAdmin[]>([])
  const [loading, setLoading] = useState(true)
  const [abierta, setAbierta] = useState<string | null>(null)
  const [errorCarga, setErrorCarga] = useState(false)

  const cargarOrgs = useCallback(async () => {
    setLoading(true)
    try {
      setOrgs(await adminListInmobiliarias())
      setErrorCarga(false)
    } catch {
      setErrorCarga(true)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void cargarOrgs()
  }, [cargarOrgs])

  // Relectura sin esqueletos (p. ej. tras un 409): los paneles abiertos no se desmontan y el foco se conserva.
  const recargarOrgs = useCallback(async (): Promise<InmobiliariaAdmin[] | null> => {
    try {
      const lista = await adminListInmobiliarias()
      setOrgs(lista)
      return lista
    } catch {
      // Sin la relectura queda lo que se ve; el aviso le pide recargar la página.
      return null
    }
  }, [])

  return (
    <div className="max-w-4xl mx-auto">
      <PageHeader
        title="Miembros de inmobiliarias"
        subtitle="Gestione el convenio, la autorización de contratos sin matrícula de arrendador, los inventarios, la conexión con nuby, los miembros y los titulares de cada organización aliada."
      />

      {loading ? (
        <div role="status" aria-live="polite" className="space-y-3">
          <span className="sr-only">Cargando inmobiliarias…</span>
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="space-y-2 rounded-xl border border-gray-200 bg-white px-4 py-4 sm:px-5">
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-3 w-3/4" />
            </div>
          ))}
        </div>
      ) : errorCarga ? (
        <div className="bg-white rounded-xl shadow-sm border border-red-200 p-8 text-center">
          <p className="text-sm text-red-700 mb-3">No se pudieron cargar las inmobiliarias.</p>
          <button
            type="button"
            onClick={() => void cargarOrgs()}
            className="inline-flex items-center gap-2 rounded-lg border border-red-300 bg-white px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-50"
          >
            <IconRefresh size={16} /> Reintentar
          </button>
        </div>
      ) : orgs.length === 0 ? (
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-8 text-center">
          <IconUsers size={32} className="text-gray-500 mx-auto mb-3" />
          <p className="text-sm text-gray-600">No hay inmobiliarias registradas todavía.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {orgs.map((o) => {
            const open = abierta === o.id
            return (
              <div key={o.id} className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
                <button
                  onClick={() => setAbierta(open ? null : o.id)}
                  aria-expanded={open}
                  className="w-full px-4 sm:px-5 py-4 flex items-center justify-between gap-4 text-left hover:bg-gray-50"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-gray-900 truncate">{o.nombre}</p>
                    {/* En pantallas angostas se recorta el nombre del titular, nunca los conteos ni el estado
                        («cerrada»). El espacio duro (\u00a0) se conserva al inicio del segundo tramo. */}
                    <p className="flex text-xs text-gray-500">
                      <span className="truncate">Titular: {o.owner_nombre || '—'}</span>
                      <span className="shrink-0 whitespace-nowrap">
                        {`\u00a0· ${o.miembros_activos} activos`}
                        {o.invitaciones_pendientes > 0 && ` · ${o.invitaciones_pendientes} pendientes`}
                        {o.estado !== 'activa' && ` · ${o.estado}`}
                      </span>
                    </p>
                    {/* 1.6: dato de conversión — de qué afianzadora/aseguradora vienen. */}
                    {o.afianzadora_tipo && o.afianzadora_tipo !== 'ninguna' ? (
                      <p className="text-xs text-gray-500 truncate">
                        Venía de: {o.afianzadora_actual || 'sin nombre'} ({o.afianzadora_tipo})
                      </p>
                    ) : o.afianzadora_tipo === 'ninguna' ? (
                      <p className="text-xs text-gray-500 truncate">Sin afianzadora previa</p>
                    ) : null}
                    {o.modalidad_fianza_defecto && (
                      <p className="text-xs text-gray-500 truncate">
                        Fianza por defecto: {MODALIDAD_LABEL[o.modalidad_fianza_defecto]}
                      </p>
                    )}
                    {o.contratos_sin_matricula && (
                      <p className="text-xs text-gray-500 truncate">{RESUMEN_SIN_MATRICULA_AUTORIZADA}</p>
                    )}
                    {o.inventario_habilitado && (
                      <p className="text-xs text-gray-500 truncate">{RESUMEN_INVENTARIOS_ENCENDIDOS}</p>
                    )}
                    {o.nuby_habilitado && <p className="text-xs text-gray-500 truncate">{RESUMEN_NUBY_ENCENDIDA}</p>}
                  </div>
                  {open ? (
                    <IconChevronDown size={18} className="text-gray-500 flex-shrink-0" />
                  ) : (
                    <IconChevronRight size={18} className="text-gray-500 flex-shrink-0" />
                  )}
                </button>
                {open && (
                  <div className="border-t border-gray-200">
                    <ConvenioPanel
                      org={o}
                      onGuardado={(m) =>
                        setOrgs((xs) => xs.map((x) => (x.id === o.id ? { ...x, modalidad_fianza_defecto: m } : x)))
                      }
                    />
                    <SinMatriculaPanel
                      org={o}
                      onGuardado={(a) => setOrgs((xs) => xs.map((x) => (x.id === o.id ? { ...x, ...a } : x)))}
                      onRecargar={recargarOrgs}
                    />
                    <InventariosPanel
                      org={o}
                      onGuardado={(p) => setOrgs((xs) => xs.map((x) => (x.id === o.id ? { ...x, ...p } : x)))}
                      onRecargar={recargarOrgs}
                    />
                    <AccesoNubyAdmin
                      org={o}
                      onGuardado={(p) => setOrgs((xs) => xs.map((x) => (x.id === o.id ? { ...x, ...p } : x)))}
                      onRecargar={recargarOrgs}
                    />
                    <BeneficioPanel orgId={o.id} />
                    <MiembrosPanel orgId={o.id} />
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
