/**
 * La cartera de fichas en que Cofianza busca y registra a la persona de un estudio (revisión del 1-dic). Cofianza no
 * tiene cartera propia (ve las fichas de todas las inmobiliarias): sin esto, el estudio de la inmobiliaria B podía
 * quedar atado a la ficha de la persona en la inmobiliaria A. Con el inmueble del estudio, la API busca y registra en la
 * cartera de ESE inmueble (su inmobiliaria o su propietario), leída en el servidor. Pura.
 */

import { esRolCofianza } from '@/lib/filtrosExpedientes'

/**
 * El inmueble que se manda a la API al buscar o registrar a la persona: solo para Cofianza y con un inmueble elegido.
 * undefined (nada cambia) para la inmobiliaria, el propietario y el estudio sin propiedad.
 */
export function inmuebleDeLaCartera(
  paso1: { sinInmueble?: boolean; inmueble?: { id: string } | null },
  rol: string | null | undefined,
): string | undefined {
  return esRolCofianza(rol) && !paso1.sinInmueble ? paso1.inmueble?.id : undefined
}
