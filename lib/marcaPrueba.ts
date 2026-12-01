/**
 * Estudios marcados como prueba (punto 5 del reporte de la Oficina Virtual; decisión de Gerencia del 30-nov, opción C):
 * los estudios de ejemplo no se borran; se marcan y dejan de contar en contadores, listados y métricas. Los textos y
 * las reglas de la web en un lugar. Puro.
 *
 * Quién: marcar o desmarcar, administrador y operador (la API lo exige); ver la etiqueta y el filtro «Mostrar estudios
 * de prueba», todo el equipo de Cofianza. La inmobiliaria y el propietario no ven los estudios de prueba en sus listas;
 * el solicitante sí ve los suyos (su lista no es una cifra).
 */

import type { IMarcaPrueba } from '@/types/expediente'

/** Roles que marcan o desmarcan (Gerencia/Consulta solo consulta). Los mismos de la API. */
export const ROLES_MARCA_PRUEBA: readonly string[] = ['administrador', 'operador_analista']
export const puedeMarcarPrueba = (rol: string | null | undefined): boolean => !!rol && ROLES_MARCA_PRUEBA.includes(rol)

/** La etiqueta de la fila y del detalle. */
export const TEXTO_ETIQUETA_PRUEBA = 'Prueba'
/** Lo que la etiqueta significa (la ayuda al pasar el ratón y el aviso del detalle). */
export const AYUDA_ETIQUETA_PRUEBA = 'Estudio de prueba: no cuenta en las cifras de estudios.'
/** Quién lo ve en su lista (aviso del detalle): el solicitante siempre ve sus propios estudios, marcados o no. */
export const QUIEN_VE_ESTUDIO_PRUEBA = 'La inmobiliaria o el propietario no lo ven en su lista; el solicitante sí lo ve en la suya.'

/** El interruptor de la lista de Cofianza y la nota que lo acompaña encendido. */
export const TEXTO_MOSTRAR_PRUEBA = 'Mostrar estudios de prueba'
export const NOTA_MOSTRAR_PRUEBA =
  'Los estudios de prueba se muestran con la etiqueta «Prueba»; no cuentan en las pestañas ni salen en la exportación. El total de arriba sí los incluye.'

/**
 * El 409 de la API cuando otra persona cambió la marca entre tanto: el estudio se vuelve a cargar. El aviso sale antes
 * de que termine esa recarga (y la recarga puede fallar, con su propio aviso): dice que se está actualizando, no que ya.
 */
export const CODIGO_MARCA_CAMBIADA = 'MARCA_PRUEBA_CAMBIADA'
export const MARCA_CAMBIADA_ACTUALIZANDO =
  'Otra persona cambió la marca de este estudio mientras tanto. Estamos actualizando el estudio: revise cómo quedó antes de intentarlo de nuevo.'
export const esMarcaCambiada = (err: unknown): boolean => (err as { code?: string } | null)?.code === CODIGO_MARCA_CAMBIADA

/** Máximo del motivo (el de la API). */
export const MAX_MOTIVO_PRUEBA = 500

export interface TextosMarcaPrueba {
  boton: string
  titulo: string
  mensaje: string
  confirmar: string
  exito: string
}

/** Los textos de la acción según el estado actual del estudio (marcado o no). */
export function textosMarcaPrueba(esPrueba: boolean): TextosMarcaPrueba {
  return esPrueba
    ? {
        boton: 'Quitar marca de prueba',
        titulo: '¿Quitar la marca de prueba?',
        mensaje:
          'El estudio vuelve a contar en las cifras de estudios (pestañas, conteos, tasa de aprobación, reportes y exportación) y a aparecer en la lista de estudios de la inmobiliaria o el propietario.',
        confirmar: 'Quitar la marca',
        exito: 'Se quitó la marca de prueba: el estudio vuelve a contar.',
      }
    : {
        boton: 'Marcar como prueba',
        titulo: '¿Marcar este estudio como prueba?',
        mensaje:
          'El estudio deja de contar en las cifras de estudios (pestañas, conteos, tasa de aprobación, reportes y exportación) y no aparece en la lista de estudios de la inmobiliaria o el propietario. Mientras tenga la marca no se le puede generar contrato. Su historial, sus visitas y sus pagos siguen registrados. No se borra nada ni cambia su estado: puede quitar la marca cuando quiera.',
        confirmar: 'Marcar como prueba',
        exito: 'El estudio quedó marcado como prueba.',
      }
}

/** La línea del aviso del detalle: quién, cuándo y por qué. `fecha` formatea el instante (formatDate de la web). */
export function detalleMarcaPrueba(marca: IMarcaPrueba, fecha: (iso: string) => string): string {
  const partes: string[] = []
  if (marca.marcada_en) partes.push(`Lo marcó ${marca.marcada_por ?? 'el equipo de Cofianza'} el ${fecha(marca.marcada_en)}.`)
  const motivo = marca.motivo?.trim()
  if (motivo) partes.push(`Motivo: ${motivo}`)
  return partes.join(' ')
}
