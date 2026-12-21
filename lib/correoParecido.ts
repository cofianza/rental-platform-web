/**
 * «ana@gamil.com» → «ana@gmail.com»: sugiere el correo cuando el dominio se parece a uno de los de uso común. Solo
 * sugiere, nunca bloquea: un correo así puede existir. Con un dominio mal escrito el enlace no llega y el estudio se
 * queda esperando a alguien que no recibió nada.
 */

const PROVEEDORES = ['gmail', 'hotmail', 'outlook', 'yahoo', 'icloud']

/** Terminaciones que existen además de «.com», por proveedor: no son un error. */
const OTRAS: Record<string, string[]> = {
  hotmail: ['es'],
  outlook: ['es'],
  yahoo: ['es', 'com.co'],
}

/** Dominios reales a una letra de uno conocido. */
const NO_SON_ERRORES = new Set(['mail', 'email', 'ymail', 'cloud'])

/** ¿Son iguales salvo una letra de más, de menos, cambiada o dos seguidas invertidas? */
export function aUnaLetra(a: string, b: string): boolean {
  if (a === b) return true
  if (Math.abs(a.length - b.length) > 1) return false
  let i = 0
  while (i < a.length && a[i] === b[i]) i++
  const [x, y] = [a.slice(i), b.slice(i)]
  return (
    x.slice(1) === y.slice(1) ||
    x.slice(1) === y ||
    x === y.slice(1) ||
    (x.length > 1 && x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2))
  )
}

/** El correo que probablemente quiso escribir, o null si no hay nada que sugerir. */
export function correoSugerido(correo: string | null | undefined): string | null {
  const partes = /^([^\s@]+)@([a-z0-9.-]+)$/i.exec((correo ?? '').trim())
  if (!partes) return null
  const dominio = partes[2].toLowerCase()
  const [nombre, ...resto] = dominio.split('.')
  if (NO_SON_ERRORES.has(nombre)) return null
  const proveedor = PROVEEDORES.find((p) => aUnaLetra(nombre, p))
  if (!proveedor) return null

  const final = resto.join('.')
  // «gmail», «gmail.co» y «gmail.con» quieren decir «gmail.com». «.com.co», solo con el nombre exacto de los que no lo
  // tienen: a una letra hay empresas de verdad (itcloud.com.co), y el correo le llegaría a un desconocido.
  const esCom =
    final === 'com.co' ? ['gmail', 'hotmail', 'outlook'].includes(nombre) : aUnaLetra(final, 'com') || ['', 'c', 'com.'].includes(final)
  const terminacion = OTRAS[proveedor]?.includes(final) ? final : esCom ? 'com' : null
  if (!terminacion) return null

  const sugerido = `${proveedor}.${terminacion}`
  return sugerido === dominio ? null : `${partes[1]}@${sugerido}`
}

/** Como lo guarda la API: dos letras y el dominio. */
export const correoEnmascarado = (correo: string) => correo.trim().replace(/^([^@]{0,2})[^@]*@/, '$1***@')
