'use client'

/**
 * Verificación pública del PDF definitivo de un inventario (módulo de inventario v1.1, numeral 8.2): trae la huella que
 * Cofianza guardó al generarlo y calcula, en el navegador, la del archivo que la persona carga. El archivo no se envía.
 */

import { useCallback, useEffect, useState } from 'react'
import { esErrorTransitorio, mensajeParaProspecto } from '@/lib/errorMessages'
import { huellaSha256 } from '@/lib/inventario/camara'
import { inventarioVerificacionService } from '@/services/inventarioVerificacionService'
import type { IVerificacionInventario } from '@/types/inventario'

/** El código que va impreso en el PDF: 24 caracteres hexadecimales. */
const CODIGO = /^[0-9a-f]{24}$/i
/** Un archivo más grande no es el PDF del inventario y leerlo entero en memoria podría colgar el celular. */
const BYTES_MAXIMOS = 100 * 1024 * 1024

export interface ComparacionInventario {
  nombre: string
  huella: string
  coincide: boolean
}

export function useVerificacionInventario(codigo: string) {
  const valido = CODIGO.test(codigo)
  const [datos, setDatos] = useState<IVerificacionInventario | null>(null)
  const [cargando, setCargando] = useState(valido)
  const [error, setError] = useState<{ mensaje: string; reintentable: boolean } | null>(
    valido ? null : { mensaje: 'Este código no es válido. Revise que lo copió completo.', reintentable: false },
  )

  // El estado se cambia en la respuesta, no al pedirla (la carga inicial ya empieza «cargando»).
  const traer = useCallback(
    () =>
      inventarioVerificacionService.verificar(codigo.toLowerCase()).then(
        (r) => {
          setDatos(r)
          setError(null)
          setCargando(false)
        },
        (e) => {
          setError({
            mensaje: mensajeParaProspecto(e, 'No encontramos un documento con este código. Revise que lo copió completo.'),
            reintentable: esErrorTransitorio(e),
          })
          setCargando(false)
        },
      ),
    [codigo],
  )

  useEffect(() => {
    if (valido) void traer()
  }, [traer, valido])

  /** Reintentar después de una falla de red. */
  const cargar = useCallback(() => {
    setCargando(true)
    return traer()
  }, [traer])

  /** Calcula la huella SHA-256 del archivo y la compara con la registrada. Lanza con el mensaje si no se pudo leer. */
  const comparar = useCallback(
    async (archivo: File): Promise<ComparacionInventario> => {
      if (!datos) throw new Error('Todavía no se cargó el documento a comparar.')
      if (archivo.size > BYTES_MAXIMOS) throw new Error('El archivo es demasiado grande: no es el PDF del inventario.')
      if (!globalThis.crypto?.subtle) throw new Error('Este navegador no puede calcular la huella. Pruebe con otro navegador.')
      let huella: string
      try {
        huella = await huellaSha256(await archivo.arrayBuffer())
      } catch {
        throw new Error('No se pudo leer el archivo. Intente de nuevo.')
      }
      return { nombre: archivo.name, huella, coincide: huella === datos.sha256.toLowerCase() }
    },
    [datos],
  )

  return { datos, cargando, error, cargar, comparar }
}
