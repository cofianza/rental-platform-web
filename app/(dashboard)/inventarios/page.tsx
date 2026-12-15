'use client'

/**
 * Inventarios de la cartera (módulo de inventario v1.1, numerales 9.4, 9.5, 10.2 y 10.3): las tareas (lo que falta
 * por tomar, con las vencidas), la lista de todos los inventarios con filtros y, solo para Cofianza, el indicador de
 * daños por inmobiliaria. La vista y los filtros viven en la URL: el Inicio enlaza con
 * `?vista=tareas&filtro=vencidas`. El propietario no tiene el módulo.
 */

import { Suspense, useCallback, useMemo } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { IndicadorDanos } from '@/components/inventarios/IndicadorDanos'
import { ListaInventarios, TIPOS_FILTRO, type FiltrosListaUrl } from '@/components/inventarios/ListaInventarios'
import { TareasCartera, type FiltrosTareasUrl } from '@/components/inventarios/TareasCartera'
import { PageHeader } from '@/components/ui/PageHeader'
import { Tabs } from '@/components/ui/Tabs'
import { esRolCofianza } from '@/lib/filtrosExpedientes'
import { esFiltroTareas } from '@/lib/inventario/tareas'
import { NOMBRE_ESTADO_INVENTARIO } from '@/lib/inventario/reglas'
import { useAuthStore } from '@/stores/auth.store'
import type { EstadoInventario, TipoInventario, TipoTareaInventario } from '@/types/inventario'

type Vista = 'tareas' | 'inventarios' | 'indicador'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const DIA = /^\d{4}-\d{2}-\d{2}$/
const pagina = (v: string | null) => Math.max(1, Math.floor(Number(v)) || 1)
const uno = <T extends string>(v: string | null, validos: readonly string[]): T | undefined => (v && validos.includes(v) ? (v as T) : undefined)

// useSearchParams necesita un Suspense por encima (si no, la build falla al prerenderizar la página).
export default function InventariosPage() {
  return (
    <Suspense fallback={null}>
      <Inventarios />
    </Suspense>
  )
}

function Inventarios() {
  const router = useRouter()
  const pathname = usePathname()
  const sp = useSearchParams()
  const user = useAuthStore((s) => s.user)
  const esCofianza = esRolCofianza(user?.rol)
  const tieneModulo = esCofianza || user?.rol === 'inmobiliaria'

  const vistaUrl = sp.get('vista')
  const vista: Vista = vistaUrl === 'inventarios' || (vistaUrl === 'indicador' && esCofianza) ? vistaUrl : 'tareas'

  const filtrosTareas = useMemo<FiltrosTareasUrl>(() => {
    const filtro = sp.get('filtro')
    const responsable = sp.get('responsable')
    return {
      filtro: esFiltroTareas(filtro) ? filtro : 'abiertas',
      tipo: uno<TipoTareaInventario>(sp.get('tipo'), ['captacion', 'entrada', 'salida']),
      // Solo lo que ofrece el selector: «sin» o «asignadas a mí» (un enlace con otra persona no filtra a escondidas).
      responsable: responsable === 'sin' || (!esCofianza && responsable && responsable === user?.id) ? responsable : undefined,
      page: pagina(sp.get('page')),
    }
  }, [sp, esCofianza, user?.id])

  const filtrosLista = useMemo<FiltrosListaUrl>(() => {
    const uuid = (k: string) => {
      const v = sp.get(k)
      return v && UUID.test(v) ? v : undefined
    }
    const dia = (k: string) => {
      const v = sp.get(k)
      return v && DIA.test(v) ? v : undefined
    }
    return {
      tipo: uno<TipoInventario>(sp.get('tipo'), TIPOS_FILTRO),
      estado: uno<EstadoInventario>(sp.get('estado'), Object.keys(NOMBRE_ESTADO_INVENTARIO)),
      asesor: uuid('asesor'),
      desde: dia('desde'),
      hasta: dia('hasta'),
      inmobiliaria_id: esCofianza ? uuid('inmobiliaria_id') : undefined,
      page: pagina(sp.get('page')),
    }
  }, [sp, esCofianza])

  const ir = useCallback(
    (v: Vista, filtros: object = {}) => {
      const q = new URLSearchParams({ vista: v })
      for (const [k, val] of Object.entries(filtros)) if (val !== undefined && val !== '' && !(k === 'page' && val === 1)) q.set(k, String(val))
      router.replace(`${pathname}?${q.toString()}`, { scroll: false })
    },
    [router, pathname],
  )

  const tabs = [
    { id: 'tareas', label: 'Tareas' },
    { id: 'inventarios', label: 'Inventarios' },
    ...(esCofianza ? [{ id: 'indicador', label: 'Indicador de daños' }] : []),
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="Inventarios"
        subtitle={
          esCofianza
            ? 'Los inventarios de todas las inmobiliarias, lo que falta por tomar y el indicador de daños.'
            : 'Lo que falta por tomar en sus inmuebles y todos sus inventarios.'
        }
      />
      {!user ? null : !tieneModulo ? (
        <p className="rounded-lg border border-gray-200 bg-white px-4 py-6 text-center text-sm text-gray-600">
          Los inventarios los gestiona la inmobiliaria que administra el inmueble.
        </p>
      ) : (
        <>
          <Tabs tabs={tabs} activeTab={vista} onChange={(id) => ir(id as Vista)} />
          <div role="tabpanel" id={`panel-${vista}`} aria-labelledby={`tab-${vista}`}>
            {vista === 'tareas' && (
              <TareasCartera filtros={filtrosTareas} onCambiar={(f) => ir('tareas', f)} usuarioId={user.id} esCofianza={esCofianza} />
            )}
            {vista === 'inventarios' && <ListaInventarios filtros={filtrosLista} onCambiar={(f) => ir('inventarios', f)} esCofianza={esCofianza} />}
            {vista === 'indicador' && esCofianza && <IndicadorDanos />}
          </div>
        </>
      )}
    </div>
  )
}
