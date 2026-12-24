import type { IContratoListItem } from '@/types/contrato'

/**
 * A nombre de quién va un contrato en los listados: quien figura en él como arrendatario (`arrendatario_contrato_nombre`,
 * sale de sus partes). Puede no ser el solicitante del estudio: el contrato va a nombre del titular de la decisión, que
 * puede ser el segundo firmante. Sin ese dato (contrato de la plantilla anterior, migrado o sin generar), el solicitante;
 * «—» si no hay ninguno. Pura.
 */
export function arrendatarioDelContrato(c: Pick<IContratoListItem, 'arrendatario_contrato_nombre' | 'expedientes'>): string {
  const enElContrato = c.arrendatario_contrato_nombre?.trim()
  if (enElContrato) return enElContrato
  const s = c.expedientes?.solicitantes
  return (s ? `${s.nombre ?? ''} ${s.apellido ?? ''}`.trim() : '') || '—'
}
