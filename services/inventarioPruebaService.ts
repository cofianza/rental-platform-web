/**
 * Prueba sin conexión del inventario: sube una foto guardada en el teléfono para que la API verifique su huella.
 * Solo administrador; la API no guarda la foto.
 */

import { apiClient } from '@/lib/api'
import type { FotoPrueba, VeredictoFotoPrueba } from '@/types/inventarioPrueba'

export const inventarioPruebaService = {
  async subirFoto(foto: FotoPrueba): Promise<VeredictoFotoPrueba> {
    const fd = new FormData()
    fd.append('sesion_id', foto.sesion_id)
    fd.append('indice', String(foto.indice))
    fd.append('sha256', foto.sha256)
    fd.append('capturada_en', foto.capturada_en)
    // Sin ubicación el campo no va: la API lo cuenta como dato faltante.
    if (foto.lat !== undefined && foto.lng !== undefined) {
      fd.append('lat', String(foto.lat))
      fd.append('lng', String(foto.lng))
    }
    if (foto.precision !== undefined) fd.append('precision', String(foto.precision))
    fd.append('dispositivo_id', foto.dispositivo_id)
    fd.append('navegador', foto.navegador)
    fd.append('foto', new Blob([foto.bytes], { type: 'image/jpeg' }), `foto-${foto.indice}.jpg`)

    const response = await apiClient.raw('/inventario-prueba/fotos', { method: 'POST', body: fd })
    return ((await response.json()) as { data: VeredictoFotoPrueba }).data
  },
}
