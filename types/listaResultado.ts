/**
 * La lista de estudios de quien los gestiona (Adenda 7 §7), como la arma la API
 * en GET /expedientes/lista-resultado. La API decide la etiqueta, el monto,
 * «Qué hacer» y «Vence» de cada fila; la web solo la dibuja.
 */

import type { EstadoResultado, TonoResultado } from './resultado'

/** §7.1: los filtros, en el orden en que se muestran. Abre en el primero. */
export type FiltroLista = 'requiere_accion' | 'en_estudio' | 'con_contrato' | 'todos'

export interface IQueHacer {
  /** Dos o tres palabras. */
  texto: string
  /** La pantalla del estudio, el asistente del contrato nuevo o el contrato. */
  destino: 'estudio' | 'crear_contrato' | 'contrato'
  /** crear_contrato: el canon con que abre el asistente. */
  canon_cop?: number
}

export interface IFilaListaResultado {
  expediente_id: string
  numero: string | null
  arrendatario: {
    nombre: string
    con_segundo_firmante: boolean
    /** En qué va el segundo firmante; null = no hay. Una API anterior no lo manda. */
    segundo_firmante?: 'aprobado' | 'en_evaluacion' | 'invitado' | null
  }
  inmueble: { direccion: string | null; ciudad: string | null } | null
  canon_cop: number | null
  resultado: {
    estado: EstadoResultado
    etiqueta: string
    tono: TonoResultado
    /** «Alcanza hasta»: hasta cuánto. */
    monto_cop: number | null
    /** Lo que falta para el canon pedido. */
    falta_cop: number | null
  }
  que_hacer: IQueHacer
  contrato: { id: string; v3: boolean } | null
  /** ISO; null = nada vence. */
  vence: string | null
}

/** §7.4: los que esperan la autorización, aparte. */
export interface IFilaEspera {
  expediente_id: string
  numero: string | null
  nombre: string
  /** El último enlace enviado; null = todavía no se envía. */
  enlace: { enviado_en: string | null; vence_en: string | null; vencido: boolean } | null
  bloqueo: 'identidad_rechazada' | 'bloqueado_documento' | null
  requiere_accion: boolean
  /** Los reenvíos que le quedan a quien gestiona (el primer envío no cuenta). */
  reenvios_restantes: number
  puede_reenviar: boolean
}

export interface IListaResultado {
  vigente: true
  filtro: FiltroLista
  filas: IFilaListaResultado[]
  esperando: IFilaEspera[]
  conteos: Record<FiltroLista, number>
  pagination: { total: number; page: number; limit: number; totalPages: number }
  /** Hay más estudios que los que la API leyó. */
  recortada: boolean
}

export type IRespuestaListaResultado = IListaResultado | { vigente: false }
