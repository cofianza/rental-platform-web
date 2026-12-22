/**
 * Tipos para el modulo de Facturacion - HP-354, HP-355, HP-356, HP-357
 */

// Los tipos de "datos fiscales del arrendador" se eliminaron: nunca se
// persistieron (el servicio era un no-op) y el régimen ofrecía nombres
// derogados por la DIAN en 2019. La tarjeta de facturación lee el perfil
// del arrendador (perfilArrendadorService), que es lo que la API factura.

// ============================================
// Facturas (HP-355)
// ============================================

export type EstadoFactura = 'solicitada' | 'emitida' | 'cancelada'

export const ESTADO_FACTURA_CONFIG: Record<EstadoFactura, { label: string; color: string; bg: string }> = {
  solicitada: { label: 'Solicitada', color: 'text-amber-700', bg: 'bg-amber-100' },
  emitida: { label: 'Emitida', color: 'text-green-700', bg: 'bg-green-100' },
  cancelada: { label: 'Cancelada', color: 'text-red-700', bg: 'bg-red-100' },
}

export interface IFactura {
  id: string
  numero: string
  fecha: string
  concepto: string
  subtotal: number
  iva: number
  /** Porcentaje real de IVA aplicado en esta factura (0 = exento). */
  iva_porcentaje?: number
  total: number
  estado: EstadoFactura
  // Datos del emisor
  emisor_razon_social: string
  emisor_nit: string
  emisor_direccion: string
  // Datos del receptor (datos fiscales del cliente)
  receptor_razon_social: string
  receptor_documento: string
  receptor_direccion: string
  receptor_email: string
  // Documentos fiscales (HP-356)
  pdf_url: string | null
  pdf_storage_key: string | null
  xml_url: string | null
  xml_storage_key: string | null
  /**
   * Numero asignado por Factus al validar la factura ante DIAN.
   * Cuando esta presente y la factura esta emitida, los archivos PDF/XML
   * se pueden descargar bajo demanda contra Factus aunque pdf_url/xml_url
   * sean null en BD.
   */
  factus_number?: string | null
  // Relaciones
  pago_id: string | null
  datos_fiscales_id: string
  // Metadata
  created_at: string
  updated_at: string
  creado_por: string
  anulado_por: string | null
  fecha_anulacion: string | null
  motivo_anulacion: string | null
}

export interface ICrearFacturaInput {
  pago_id?: string
  datos_fiscales_id: string
  concepto: string
  subtotal: number
}

// ============================================
// Listado con paginacion
// ============================================

export interface IFacturaListResponse {
  facturas: IFactura[]
  pagination: {
    page: number
    limit: number
    total: number
    totalPages: number
  }
}

export interface IFacturaFilters {
  page?: number
  limit?: number
  estado?: EstadoFactura
  /** Emitidas cuyo pago se reembolsó o cuya compra de créditos se revirtió. */
  nota_credito_pendiente?: boolean
  /** AAAA-MM-DD, los dos días incluidos (hora de Colombia). */
  fecha_desde?: string
  fecha_hasta?: string
  /** Número, a quién se facturó o concepto. */
  busqueda?: string
}

// ============================================
// Documentos Fiscales (HP-356)
// ============================================

export interface IUploadDocumentoInput {
  tipo: 'pdf' | 'xml'
  archivo: File
}

export interface IDocumentoPresignedUrl {
  signedUrl: string
  storage_key: string
  expires_in: number
}

/** El concepto llega como clave. Son los mismos nombres con que la API busca (`facturas.filtros.ts`): se cambian en los dos. */
const NOMBRE_CONCEPTO_FACTURA: Record<string, string> = {
  estudio: 'Estudio de arrendamiento',
  consulta_adicional: 'Consulta adicional del estudio',
  creditos_estudios: 'Paquete de cupos de estudios',
  inventarios: 'Compra de inventarios digitales',
  tarifa_mensual: 'Tarifa mensual de la fianza',
  garantia: 'Prima de vinculación de la fianza',
  primer_canon: 'Primer canon de arrendamiento',
  deposito: 'Depósito de arrendamiento',
  otro: 'Otro',
}
export const nombreConceptoFactura = (concepto: string): string => NOMBRE_CONCEPTO_FACTURA[concepto] ?? concepto
