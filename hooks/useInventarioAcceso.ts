'use client'

/**
 * Piloto del módulo de inventario por inmobiliaria: ¿se muestra? Sin `inmuebleId`, para la cuenta (la barra de la
 * Oficina Virtual y la lista de inventarios), leído una sola vez mientras la página esté abierta; con él, para la
 * inmobiliaria de ese inmueble (Cofianza lo ve solo si esa inmobiliaria lo tiene). `habilitado` es null mientras carga
 * o si no se pudo leer: en los dos casos no se muestra el módulo (sin aviso). `activo = false` no pregunta (p. ej. el
 * propietario, que no tiene el módulo: la API le responde 403).
 */

import { useEffect, useState } from 'react'
import { accesoDeLaCuenta, accesoLeidoDeLaCuenta } from '@/lib/inventario/acceso'
import { inventariosService } from '@/services/inventariosService'
import { useAuthStore } from '@/stores/auth.store'

export interface AccesoInventario {
  habilitado: boolean | null
  isLoading: boolean
}

export function useInventarioAcceso(inmuebleId?: string, activo = true): AccesoInventario {
  const usuarioId = useAuthStore((s) => s.user?.id ?? null)
  const clave = activo && usuarioId ? (inmuebleId ? `inmueble:${inmuebleId}` : `cuenta:${usuarioId}`) : null
  // La respuesta y de qué se pidió: si cambia el inmueble (o la cuenta), la anterior no cuenta.
  const [leido, setLeido] = useState<{ clave: string; habilitado: boolean | null } | null>(null)
  // La de la cuenta, si otra pantalla ya la leyó en esta carga de página (sin esperar ni pedirla otra vez).
  const deLaCuenta = clave && !inmuebleId && usuarioId ? accesoLeidoDeLaCuenta(usuarioId) : undefined

  useEffect(() => {
    if (!clave || !usuarioId || deLaCuenta !== undefined) return
    let vivo = true
    const lectura = inmuebleId
      ? inventariosService.acceso(inmuebleId)
      : accesoDeLaCuenta(usuarioId, () => inventariosService.acceso())
    lectura.then(
      (habilitado) => {
        if (vivo) setLeido({ clave, habilitado })
      },
      () => {
        if (vivo) setLeido({ clave, habilitado: null })
      },
    )
    return () => {
      vivo = false
    }
  }, [clave, usuarioId, inmuebleId, deLaCuenta])

  if (!activo) return { habilitado: null, isLoading: false }
  if (deLaCuenta !== undefined) return { habilitado: deLaCuenta, isLoading: false }
  if (clave && leido?.clave === clave) return { habilitado: leido.habilitado, isLoading: false }
  return { habilitado: null, isLoading: true }
}
