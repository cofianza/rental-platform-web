/**
 * Entrar y salir del modo «ver el panel» (lib/verPanel.ts). Ambos recargan la
 * página: el store, las listas y las lecturas en vuelo de la vista anterior no
 * pasan a la siguiente. Al recargar, authService.checkSession restaura la vista.
 */
import { apiClient } from '@/lib/api'
import { guardarPanel, leerPanelGuardado, panelActivo, quitarPanelGuardado, rutaDeVuelta, type IDatosPanel } from '@/lib/verPanel'

export const verPanelService = {
  /** Activa la vista (la API la registra en la bitácora) y abre el Inicio de esa cuenta. */
  async entrar(perfilId: string, volverA: string): Promise<void> {
    const { data } = await apiClient.post<IDatosPanel>(`/admin/ver-panel/${perfilId}`)
    guardarPanel({ perfilId, nombre: data.nombre, rol: data.permisos.rol, volverA })
    window.location.assign('/dashboard')
  },

  /**
   * Vuelve a la vista de Cofianza, a la lista desde la que se entró. La vista
   * en memoria no se apaga aquí (quitarPanelGuardado): si se cancela la salida,
   * la página sigue en solo lectura.
   */
  salir(): void {
    const destino = rutaDeVuelta(panelActivo() ?? leerPanelGuardado())
    quitarPanelGuardado()
    window.location.assign(destino)
  },
}
