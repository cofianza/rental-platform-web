/**
 * Piloto del módulo de inventario por inmobiliaria: Cofianza lo enciende inmobiliaria por inmobiliaria (gestión de
 * inmobiliarias, solo el administrador). La regla vive en la API (`GET /inventarios/acceso` y el 404
 * INVENTARIO_NO_HABILITADO de las rutas del módulo); aquí, los textos y la lectura de la cuenta guardada en memoria
 * durante la carga de la página. Pura (la usan useInventarioAcceso, la captura y la gestión de inmobiliarias).
 */

/** Lo que responde la API a una inmobiliaria sin el módulo (y a Cofianza en un inmueble de una inmobiliaria sin él). */
export const CODIGO_INVENTARIO_NO_HABILITADO = 'INVENTARIO_NO_HABILITADO'

export const INVENTARIOS_NO_DISPONIBLES =
  'Los inventarios no están disponibles para su inmobiliaria. Si los necesita, comuníquese con Cofianza.'

/** Lo mismo visto por Cofianza en un inmueble de una inmobiliaria sin el módulo. */
export const INVENTARIOS_NO_DISPONIBLES_INMUEBLE = 'Los inventarios no están disponibles para este inmueble.'

/** Un inventario abierto en el celular cuando Cofianza apaga el módulo: lo guardado allí no se pierde. */
export function pausadoEnCelular(quedo: string): string {
  return `Lo que quedó en este celular (${quedo}) se conserva aquí y se envía si Cofianza vuelve a encenderlos y usted abre este inventario con señal.`
}

/** No se pudo leer si la inmobiliaria tiene el módulo: no se muestra (no se dice que no lo tiene). */
export const INVENTARIOS_SIN_VERIFICAR = 'No pudimos verificar si los inventarios están disponibles para su inmobiliaria.'

/** El mismo caso en el detalle de un inmueble. */
export const INVENTARIOS_SIN_VERIFICAR_INMUEBLE =
  'No pudimos verificar los inventarios de este inmueble. Recargue la página para intentarlo de nuevo.'

/** ¿Es el error de la API de una inmobiliaria sin el módulo? */
export function esInventarioNoHabilitado(e: unknown): boolean {
  return typeof e === 'object' && e !== null && (e as { code?: unknown }).code === CODIGO_INVENTARIO_NO_HABILITADO
}

// ── La respuesta de la cuenta, una vez por carga de página ──

interface LecturaCuenta {
  usuarioId: string
  promesa: Promise<boolean>
  /** La respuesta, cuando llegó (undefined mientras tanto). */
  valor?: boolean
}

let deLaCuenta: LecturaCuenta | null = null

/**
 * Si la inmobiliaria de la cuenta tiene el módulo. Una sola petición por cuenta mientras la página esté abierta (las
 * pantallas que lo piden a la vez esperan la misma). Un fallo no se guarda: la siguiente pantalla vuelve a preguntar.
 */
export function accesoDeLaCuenta(usuarioId: string, leer: () => Promise<boolean>): Promise<boolean> {
  if (deLaCuenta?.usuarioId === usuarioId) return deLaCuenta.promesa
  const lectura: LecturaCuenta = { usuarioId, promesa: leer() }
  lectura.promesa.then(
    (v) => {
      lectura.valor = v
    },
    () => {
      if (deLaCuenta === lectura) deLaCuenta = null
    },
  )
  deLaCuenta = lectura
  return lectura.promesa
}

/** La respuesta ya leída para esta cuenta (undefined = todavía no). */
export function accesoLeidoDeLaCuenta(usuarioId: string): boolean | undefined {
  return deLaCuenta?.usuarioId === usuarioId ? deLaCuenta.valor : undefined
}

/** Al cerrar sesión: quien entre después vuelve a preguntar. */
export function olvidarAccesoDeLaCuenta(): void {
  deLaCuenta = null
}

// ── Gestión de inmobiliarias (administrador) ──

export interface PilotoInventariosOrg {
  estado?: string | null
  inventario_habilitado?: boolean
  inventario_habilitado_en?: string | null
  inventario_habilitado_por?: string | null
  inventario_habilitado_no_leido?: boolean
}

/** Lo que dice la gestión de inmobiliarias. Sin poder leerlo no dice «Apagado». */
export function estadoPilotoInventarios(o: PilotoInventariosOrg, formatoFecha: (iso: string) => string): string {
  if (o.inventario_habilitado_no_leido) return 'No se pudo leer si están encendidos. Recargue la página para intentarlo de nuevo.'
  if (!o.inventario_habilitado) return 'Apagados'
  const cuando = o.inventario_habilitado_en ? ` el ${formatoFecha(o.inventario_habilitado_en)}` : ''
  const quien = o.inventario_habilitado_por ? ` por ${o.inventario_habilitado_por}` : ''
  return `Encendidos${cuando}${quien}`
}

/**
 * Qué se ofrece: nada si no se pudo leer (no se sabe cómo está); apagar, si está encendido (también a una cerrada);
 * encender, salvo a una cerrada (la API responde 409 INMOBILIARIA_CERRADA).
 */
export function accionPilotoInventarios(o: PilotoInventariosOrg): 'encender' | 'apagar' | null {
  if (o.inventario_habilitado_no_leido) return null
  if (o.inventario_habilitado) return 'apagar'
  return o.estado === 'cerrada' ? null : 'encender'
}

/** Por qué no se ofrece encenderlo. */
export const INVENTARIOS_ORG_CERRADA = 'Esta inmobiliaria está cerrada: no se pueden encender los inventarios.'

/** El diálogo de confirmación. */
export function dialogoPilotoInventarios(nombre: string, encender: boolean): { titulo: string; mensaje: string } {
  return encender
    ? {
        titulo: `¿Encender los inventarios para ${nombre}?`,
        mensaje:
          'Las personas de esta inmobiliaria verán la sección de inventarios en sus inmuebles y podrán comprar e iniciar inventarios. La inmobiliaria no recibe aviso automático: quien tenga la plataforma abierta los verá al recargar la página. Puede apagarlos cuando quiera.',
      }
    : {
        titulo: `¿Apagar los inventarios para ${nombre}?`,
        mensaje:
          'Las personas de esta inmobiliaria dejan de ver la sección de inventarios: no pueden iniciar inventarios, seguir los que están en captura, consultar ni descargar los ya hechos, ni usar el saldo de inventarios que compraron. Las firmas ya enviadas siguen su curso con los firmantes, pero si alguna vence o la rechazan no podrán corregirla ni reenviarla. No se borra nada: al encenderlos de nuevo, todo vuelve a aparecer. La inmobiliaria no recibe aviso automático.',
      }
}

/** El aviso al guardar el cambio. */
export function avisoPilotoInventarios(nombre: string, encendido: boolean): string {
  return encendido ? `Inventarios encendidos para ${nombre}.` : `Inventarios apagados para ${nombre}.`
}

/** La fila plegada de la inmobiliaria con el módulo encendido. */
export const RESUMEN_INVENTARIOS_ENCENDIDOS = 'Inventarios: encendidos'

/** Otro administrador lo cambió entre tanto (409) y ya se releyó cómo quedó. */
export const INVENTARIOS_CAMBIO_EN_OTRA_SESION =
  'Otro administrador encendió o apagó los inventarios de esta inmobiliaria mientras tanto. Ya se muestra cómo quedaron.'
/** El mismo caso cuando no se pudo releer. */
export const INVENTARIOS_CAMBIO_SIN_RELEER =
  'Otro administrador encendió o apagó los inventarios de esta inmobiliaria mientras tanto. Recargue la página para ver cómo quedaron.'

/** Falló el cambio sin un mensaje de la API. */
export const INVENTARIOS_CAMBIO_FALLIDO = 'No se pudieron encender ni apagar los inventarios. Intente de nuevo.'
