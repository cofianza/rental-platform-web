'use client'

/**
 * Adenda 7 §4.4 en el detalle del estudio: con la adenda vigente, quien gestiona el estudio (inmobiliaria o
 * propietario, también un administrador en «ver como») lee solo «Arrendatario» y «Segundo firmante». El detalle
 * lo enciende con el `vigente` de `GET /expedientes/:id/resultado` (el mismo que decide la pantalla de resultado).
 * Fuera del detalle no hay proveedor: todo sigue igual.
 */

import { createContext, useCallback, useContext } from 'react'
import { conVocabulario } from '@/lib/vocabularioA7'

export const VocabularioA7Context = createContext(false)

/** ¿Esta vista lleva el vocabulario de la Adenda 7? */
export function useVocabularioA7(): boolean {
  return useContext(VocabularioA7Context)
}

/** Traduce un texto para mostrarlo (nunca para compararlo). Apagado, lo deja igual. */
export function useTextoA7(): <T extends string | null | undefined>(texto: T) => T {
  const a7 = useContext(VocabularioA7Context)
  return useCallback(<T extends string | null | undefined>(texto: T) => conVocabulario(a7, texto), [a7])
}
