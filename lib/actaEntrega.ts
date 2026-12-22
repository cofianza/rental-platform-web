/**
 * Textos del acta de entrega e inventario de un contrato V3 (documento técnico V3, §12.1 y §12.2). El inventario de
 * entrada en firme vale como acta: la API lo registra sola en el contrato. `conInventarios` = la inmobiliaria tiene el
 * módulo encendido y el contrato está vigente (a uno terminado ya no se le puede anexar un inventario); si no, no se
 * menciona. Solo vale con la firma del arrendatario del contrato, no con la del segundo firmante.
 */

export function alertaActa({ cargaActa, conInventarios }: { cargaActa: boolean; conInventarios: boolean }): string {
  if (!cargaActa) return 'La inmobiliaria debe cargarla firmada. Sin ella no se puede cerrar el estudio.'
  return conInventarios
    ? 'El inventario de entrada vale como acta: al enviarlo a firma, elija este contrato y al arrendatario como quien firma. Queda aquí cuando esté en firme y se genere su PDF definitivo. También puede cargar un acta firmada en «Acta de entrega e inventario», más abajo. Sin acta no se puede cerrar el estudio.'
    : 'Cárguela firmada en «Acta de entrega e inventario», más abajo. Sin ella no se puede cerrar el estudio.'
}

export function textoActa({
  ultima,
  cerradoSinActa,
  cargaActa,
  conInventarios,
}: {
  /** La más reciente, con su fecha ya legible; null si no hay ninguna. */
  ultima: { fecha: string; deInventario?: boolean } | null
  cerradoSinActa: boolean
  cargaActa: boolean
  conInventarios: boolean
}): string {
  if (ultima)
    return ultima.deInventario
      ? `El inventario de entrada quedó como acta el ${ultima.fecha}. Lo puede ver en «Documentos».`
      : `Cargada el ${ultima.fecha}. La puede ver en «Documentos».`
  if (cerradoSinActa) return 'No se cargó: el estudio se cerró sin acta de entrega.'
  if (!cargaActa) return 'Todavía no se ha cargado.'
  return conInventarios
    ? 'El inventario de entrada de este contrato, firmado por el arrendatario, queda aquí como acta cuando esté en firme y se genere su PDF definitivo. Si no lo hace en la plataforma o lo firma el segundo firmante, levante el acta con estos datos, hágala firmar y cárguela.'
    : 'Levántela con estos datos, hágala firmar y cárguela aquí. Queda en «Documentos».'
}
