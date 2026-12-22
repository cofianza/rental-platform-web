/**
 * Espejo de rental-platform-api/src/lib/telefono.ts (noEsCelularColombiano): un
 * número de Colombia (+57, 0057, 57 con 10 dígitos o 10 dígitos sin indicativo)
 * que no es un celular. El celular empieza por 3 y tiene 10 dígitos; a un fijo
 * no le llega por WhatsApp el enlace para firmar. Los de otros países no se juzgan.
 * Si cambia allá, se cambia aquí: el API sigue siendo la puerta.
 */
export function noEsCelularColombiano(telefono: string | null | undefined): boolean {
  const limpio = (telefono ?? '').trim().replace(/[\s().-]/g, '')
  const digitos = limpio.replace(/\D/g, '')
  const nacional = limpio.startsWith('+57')
    ? digitos.slice(2)
    : limpio.startsWith('0057')
      ? digitos.slice(4)
      : digitos.length === 12 && digitos.startsWith('57') && !limpio.startsWith('+')
        ? digitos.slice(2)
        : digitos.length === 10 && !limpio.startsWith('+')
          ? digitos
          : null
  return nacional !== null && !/^3\d{9}$/.test(nacional)
}

/** Junto al campo: el número escrito es un fijo (o no es un celular de Colombia). */
export const MENSAJE_NO_ES_CELULAR =
  'Escriba un celular: en Colombia empieza por 3 y tiene 10 dígitos. A un teléfono fijo no le llega por WhatsApp el enlace para firmar.'

/** Dígitos del celular después del indicativo. Son 10, salvo Argentina (9 + área + número) y Brasil. */
const MAXIMO_LOCAL: Record<string, number> = { '+54': 11, '+55': 11 }
export const maximoLocalCelular = (indicativo: string): number => MAXIMO_LOCAL[indicativo] ?? 10

/** ¿Sin número? PhoneInput emite el indicativo aunque no se haya escrito nada («+57 »). */
export function celularVacio(valor: string | null | undefined): boolean {
  return /^(\+[\d-]{1,6})?$/.test((valor ?? '').trim())
}

/**
 * Lo que tiene de malo el celular de un registro (null = nada). PhoneInput emite «+<indicativo> <número>». En Colombia
 * son 10 dígitos; en los demás países el largo cambia (8 en Panamá, 9 en España o Chile, 11 en Brasil), así que solo se
 * pide un número posible: desde 7 dígitos y sin pasar del máximo de su país (un número pegado con otro indicativo).
 */
export function problemaCelular(valor: string | null | undefined): string | null {
  if (celularVacio(valor)) return 'Celular requerido'
  const texto = (valor ?? '').trim()
  const local = texto.replace(/^\+[\d-]+\s+/, '').replace(/\D/g, '')
  if (!texto.startsWith('+') || /^\+57(\s|$)/.test(texto)) return local.length === 10 ? null : 'El celular debe tener 10 dígitos'
  if (local.length < 7) return 'Escriba el celular completo'
  const indicativo = texto.split(/\s/)[0]
  return local.length <= maximoLocalCelular(indicativo) ? null : 'Revise el celular: elija el país y escriba el número sin el indicativo'
}

/**
 * Al corregir un celular ya registrado: lo que tiene de malo el número escrito. null = sirve, quedó vacío o es el
 * mismo (sigue el registrado): un número a medias nunca se descarta en silencio.
 */
export function problemaCelularCorregido(valor: string, registrado: string | null | undefined): string | null {
  const digitos = (t: string | null | undefined) => (t ?? '').replace(/\D/g, '')
  if (celularVacio(valor) || digitos(valor) === digitos(registrado)) return null
  return problemaCelular(valor)
}
