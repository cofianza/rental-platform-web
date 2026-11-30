/**
 * Contratos sin matrícula de arrendador (pedido de Gerencia del 30-nov-2026). Cofianza puede autorizar a una
 * inmobiliaria a generar contratos sin su matrícula de arrendador: la API deja de pedirla (perfil, asistente de
 * contratos y flujo anterior) y, si la inmobiliaria no escribió el número, el contrato dice «Pendiente». Si lo
 * escribió, se imprime normal y «expedida por» se sigue pidiendo. Pura: la regla vive en la API, aquí solo los textos.
 */

/** Lo que imprime el contrato en lugar de la matrícula. */
export const MATRICULA_PENDIENTE = 'Pendiente'

/** La nota de «Datos de mi inmobiliaria» cuando la organización está autorizada. */
export const NOTA_SIN_MATRICULA =
  'Cofianza autorizó a su inmobiliaria a generar contratos sin matrícula de arrendador. Si deja el número en blanco, en el contrato saldrá «Pendiente»; si lo escribe, escriba también la entidad que la expidió.'

/** Ayuda del campo «Matrícula expedida por», según la autorización. */
export function ayudaMatriculaExpedidaPor(sinMatricula: boolean): string {
  return sinMatricula
    ? 'Entidad que expidió la matrícula. Si escribe el número de matrícula, también es necesaria para generar el contrato.'
    : 'Entidad que expidió la matrícula. Se imprime en el contrato y sin ella no se puede generar.'
}

/** Cómo se ve la matrícula del arrendador en el resumen del contrato (null = sin registrar). */
export function matriculaEnResumen(a: {
  matricula: string | null
  matriculaExpedidaPor: string | null
  matriculaPendiente?: boolean
}): string | null {
  if (a.matricula) return `N° ${a.matricula}${a.matriculaExpedidaPor ? `, expedida por ${a.matriculaExpedidaPor}` : ''}`
  return a.matriculaPendiente ? MATRICULA_PENDIENTE : null
}

/** Con la autorización, el documento de la matrícula deja de contar como obligatorio en «Documentos legales». */
export function documentoObligatorio(tipo: string, obligatorio: boolean, sinMatricula: boolean): boolean {
  return tipo === 'matricula_arrendador' && sinMatricula ? false : obligatorio
}

/** Lo que dice la gestión de inmobiliarias (administrador) sobre la autorización. */
export function estadoAutorizacionSinMatricula(o: {
  contratos_sin_matricula?: boolean
  contratos_sin_matricula_en?: string | null
  contratos_sin_matricula_por?: string | null
}, formatoFecha: (iso: string) => string): string {
  if (!o.contratos_sin_matricula) return 'No autorizada: los contratos de la inmobiliaria exigen la matrícula de arrendador.'
  const cuando = o.contratos_sin_matricula_en ? ` el ${formatoFecha(o.contratos_sin_matricula_en)}` : ''
  const quien = o.contratos_sin_matricula_por ? ` por ${o.contratos_sin_matricula_por}` : ''
  return `Autorizada${cuando}${quien}: la inmobiliaria puede generar contratos sin matrícula de arrendador; si no la registra, el contrato dice «Pendiente».`
}
