/**
 * Gestión de perfiles aliados (Inmobiliarias / Propietarios) — admin.
 * Lista agregada (contratos/canon/mora) desde dashboardService + CRUD real
 * reutilizando userService (crear/editar/activar/desactivar) y UserForm.
 *
 * Un solo componente parametrizado por `rol` sirve a /inmobiliarias y
 * /propietarios.
 *
 * La lista se adapta al ancho que de verdad tiene (container query, no el de
 * la ventana: el menú lateral abierto o cerrado cambia el espacio): tabla
 * desde 56rem, con los textos de los botones desde 64rem; debajo, una tarjeta
 * por aliado (dos columnas desde 42rem).
 */

'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import {
  money,
  moneyCompact,
  fechaCorta,
  SeccionEstado,
  SeccionHeader,
  KpiRow,
  Kpi,
  Chip,
  FiltroBar,
  FiltroSelect,
  Tabla,
  Td,
} from '@/components/dashboard/secciones/_shared'
import {
  IconBuilding2,
  IconUserCheck,
  IconDollarSign,
  IconAlertTriangle,
  IconPlus,
  IconSearch,
  IconPencil,
  IconPower,
  IconPhone,
  IconUser,
  IconEye,
  IconLayoutDashboard,
} from '@/components/icons'
import { UserForm } from '@/components/users'
import { ConfirmDialog } from '@/components/ui'
import { PerfilDetalleModal } from '@/components/dashboard/secciones/PerfilDetalleModal'
import { dashboardService } from '@/services/dashboardService'
import { userService } from '@/services/userService'
import { ApiClientError } from '@/lib/api'
import { normalizarTexto } from '@/lib/filtrosExpedientes'
import { verPanelService } from '@/services/verPanelService'
import type { IUserFormData, IUserProfile, UserRole } from '@/types/user'

// Forma común de fila (InmobiliariaRow y PropietarioRow encajan).
interface PerfilRow {
  id: string
  nombre: string
  nit?: string | null
  contacto?: string | null
  cedula?: string | null
  telefono: string | null
  ciudad?: string | null
  estado: string
  desde: string
  contratosActivos: number
  canonTotal: number
  moraActivaCount: number
  estudios?: { comprados: number; usados: number; disponibles: number; ultimaCompra: string | null }
  estudiosPagados?: number
  ultimoPagoEstudio?: string | null
}

interface Props {
  rol: Extract<UserRole, 'inmobiliaria' | 'propietario'>
}

/** Inicial para el avatar (primera letra alfanumérica del nombre). */
const inicial = (nombre: string) => {
  const c = nombre.trim().charAt(0).toUpperCase()
  return c || '?'
}

/** «1 contrato» / «2 contratos». */
const contar = (n: number, uno: string, varios: string) => `${n.toLocaleString('es-CO')} ${n === 1 ? uno : varios}`

/** Número marcable desde el celular: solo dígitos y el «+». */
const telHref = (tel: string) => `tel:${tel.replace(/[^\d+]/g, '')}`

/** Textos que cambian con el género del rol (la inmobiliaria / el propietario). */
function textosRol(esInmobiliaria: boolean) {
  const a = esInmobiliaria ? 'a' : 'o'
  return {
    activo: `Activ${a}`,
    inactivo: `Inactiv${a}`,
    activos: `activ${a}s`,
    afiliado: `Afiliad${a} desde`,
    creado: `cread${a}`,
    reactivar: `hasta que usted l${a} reactive`,
  }
}

type Textos = ReturnType<typeof textosRol>

const BTN_FILA =
  'inline-flex h-8 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-ink-200 bg-white px-2.5 text-xs font-semibold text-ink-700 transition-colors hover:border-primary-400 hover:text-primary-600 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary-600/20'

const BTN_PELIGRO = 'hover:border-red-400 hover:text-red-600'

export function GestionPerfilesPage({ rol }: Props) {
  const esInmobiliaria = rol === 'inmobiliaria'
  const t = textosRol(esInmobiliaria)
  const singular = esInmobiliaria ? 'inmobiliaria' : 'propietario'
  const titulo = esInmobiliaria ? 'Inmobiliarias' : 'Propietarios'
  const subtitulo = esInmobiliaria
    ? 'Aliados inmobiliarios: portafolio, canon y estado de cuenta.'
    : 'Propietarios directos: portafolio, canon y estado de cuenta.'
  const labelNuevo = esInmobiliaria ? 'Nueva inmobiliaria' : 'Nuevo propietario'

  const [rows, setRows] = useState<PerfilRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [estado, setEstado] = useState('todos')
  const [ciudad, setCiudad] = useState('todas')
  const [busqueda, setBusqueda] = useState('')

  // Modal de crear/editar
  const [formOpen, setFormOpen] = useState(false)
  const [formMode, setFormMode] = useState<'create' | 'edit'>('create')
  const [editUser, setEditUser] = useState<IUserProfile | null>(null)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  // Confirm activar/desactivar
  const [confirmTarget, setConfirmTarget] = useState<PerfilRow | null>(null)
  const [confirmLoading, setConfirmLoading] = useState(false)

  // Drawer de detalle 360°
  const [detalleId, setDetalleId] = useState<string | null>(null)

  // «Ver panel» (lib/verPanel.ts): abre el panel de la cuenta en solo lectura. Recarga la página al entrar.
  const [entrandoId, setEntrandoId] = useState<string | null>(null)
  const verPanel = async (r: PerfilRow) => {
    setEntrandoId(r.id)
    try {
      await verPanelService.entrar(r.id, esInmobiliaria ? '/inmobiliarias' : '/propietarios')
    } catch (e) {
      toast.error(e instanceof ApiClientError || e instanceof Error ? e.message : 'No se pudo abrir el panel.')
      setEntrandoId(null)
    }
  }

  const reload = useCallback(() => {
    setLoading(true)
    setError(null)
    const loader = esInmobiliaria
      ? dashboardService.getInmobiliarias()
      : dashboardService.getPropietarios()
    loader
      .then((d) => setRows(d as PerfilRow[]))
      .catch((e) => setError(e instanceof Error ? e.message : 'Error al cargar'))
      .finally(() => setLoading(false))
  }, [esInmobiliaria])

  useEffect(() => {
    reload()
  }, [reload])

  // Ciudades disponibles (ambos roles traen ciudad desde el API).
  const ciudades = useMemo(() => {
    return Array.from(new Set(rows.map((r) => r.ciudad).filter((c): c is string => !!c))).sort(
      (a, b) => a.localeCompare(b, 'es-CO'),
    )
  }, [rows])

  const filtrados = useMemo(() => {
    const q = normalizarTexto(busqueda)
    // El teléfono se compara sin espacios ni signos: «3001234567» encuentra «+57 300 123 4567».
    const qDigitos = q.replace(/\D/g, '')
    // Solo una búsqueda hecha de números se compara con el teléfono: «Torre 2024» no trae teléfonos con 2024.
    const esNumero = /^[\d\s+().-]+$/.test(q)
    return rows.filter((r) => {
      if (estado !== 'todos' && r.estado !== estado) return false
      if (ciudad !== 'todas' && r.ciudad !== ciudad) return false
      if (q) {
        const texto = normalizarTexto([r.nombre, r.nit, r.cedula, r.contacto].filter(Boolean).join(' '))
        // Sin tildes («gomez» encuentra «Gómez»); NIT, cédula y teléfono también por sus dígitos.
        const enNumeros =
          esNumero &&
          qDigitos.length >= 3 &&
          [r.nit, r.cedula, r.telefono].some((v) => (v ?? '').replace(/\D/g, '').includes(qDigitos))
        if (!texto.includes(q) && !enNumeros) return false
      }
      return true
    })
  }, [rows, estado, ciudad, busqueda])

  const hayFiltro = estado !== 'todos' || ciudad !== 'todas' || busqueda.trim() !== ''
  const limpiarFiltros = () => {
    setEstado('todos')
    setCiudad('todas')
    setBusqueda('')
  }

  const total = rows.length
  const activos = rows.filter((r) => r.estado === 'activo').length
  const contratos = rows.reduce((s, r) => s + r.contratosActivos, 0)
  const canon = rows.reduce((s, r) => s + r.canonTotal, 0)
  const conMora = rows.filter((r) => r.moraActivaCount > 0).length

  // ── Acciones ──────────────────────────────────────────────

  const openCreate = () => {
    setFormMode('create')
    setEditUser(null)
    setFormError(null)
    setFormOpen(true)
  }

  const openEdit = async (row: PerfilRow) => {
    setFormError(null)
    try {
      const user = await userService.getUserById(row.id)
      setEditUser(user)
      setFormMode('edit')
      setFormOpen(true)
    } catch {
      toast.error('No pudimos cargar los datos para editar.')
    }
  }

  const handleSubmit = async (data: IUserFormData): Promise<boolean> => {
    setSaving(true)
    setFormError(null)
    try {
      if (formMode === 'create') {
        await userService.createUser({ ...data, rol })
        toast.success(`${esInmobiliaria ? 'Inmobiliaria' : 'Propietario'} ${t.creado} correctamente.`)
      } else if (editUser) {
        // Rol fijo en esta página: no se reenvía.
        await userService.updateUser(editUser.id, { ...data, rol: undefined })
        toast.success('Cambios guardados.')
      }
      reload()
      return true
    } catch (err) {
      const msg = err instanceof ApiClientError ? err.message : 'No pudimos guardar.'
      setFormError(msg)
      return false
    } finally {
      setSaving(false)
    }
  }

  const handleToggleActivo = async () => {
    if (!confirmTarget) return
    setConfirmLoading(true)
    try {
      if (confirmTarget.estado === 'activo') await userService.deactivateUser(confirmTarget.id)
      else await userService.activateUser(confirmTarget.id)
      toast.success(confirmTarget.estado === 'activo' ? 'Cuenta desactivada.' : 'Cuenta activada.')
      setConfirmTarget(null)
      reload()
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'No se pudo actualizar.')
    } finally {
      setConfirmLoading(false)
    }
  }

  // ── Render ────────────────────────────────────────────────

  const acciones = {
    onVer: (r: PerfilRow) => setDetalleId(r.id),
    onEditar: (r: PerfilRow) => openEdit(r),
    onToggle: (r: PerfilRow) => setConfirmTarget(r),
    onVerPanel: (r: PerfilRow) => void verPanel(r),
    entrandoId,
  }

  const head = [
    esInmobiliaria ? 'Inmobiliaria' : 'Propietario',
    esInmobiliaria ? 'Contacto' : 'Teléfono',
    'Ciudad',
    esInmobiliaria ? 'Cupos de estudios' : 'Estudios pagados',
    'Canon mensual',
    <span key="acciones" className="sr-only">
      Acciones
    </span>,
  ]

  const nuevoBtn = (
    <button
      onClick={openCreate}
      className="inline-flex items-center gap-1.5 rounded-lg bg-coral-500 px-4 py-2 text-sm font-semibold text-ink-900 hover:bg-coral-400 transition-colors"
    >
      <IconPlus size={16} /> {labelNuevo}
    </button>
  )

  return (
    <div className="font-display">
      <SeccionHeader title={titulo} subtitle={subtitulo} right={nuevoBtn} />

      <KpiRow loading={loading && rows.length === 0} error={error}>
        <Kpi
          label={`Total ${titulo.toLowerCase()}`}
          value={total}
          sub={`${activos} ${t.activos}`}
          Icon={esInmobiliaria ? IconBuilding2 : IconUserCheck}
        />
        <Kpi label={`${t.activo}s`} value={activos} tone="green" Icon={IconUserCheck} />
        <Kpi
          label="Con mora activa"
          value={conMora}
          tone="red"
          accent={conMora > 0 ? 'danger' : 'none'}
          Icon={IconAlertTriangle}
        />
        <Kpi
          label="Canon total"
          value={moneyCompact(canon)}
          sub={contar(contratos, 'contrato', 'contratos')}
          tone="green"
          Icon={IconDollarSign}
        />
      </KpiRow>

      <FiltroBar count={`${filtrados.length} de ${total}`} onClear={hayFiltro ? limpiarFiltros : undefined}>
        <div className="relative w-full sm:w-72">
          <span className="pointer-events-none absolute inset-y-0 left-2.5 flex items-center text-ink-400">
            <IconSearch size={14} />
          </span>
          <input
            type="search"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder={esInmobiliaria ? 'Nombre, NIT, contacto o teléfono…' : 'Nombre, cédula o teléfono…'}
            aria-label={
              esInmobiliaria
                ? 'Buscar por nombre, NIT, contacto o teléfono'
                : 'Buscar por nombre, cédula o teléfono'
            }
            className="w-full rounded-lg border border-ink-200 bg-white py-1.5 pl-8 pr-2.5 text-xs text-ink-700 placeholder:text-ink-400 focus:border-primary-600 focus:outline-none focus:ring-[3px] focus:ring-primary-600/10"
          />
        </div>
        <FiltroSelect
          label="Estado"
          value={estado}
          onChange={setEstado}
          options={[
            { value: 'todos', label: 'Todos los estados' },
            { value: 'activo', label: t.activo },
            { value: 'inactivo', label: t.inactivo },
          ]}
        />
        {ciudades.length > 0 && (
          <FiltroSelect
            label="Ciudad"
            value={ciudad}
            onChange={setCiudad}
            options={[
              { value: 'todas', label: 'Todas las ciudades' },
              ...ciudades.map((c) => ({ value: c, label: c })),
            ]}
          />
        )}
      </FiltroBar>

      <SeccionEstado
        loading={loading}
        datos={rows.length > 0}
        error={error}
        onRetry={reload}
        vacio={
          !loading && filtrados.length === 0
            ? {
                icon: esInmobiliaria ? IconBuilding2 : IconUserCheck,
                titulo: hayFiltro ? 'Sin resultados' : `Aún no hay ${titulo.toLowerCase()}`,
                descripcion: hayFiltro
                  ? 'Ningún registro coincide con los filtros aplicados.'
                  : `Cree ${esInmobiliaria ? 'la primera inmobiliaria' : 'el primer propietario'} para empezar a gestionar su portafolio.`,
                action: hayFiltro ? undefined : nuevoBtn,
              }
            : false
        }
      >
        <div className="@container">
          {/* Tabla: solo con ancho suficiente para que no haya que correrla de lado. */}
          <div className="hidden @4xl:block">
            <Tabla head={head} zebra>
              {filtrados.map((r) => (
                <FilaTabla key={r.id} r={r} esInmobiliaria={esInmobiliaria} t={t} {...acciones} />
              ))}
            </Tabla>
          </div>

          {/* Tarjetas: pantallas angostas, zoom alto o celular. */}
          <ul className="grid gap-3 @2xl:grid-cols-2 @4xl:hidden">
            {filtrados.map((r) => (
              <TarjetaPerfil key={r.id} r={r} esInmobiliaria={esInmobiliaria} t={t} {...acciones} />
            ))}
          </ul>
        </div>
      </SeccionEstado>

      {/* Modal crear/editar (rol fijo) */}
      <UserForm
        // Se remonta al abrir/cerrar o cambiar de usuario: arranca con sus datos.
        key={formOpen ? `${formMode}-${editUser?.id ?? 'nuevo'}` : 'cerrado'}
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        onSubmit={handleSubmit}
        mode={formMode}
        user={editUser}
        isLoading={saving}
        error={formError}
        lockedRol={rol}
        titleCreate={labelNuevo}
      />

      {/* Confirmar activar/desactivar */}
      <ConfirmDialog
        isOpen={!!confirmTarget}
        onClose={() => setConfirmTarget(null)}
        onConfirm={handleToggleActivo}
        title={confirmTarget?.estado === 'activo' ? `Desactivar ${singular}` : `Activar ${singular}`}
        message={
          confirmTarget?.estado === 'activo'
            ? esInmobiliaria
              ? // Desactivar pone inactivo solo el perfil del titular (API users.service): el equipo sigue entrando.
                `¿Desactivar la cuenta de "${confirmTarget?.nombre}"? Su titular no podrá iniciar sesión ${t.reactivar}. Los demás miembros de su equipo conservan el acceso.`
              : `¿Desactivar a "${confirmTarget?.nombre}"? No podrá iniciar sesión ${t.reactivar}.`
            : `¿Activar a "${confirmTarget?.nombre}"?`
        }
        variant={confirmTarget?.estado === 'activo' ? 'danger' : 'default'}
        isLoading={confirmLoading}
      />

      {/* Drawer de detalle 360° del aliado */}
      <PerfilDetalleModal perfilId={detalleId} onClose={() => setDetalleId(null)} />
    </div>
  )
}

// ── Piezas de la lista ──────────────────────────────────────

interface PiezaProps {
  r: PerfilRow
  esInmobiliaria: boolean
  t: Textos
  onVer: (r: PerfilRow) => void
  onEditar: (r: PerfilRow) => void
  onToggle: (r: PerfilRow) => void
  /** «Ver panel»: entra al panel de la cuenta en solo lectura (solo cuentas activas). */
  onVerPanel: (r: PerfilRow) => void
  /** Cuenta cuyo panel se está abriendo: desactiva todos los «Ver panel» mientras tanto. */
  entrandoId: string | null
}

/** Botón «Ver panel»: solo para cuentas activas (la API no abre el de una desactivada). */
function BotonVerPanel({
  r,
  onVerPanel,
  entrandoId,
  className,
  conTexto,
}: Pick<PiezaProps, 'r' | 'onVerPanel' | 'entrandoId'> & { className: string; conTexto: string }) {
  const abriendo = entrandoId === r.id
  return (
    <button
      type="button"
      onClick={() => onVerPanel(r)}
      disabled={entrandoId !== null}
      aria-busy={abriendo}
      aria-label={`Ver panel de ${r.nombre} (solo lectura)`}
      title="Ver panel (solo lectura)"
      className={`${className} disabled:cursor-wait disabled:opacity-50`}
    >
      <IconLayoutDashboard size={14} />
      <span className={conTexto}>{abriendo ? 'Abriendo…' : 'Ver panel'}</span>
    </button>
  )
}

function Avatar({ r }: { r: PerfilRow }) {
  const activo = r.estado === 'activo'
  return (
    <span
      aria-hidden="true"
      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
        activo ? 'bg-primary-50 text-primary-700' : 'bg-ink-100 text-ink-500'
      }`}
    >
      {inicial(r.nombre)}
    </span>
  )
}

/** Nombre (abre el detalle) + marca de inactivo. */
function Nombre({ r, t, onVer }: Pick<PiezaProps, 'r' | 't' | 'onVer'>) {
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <button
        type="button"
        onClick={() => onVer(r)}
        // Fuera del Tab: el botón «Ver» de la fila ya abre el mismo detalle.
        tabIndex={-1}
        className="rounded text-left text-[13px] font-semibold leading-snug text-ink-900 hover:text-primary-700 hover:underline focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary-600/20"
      >
        <span className="sr-only">Ver detalle de </span>
        {r.nombre}
      </button>
      {r.estado !== 'activo' && <Chip tone="gray">{t.inactivo}</Chip>}
    </div>
  )
}

const documento = (r: PerfilRow, esInmobiliaria: boolean) => {
  const v = esInmobiliaria ? r.nit : r.cedula
  return v ? `${esInmobiliaria ? 'NIT' : 'Cédula'} ${v}` : null
}

/** Estudios: créditos comprados (inmobiliaria) o estudios pagados (propietario). */
function Estudios({ r, esInmobiliaria }: Pick<PiezaProps, 'r' | 'esInmobiliaria'>) {
  if (esInmobiliaria) {
    const e = r.estudios
    // Los cupos de cortesía no son compra: con comprados = 0 puede haber usados o disponibles.
    if (!e || (e.comprados <= 0 && e.usados <= 0 && e.disponibles <= 0)) return <span className="text-ink-400">—</span>
    return (
      <>
        {e.comprados > 0 && (
          <div className="text-ink-900">
            <span className="font-semibold">{e.comprados.toLocaleString('es-CO')}</span> comprados
          </div>
        )}
        <div className="text-[11px] text-ink-500">
          {contar(e.usados, 'usado', 'usados')} · {contar(e.disponibles, 'disponible', 'disponibles')}
        </div>
        {e.ultimaCompra && (
          <div className="whitespace-nowrap text-[11px] text-ink-500">Última: {fechaCorta(e.ultimaCompra)}</div>
        )}
      </>
    )
  }
  if (!r.estudiosPagados) return <span className="text-ink-400">—</span>
  return (
    <>
      <div className="font-semibold text-ink-900">{r.estudiosPagados.toLocaleString('es-CO')}</div>
      {r.ultimoPagoEstudio && (
        <div className="whitespace-nowrap text-[11px] text-ink-500">Último: {fechaCorta(r.ultimoPagoEstudio)}</div>
      )}
    </>
  )
}

/** Canon activo, contratos y moras activas (puede haber una por canon vencido) en una sola celda. */
function Cartera({ r, compacta = false }: { r: PerfilRow; compacta?: boolean }) {
  if (r.contratosActivos <= 0 && r.canonTotal <= 0 && r.moraActivaCount <= 0) {
    return <span className="text-ink-400">—</span>
  }
  return (
    <>
      <div className="whitespace-nowrap font-semibold tabular-nums text-ink-900">
        {r.canonTotal > 0 ? (compacta ? moneyCompact(r.canonTotal) : money(r.canonTotal)) : '—'}
      </div>
      {r.contratosActivos > 0 && (
        <div className="text-[11px] text-ink-500">{contar(r.contratosActivos, 'contrato', 'contratos')}</div>
      )}
      {r.moraActivaCount > 0 && (
        <div className="mt-1">
          <Chip tone="red">{contar(r.moraActivaCount, 'mora activa', 'moras activas')}</Chip>
        </div>
      )}
    </>
  )
}

function FilaTabla({ r, esInmobiliaria, t, onVer, onEditar, onToggle, onVerPanel, entrandoId }: PiezaProps) {
  const activo = r.estado === 'activo'
  const doc = documento(r, esInmobiliaria)
  return (
    <tr>
      <Td>
        <div className="flex items-center gap-3">
          <Avatar r={r} />
          <div className="min-w-0">
            <Nombre r={r} t={t} onVer={onVer} />
            <div className="mt-0.5 text-[11px] text-ink-500">
              {doc && <span className="whitespace-nowrap">{doc} · </span>}
              <span className="whitespace-nowrap">
                {t.afiliado} {fechaCorta(r.desde)}
              </span>
            </div>
          </div>
        </div>
      </Td>
      {/* Ancho mínimo: el nombre del contacto no se parte en tres líneas. */}
      <Td className={esInmobiliaria ? 'min-w-[8rem]' : ''}>
        {esInmobiliaria && r.contacto && <div className="text-ink-900">{r.contacto}</div>}
        {r.telefono ? (
          <div className={`whitespace-nowrap ${esInmobiliaria ? 'text-[11px] text-ink-500' : ''}`}>{r.telefono}</div>
        ) : (
          !(esInmobiliaria && r.contacto) && <span className="text-ink-400">—</span>
        )}
      </Td>
      <Td>{r.ciudad ?? <span className="text-ink-400">—</span>}</Td>
      <Td>
        <Estudios r={r} esInmobiliaria={esInmobiliaria} />
      </Td>
      <Td>
        <Cartera r={r} />
      </Td>
      <Td className="text-right">
        <div className="inline-flex items-center gap-1.5">
          {/* Primero: en las filas inactivas (sin «Ver panel») los demás botones siguen en columna. */}
          {activo && (
            <BotonVerPanel
              r={r}
              onVerPanel={onVerPanel}
              entrandoId={entrandoId}
              className={`${BTN_FILA} w-8 px-0 @[70rem]:w-auto @[70rem]:px-2.5`}
              conTexto="hidden @[70rem]:inline"
            />
          )}
          <button type="button" onClick={() => onVer(r)} className={BTN_FILA} aria-label={`Ver detalle de ${r.nombre}`}>
            Ver
          </button>
          {/* Con texto necesita 70rem de lista (1366 px no los da); sin espacio, el botón queda en ícono (con su nombre al pasar el mouse y para lector de pantalla).
              Activar y Desactivar con el mismo ancho: los botones de todas las filas quedan en columna. */}
          <button
            type="button"
            onClick={() => onEditar(r)}
            className={`${BTN_FILA} w-8 px-0 @[70rem]:w-auto @[70rem]:px-2.5`}
            title="Editar"
            aria-label={`Editar ${r.nombre}`}
          >
            <IconPencil size={14} />
            <span className="hidden @[70rem]:inline">Editar</span>
          </button>
          <button
            type="button"
            onClick={() => onToggle(r)}
            className={`${BTN_FILA} w-8 px-0 @[70rem]:w-auto @[70rem]:min-w-[6.5rem] @[70rem]:px-2.5 ${activo ? BTN_PELIGRO : ''}`}
            title={activo ? 'Desactivar' : 'Activar'}
            aria-label={`${activo ? 'Desactivar' : 'Activar'} ${r.nombre}`}
          >
            <IconPower size={14} />
            <span className="hidden @[70rem]:inline">{activo ? 'Desactivar' : 'Activar'}</span>
          </button>
        </div>
      </Td>
    </tr>
  )
}

function Dato({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-[10px] font-bold uppercase tracking-wide text-ink-500">{label}</dt>
      <dd className="mt-0.5 text-xs text-ink-800">{children}</dd>
    </div>
  )
}

function TarjetaPerfil({ r, esInmobiliaria, t, onVer, onEditar, onToggle, onVerPanel, entrandoId }: PiezaProps) {
  const activo = r.estado === 'activo'
  const doc = documento(r, esInmobiliaria)
  const btn = `${BTN_FILA} h-10 flex-1`
  return (
    <li className="flex flex-col rounded-xl border border-ink-200 bg-white p-4">
      <div className="flex items-start gap-3">
        <Avatar r={r} />
        <div className="min-w-0 flex-1">
          <Nombre r={r} t={t} onVer={onVer} />
          <p className="mt-0.5 text-[11px] text-ink-500">
            {[doc, r.ciudad].filter(Boolean).join(' · ') || '—'}
          </p>
          <p className="text-[11px] text-ink-500">
            {t.afiliado} {fechaCorta(r.desde)}
          </p>
        </div>
      </div>

      {((esInmobiliaria && r.contacto) || r.telefono) && (
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
          {esInmobiliaria && r.contacto && (
            <span className="inline-flex min-w-0 items-center gap-1.5 text-ink-700">
              <IconUser size={13} className="shrink-0 text-ink-400" />
              <span className="truncate">{r.contacto}</span>
            </span>
          )}
          {r.telefono && (
            <a
              href={telHref(r.telefono)}
              className="inline-flex items-center gap-1.5 whitespace-nowrap font-medium text-primary-700 hover:underline"
            >
              <IconPhone size={13} className="shrink-0" />
              {r.telefono}
            </a>
          )}
        </div>
      )}

      <dl className="mt-3 grid grid-cols-2 gap-3 rounded-lg bg-ink-50 p-3">
        <Dato label={esInmobiliaria ? 'Cupos de estudios' : 'Estudios pagados'}>
          <Estudios r={r} esInmobiliaria={esInmobiliaria} />
        </Dato>
        <Dato label="Canon mensual">
          <Cartera r={r} compacta />
        </Dato>
      </dl>

      {/* mt-auto: en la grilla de dos columnas los botones quedan alineados abajo. */}
      <div className="mt-auto pt-3">
        {/* En su propia fila: cuatro botones no caben a 360 px. */}
        {activo && (
          <BotonVerPanel
            r={r}
            onVerPanel={onVerPanel}
            entrandoId={entrandoId}
            className={`${BTN_FILA} mb-2 h-10 w-full`}
            conTexto=""
          />
        )}
        <div className="flex gap-2">
          <button type="button" onClick={() => onVer(r)} className={btn} aria-label={`Ver detalle de ${r.nombre}`}>
            <IconEye size={14} /> Ver
          </button>
          <button type="button" onClick={() => onEditar(r)} className={btn} aria-label={`Editar ${r.nombre}`}>
            <IconPencil size={14} /> Editar
          </button>
          <button
            type="button"
            onClick={() => onToggle(r)}
            className={`${btn} ${activo ? BTN_PELIGRO : ''}`}
            aria-label={`${activo ? 'Desactivar' : 'Activar'} ${r.nombre}`}
          >
            <IconPower size={14} /> {activo ? 'Desactivar' : 'Activar'}
          </button>
        </div>
      </div>
    </li>
  )
}
