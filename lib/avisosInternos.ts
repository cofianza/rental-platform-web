/**
 * Lista de «Avisos internos por WhatsApp» de Configuración → Empresa: quienes reciben el WhatsApp
 * cuando un estudio necesita revisión o aprobación y cuando se registra una inmobiliaria o un propietario.
 * La API valida lo mismo (empresa.schema.ts); aquí es para marcar cada fila antes de enviar.
 */

export interface DestinoAvisoInterno {
  nombre: string
  telefono: string
}

/** Igual que MAX_AVISOS_WHATSAPP de la API (empresa.schema.ts): cambiar los dos. Cada aviso es un mensaje por persona. */
export const MAX_AVISOS_WHATSAPP = 10

export type ErroresFila = { nombre?: string; telefono?: string }

/** «+57 300 123 4567» (lo que emite PhoneInput) → «+573001234567»; solo el indicativo = sin celular. */
export function celularE164(valor: string): string {
  const limpio = (valor ?? '').replace(/[\s-]/g, '')
  return /^\+\d{1,4}$/.test(limpio) ? '' : limpio
}

/**
 * Pura: filas del formulario → la lista para la API y los errores por índice. Una fila vacía del todo
 * se descarta sin error (la persona agregó una y no la llenó).
 */
export function validarAvisos(filas: DestinoAvisoInterno[]): { lista: DestinoAvisoInterno[]; errores: Record<number, ErroresFila> } {
  const lista: DestinoAvisoInterno[] = []
  const errores: Record<number, ErroresFila> = {}
  const vistos = new Set<string>()
  filas.forEach((f, i) => {
    const nombre = (f.nombre ?? '').replace(/\s+/g, ' ').trim()
    const telefono = celularE164(f.telefono)
    if (!nombre && !telefono) return
    const e: ErroresFila = {}
    if (!nombre) e.nombre = 'Escriba el nombre: el WhatsApp saluda a la persona por este nombre.'
    if (!telefono) e.telefono = 'Escriba el celular.'
    else if (!/^\+[1-9]\d{7,14}$/.test(telefono)) e.telefono = 'Celular no válido: revise el número y el código del país.'
    else if (telefono.startsWith('+57') && !/^\+573\d{9}$/.test(telefono)) e.telefono = 'Un celular de Colombia tiene 10 dígitos y empieza por 3.'
    else if (vistos.has(telefono)) e.telefono = 'Este celular ya está en la lista.'
    if (e.nombre || e.telefono) {
      errores[i] = e
      return
    }
    vistos.add(telefono)
    lista.push({ nombre, telefono })
  })
  return { lista, errores }
}
