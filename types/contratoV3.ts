/**
 * Asistente de contratos V3 (Entrega 3) — copia LITERAL de
 * rental-platform-api/src/modules/contratos/v3/asistente.types.ts.
 * Si cambia allá, se copia aquí tal cual: la web no consume los tipos del API.
 * Excepción: los campos nuevos van opcionales aquí, para no romper con un API anterior.
 */

export type NumeroPaso = 1 | 2 | 3 | 4 | 5;
export interface Contacto { direccion: string; municipio: string; email: string; telefono: string }
export interface Paso1 { ruta: 'A' | 'B'; modalidad: 'trasladada' | 'tradicional'; canonCop: number }
export interface Paso2 {
  usos: { carro: string | null; moto: string | null; util: string | null }; // null = NO; texto = número/identificación
  amoblado: boolean; ocupantes: number;
  propiedadHorizontal: boolean; nombreCopropiedad: string | null;           // requerido ⇔ PH
}
export interface Administracion { aCargoDe: 'arrendador' | 'arrendatario'; valorCop: number; incluidaEnCanon: boolean }
export interface Paso3 { vigenciaMeses: number; fechaInicio: string; fechaEntrega: string; comisionPct: number; administracion: Administracion | null }
export interface Paso5 { ciudadFirma: string; contactos: { arrendador: Contacto; arrendatario: Contacto; coarrendatario: Contacto | null } }
export interface Pasos { 1: Paso1; 2: Paso2; 3: Paso3; 4: Paso4; 5: Paso5 }
export type GuardarPasoBody =
  | { paso: 1; datos: Paso1 } | { paso: 2; datos: Paso2 } | { paso: 3; datos: Paso3 }
  | { paso: 4; datos: Paso4Entrada } | { paso: 5; datos: Paso5 };  // paso 4: la entrada; se guarda Paso4

export interface Bloqueo {
  codigo: string; mensaje: string;
  paso?: NumeroPaso;                                   // se pinta arriba de ese paso
  accion?: 'datos_contrato' | 'estudio' | 'inmueble' | 'reevaluar_canon';
  detalle?: string[];
  estudioId?: string;                                  // la evaluación sobre la que se actúa (emitir el CRC, reasignarla)
  /** Con accion 'reevaluar_canon': el inmueble cuyo canon se evalúa de nuevo. Opcional: un API anterior no lo manda. */
  inmuebleId?: string;
  /** Con accion 'reevaluar_canon': la API ofrece evaluar de nuevo con el canon del inmueble (Adenda 5 §14). */
  puedeReevaluar?: boolean;
  /** Con puedeReevaluar: el reporte venció y evaluar de nuevo es una consulta adicional (402 REQUIERE_CONSULTA_ADICIONAL). */
  reevaluacionConCosto?: boolean;
  /**
   * Bloqueo por el segundo firmante (COARRENDATARIO_PENDIENTE, COARRENDATARIO_SIN_EVALUAR, COARRENDATARIO_EN_VERIFICACION)
   * con la salida «seguir sin él»: POST /expedientes/:id/coarrendatario/cancelar (cancela la invitación o retira a
   * quien ya aceptó). Solo viaja con true; ausente = no aplica (o una API anterior).
   */
  puede_seguir_sin_el?: boolean;
}
export interface EstadoAsistente {
  habilitado: boolean;
  bloqueos: Bloqueo[];
  avisos: string[];                                    // no bloquean
  resumen: null | {
    expedienteNumero: string;
    arrendador: { razonSocial: string | null; nit: string | null; representanteLegal: string | null;
      matricula: string | null; matriculaExpedidaPor: string | null;
      /** Sin matrícula y con la autorización de Cofianza: el contrato dirá «Pendiente». */
      matriculaPendiente?: boolean;
      cuenta: { banco: string | null; tipo: string | null; numero: string | null; titular: string | null; nit: string | null } };
    arrendatario: { nombre: string; tipoDocumento: string; numeroDocumento: string };
    coarrendatario: { nombre: string; tipoDocumento: string; numeroDocumento: string } | null;
    inmueble: { id: string; codigo: string | null; direccion: string; municipio: string; canonRegistroCop: number };
    fianza: null | { /** La API puede no enviarla. */ via?: 'automatica' | 'condicionada_coarrendatario' | 'revision_manual'; primaPct: number;
      tarifaPct: number; ivaPct: number; cashbackPct: number; negociada: boolean;
      /** Presente cuando las condiciones no dependen de la ruta de aprobación (lo decide la API). */
      precioUnico?: true;
      crc: { codigo: string; fechaEmision: string; vigenteHasta: string } | null };
    canon: { evaluadoCop: number | null; maximoSinNuevaEvaluacionCop: number | null;
      /** Adenda 5: el canon hasta el que está aprobado el estudio (la leyenda «hasta»); null = sin leyenda. Opcional: un API anterior no lo manda. */
      hastaCanonCop?: number | null;
      /** El estudio se evaluó con la Adenda 5: el canon aprobado es el techo, sin tolerancia ni relación canon/ingreso. */
      evaluadoA5D?: boolean };
    /** Aviso sobre quién figura como arrendatario y coarrendatario (p. ej. el titular de la decisión no es el solicitante). */
    avisoPartes?: string | null;
    /** false = el arrendatario del contrato no es quien solicitó el estudio. Ausente = un API anterior (se trata como true). */
    arrendatarioEsSolicitante?: boolean;
  };
  contrato: null | {
    id: string; numero: string; estado: 'borrador';
    guardados: Partial<Pasos>;
    /**
     * Paso 3: de la cuota de administración solo se precarga el valor (§1.3). Si el
     * estudio tuvo un contrato cancelado, sus pasos mandan (el 4 solo trae la lista).
     */
    prefill: {
      1: Partial<Paso1>;
      2: Partial<Paso2>;
      3: Partial<Omit<Paso3, 'administracion'>> & { administracion?: Partial<NonNullable<Paso3['administracion']>> };
      4?: { clausulas: { clausulaId: string; origen: OrigenClausula; valores?: Record<string, string> }[] };
      5: Partial<Paso5>;
    };
    /** Textos sin aprobar que llevará el documento, previstos con lo guardado (bloquean el envío). */
    textosPendientes: string[];
    /** §7.2: la modalidad que fija el convenio de la inmobiliaria (null = no fija). */
    modalidadConvenio: Paso1['modalidad'] | null;
    /** Adenda 1 contratos, respuesta 15: último día hábil de la reserva del inmueble (AAAA-MM-DD). Sin envío a firma, al día siguiente el borrador se cancela solo. */
    reservadoHasta: string;
    /** Días hábiles de esa reserva (DIAS_RESERVA_INMUEBLE), para decirlo en pantalla. */
    reservaDiasHabiles: number;
    faltantes: { paso: NumeroPaso; mensaje: string }[];
    documento: null | { generacion: number; generadoEn: string; avisos: string[]; pendientes: string[]; desactualizado: boolean };
    /** Ruta B: el contrato propio de la inmobiliaria, tal como se cargó (sin modificar, §4.4). */
    propio: PdfPropio | null;
    /** RUTA_B_FIRMA_ENABLED: sin ella la Ruta B no sale a firma (ubicar las firmas sí se puede). */
    rutaBFirmaHabilitada: boolean;
    /** Adenda 2 §9: con la biometría de firma, primero va el correo de verificación de identidad y después Auco. */
    biometriaFirma: boolean;
    /** Adenda 6 §2: con lo que hay hoy, el contrato se firmará en notaría (lo decide del todo el envío). */
    firmaNotaria?: boolean;
    /**
     * Decisión de Gerencia del 30-nov-2026 (ampliada): va a notaría porque al resultado le quedan menos de tres días y la
     * firma digital ya no alcanza, con el cotejo aprobado o sin hacer (ya no se pide). El fin del resultado (ISO) = hasta
     * cuándo se puede registrar. Ausente en los demás casos (con `firmaNotaria` por el cotejo, la razón es la de siempre).
     */
    firmaNotariaSinMargenHasta?: string;
    /**
     * Adenda 6.1 §3: al enviarlo, cada persona arrendataria hace el cotejo de identidad (enlace por correo): con todas
     * aprobadas sale a firma digital; si alguna no lo completa, a notaría. Ausente si no rige.
     */
    cotejoFirma?: boolean;
    /**
     * Correos del paso 5 (guardado o sugerido, en minúsculas) a los que ya no se pudo entregar algo de este estudio: el
     * paso lo advierte junto al campo, sin bloquear. Solo viaja al abrir y al iniciar, y si hay alguno.
     */
    correosSinEntrega?: string[];
    adicionales: {
      maximo: number; ordinales: string[] /* 25, desde la 1.ª adicional de ESTE contrato */;
      /** texto = responsabilidad (solo propias); modelos = los modelos sin cambios son texto de Cofianza (Adenda 1 contratos, resp. 13). */
      aviso: { version: string; texto: string; modelos: string }; prevalencia: string;
      excesoAutorizado: { huella: string; cantidad: number; en: string } | null;
    };
  };
  /** El contrato ya salió de borrador (Entrega 5): EN FIRMA, FIRMA INCOMPLETA o FIANZA ACTIVA. */
  enviado: EnvioV3 | null;
}

export interface PdfPropio {
  nombre: string; paginas: number; bytes: number; sha256: string; subidoEn: string;
  /** El número que la inmobiliaria le puso a su contrato; null = el Anexo lleva el de Cofianza. */
  numeroContrato?: string | null;
  /** Dónde firma cada parte sobre este PDF (Adenda 1 contratos, respuesta 6). Cargar otro PDF las borra. */
  firmas: MarcaFirma[];
  /** Cada parte que firma tiene al menos una marca: sin eso la Ruta B no sale a firma. */
  firmasCompletas: boolean;
  partesSinFirma: string[];                            // legibles: «Arrendatario (Juan Pérez)»
  /** sha256 de estas marcas normalizadas: el envío la devuelve (firmasHuella) para firmar lo que se revisó. */
  firmasHuella: string;
}
/**
 * El punto de la raya donde se apoya la firma de una parte en el PDF propio.
 * pagina desde 1; x, y en [0,1] con origen ARRIBA-IZQUIERDA de la página tal como se ve.
 */
export interface MarcaFirma {
  parte: 'arrendatario' | 'coarrendatario' | 'arrendador';
  indice?: number;                                     // solo coarrendatarios, desde 0
  pagina: number; x: number; y: number;
}

// ── Firma (Entrega 5) ──
export type EstadoSobreV3 = 'creando' | 'en_firma' | 'completo' | 'incompleto' | 'cancelado' | 'fallido';
export type EstadoFirmanteV3 = 'pendiente' | 'notificado' | 'firmado' | 'rechazado' | 'bloqueado';

/** Un contrato V3 que ya salió de borrador: EN FIRMA, FIRMA INCOMPLETA o FIANZA ACTIVA. */
export interface EnvioV3 {
  id: string;
  numero: string;
  ruta: 'A' | 'B';
  estado: 'pendiente_firma' | 'firma_incompleta' | 'vigente' | 'finalizado';
  /** contratos.fecha_firma: la última firma según Auco (UTC). */
  fechaActivacion: string | null;
  /** TERMINADO (§11.6): cuándo se terminó. */
  fechaTerminacion: string | null;
  /** FIANZA ACTIVA: el período en curso con la prórroga automática (fechas AAAA-MM-DD). */
  vigencia: null | { inicio: string; vencimientoInicial: string; venceEl: string; prorrogas: number };
  /**
   * FIANZA ACTIVA o TERMINADO: el acta de entrega e inventario (§12.1-12.3).
   * `datos` es lo que necesita el módulo de inventario para levantarla.
   */
  acta: null | {
    pendiente: boolean;
    /** `deInventario`: el PDF del inventario de entrada en firme, que vale como acta; no uno que se subió. */
    archivos: { id: string; nombre: string; subidoEn: string; deInventario?: boolean }[];
    /** Adenda 1 contratos, respuesta 21: un administrador cerró el estudio sin acta (quién, cuándo y por qué). */
    cierreSinActa: null | { en: string; porNombre: string | null; motivo: string };
    datos: {
      fechaEntrega: string | null;
      amoblado: boolean | null;
      inmueble: { direccion: string | null; municipio: string | null };
      partes: { rol: 'arrendatario' | 'coarrendatario' | 'arrendador'; nombre: string }[];
    };
  };
  sobre: null | {
    intento: number;
    estado: EstadoSobreV3;
    enviadoEn: string;
    expiraEn: string;
    motivo: string | null;
    motivoDetalle: string | null;
    firmantes: {
      rol: 'arrendatario' | 'coarrendatario' | 'arrendador';
      nombre: string;
      /** A donde Auco manda el enlace (WhatsApp) y el correo: para revisar si la firma no llega. */
      telefono: string | null;
      email: string | null;
      orden: number;
      estado: EstadoFirmanteV3;
      firmadoEn: string | null;
    }[];
  };
  /**
   * Aviso de firma incompleta (§11.7.4) ya entregado, con su texto exacto, y su
   * acuse (Adenda 1, respuesta 11): hasta que la inmobiliaria lo acepte, ella no reenvía ni cancela.
   */
  aviso: null | { texto: string; entregadoEn: string; aceptado: null | { nombre: string; en: string } };
  /** FIRMA INCOMPLETA: si el acuse se puede registrar (sin la migración 20260930000001, no, y nada lo exige). */
  acuseDisponible: boolean;
  /**
   * EN FIRMA con el proceso vivo: la única prórroga del plazo (Adenda 1, respuesta 10).
   * `hasta` = el plazo nuevo si se prorroga ahora; `usadaEn` = cuándo se prorrogó.
   */
  prorroga: null | { puede: boolean; motivo: string | null; hasta: string | null; usadaEn: string | null };
  /**
   * Adenda 6 §2 y 6.1 §4: el contrato se firma con firma autenticada en notaría (alguna persona sin cotejo aprobado).
   * La inmobiliaria lo REGISTRA con la fecha de autenticación (dentro de `rango`) tras aceptar `aviso`; el PDF es
   * opcional. `registro` = la constancia (activó la fianza) y el documento si ya se cargó. null/ausente = Auco.
   */
  notaria?: null | {
    motivo: string;
    aviso: string;
    rango: null | { desde: string; hasta: string; dias: number; maximo: string };
    registro: null | {
      fechaAutenticacion: string;
      en: string;
      avisoVersion: string;
      documento: null | { nombre: string; en: string | null };
    };
  };
  /** Verificaciones (Adenda 2 §9) o cotejos de identidad (Adenda 6.1) que faltan antes de crear el sobre. */
  identidadPendientes: number;
  /** Adenda 6.1 §3: el avance del cotejo de identidad al firmar, sin el resultado de nadie. Ausente sin cotejos. */
  cotejo?: null | { total: number; aprobados: number; pendientes: number };
  /** FIRMA INCOMPLETA + estudio vigente (§11.7.5). */
  reenvio: { puede: boolean; motivo: string | null };
  /**
   * EN FIRMA sin sobre vivo ni identidad pendiente: el envío falló y se puede reintentar. Con `notariaSinMargenHasta`,
   * también con cotejos pendientes: «Preparar para notaría».
   */
  reintento: boolean;
  /**
   * Decisión de Gerencia del 30-nov-2026 (ampliada): sin proceso vivo, el próximo envío (reenviar o reintentar) va a
   * notaría porque al resultado le quedan menos de tres días, con el cotejo aprobado o pendiente (ya no se pide). El fin
   * del resultado (ISO) = hasta cuándo se puede registrar. Ausente en los demás casos.
   */
  notariaSinMargenHasta?: string;
}

// ── Cláusulas adicionales (Entrega 4) ──
export type OrigenClausula = 'biblioteca' | 'propia';
export type CodigoHallazgo =
  | 'deposito' | 'mascotas' | 'incremento' | 'fianza' | 'renuncia' | 'terminacion' | 'tenencia'
  | 'modifica_contrato' | 'no_imprimible' | 'coarrendatario' | 'instrucciones' | 'revision_automatica'
  | 'cita_numero';
export interface Hallazgo {
  codigo: CodigoHallazgo; etiqueta: string; mensaje: string;
  norma: string | null;          // §5.3.8; null solo en códigos no jurídicos
  fragmento: string | null;      // copia literal del texto que disparó la regla (≤ 200)
  fuente: 'reglas' | 'ia';
  indice?: number;               // posición en la lista del paso 4 (0-based)
}
export interface ClausulaCatalogo {
  id: string; origen: OrigenClausula; titulo: string; texto: string; version: number;
  estado: 'activa' | 'inhabilitada'; inhabilitadaMotivo: string | null;
  campos: string[];              // nombres de [[campo]] en orden de aparición (solo biblioteca)
  actualizadaEn: string;
}
export interface CatalogoClausulas { biblioteca: ClausulaCatalogo[]; propias: ClausulaCatalogo[] }
export interface ClausulaRegistro extends Omit<ClausulaCatalogo, 'estado'> {
  estado: 'activa' | 'inhabilitada' | 'eliminada';
  inmobiliaria: { id: string; nombre: string } | null; usos: number; creadaEn: string;
}
export interface UsoClausula {
  contratoId: string; contratoNumero: string; contratoEstado: string; expedienteId: string;
  version: number; numero: string /* ordinal impreso, p. ej. "TRIGÉSIMA CUARTA" */; en: string;
}
export interface ClausulaEnContrato {
  clausulaId: string;
  origen: OrigenClausula;         // categoría (resp. 13): 'biblioteca' = modelo sin cambios; 'propia' = del arrendador, o un modelo editado
  version: number;
  titulo: string; texto: string;  // tal como se imprime (campos ya llenos)
  valores: Record<string, string> | null;
  ia: { sha256: string; modelo: string; en: string } | null;
}
export interface AceptacionClausulas {
  usuarioId: string; nombre: string; email: string; rolMiembro: string | null;
  en: string; ip: string | null; avisoVersion: string;
  huella: string;                 // de las propias que cubre: los modelos sin cambios quedan fuera (resp. 13)
}
/** aceptacion null = solo modelos sin cambios: no hay nada propio que aceptar. */
export type Paso4 = { omitir: true } | { clausulas: ClausulaEnContrato[]; huella: string; aceptacion: AceptacionClausulas | null };
export type Paso4Entrada = { omitir: true } | {
  clausulas: { clausulaId: string; valores?: Record<string, string> }[];
  aceptoResponsabilidad?: true;   // obligatoria si hay al menos una propia
  avisoVersion: string;
};
