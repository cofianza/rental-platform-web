/**
 * Step1InmuebleSelection - HP-247
 * Paso 1: Seleccion de inmueble para el expediente
 */

'use client'

import { estudioService } from '@/services/estudioService'
import { useState, useCallback, useEffect, useRef } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import {
  IconSearch,
  IconLoader,
  IconX,
  IconHome,
  IconMapPin,
  IconAlertTriangle,
  IconPlus,
} from '@/components/icons'
import { formatCurrency } from '@/lib/constants'
import { inmuebleService } from '@/services/inmuebleService'
import { expedienteService } from '@/services/expedienteService'
import { creditosEstudiosService, type ISaldoCreditos } from '@/services/creditosEstudiosService'
import { useAuthStore } from '@/stores/auth.store'
import type { IInmueble } from '@/types/inmueble'
import {
  TIPO_LABELS,
  esSeleccionable as esSeleccionableBase,
  motivoNoSeleccionable as motivoNoSeleccionableBase,
} from '@/components/inmuebles/constants'
import { EstudiosActivosBadge } from '@/components/inmuebles/InmuebleBadges'
import type { WizardStep1Data } from '@/hooks/useExpedienteWizard'
import { WIZARD_MESSAGES } from './constants'
import { estudioSegunDestinacion, MSG_DESTINACION_AVISO, MSG_DESTINACION_BLOQUEO } from '@/lib/destinacionInmueble'
import { cn, formatNumeroEstudio } from '@/lib/utils'
import { SinInmuebleStep1 } from './SinInmuebleStep1'
import { Skeleton } from '@/components/ui/Skeleton'
import { ErrorLectura } from '@/components/ui/ErrorLectura'
import { etiquetaMunicipio } from '@/lib/municipios'

interface Step1InmuebleSelectionProps {
  data: WizardStep1Data
  errors: Record<string, string>
  onUpdate: (data: Partial<WizardStep1Data>) => void
}

const DEBOUNCE_MS = 300
const MIN_SEARCH_CHARS = 2

// Estado del inmueble → badge visual.
//
// Flujo de Gerencia §4.2 (CAMBIO APROBADO): tener estudios en curso YA NO
// bloquea la propiedad. Una inmobiliaria muestra el mismo inmueble a varios
// interesados y necesita evaluarlos en paralelo. Lo único que impide
// seleccionar es que la propiedad ya esté comprometida:
//   - 'ocupado' + reservado → un candidato aprobado tiene el contrato en curso
//   - 'ocupado' + arrendado → contrato vigente
//   - 'inactivo'            → el dueño la dio de baja
// 'en_estudio' quedó como legado (ya no se escribe) y por eso ahora SÍ es
// seleccionable: una fila histórica no puede seguir bloqueando.
const ESTADO_BADGE: Record<string, { label: string; cls: string }> = {
  disponible: { label: 'Disponible', cls: 'bg-green-100 text-green-700' },
  en_estudio: { label: 'Disponible', cls: 'bg-green-100 text-green-700' },
  ocupado: { label: 'Arrendado', cls: 'bg-gray-200 text-gray-700' },
  inactivo: { label: 'Inactivo', cls: 'bg-gray-100 text-gray-500' },
}
function estadoBadge(i: IInmueble) {
  if (i.estado === 'ocupado' && i.reservado && !i.arrendado) {
    return { label: 'Reservado', cls: 'bg-amber-100 text-amber-700' }
  }
  return ESTADO_BADGE[i.estado] ?? { label: i.estado, cls: 'bg-gray-100 text-gray-600' }
}

// §4.2: solo una propiedad comprometida deja de admitir candidatos.
// esSeleccionable / motivoNoSeleccionable viven en
// components/inmuebles/constants porque la reasignacion del estudio (§4.3) usa
// exactamente la misma regla — ver la nota alli.
// Aquí además (punto 3, 2026-09-25; reporte Oficina Virtual, punto 8) un
// inmueble comercial o mixto —por su tipo o por su uso, lib/destinacionInmueble—
// no se puede elegir mientras el interruptor de la Gerencia esté apagado: el
// estudio no nacería (409 ESTUDIO_NO_AFIANZABLE). Encendido, se elige con aviso.
// Las dos funciones viven dentro del componente porque dependen del interruptor.

// Limite del dropdown "Mis inmuebles" (propietario/inmobiliaria). Si tienen
// mas, los excedentes se encuentran via el buscador como antes.
const MIS_INMUEBLES_LIMIT = 50

export function Step1InmuebleSelection({
  data,
  errors,
  onUpdate,
}: Step1InmuebleSelectionProps) {
  const userRol = useAuthStore((s) => s.user?.rol)
  // Propietario/inmobiliaria ven dropdown directo con sus propios inmuebles.
  // Admin/operador siempre usan el buscador (catalogo completo).
  const usaDropdownPropios = userRol === 'propietario' || userRol === 'inmobiliaria'
  // Estudio sin propiedad: solo Cofianza (el API lo exige igual).
  const puedeSinInmueble = userRol === 'administrador' || userRol === 'operador_analista'
  // CORR §4: el saldo de cupos se ve desde el paso 1. Solo la inmobiliaria
  // tiene paquete: el administrador no tiene lotes propios (vería «no le
  // quedan cupos») ni puede gastar los de la inmobiliaria.
  const usaCreditos = userRol === 'inmobiliaria'
  const [saldoCupos, setSaldoCupos] = useState<ISaldoCreditos | null>(null)
  useEffect(() => {
    if (!usaCreditos) return
    let vivo = true
    creditosEstudiosService
      .getMiSaldo()
      .then((s) => {
        if (vivo) setSaldoCupos(s)
      })
      .catch(() => {
        // Sin saldo no se bloquea nada: el paso 3 lo vuelve a consultar.
      })
    return () => {
      vivo = false
    }
  }, [usaCreditos])

  const [searchTerm, setSearchTerm] = useState('')
  const [isSearching, setIsSearching] = useState(false)
  const [searchResults, setSearchResults] = useState<IInmueble[]>([])
  const [showDropdown, setShowDropdown] = useState(false)
  const [errorBusqueda, setErrorBusqueda] = useState(false)
  const [isCheckingExpediente, setIsCheckingExpediente] = useState(false)
  const [activeExpedienteInfo, setActiveExpedienteInfo] = useState<{
    numero: string
    estado: string
  } | null>(null)

  // "Mis inmuebles" — solo para propietario/inmobiliaria. El backend ya
  // filtra automaticamente por propietario_id = req.user.id en este rol.
  const [misInmuebles, setMisInmuebles] = useState<IInmueble[]>([])
  // Solo los seleccionables y de a 8: una inmobiliaria con 40 propiedades hacia
  // scroll por 20 tarjetas (arrendadas incluidas) antes de ver el buscador.
  const [verTodosMios, setVerTodosMios] = useState(false)
  const [isLoadingMios, setIsLoadingMios] = useState(false)

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const dropdownRef = useRef<HTMLDivElement>(null)

  // Fetch de "mis inmuebles" al montar (solo si aplica al rol).
  const [errorMios, setErrorMios] = useState(false)
  const [intentoMios, setIntentoMios] = useState(0)
  useEffect(() => {
    if (!usaDropdownPropios) return
    let cancelled = false
    setIsLoadingMios(true)
    setErrorMios(false)
    inmuebleService
      // Sin filtro de estado: mostramos TODOS sus inmuebles con su badge de
      // estado (disponible / en estudio / arrendado) para que vea cuáles están
      // bloqueados; solo los 'disponible' se pueden seleccionar.
      .getInmuebles({ limit: MIS_INMUEBLES_LIMIT })
      .then((res) => {
        if (!cancelled) setMisInmuebles(res.data)
      })
      .catch(() => {
        // No bloquea (queda el buscador), pero tampoco se dice «No tiene inmuebles».
        if (!cancelled) setErrorMios(true)
      })
      .finally(() => {
        if (!cancelled) setIsLoadingMios(false)
      })
    return () => {
      cancelled = true
    }
  }, [usaDropdownPropios, intentoMios])

  // Cerrar dropdown al hacer click fuera
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setShowDropdown(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  // Buscar inmuebles con debounce
  const searchInmuebles = useCallback(async (term: string) => {
    if (term.length < MIN_SEARCH_CHARS) {
      setSearchResults([])
      setShowDropdown(false)
      return
    }

    setIsSearching(true)
    try {
      // Sin filtro de estado (§4.2): una propiedad con estudios en curso sigue
      // siendo 'disponible' y debe encontrarse; las comprometidas también se
      // listan, con su badge, y son las únicas no seleccionables. §4.1 pide
      // buscar por código, dirección o ciudad — de eso ya se encarga
      // search_inmueble_ids con unaccent() en el backend.
      const response = await inmuebleService.getInmuebles({
        search: term,
        limit: 10,
      })
      setSearchResults(response.data)
      setErrorBusqueda(false)
      setShowDropdown(true)
    } catch (err) {
      console.error('Error searching inmuebles:', err)
      setSearchResults([])
      setErrorBusqueda(true)
      setShowDropdown(true)
    } finally {
      setIsSearching(false)
    }
  }, [])

  // Manejar cambio en busqueda
  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value
    setSearchTerm(value)

    if (debounceRef.current) {
      clearTimeout(debounceRef.current)
    }

    debounceRef.current = setTimeout(() => {
      searchInmuebles(value)
    }, DEBOUNCE_MS)
  }

  // Seleccionar inmueble
  // §4.4: el tope se consulta una vez y se compara al seleccionar.
  const [topeCanon, setTopeCanon] = useState<number | null>(null)
  // Sin propiedad: la tolerancia del panel explica hasta cuánto podrá costar el inmueble.
  const [toleranciaCanon, setToleranciaCanon] = useState<number | null>(null)
  // Interruptor de la Gerencia para estudios comerciales (Adenda de precios §6.2). null =
  // todavía no se sabe: mientras tanto un inmueble comercial cuenta como bloqueado.
  const [comercialHabilitado, setComercialHabilitado] = useState<boolean | null>(null)
  useEffect(() => {
    let vivo = true
    estudioService
      .getTopeCanon()
      .then((t) => {
        if (!vivo) return
        setTopeCanon(t.tope_cop)
        setToleranciaCanon(t.tolerancia_canon_pct ?? null)
        setComercialHabilitado(t.estudios_comercial_pj_habilitados === true)
      })
      .catch(() => {
        // Sin el tope no se bloquea nada: el API lo valida igual al enviar. El interruptor
        // se toma por apagado, que es lo que rige mientras la Gerencia no lo encienda
        // (Adenda de precios §6.2); si estuviera encendido, recargar lo corrige.
        if (vivo) setComercialHabilitado(false)
      })
    return () => {
      vivo = false
    }
  }, [])

  const reglaDestinacion = (i: IInmueble) => estudioSegunDestinacion(i, comercialHabilitado === true)
  const esSeleccionable = (i: IInmueble) => esSeleccionableBase(i) && reglaDestinacion(i) !== 'bloqueo'
  const motivoNoSeleccionable = (i: IInmueble) =>
    esSeleccionableBase(i) && reglaDestinacion(i) === 'bloqueo' ? MSG_DESTINACION_BLOQUEO : motivoNoSeleccionableBase(i)

  // El inmueble ya elegido (también el del atajo «Evaluar candidato» o un borrador): si el
  // interruptor está apagado y es comercial o mixto, «Siguiente» no avanza (validateStep1).
  const reglaElegido = data.inmueble && comercialHabilitado !== null ? reglaDestinacion(data.inmueble) : null
  useEffect(() => {
    if (reglaElegido === null) return
    const bloqueada = reglaElegido === 'bloqueo'
    if (!!data.destinacionBloqueada !== bloqueada) onUpdate({ destinacionBloqueada: bloqueada })
  }, [reglaElegido, data.destinacionBloqueada, onUpdate])

  // §4.2: estudios en curso = expedientes, no evaluaciones (el coarrendatario no suma).
  const enCurso = data.inmueble?.expedientes_activos ?? data.inmueble?.estudios_activos ?? 0

  const excedeElTope = (inmueble: IInmueble) =>
    topeCanon !== null && Number(inmueble.valor_arriendo ?? 0) > topeCanon

  const handleSelectInmueble = async (inmueble: IInmueble) => {
    setShowDropdown(false)
    setSearchTerm('')
    setIsCheckingExpediente(true)
    setActiveExpedienteInfo(null)

    try {
      // Verificar si el inmueble tiene expediente activo
      const result = await expedienteService.checkActiveExpediente(inmueble.id)

      if (result.hasActiveExpediente && result.expediente) {
        setActiveExpedienteInfo({
          numero: result.expediente.numero,
          estado: result.expediente.estado,
        })
      }

      onUpdate({
        inmueble,
        hasActiveExpediente: result.hasActiveExpediente,
        excedeTope: excedeElTope(inmueble),
        destinacionBloqueada: reglaDestinacion(inmueble) === 'bloqueo',
        // Decisión 4: el canal del propietario directo no admite coarrendatario.
        coarrendatarioDesdeInicio: result.coarrendatarioDesdeInicio && !!inmueble.inmobiliaria_id,
      })
    } catch (err) {
      console.warn('Error al verificar estudio activo:', err)
      // En caso de error, permitir continuar
      onUpdate({
        inmueble,
        hasActiveExpediente: false,
        excedeTope: excedeElTope(inmueble),
        destinacionBloqueada: reglaDestinacion(inmueble) === 'bloqueo',
        coarrendatarioDesdeInicio: false,
      })
    } finally {
      setIsCheckingExpediente(false)
    }
  }

  // Limpiar seleccion
  const handleClearSelection = () => {
    setActiveExpedienteInfo(null)
    onUpdate({
      inmueble: null,
      hasActiveExpediente: false,
      coarrendatarioDesdeInicio: false,
      destinacionBloqueada: false,
    })
  }

  return (
    <div className="space-y-6">
      {/* Header del paso */}
      <div>
        <h2 className="flex items-center gap-2.5 font-display text-xl font-bold tracking-tight text-gray-900">
          <span className="inline-block h-2 w-2 rounded-full bg-primary-600" />
          {data.sinInmueble && puedeSinInmueble ? 'Estudio sin propiedad' : WIZARD_MESSAGES.STEP1_TITLE}
        </h2>
        <p className="mt-1 text-sm text-gray-500">
          {data.sinInmueble && puedeSinInmueble
            ? 'Indique el canon con el que se evalúa y si es vivienda o comercial.'
            : WIZARD_MESSAGES.STEP1_SUBTITLE}
        </p>
      </div>

      {saldoCupos && <SaldoCuposAviso saldo={saldoCupos} />}

      {puedeSinInmueble && !data.inmueble && (
        <div role="group" aria-label="¿El estudio tiene propiedad?" className="inline-flex rounded-lg border border-gray-200 bg-gray-50 p-1 text-sm">
          {[
            { sin: false, label: 'Con propiedad' },
            { sin: true, label: 'Sin propiedad todavía' },
          ].map((o) => (
            <button
              key={o.label}
              type="button"
              aria-pressed={!!data.sinInmueble === o.sin}
              onClick={() => onUpdate({ sinInmueble: o.sin, excedeTope: false, coarrendatarioDesdeInicio: false })}
              className={cn(
                'rounded-md px-3 py-1.5 font-medium transition',
                !!data.sinInmueble === o.sin ? 'bg-white text-primary-700 shadow-sm' : 'text-gray-600 hover:text-gray-900',
              )}
            >
              {o.label}
            </button>
          ))}
        </div>
      )}

      {data.sinInmueble && puedeSinInmueble ? (
        <SinInmuebleStep1
          data={data}
          errors={errors}
          onUpdate={onUpdate}
          topeCanon={topeCanon}
          toleranciaCanon={toleranciaCanon}
          comercialHabilitado={comercialHabilitado === true}
        />
      ) : (
      <>

      {/* Si no hay inmueble seleccionado, mostrar selector */}
      {!data.inmueble ? (
        <div className="space-y-4">
          {/* Quick-pick: dropdown nativo con "Mis inmuebles" para propietario
              e inmobiliaria. Aparece arriba del buscador para que en el caso
              comun (pocos inmuebles propios) elijan en un solo click. */}
          {usaDropdownPropios && (
            <div>
              <p className="mb-2 block text-[11px] font-bold uppercase tracking-wide text-gray-500">
                {verTodosMios ? 'Todos mis inmuebles' : 'Mis inmuebles disponibles'}
              </p>
              {isLoadingMios ? (
                <div role="status">
                  <span className="sr-only">Cargando sus inmuebles…</span>
                  <Skeleton className="h-11 w-full rounded-lg" />
                </div>
              ) : errorMios ? (
                <ErrorLectura
                  texto="No pudimos cargar sus inmuebles. También puede buscarlos abajo."
                  onReintentar={() => setIntentoMios((n) => n + 1)}
                />
              ) : misInmuebles.length === 0 ? (
                <p className="text-sm text-gray-500">
                  No tiene inmuebles. Use el buscador de abajo para ver el catálogo completo, o{' '}
                  <Link href="/inmuebles/nuevo" className="font-semibold text-primary-700 hover:text-primary-800">
                    cree uno ahora
                  </Link>
                  .
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {(verTodosMios ? misInmuebles : misInmuebles.filter(esSeleccionable).slice(0, 8)).map((i) => {
                    const seleccionable = esSeleccionable(i)
                    const badge = estadoBadge(i)
                    const motivoBloqueo = motivoNoSeleccionable(i)
                    const card = (
                      <>
                        <div className="shrink-0 w-14 h-14 bg-gray-100 rounded-lg overflow-hidden">
                          {i.foto_fachada_url ? (
                            <Image src={i.foto_fachada_url} alt={i.direccion} width={56} height={56} className="w-full h-full object-cover" />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center">
                              <IconHome size={20} className="text-gray-300" />
                            </div>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          {/* Las etiquetas van en su propio renglón: al lado, en el celular, no quedaba código ni dirección. */}
                          <p className="text-sm font-medium text-gray-900 truncate">{i.codigo} · {i.direccion}</p>
                          <div className="my-0.5 flex flex-wrap items-center gap-x-2 gap-y-1">
                            <span className={cn('shrink-0 px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wide', badge.cls)}>
                              {badge.label}
                            </span>
                            {/* §4.2: el indicador informa, no impide seleccionar. */}
                            <EstudiosActivosBadge count={i.expedientes_activos ?? i.estudios_activos} reservado={i.reservado} arrendado={i.arrendado} />
                          </div>
                          <p className="text-xs text-gray-500 truncate">{i.ciudad}</p>
                          {seleccionable ? (
                            <p className="text-sm font-bold text-primary-600">{formatCurrency(i.valor_arriendo)}/mes</p>
                          ) : (
                            <p className="text-xs text-gray-500">{motivoBloqueo}</p>
                          )}
                        </div>
                      </>
                    )
                    return seleccionable ? (
                      <button
                        key={i.id}
                        type="button"
                        onClick={() => handleSelectInmueble(i)}
                        className="flex items-center gap-3 rounded-xl border border-gray-200 p-3 text-left transition-colors hover:border-primary-400 hover:bg-primary-50/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
                      >
                        {card}
                      </button>
                    ) : (
                      <div
                        key={i.id}
                        title={motivoBloqueo}
                        className="flex cursor-not-allowed items-center gap-3 rounded-xl border border-gray-200 bg-gray-50 p-3 opacity-70"
                      >
                        {card}
                      </div>
                    )
                  })}
                </div>
              )}
              {!verTodosMios && misInmuebles.length > misInmuebles.filter(esSeleccionable).slice(0, 8).length && (
                <button
                  type="button"
                  onClick={() => setVerTodosMios(true)}
                  className="mt-2 text-sm font-medium text-primary-700 hover:underline"
                >
                  Ver todos mis inmuebles ({misInmuebles.length})
                </button>
              )}
              <p className="text-xs text-gray-500 mt-2">
                Puede evaluar varios candidatos para la misma propiedad al tiempo. Solo se reserva cuando uno queda aprobado. ¿No la encuentra? Use el buscador.
              </p>
            </div>
          )}

          <div className="relative" ref={dropdownRef}>
          {/* Input de busqueda */}
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              {isSearching ? (
                <IconLoader size={20} className="text-gray-500 animate-spin" />
              ) : (
                <IconSearch size={20} className="text-gray-500" />
              )}
            </div>
            <input
              type="text"
              value={searchTerm}
              onChange={handleSearchChange}
              placeholder={WIZARD_MESSAGES.SEARCH_INMUEBLE_PLACEHOLDER}
              aria-label="Buscar inmueble"
              className={cn(
                'block w-full rounded-lg border py-3 pl-10 pr-4 text-base sm:text-sm',
                'focus:border-transparent focus:outline-none focus:ring-2 focus:ring-primary-500',
                errors.inmueble ? 'border-red-300' : 'border-gray-300'
              )}
            />
          </div>

          {/* Mensaje de minimo de caracteres */}
          {searchTerm.length > 0 && searchTerm.length < MIN_SEARCH_CHARS && (
            <p className="mt-2 text-xs text-gray-500">
              {WIZARD_MESSAGES.MIN_SEARCH_CHARS}
            </p>
          )}

          {/* Dropdown de resultados */}
          {showDropdown && (
            <div className="absolute z-10 mt-1.5 max-h-80 w-full overflow-y-auto rounded-xl border border-gray-200 bg-white shadow-lg">
              {errorBusqueda ? (
                <ErrorLectura
                  texto="No pudimos buscar los inmuebles."
                  onReintentar={() => searchInmuebles(searchTerm)}
                  className="m-3"
                />
              ) : searchResults.length === 0 ? (
                <div className="px-4 py-8 text-center text-gray-500">
                  <IconHome size={32} className="mx-auto mb-2 text-gray-300" />
                  <p className="text-sm">{WIZARD_MESSAGES.NO_INMUEBLES_FOUND}</p>
                  {/* §4.1: sin inmueble no hay estudio — se ofrece crearlo aquí mismo.
                      /inmuebles/nuevo no acepta un `returnTo`: vuelve a su listado. */}
                  <Link
                    href="/inmuebles/nuevo"
                    className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-primary-700 hover:text-primary-800"
                  >
                    <IconPlus size={14} />
                    Crear inmueble
                  </Link>
                </div>
              ) : (
                <ul>
                  {searchResults.map((inmueble) => {
                    // El buscador ya no filtra por estado (§4.2): lista todo lo
                    // que coincida y marca lo comprometido, en vez de esconderlo.
                    const seleccionable = esSeleccionable(inmueble)
                    const badge = estadoBadge(inmueble)
                    return (
                    <li key={inmueble.id}>
                      <button
                        type="button"
                        disabled={!seleccionable}
                        title={seleccionable ? undefined : motivoNoSeleccionable(inmueble)}
                        onClick={() => handleSelectInmueble(inmueble)}
                        className={cn(
                          'w-full px-4 py-3 flex items-start gap-3 transition-colors text-left',
                          seleccionable ? 'hover:bg-gray-50' : 'cursor-not-allowed bg-gray-50 opacity-70',
                        )}
                      >
                        {/* Foto miniatura */}
                        <div className="shrink-0 w-16 h-16 bg-gray-100 rounded-lg overflow-hidden">
                          {inmueble.foto_fachada_url ? (
                            <Image
                              src={inmueble.foto_fachada_url}
                              alt={inmueble.direccion}
                              width={64}
                              height={64}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center">
                              <IconHome size={24} className="text-gray-300" />
                            </div>
                          )}
                        </div>
                        {/* Info */}
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-gray-900 truncate">
                            {inmueble.codigo} - {inmueble.direccion}
                          </p>
                          <div className="my-0.5 flex flex-wrap items-center gap-x-2 gap-y-1">
                            <span className={cn('shrink-0 px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wide', badge.cls)}>
                              {badge.label}
                            </span>
                            <EstudiosActivosBadge count={inmueble.expedientes_activos ?? inmueble.estudios_activos} reservado={inmueble.reservado} arrendado={inmueble.arrendado} />
                          </div>
                          <p className="text-xs text-gray-500">
                            {etiquetaMunicipio(inmueble.ciudad, inmueble.departamento)}
                          </p>
                          <p className="mt-1 text-sm font-semibold text-primary-600">
                            {formatCurrency(inmueble.valor_arriendo)}/mes
                          </p>
                          {!seleccionable && (
                            <p className="mt-1 text-xs text-gray-500">{motivoNoSeleccionable(inmueble)}</p>
                          )}
                        </div>
                      </button>
                    </li>
                    )
                  })}
                </ul>
              )}
            </div>
          )}

          {/* Error de validacion */}
          {errors.inmueble && (
            <p className="mt-2 text-sm text-red-600">{errors.inmueble}</p>
          )}
          </div>
        </div>
      ) : (
        // Inmueble seleccionado - mostrar card
        <div className="space-y-4">
          {/* Verificando expediente activo */}
          {isCheckingExpediente && (
            <div className="flex items-center gap-2 text-sm text-gray-500">
              <IconLoader size={16} className="animate-spin" />
              <span>Verificando disponibilidad...</span>
            </div>
          )}

          {/* Reporte Oficina Virtual, punto 8: el contrato de la plataforma es solo de vivienda. */}
          {reglaElegido === 'bloqueo' && (
            <div role="status" className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4">
              <IconAlertTriangle size={20} className="mt-0.5 shrink-0 text-amber-600" />
              <div>
                <p className="text-sm font-medium text-amber-800">Con este inmueble todavía no se puede solicitar el estudio</p>
                <p className="mt-1 text-sm text-amber-700">{MSG_DESTINACION_BLOQUEO}</p>
                <p className="mt-1 text-sm text-amber-700">
                  Quite el inmueble y elija uno de vivienda. Todavía no se ha creado el estudio ni se ha cobrado nada.
                </p>
              </div>
            </div>
          )}
          {reglaElegido === 'aviso' && (
            <div role="status" className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4">
              <IconAlertTriangle size={20} className="mt-0.5 shrink-0 text-amber-600" />
              <div>
                <p className="text-sm font-medium text-amber-800">El contrato de vivienda no se podrá generar</p>
                <p className="mt-1 text-sm text-amber-700">{MSG_DESTINACION_AVISO}</p>
              </div>
            </div>
          )}

          {/* Adenda de precios §7.1: el canon sobre el tope ya no bloquea; pasa a revisión. */}
          {data.excedeTope && data.inmueble && topeCanon !== null && (
            <div className="flex items-start gap-3 p-4 bg-amber-50 border border-amber-200 rounded-lg">
              <IconAlertTriangle size={20} className="text-amber-600 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-medium text-amber-800">
                  El canon supera el tope; el estudio pasará a revisión y la aprobación requiere autorización de la Gerencia General
                </p>
                <p className="text-xs text-amber-700 mt-1">
                  Canon: <span className="font-medium">{formatCurrency(Number(data.inmueble.valor_arriendo ?? 0))}</span>
                  {' · '}Tope sin acuerdo de coafianzamiento:{' '}
                  <span className="font-medium">{formatCurrency(topeCanon)}</span>
                </p>
              </div>
            </div>
          )}

          {/* Aviso informativo de expediente activo */}
          {data.hasActiveExpediente && activeExpedienteInfo && (
            <div className="flex items-start gap-3 p-4 bg-blue-50 border border-blue-200 rounded-lg">
              <IconAlertTriangle size={20} className="text-blue-600 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-medium text-blue-800">
                  {/* §4.2: se cuentan ESTUDIOS (expedientes), no evaluaciones: la del
                      coarrendatario es parte del mismo estudio y no suma otro. */}
                  {enCurso > 0
                    ? `Este inmueble ya tiene ${enCurso} ${enCurso === 1 ? 'estudio' : 'estudios'} en curso.`
                    : 'Este inmueble ya tiene un estudio activo'}
                </p>
                <p className="text-xs text-blue-600 mt-1">
                  Estudio <span className="font-medium">{formatNumeroEstudio(activeExpedienteInfo.numero)}</span> (estado: {activeExpedienteInfo.estado})
                </p>
                <p className="text-xs text-blue-600 mt-1">
                  Puede iniciar otro; la propiedad se reserva únicamente cuando uno quede aprobado.
                </p>
              </div>
            </div>
          )}

          {/* Card del inmueble seleccionado */}
          <div className={cn(
            'overflow-hidden rounded-xl border',
            data.hasActiveExpediente ? 'border-blue-300' : 'border-gray-200'
          )}>
            {/* Imagen */}
            <div className="relative h-48 bg-gray-100">
              {data.inmueble.foto_fachada_url ? (
                <Image
                  src={data.inmueble.foto_fachada_url}
                  alt={data.inmueble.direccion}
                  fill
                  // La tarjeta nunca pasa del ancho del asistente (max-w-3xl menos su margen).
                  sizes="(max-width: 768px) 100vw, 720px"
                  className="object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center">
                  <IconHome size={48} className="text-gray-300" />
                </div>
              )}
              {/* Boton para quitar */}
              <button
                type="button"
                onClick={handleClearSelection}
                aria-label="Quitar inmueble seleccionado"
                title="Quitar inmueble seleccionado"
                className="absolute top-3 right-3 inline-flex min-h-10 min-w-10 items-center justify-center p-2 bg-white rounded-full shadow-md hover:bg-gray-50 transition-colors"
              >
                <IconX size={16} className="text-gray-600" />
              </button>
            </div>

            {/* Info */}
            <div className="p-4 space-y-3">
              {/* Codigo + tipo; el estado, en su propio renglón */}
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="min-w-0 text-sm font-medium text-gray-500 truncate">
                    {data.inmueble.codigo}
                  </span>
                  <span className="px-2 py-1 text-xs font-medium bg-gray-100 text-gray-700 rounded-full shrink-0">
                    {TIPO_LABELS[data.inmueble.tipo as keyof typeof TIPO_LABELS] || data.inmueble.tipo}
                  </span>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className={cn('shrink-0 px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wide', estadoBadge(data.inmueble).cls)}>
                    {estadoBadge(data.inmueble).label}
                  </span>
                  <EstudiosActivosBadge count={data.inmueble.expedientes_activos ?? data.inmueble.estudios_activos} reservado={data.inmueble.reservado} arrendado={data.inmueble.arrendado} />
                </div>
              </div>

              {/* Direccion */}
              <div className="flex items-start gap-2">
                <IconMapPin size={16} className="text-gray-500 mt-0.5 shrink-0" />
                <div>
                  <p className="text-sm font-medium text-gray-900">
                    {data.inmueble.direccion}
                  </p>
                  <p className="text-xs text-gray-500">
                    {etiquetaMunicipio(data.inmueble.ciudad, data.inmueble.departamento)}
                  </p>
                </div>
              </div>

              {/* Detalles: cada dato solo si el inmueble lo tiene (los que llegan de una
                  integración pueden venir sin habitaciones, baños o estrato). Con los
                  tres, las columnas quedan como antes; con menos, se reparten el ancho. */}
              {(data.inmueble.habitaciones > 0 || data.inmueble.banos > 0 || data.inmueble.estrato != null) && (
                <div className="grid grid-flow-col auto-cols-fr gap-2 pt-3 border-t border-gray-100">
                  {data.inmueble.habitaciones > 0 && (
                    <div className="text-center">
                      <p className="text-xl font-black leading-none tracking-tight text-gray-900">
                        {data.inmueble.habitaciones}
                      </p>
                      <p className="mt-1 break-words text-[11px] font-bold uppercase tracking-normal text-gray-500 sm:tracking-wide">Habitaciones</p>
                    </div>
                  )}
                  {data.inmueble.banos > 0 && (
                    <div className="text-center">
                      <p className="text-xl font-black leading-none tracking-tight text-gray-900">
                        {data.inmueble.banos}
                      </p>
                      <p className="mt-1 text-[11px] font-bold uppercase tracking-wide text-gray-500">Baños</p>
                    </div>
                  )}
                  {data.inmueble.estrato != null && (
                    <div className="text-center">
                      <p className="text-xl font-black leading-none tracking-tight text-gray-900">
                        {data.inmueble.estrato}
                      </p>
                      <p className="mt-1 text-[11px] font-bold uppercase tracking-wide text-gray-500">Estrato</p>
                    </div>
                  )}
                </div>
              )}

              {/* Precio */}
              <div className="pt-3 border-t border-gray-100">
                <p className="text-2xl font-black tracking-tight text-primary-600">
                  {formatCurrency(data.inmueble.valor_arriendo)}
                  <span className="text-sm font-normal text-gray-500">/mes</span>
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
      </>
      )}
    </div>
  )
}

/**
 * CORR §4.3-4.5: «Le quedan 12 de 25 cupos. Vencen el 15 de marzo de 2027.»
 * Con varios paquetes, el total disponible y el vencimiento más próximo (el
 * orden de consumo). Sin cupos se dice desde aquí, no en el paso 3.
 */
function SaldoCuposAviso({ saldo }: { saldo: ISaldoCreditos }) {
  const disponibles = saldo.saldo_efectivo ?? saldo.saldo_total
  if (disponibles <= 0) {
    return (
      <p className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
        <IconAlertTriangle size={16} className="mt-0.5 shrink-0" />
        No le quedan cupos en su paquete. En el paso 3 podrá elegir otra forma de pago.
      </p>
    )
  }
  const comprados = saldo.lotes.reduce((n, l) => n + l.cantidad_inicial, 0)
  const vence = saldo.proximo_vencimiento
    ? new Intl.DateTimeFormat('es-CO', { timeZone: 'America/Bogota', day: 'numeric', month: 'long', year: 'numeric' }).format(
        new Date(saldo.proximo_vencimiento),
      )
    : null
  return (
    <p className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-700">
      Le quedan <strong>{disponibles}</strong> de {comprados} cupos.{vence ? ` Vencen el ${vence}.` : ''}
    </p>
  )
}
