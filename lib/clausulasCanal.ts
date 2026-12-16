/**
 * Hallazgos de cláusulas adicionales que piden escribirle a Cofianza (regla «Modificación del contrato»: «Si
 * necesita cambiar el texto del contrato, escriba a Cofianza: requiere autorización de la Gerencia General de
 * Cofianza.»). Su mensaje no trae el canal: la pantalla lo añade, salvo a Cofianza.
 */

/** En el editor y en el paso 4 el hallazgo trae su código. */
export const hallazgoPideCofianza = (h: { codigo: string }) => h.codigo === 'modifica_contrato'

/**
 * En el bloqueo del asistente solo llega el texto («Título»: mensaje). Se ancla a la frase entera: el título lo
 * escribe la inmobiliaria.
 */
export const bloqueoPideCofianza = (b: { codigo: string; mensaje: string }) =>
  b.codigo === 'CLAUSULA_NO_PERMITIDA' && /si necesita cambiar el texto del contrato, escr[ií]ba a cofianza/i.test(b.mensaje)
