/**
 * Modo «ver el panel como la inmobiliaria / el propietario» (solo administrador).
 *
 * Desde la lista de Inmobiliarias (o Propietarios) Cofianza abre el panel
 * COMPLETO de esa cuenta tal como lo ve ella, para soporte. Mientras dura:
 * - el store de sesión tiene el usuario y los permisos de la cuenta vista (los
 *   menús, el shell y las pantallas se deciden como para ella);
 * - toda petición a la API lleva `X-Ver-Panel` (lib/api.ts) y la API responde
 *   como esa cuenta, salvo la sesión del administrador (renovar, /auth/me,
 *   permisos, cerrar sesión) y la activación;
 * - es SOLO LECTURA: la web corta las escrituras antes de salir y la API las
 *   rechaza con 403.
 * Se guarda en sessionStorage (solo esta pestaña) para sobrevivir a una
 * recarga; entrar y salir recargan la página, así no queda nada en memoria de
 * la vista anterior.
 */
import { create } from 'zustand'
import { descartarTodoEnVuelo } from './requestCoalesce'
import type { IMeResponse } from '@/types/auth'
import type { PermissionMap } from '@/types/permissions'

export type RolPanel = 'inmobiliaria' | 'propietario'

export interface PanelGuardado {
  perfilId: string
  /** Nombre de la inmobiliaria, o del propietario. */
  nombre: string
  rol: RolPanel
  /** Adónde volver al salir (la lista desde la que se entró). */
  volverA: string
}

/** Lo que devuelve la API al activar o restaurar (`/admin/ver-panel/:perfilId`). */
export interface IDatosPanel {
  usuario: IMeResponse
  permisos: { rol: RolPanel; permissions: PermissionMap }
  nombre: string
}

const CLAVE = 'cofianza-ver-panel'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const RUTAS_DE_VUELTA = ['/inmobiliarias', '/propietarios']

interface EstadoPanel {
  panel: PanelGuardado | null
  /** El administrador que mira: la sesión real de la pestaña. */
  idReal: string | null
}

export const useVerPanel = create<EstadoPanel>(() => ({ panel: null, idReal: null }))

/** ¿Esta pestaña está viendo el panel de una cuenta? Para esconder lo que saca de la web (enlaces de pago). */
export function useEnVerPanel(): boolean {
  return useVerPanel((s) => s.panel !== null)
}

/** El panel activo en esta pestaña, o null. */
export function panelActivo(): PanelGuardado | null {
  return useVerPanel.getState().panel
}

/**
 * Id del usuario dueño de la sesión: el administrador mientras ve un panel
 * (el store tiene el de la cuenta vista), o null fuera del modo.
 */
export function idRealDeLaSesion(): string | null {
  return useVerPanel.getState().idReal
}

/** Valida lo guardado (sessionStorage es editable): solo un uuid y un rol conocido. Pura. */
export function parsearPanelGuardado(texto: string | null): PanelGuardado | null {
  if (!texto) return null
  try {
    const v = JSON.parse(texto) as Partial<PanelGuardado>
    if (typeof v.perfilId !== 'string' || !UUID.test(v.perfilId)) return null
    if (v.rol !== 'inmobiliaria' && v.rol !== 'propietario') return null
    return {
      perfilId: v.perfilId,
      rol: v.rol,
      nombre: typeof v.nombre === 'string' ? v.nombre.slice(0, 200) : '',
      volverA: typeof v.volverA === 'string' && RUTAS_DE_VUELTA.includes(v.volverA) ? v.volverA : RUTAS_DE_VUELTA[0],
    }
  } catch {
    return null
  }
}

export function leerPanelGuardado(): PanelGuardado | null {
  try {
    return parsearPanelGuardado(sessionStorage.getItem(CLAVE))
  } catch {
    return null
  }
}

export function guardarPanel(panel: PanelGuardado): void {
  try {
    sessionStorage.setItem(CLAVE, JSON.stringify(panel))
  } catch {
    // Storage bloqueado: el modo dura hasta recargar.
  }
}

/**
 * Borra solo lo guardado: la vista sigue en memoria hasta que la página se va.
 * Para «Salir del panel»: si el navegador pregunta «¿Salir del sitio?» (una
 * pantalla con cambios sin guardar) y se cancela, la barra y el bloqueo de
 * escrituras siguen; la próxima carga ya es de Cofianza.
 */
export function quitarPanelGuardado(): void {
  try {
    sessionStorage.removeItem(CLAVE)
  } catch {
    // Storage bloqueado: no hay nada que borrar.
  }
}

/** Borra lo guardado y apaga la vista en memoria (sesión nueva, cierre de sesión, restauración fallida). */
export function olvidarPanel(): void {
  quitarPanelGuardado()
  useVerPanel.setState({ panel: null, idReal: null })
}

/** Enciende el modo en memoria (lo llama authService al restaurar). */
export function encenderPanel(panel: PanelGuardado, idReal: string): void {
  // Las lecturas compartidas en vuelo (lib/requestCoalesce) se pidieron como el administrador: no se reutilizan.
  descartarTodoEnVuelo()
  useVerPanel.setState({ panel, idReal })
}

/** Adónde llevar al administrador al salir (solo las listas conocidas). Pura. */
export function rutaDeVuelta(panel: PanelGuardado | null): string {
  return panel && RUTAS_DE_VUELTA.includes(panel.volverA) ? panel.volverA : RUTAS_DE_VUELTA[0]
}

/**
 * Rutas de la API que siempre van como el administrador (la sesión y la
 * activación): sin cabecera, y sus escrituras (renovar, cerrar sesión) pasan.
 * Igual que `rutaSinVistaPanel` en la API. Pura.
 */
export function rutaDeLaSesion(endpoint: string): boolean {
  const ruta = endpoint.split('?')[0].replace(/\/+$/, '')
  return (
    ruta === '/auth/me' ||
    ruta === '/auth/permissions' ||
    ruta === '/auth/refresh' ||
    ruta === '/auth/logout' ||
    ruta === '/admin/ver-panel' ||
    ruta.startsWith('/admin/ver-panel/')
  )
}
