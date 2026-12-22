/**
 * «Datos de mi inmobiliaria» (reporte de la Oficina Virtual del 25-nov, punto 13): el único lugar con los datos de la
 * inmobiliaria para contratos y facturas, su contacto y sus documentos legales. Las rutas viejas («Datos para
 * contrato» y «Mi Inmobiliaria») redirigen aquí (next.config.ts). El propietario usa la misma página con su nombre. Pura.
 */

import { faltaDeMatriculaAutorizada } from './matriculaArrendador'
import { problemaNit } from './nit'
import { celularVacio } from './telefono'

export const RUTA_DATOS_INMOBILIARIA = '/configuracion/datos-inmobiliaria'

/** Las rutas que existían antes: redirigen a RUTA_DATOS_INMOBILIARIA (correos y notificaciones ya enviados). */
export const RUTAS_VIEJAS_DATOS_INMOBILIARIA = ['/configuracion/datos-contrato', '/configuracion/mi-inmobiliaria'] as const

/** El nombre de la página según quién la mira: la inmobiliaria o el propietario (una persona, sin organización). */
export function tituloDatosArrendador(rol: string | null | undefined): string {
  return rol === 'propietario' ? 'Mis datos de propietario' : 'Datos de mi inmobiliaria'
}

/** «/configuracion/datos-inmobiliaria?returnTo=…» para volver a donde estaba después de guardar. */
export function rutaDatosConRegreso(returnTo: string): string {
  return `${RUTA_DATOS_INMOBILIARIA}?returnTo=${encodeURIComponent(returnTo)}`
}

/** Lo que se lee de los datos para revisarlos (el formulario o el perfil guardado). */
export interface DatosParaContrato {
  razon_social?: string | null
  nit?: string | null
  representante_legal?: string | null
  representante_legal_tipo_documento?: string | null
  representante_legal_documento?: string | null
  domicilio_direccion?: string | null
  domicilio_ciudad?: string | null
  matricula_arrendador?: string | null
  matricula_expedida_por?: string | null
  whatsapp_recaudo?: string | null
  email_recaudo?: string | null
  cuenta_recaudo_banco?: string | null
  cuenta_recaudo_tipo?: string | null
  cuenta_recaudo_numero?: string | null
  cuenta_recaudo_titular_nombre?: string | null
  cuenta_recaudo_titular_nit?: string | null
}

const vacio = (v: string | null | undefined) => !v?.trim()

/**
 * Lo que impide GUARDAR: solo un dato mal escrito, nunca uno que falte. Con doce campos obligatorios de una vez, quien
 * no tenía a mano la cuenta de recaudo perdía todo lo que ya había escrito.
 */
export function problemasParaGuardar(d: DatosParaContrato, esInmobiliaria: boolean): string[] {
  const lista: string[] = []
  if (!celularVacio(d.whatsapp_recaudo) && !/^\+?\d{7,15}$/.test((d.whatsapp_recaudo ?? '').replace(/[\s-]/g, ''))) {
    lista.push('WhatsApp del arrendador: escriba el número completo')
  }
  if (!vacio(d.email_recaudo) && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(d.email_recaudo!.trim())) {
    lista.push('Email: escriba un correo válido')
  }
  // Un NIT con el dígito equivocado se guardaba y solo aparecía al crear el contrato.
  const nit = esInmobiliaria && !vacio(d.nit) ? problemaNit(d.nit!) : null
  if (nit) lista.push(nit)
  // El API exige los dos o ninguno.
  if (vacio(d.representante_legal_tipo_documento) !== vacio(d.representante_legal_documento)) {
    lista.push('Documento del representante legal: tipo y número juntos, o ninguno de los dos')
  }
  return lista
}

/**
 * Lo que falta para publicar inmuebles y generar contratos (el mismo grupo que exige el API: checkPerfilCompletitud).
 * `matricula`: «obligatoria», «opcional» (Cofianza autorizó contratar sin ella) o «no_leida» (no se sabe: no se pide).
 */
export function faltantesParaContratos(
  d: DatosParaContrato,
  o: { esInmobiliaria: boolean; matricula: 'obligatoria' | 'opcional' | 'no_leida' },
): string[] {
  const requeridos: Array<[string | null | undefined, string]> = [
    ...(o.esInmobiliaria
      ? ([
          [d.razon_social, 'Nombre comercial / Razón social'],
          [d.nit, 'NIT'],
          [d.representante_legal, 'Representante legal'],
        ] as Array<[string | null | undefined, string]>)
      : []),
    [d.domicilio_direccion, 'Domicilio (dirección)'],
    [d.domicilio_ciudad, 'Domicilio (ciudad)'],
    ...(o.esInmobiliaria && o.matricula === 'obligatoria'
      ? ([[d.matricula_arrendador, 'Matrícula de arrendador']] as Array<[string | null | undefined, string]>)
      : []),
    [d.cuenta_recaudo_banco, 'Banco de la cuenta de recaudo'],
    [d.cuenta_recaudo_tipo, 'Tipo de cuenta'],
    [d.cuenta_recaudo_numero, 'Número de cuenta'],
    [d.cuenta_recaudo_titular_nombre, 'Titular de la cuenta'],
    [d.cuenta_recaudo_titular_nit, 'NIT/CC del titular'],
    [celularVacio(d.whatsapp_recaudo) ? null : d.whatsapp_recaudo, 'WhatsApp del arrendador: es donde recibe el enlace para firmar el contrato'],
    [d.email_recaudo, 'Email'],
  ]
  const lista = requeridos.filter(([valor]) => vacio(valor)).map(([, etiqueta]) => etiqueta)
  // Con la autorización la matrícula es opcional, pero un número sin entidad no se imprime: el contrato la pediría.
  const entidad =
    o.esInmobiliaria && o.matricula === 'opcional' ? faltaDeMatriculaAutorizada(d.matricula_arrendador, d.matricula_expedida_por) : null
  return entidad ? [...lista, entidad] : lista
}

/**
 * Lo que además imprime el contrato de la inmobiliaria y publicar un inmueble no pide (asistente de contratos del API:
 * PERFIL_ARRENDADOR_INCOMPLETO). El contrato del propietario directo no los lleva.
 */
export function faltantesSoloContratos(
  d: DatosParaContrato,
  o: { esInmobiliaria: boolean; matricula: 'obligatoria' | 'opcional' | 'no_leida' },
): string[] {
  if (!o.esInmobiliaria) return []
  const lista: string[] = []
  if (vacio(d.representante_legal_tipo_documento) || vacio(d.representante_legal_documento)) {
    lista.push('Tipo y número de documento del representante legal')
  }
  if (o.matricula === 'obligatoria' && vacio(d.matricula_expedida_por)) lista.push('Matrícula expedida por')
  return lista
}
