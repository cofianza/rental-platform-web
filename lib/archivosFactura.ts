import type { IFactura } from '@/types/facturacion'

/**
 * Qué archivos de una factura se pueden descargar. Factus no entrega direcciones permanentes: una factura emitida con
 * número de Factus se baja al pedirla aunque `pdf_url` y `xml_url` vengan en null. Pura.
 */
export function archivosDescargables(
  factura: Pick<IFactura, 'estado' | 'factus_number' | 'pdf_url' | 'xml_url'>,
): { pdf: boolean; xml: boolean } {
  const enFactus = factura.estado === 'emitida' && !!factura.factus_number
  return { pdf: enFactus || !!factura.pdf_url, xml: enFactus || !!factura.xml_url }
}
