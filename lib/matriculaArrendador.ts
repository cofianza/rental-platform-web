/**
 * Contratos sin matrícula de arrendador (pedido de Gerencia del 30-nov-2026). Cofianza puede autorizar a una
 * inmobiliaria a generar contratos sin su matrícula de arrendador: la API deja de pedirla (perfil, asistente de
 * contratos y flujo anterior) y, si la inmobiliaria no escribió el número, el contrato dice «Pendiente» y en el Anexo
 * la declaración del arrendador no menciona la matrícula (Gerencia, 30-nov-2026: 1-A y 2-B). Si escribió el número, se
 * imprime normal y «expedida por» se sigue pidiendo. Pura: la regla vive en la API, aquí solo los textos.
 */

/** Lo que imprime el contrato en lugar de la matrícula. */
export const MATRICULA_PENDIENTE = 'Pendiente'

/** Lo que se escribe en el campo cuando no hay matrícula (comparado sin tildes, mayúsculas ni signos). */
const MARCADORES_SIN_MATRICULA = new Set([
  'NA',
  'N A',
  'NO APLICA',
  'NO TIENE',
  'NO TIENE MATRICULA',
  'NO HAY',
  'NO REGISTRA',
  'NO',
  'PENDIENTE',
  'EN TRAMITE',
  'POR DEFINIR',
  'SIN',
  'SIN MATRICULA',
  'SIN NUMERO',
  'SN',
  'S N',
  'ND',
  'N D',
  'NINGUNA',
  'NINGUNO',
])

/**
 * ¿Este valor del campo «matrícula de arrendador» NO es un número de matrícula? Vacío; solo ceros y/o signos («000»,
 * «0», «-»); o un marcador («N/A», «NO APLICA», «PENDIENTE», «SIN», «S/N», «SIN NÚMERO», «NINGUNO», «NO», «NO
 * REGISTRA», «EN TRÁMITE», «N/D», «POR DEFINIR», «XXX»…), sin distinguir mayúsculas ni tildes. El marcador tiene que
 * ser TODO el valor: «0001», «MA-000», «000 A» o «000X» siguen siendo un número. La misma regla que la API
 * (perfil-arrendador/matricula-pendiente.ts, con la misma lista): cuenta SOLO con la autorización de Cofianza.
 */
export function sinNumeroMatricula(valor: string | null | undefined): boolean {
  if (!valor || !valor.trim()) return true
  if (/^[0\s\p{P}\p{S}]+$/u.test(valor)) return true
  const t = valor
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim()
  return MARCADORES_SIN_MATRICULA.has(t) || /^X+$/.test(t)
}

/** Con la autorización, un valor escrito que no es número de matrícula: lo que se le explica en «Datos de mi inmobiliaria». */
export function notaValorNoEsMatricula(valor: string | null | undefined): string | null {
  const v = valor?.trim()
  return v && sinNumeroMatricula(v)
    ? `El valor «${v}» no es un número de matrícula: en el contrato saldrá «Pendiente». Si tiene matrícula, escriba el número real y la entidad que la expidió.`
    : null
}

/** La nota de «Datos de mi inmobiliaria» cuando la organización está autorizada (quien puede editar). */
export const NOTA_SIN_MATRICULA =
  'Cofianza autorizó a su inmobiliaria a generar contratos sin matrícula de arrendador. Si deja el número en blanco, en el contrato saldrá «Pendiente» y, si usa su propio contrato con el Anexo de condiciones, la declaración del arrendador en el Anexo no mencionará la matrícula. Si lo escribe, escriba también la entidad que la expidió.'

/** La misma nota para quien la ve en modo lectura (sin instrucciones de edición). */
export const NOTA_SIN_MATRICULA_LECTURA =
  'Cofianza autorizó a su inmobiliaria a generar contratos sin matrícula de arrendador. Mientras el número esté en blanco, en el contrato saldrá «Pendiente» y, si la inmobiliaria usa su propio contrato con el Anexo de condiciones, la declaración del arrendador en el Anexo no mencionará la matrícula.'

/** No se pudo leer la autorización (la API lo marca con contratos_sin_matricula_no_leida): no es que falte la matrícula. */
export const AUTORIZACION_NO_VERIFICADA =
  'No pudimos verificar la autorización de Cofianza para contratar sin matrícula. Recargue la página para intentarlo de nuevo.'

/** Lo que falta para guardar si, con la autorización, hay número de matrícula pero no la entidad que la expidió. */
export const FALTA_EXPEDIDA_POR = 'Matrícula expedida por: si escribe el número, también es necesaria para el contrato'

/** Ayuda del campo «Matrícula expedida por», según la autorización. */
export function ayudaMatriculaExpedidaPor(sinMatricula: boolean): string {
  return sinMatricula
    ? 'Entidad que expidió la matrícula. Si escribe el número de matrícula, también es necesaria para generar el contrato.'
    : 'Entidad que expidió la matrícula. Se imprime en el contrato y sin ella no se puede generar.'
}

/** Con la autorización, ¿qué falta de la matrícula para guardar? Solo la entidad si hay número (null = nada). */
export function faltaDeMatriculaAutorizada(numero: string | null | undefined, expedidaPor: string | null | undefined): string | null {
  return !sinNumeroMatricula(numero) && !expedidaPor?.trim() ? FALTA_EXPEDIDA_POR : null
}

/** Cómo se ve la matrícula del arrendador en el resumen del contrato (null = sin registrar). */
export function matriculaEnResumen(a: {
  matricula: string | null
  matriculaExpedidaPor: string | null
  matriculaPendiente?: boolean
}): string | null {
  // Pendiente primero: con la autorización, un «000» guardado también sale «Pendiente».
  if (a.matriculaPendiente) return `${MATRICULA_PENDIENTE} (así saldrá en el contrato)`
  if (a.matricula) return `N.º ${a.matricula}${a.matriculaExpedidaPor ? `, expedida por ${a.matriculaExpedidaPor}` : ''}`
  return null
}

/** Con la autorización, el documento de la matrícula deja de contar como obligatorio en «Documentos legales». */
export function documentoObligatorio(tipo: string, obligatorio: boolean, sinMatricula: boolean): boolean {
  return tipo === 'matricula_arrendador' && sinMatricula ? false : obligatorio
}

/**
 * Lo que dice la gestión de inmobiliarias (administrador) sobre la autorización. Sin ella, la API solo frena con el
 * campo VACÍO: lo que la inmobiliaria tenga escrito cuenta como número y se imprime (también «000» o «N/A»), así que
 * «No autorizada» no promete que los contratos «exigen» una matrícula de verdad (revisión del 30-nov).
 */
export function estadoAutorizacionSinMatricula(o: {
  contratos_sin_matricula?: boolean
  contratos_sin_matricula_en?: string | null
  contratos_sin_matricula_por?: string | null
  contratos_sin_matricula_no_leida?: boolean
}, formatoFecha: (iso: string) => string): string {
  if (o.contratos_sin_matricula_no_leida) return 'No se pudo leer la autorización. Recargue la página para intentarlo de nuevo.'
  if (!o.contratos_sin_matricula) {
    return 'No autorizada: con la matrícula de arrendador vacía no puede generar contratos; un valor como «000» o «N/A» se imprime como número.'
  }
  const cuando = o.contratos_sin_matricula_en ? ` el ${formatoFecha(o.contratos_sin_matricula_en)}` : ''
  const quien = o.contratos_sin_matricula_por ? ` por ${o.contratos_sin_matricula_por}` : ''
  return `Autorizada${cuando}${quien}: la inmobiliaria puede generar contratos sin matrícula de arrendador; si no la registra, el contrato dice «Pendiente».`
}

/**
 * El mensaje del diálogo para autorizar o quitar la autorización (el administrador), en párrafos. Al QUITARLA, la API
 * solo frena con el campo vacío: un valor que no es número («000», «N/A») vuelve a contar como número y se imprime, así
 * que el diálogo lo advierte y pide corregirlo (revisión del 30-nov; bloquearlo de verdad es decisión de Gerencia).
 * Quien corrige es el titular (solo él edita esos datos) y solo puede escribir el número real: sin la autorización el
 * formulario no deja guardar la matrícula vacía, así que a quien no tiene matrícula el valor le sigue saliendo.
 */
export function mensajeCambioSinMatricula(nombre: string, autorizada: boolean): string[] {
  return autorizada
    ? [
        `Sin la autorización, ${nombre} no podrá generar ni enviar a firma contratos, ni registrar inmuebles nuevos, mientras su matrícula de arrendador esté vacía (los contratos piden también la entidad que la expidió).`,
        `Atención: un valor que no es un número (por ejemplo «000» o «N/A») cuenta como número: no frena los contratos y volverá a imprimirse como número de matrícula. Si ${nombre} tiene guardado uno, pídale a su titular que escriba el número real en «Datos de mi inmobiliaria»; si no tiene matrícula, ese valor seguirá saliendo en sus contratos.`,
        'Los contratos ya enviados a firma y los firmados no cambian. La inmobiliaria no recibe aviso automático.',
      ]
    : [
        `${nombre} podrá registrar inmuebles y generar contratos sin matrícula de arrendador. Si la inmobiliaria no escribe su número de matrícula en «Datos de mi inmobiliaria», el contrato dirá «Pendiente» y, si usa su propio contrato con el Anexo de condiciones, la declaración del arrendador en el Anexo no mencionará la matrícula.`,
        'La inmobiliaria no recibe aviso automático.',
      ]
}

/** El aviso al guardar el cambio. Al quitarla no promete un freno que un «000» guardado no tiene. */
export function avisoCambioSinMatricula(nombre: string, autorizada: boolean): string {
  return autorizada
    ? `Autorización guardada: los contratos de ${nombre} ya no exigen la matrícula de arrendador.`
    : `Autorización quitada. Si ${nombre} tiene guardado un valor como «000», se imprimirá en sus contratos como número de matrícula: pídale a su titular que escriba el número real.`
}

/**
 * Una inmobiliaria cerrada (estado 'cerrada') no se autoriza: la API responde 409 INMOBILIARIA_CERRADA. El interruptor
 * queda desactivado (con la autorización vigente a la vista, si la tiene) y esta línea dice por qué.
 */
export const SIN_MATRICULA_ORG_CERRADA = 'Esta inmobiliaria está cerrada: la autorización no se puede cambiar.'

/** ¿Se ofrece cambiar la autorización? No si no se pudo leer (no se sabe cómo está) ni si la inmobiliaria está cerrada. */
export function puedeCambiarSinMatricula(o: { estado?: string | null; contratos_sin_matricula_no_leida?: boolean }): boolean {
  return !o.contratos_sin_matricula_no_leida && o.estado !== 'cerrada'
}

/** La fila plegada de la inmobiliaria autorizada (lo autorizado son los contratos, no la matrícula). */
export const RESUMEN_SIN_MATRICULA_AUTORIZADA = 'Contratos sin matrícula de arrendador: autorizados'

/** Lo que se muestra cuando otro administrador la cambió entre tanto (409) y ya se releyó cómo quedó. */
export const AUTORIZACION_CAMBIO_EN_OTRA_SESION = 'La autorización cambió en otra sesión. Ya se muestra cómo quedó.'
/** El mismo caso cuando no se pudo releer. */
export const AUTORIZACION_CAMBIO_SIN_RELEER = 'La autorización cambió en otra sesión. Recargue la página para ver cómo quedó.'
