/**
 * AprobarCondicionadoCard — la guía de "qué sigue" de un estudio condicionado,
 * al tope del resumen para propietario/inmobiliaria/admin/operador.
 *
 * Adenda 2 §5: la revisión manual la resuelve SOLO un analista de Cofianza
 * (admin/operador), que es quien ve "Aprobar estudio". Mientras tanto el dueño
 * puede reforzar el caso pidiendo soportes al solicitante. Sumar a otra persona
 * (la tarjeta de justo debajo) solo se le dice a Cofianza: en revisión la API
 * no deja invitar a quien gestiona. La central no se elige ni se
 * re-consulta a mano (CORR §2): la decide la cascada del motor. Única
 * excepción, Política §14 caso L: si ninguna central respondió, el analista
 * puede volver a ejecutar la misma consulta.
 *  - coarrendatario → su resultado pasa a la revisión del analista, salvo una
 *    regla dura suya, que no lo deja aprobar (ponderacion.ts del API).
 * Al aprobar, el expediente pasa a 'aprobado' (SIN generar contrato aquí): el
 * contrato se crea después desde el estudio.
 * Canal del propietario directo (inmueble sin inmobiliaria, Decisión 4): no hay
 * coarrendatario hasta el Convenio, así que no se ofrece y, sin historial en
 * ninguna central (Política §15, que lo exige), el caso no puede aprobarse:
 * se cierra con motivo.
 * Adenda 3 §6 (cuarto desenlace): con `condicion` el caso NO está en revisión
 * del analista: falta el coarrendatario con el puntaje mínimo. La API responde
 * 409 a aprobar a mano y a pedir soportes, así que esos botones no se ofrecen.
 * Con el resultado vencido (`resultadoVencido`) tampoco: nadie puede aprobarlo y
 * la tarjeta dice qué sigue (cerrarlo y, con esa persona, un estudio nuevo).
 */

'use client'

import { AYUDA, TEXTO_SEGUNDO_EN_VERIFICACION, TEXTO_VERIFICAR_SEGUNDO_FIRMANTE, avisoEstudioAprobado, textoRevisionVencida } from '@/lib/ayudaEstudio'
import { InfoTip } from '@/components/ui/InfoTip'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { IngresoVerificadoSection } from './IngresoVerificadoSection'
import { toast } from 'sonner'
import { Modal, ModalAcciones, botonModal } from '@/components/ui/Modal'
import { IconShieldCheck, IconAlertTriangle, IconCheck, IconClock, IconLoader, IconArrowRight, IconBell, IconMail, IconRefresh, IconPaperclip, IconUser, IconUsers } from '@/components/icons'
import { Button } from '@/components/ui/Button'
import { TarjetaSiguientePaso, SeccionPaso } from './TarjetaSiguientePaso'
import { expedienteService } from '@/services/expedienteService'
import { ApiClientError } from '@/lib/api'
import { estudioService } from '@/services/estudioService'
import type { ICondicionCoarrendatario, IMotivosElegidos } from '@/types/estudio'
import { esRolInterno, fechaCondicion, partirObservaciones, seCierraSiVence, noSeSabeSiCierraAlVencer, textoCondicionCoarrendatario, textoVisible } from './textoVisible'
import { MotivosRevision } from './MotivosRevision'
import { useMotivosAprobacion } from '@/hooks/useMotivosAprobacion'
import { useMotivosDecision } from '@/hooks/useMotivosDecision'
import { CargandoMotivos, SelectorMotivos, errorMotivos, errorMotivosAprobacion, motivosParaEnviar } from './SelectorMotivos'
import { SoportesCondicionadoSection } from './SoportesCondicionadoSection'
import { DocumentosConsultados } from './DocumentosConsultados'
import { EvaluacionRevisionManual, evaluacionCompleta, type EvaluacionParcial } from './EvaluacionRevisionManual'
import { CondicionAdicional } from './CondicionAdicional'
import { coarrendatarioService } from '@/services/coarrendatarioService'
import { CanalCofianza } from './ContactoCofianzaInline'
import { sinEscribanos } from './ContratoSegundoFirmanteAviso'
import { VerBiometria } from './VerBiometria'
import { useTextoA7 } from './VocabularioA7'

/**
 * Bloqueos de la aprobación que esperar no resuelve: el solicitante no cumple y con el segundo firmante tampoco se
 * aprueba, o el resultado del estudio ya venció.
 */
const BLOQUEO_DEFINITIVO = new Set(['APROBACION_CON_SEGUNDO_NO_PROCEDE', 'ESTUDIO_VENCIDO'])

interface AprobarCondicionadoCardProps {
  expedienteId: string
  expedienteEstado: string
  userRol?: string
  /** Condicionado porque el buró no tenía datos (sin score), no por riesgo medio. */
  sinInfoBuro?: boolean
  /** La API no envió el detalle de la evaluación: no se afirma nada sobre la central. */
  sinDetalle?: boolean
  /** Política §14 caso L: id del estudio del titular si ninguna central respondió. */
  estudioSinCentrales?: string | null
  /** Una central no respondió y la otra respondió sin puntaje (no es el caso L completo). */
  reconsultaParcial?: boolean
  /** Inmueble sin inmobiliaria: el coarrendatario no existe en este canal (Decisión 4). */
  canalPropietario?: boolean
  /** Adenda 3 §6: aprobado con condición de presentar un coarrendatario. */
  condicion?: ICondicionCoarrendatario | null
  /** Observaciones del motor en la evaluación del titular: por qué llegó a revisión. */
  motivoRevision?: string | null
  /**
   * Observaciones de la evaluación del coarrendatario si también está en
   * revisión: sus motivos van agrupados en «Por qué no se aprobó automáticamente».
   */
  motivoRevisionCoarrendatario?: string | null
  /** Estudio sin propiedad: al aprobar no hay dueño a quien avisar y el contrato espera el inmueble. */
  sinInmueble?: boolean
  /** El resultado venció en revisión y nadie puede aprobarlo: la fecha, ya escrita («5 de enero de 2027»). */
  resultadoVencido?: string | null
  /**
   * Lo que da el estudio al verificar al segundo firmante (`verificacion_segundo.desenlace_previsto`): con
   * 'aprobado_segundo_firmante', aprobar no lleva al contrato (falta otro segundo firmante válido).
   */
  desenlacePrevisto?: string | null
  /**
   * Resultado del estudio que envía la API (`desenlace` del titular). Con 'aprobado_segundo_firmante' (Adenda 5)
   * la tarjeta no es la de la condición de coarrendatario de la Adenda 3: se puede reemplazar a la persona y el
   * estudio se decide solo con las dos evaluaciones.
   */
  desenlace?: string | null
  /**
   * Con ese resultado: Cofianza verifica al segundo firmante ya presentado. 'api' = lo dice la API y
   * `siguienteAccionTexto` ya es el de esa situación; 'web' = lo dedujo la web (una API anterior).
   */
  segundoEnVerificacion?: 'api' | 'web' | false
  /** `siguiente_accion_texto` del titular, redactado por la API. */
  siguienteAccionTexto?: string | null
  onAprobado?: () => void
}

export function AprobarCondicionadoCard({
  expedienteId,
  expedienteEstado,
  userRol,
  sinInfoBuro,
  sinDetalle,
  estudioSinCentrales,
  reconsultaParcial,
  canalPropietario,
  condicion,
  motivoRevision,
  motivoRevisionCoarrendatario,
  sinInmueble,
  resultadoVencido = null,
  desenlacePrevisto = null,
  desenlace = null,
  segundoEnVerificacion = false,
  siguienteAccionTexto = null,
  onAprobado,
}: AprobarCondicionadoCardProps) {
  const [loading, setLoading] = useState(false)
  const [reconsultando, setReconsultando] = useState(false)
  const aprobando = useRef(false)
  const [enviandoEnlace, setEnviandoEnlace] = useState(false)
  const [recordando, setRecordando] = useState(false)
  const [confirmAprobarOpen, setConfirmAprobarOpen] = useState(false)
  // Adenda 2 §5.1: fundamento escrito y documentos consultados de la decisión.
  const [fundamento, setFundamento] = useState('')
  // H58: con el catálogo del API, el motivo se elige de la lista (+ texto opcional).
  const { catalogo, cargando: cargandoMotivos } = useMotivosDecision(userRol === 'administrador' || userRol === 'operador_analista')
  const [motivos, setMotivos] = useState<IMotivosElegidos>({ motivos: [] })
  // B14: sin catálogo todavía no se decide el modo (lista o texto).
  const motivoListo = cargandoMotivos ? false : catalogo ? !errorMotivos('aprobar', motivos, catalogo) : fundamento.trim().length >= 10
  const [documentos, setDocumentos] = useState<string[]>([])
  // La API pide explicar una verificación antes de aprobar (NOTA_IDENTIDAD_REQUERIDA): la foto del solicitante
  // no coincidió o no se pudo verificar, o el estudio se aprueba con el segundo firmante y falta dejar constancia
  // de la verificación de esa persona. Se descubre con su respuesta; desde ahí se exige aquí, con el motivo que dio.
  const [pideNotaIdentidad, setPideNotaIdentidad] = useState(false)
  const [motivoNota, setMotivoNota] = useState<string | null>(null)
  const [notaIdentidad, setNotaIdentidad] = useState('')
  const faltaNotaIdentidad = pideNotaIdentidad && notaIdentidad.trim().length < 10
  // Adenda 2 §4.3: V7 y V9 con los que se recalcula el puntaje.
  const [evaluacion, setEvaluacion] = useState<EvaluacionParcial>({})
  // Los motivos que el estudio contradice no se pueden registrar (la API da 400).
  const { noAplican, error: errorMotivosLectura, reintentar: reintentarMotivos } = useMotivosAprobacion(expedienteId, userRol === 'administrador' || userRol === 'operador_analista')
  // Lo que el propio formulario ya sabe que no aplica, dicho en el motivo (no al final):
  // sin documentos cargados no hay ingreso que verificar (A1), y sin referencia
  // positiva elegida abajo no hay referencia de arrendamiento (A3).
  const [docsCargados, setDocsCargados] = useState<number | null>(null)
  const noAplicanTodos: Record<string, string> = {
    ...noAplican,
    ...(docsCargados === 0 && !noAplican.A1
      ? { A1: 'Este estudio no tiene documentos de ingreso cargados. Pídalos con «Enviar enlace al solicitante» o elija otro motivo.' }
      : {}),
    ...(evaluacion.arrendamiento_previo && evaluacion.arrendamiento_previo !== 'referencia_positiva' && !noAplican.A3
      ? { A3: 'En «Historial de arrendamiento verificado» eligió una opción sin referencia positiva.' }
      : {}),
  }
  const errorFundamento = errorMotivosAprobacion(motivos.motivos, noAplicanTodos, documentos, evaluacion.arrendamiento_previo)
  // Política §15 (sin historial en ninguna central): fuente de capacidad verificada.
  const [fuenteCapacidad, setFuenteCapacidad] = useState(false)
  const [condicionAdicional, setCondicionAdicional] = useState(false)

  const esCofianza = userRol === 'administrador' || userRol === 'operador_analista'
  // Por qué llegó a revisión, arriba del formulario: los motivos que elija deben responder a esto.
  const revision = motivoRevision ? partirObservaciones(textoVisible(motivoRevision)) : null
  // Los motivos arriba de la decisión, solo para Cofianza: a la inmobiliaria y al
  // propietario esta tarjeta no les agrega nada que no vean en «Evaluación crediticia».
  const motivosCoa = esRolInterno(userRol) && motivoRevisionCoarrendatario
    ? partirObservaciones(textoVisible(motivoRevisionCoarrendatario)).motivos
    : []
  const motivosTitular = esRolInterno(userRol) ? (revision?.motivos ?? []) : []
  const verMotivosArriba = motivosTitular.length > 0 || motivosCoa.length > 0
  // Lo que falta para que se active «Aprobar estudio», dicho junto al botón:
  // los campos obligatorios quedan abajo del modal y no se veían.
  const faltantes: string[] = []
  if (cargandoMotivos) faltantes.push('Esperar a que carguen los motivos.')
  else if (!motivoListo) faltantes.push(catalogo ? (errorMotivos('aprobar', motivos, catalogo) ?? 'Elija al menos un motivo.') : 'Escriba el fundamento de la decisión (mínimo 10 caracteres).')
  if (errorFundamento) faltantes.push(errorFundamento)
  if (!evaluacion.estabilidad_laboral) faltantes.push('Elija la «Situación laboral verificada».')
  if (!evaluacion.arrendamiento_previo) faltantes.push('Elija el «Historial de arrendamiento verificado» (si no tiene, elija «Sin historial de arrendamiento previo»).')
  if (faltaNotaIdentidad) faltantes.push('Explique cómo hizo la verificación (mínimo 10 caracteres).')
  // Lo que impide aprobar ahora (p. ej. Política §15 sin el coarrendatario de 80):
  // se dice antes del formulario, no al final después de llenarlo.
  const [bloqueo, setBloqueo] = useState<{ codigo: string; motivo: string } | null>(null)
  // undefined = no se sabe todavía (o no se pudo leer): no se afirma cómo queda.
  const [desenlaceAlAprobar, setDesenlaceAlAprobar] = useState<string | null>()
  // Sube al registrar un ingreso verificado: el bloqueo se vuelve a pedir.
  const [versionBloqueo, setVersionBloqueo] = useState(0)
  useEffect(() => {
    if (!esCofianza || expedienteEstado !== 'condicionado' || condicion) return
    let cancel = false
    expedienteService.bloqueoAprobacion(expedienteId).then(
      (r) => {
        if (cancel) return
        setBloqueo(r.bloqueo)
        setDesenlaceAlAprobar(r.desenlaceAlAprobar)
      },
      () => {},
    )
    return () => { cancel = true }
  }, [esCofianza, expedienteEstado, condicion, expedienteId, versionBloqueo])
  // Quien no puede ir solo queda aprobado con segundo firmante también cuando lo aprueba un analista: se dice antes.
  const desenlaceFinal = desenlacePrevisto ?? desenlaceAlAprobar
  const quedaConSegundo = desenlaceFinal === 'aprobado_segundo_firmante'
  const esDueno = userRol === 'propietario' || userRol === 'inmobiliaria'
  // Adenda 7 §4.4: a quien gestiona, con la adenda, «arrendatario» y «segundo firmante» (solo al mostrar).
  const t = useTextoA7()
  // Canal del propietario directo con la condición de segundo firmante: no se puede sumar (opción a, 11-nov).
  // El motivo lo da la ventana de la API; sin él, el texto de abajo.
  // Un estudio sin inmueble todavía no es de ningún canal: ahí sí se puede sumar (esCanalPropietarioDirecto de la API).
  const canalDirecto = !!canalPropietario && !sinInmueble
  const sinSegundoFirmante = canalDirecto && !!condicion
  const [motivoCanal, setMotivoCanal] = useState<string | null>(null)
  useEffect(() => {
    if (!sinSegundoFirmante) return
    let cancel = false
    coarrendatarioService.getVentana(expedienteId).then(
      (v) => { if (!cancel && v.puede_invitar === false && v.motivo) setMotivoCanal(v.motivo) },
      () => {},
    )
    return () => { cancel = true }
  }, [sinSegundoFirmante, expedienteId])

  if (expedienteEstado !== 'condicionado' || !(esCofianza || esDueno)) return null

  // Adenda 5: «aprobado con segundo firmante». Ni «Requiere coarrendatario» ni las reglas de la Adenda 3
  // (un solo coarrendatario, cierre si no califica, decisión de un analista con los dos).
  const conSegundoFirmanteA5d = desenlace === 'aprobado_segundo_firmante'
  const tituloCondicion = conSegundoFirmanteA5d
    ? 'Aprobado con segundo firmante: qué sigue'
    : condicion?.obligatoria
      ? 'Requiere coarrendatario: qué sigue'
      : 'Aprobado con condición: qué sigue'
  const ayudaCondicion = conSegundoFirmanteA5d ? AYUDA.coarrendatario : AYUDA.condicionado

  if (condicion && sinSegundoFirmante) {
    const motivo = (motivoCanal && sinEscribanos(motivoCanal)) || 'En este inmueble todavía no se puede sumar un segundo firmante.'
    return (
      <TarjetaSiguientePaso
        tono="revision"
        icono={<IconShieldCheck size={18} />}
        titulo={
          <TituloConAyuda ayuda={ayudaCondicion}>{tituloCondicion}</TituloConAyuda>
        }
        descripcion={
          // A Cofianza no se le dice «Escríbanos» (D4).
          esCofianza ? (
            motivo
          ) : (
            <>
              {motivo} Escríbanos <CanalCofianza /> y le indicamos cómo continuar.
            </>
          )
        }
        pie={
          esCofianza
            ? 'Mientras la condición esté vigente no se puede aprobar el estudio a mano. Para no aprobarlo, use «Cambiar estado», arriba.'
            : undefined
        }
      />
    )
  }

  if (condicion && conSegundoFirmanteA5d) {
    const fecha = fechaCondicion(condicion.vence_en)
    // Qué falta, con las palabras de la API (las de la franja): ella sabe si hay que presentar a alguien o si la
    // persona presentada se puede reemplazar. Sin su texto, el respaldo no promete el reemplazo: remite a donde se ve.
    const queFalta = t(
      siguienteAccionTexto?.trim() ||
      `Falta un segundo firmante válido antes del ${fecha}. Si la persona presentada no alcanza, en «Personas del estudio» verá si puede reemplazarla.`,
    )
    const descripcion = segundoEnVerificacion
      ? esCofianza
        ? TEXTO_VERIFICAR_SEGUNDO_FIRMANTE
        : (segundoEnVerificacion === 'api' && siguienteAccionTexto) || TEXTO_SEGUNDO_EN_VERIFICACION
      : condicion.vencida
        ? `Venció el plazo para presentar un segundo firmante válido (${fecha}). Sin él, el estudio queda como no aprobado.`
        : `${queFalta} Con las dos evaluaciones, el estudio se decide solo; Cofianza interviene únicamente si hay algo por verificar.`
    // Con la verificación abierta ya hay un segundo firmante presentado: lo que se espera es a Cofianza.
    const mientras = segundoEnVerificacion ? 'Mientras Cofianza lo verifica' : 'Mientras falte el segundo firmante'
    return (
      <TarjetaSiguientePaso
        tono="revision"
        icono={<IconShieldCheck size={18} />}
        titulo={
          <TituloConAyuda ayuda={ayudaCondicion}>{tituloCondicion}</TituloConAyuda>
        }
        descripcion={descripcion}
        pie={
          esCofianza
            ? `${mientras} no se puede aprobar el estudio a mano, pedir soportes al solicitante ni reasignarlo a otra propiedad. Para no aprobarlo, use «Cambiar estado», arriba.`
            : `${mientras} no se piden más soportes ni se puede reasignar el estudio a otra propiedad.`
        }
      />
    )
  }

  if (condicion) {
    // Sin un coarrendatario que la resuelva (al vencer o porque el evaluado no
    // alcanza: solo se admite uno), ¿se cierra como no aprobado? (API vencidaSeRechaza)
    const seCierra = seCierraSiVence(condicion)
    // La API puede no decir qué pasa al vencer: entonces no se afirma ni el cierre ni la revisión.
    const noSeSabeSiCierra = noSeSabeSiCierraAlVencer(condicion)
    return (
      <TarjetaSiguientePaso
        tono="revision"
        icono={<IconShieldCheck size={18} />}
        titulo={
          <TituloConAyuda ayuda={ayudaCondicion}>{tituloCondicion}</TituloConAyuda>
        }
        descripcion={t(textoCondicionCoarrendatario(condicion))}
        pie={
          esCofianza ? (
            <>
              Mientras la condición esté vigente no se puede aprobar el estudio a mano, pedir soportes al solicitante ni
              reasignarlo a otra propiedad: lo que falta es el coarrendatario. Para no aprobarlo, use «Cambiar estado», arriba.
            </>
          ) : (
            // La agencia nunca aprueba: «a mano» le hablaba de algo que no puede hacer. Sin la obligatoria,
            // al vencer no se cierra (pasa a revisión): falta el coarrendatario para seguir en el plazo.
            t(
              condicion.obligatoria
                ? 'Mientras la condición esté vigente, lo único que falta es el coarrendatario: no se piden más soportes ni se puede reasignar el estudio a otra propiedad.'
                : 'Para seguir con el estudio en el plazo falta un coarrendatario: mientras la condición esté vigente no se piden más soportes ni se puede reasignar el estudio a otra propiedad.',
            )
          )
        }
      >
        {!condicion.vencida && (
          <ol className="space-y-4 px-4 py-4 sm:px-5">
            <Paso
              n={1}
              propio={false}
              titulo={esCofianza ? 'La inmobiliaria o el prospecto invitan al coarrendatario' : 'La persona lo agrega desde su enlace, o usted lo invita (en el recuadro de abajo)'}
            >
              <p>
                {t(
                  'Es el segundo firmante. No es fiador ni necesita finca raíz: firma el contrato con el titular y los dos responden solidariamente por todas las obligaciones del contrato. Se le hace su propia evaluación, y el enlace de su invitación vence con la condición.',
                )}
              </p>
            </Paso>
            <Paso n={2} titulo="Cuando el coarrendatario termine su evaluación">
              <p>
                {t(noSeSabeSiCierra
                  ? 'Si califica, el estudio continúa con los dos. Si no califica, Cofianza resuelve el estudio y le avisa el resultado.'
                  : condicion.decide_analista && !condicion.obligatoria && !seCierra
                  ? 'Si califica, un analista de Cofianza decide el estudio con los dos. Si no califica, no suma nada y el estudio pasa a revisión de un analista de Cofianza.'
                  : condicion.obligatoria
                  ? 'Si califica, un analista de Cofianza decide el estudio con los dos. Si no califica, el estudio se cierra como no aprobado: solo se admite un coarrendatario, así que invite a quien tenga ingresos propios suficientes.'
                  : seCierra
                    ? 'Si califica y entre los dos se cumple el ingreso, el estudio queda aprobado (o lo decide un analista si hay algo por revisar). Si no califica, o con él no alcanza el ingreso, el estudio se cierra como no aprobado: solo se admite un coarrendatario, así que invite a quien tenga ingresos propios suficientes.'
                    : 'Si califica, mejora el puntaje del estudio y su ingreso se suma al del solicitante. Con eso, si el estudio cumple y no hay nada por revisar, queda aprobado sin pasar por un analista; si no, lo decide un analista de Cofianza. Si no califica, no suma nada y el estudio pasa a revisión de un analista de Cofianza.')}
              </p>
            </Paso>
            <Paso n={3} titulo="Si vence el plazo">
              <p>
                {t(noSeSabeSiCierra
                  ? 'Si vence el plazo sin un coarrendatario que cumpla, Cofianza resuelve el estudio y le avisa el resultado.'
                  : seCierra
                  ? 'Sin un coarrendatario que cumpla, el estudio se cierra como no aprobado, sin repetir la consulta a las centrales.'
                  : 'El estudio pasa a revisión de un analista de Cofianza, sin repetir la consulta a las centrales.')}
              </p>
            </Paso>
          </ol>
        )}
      </TarjetaSiguientePaso>
    )
  }

  // Resultado vencido: sin «Aprobar estudio», sin pedir soportes y sin «no tiene que hacer nada»: ya no hay decisión que
  // esperar. A Cofianza se lo dice el bloqueo (también con la página abierta desde antes de vencer). El caso L sigue
  // abajo: volver a consultar sí trae un resultado nuevo.
  const textoVencido = estudioSinCentrales
    ? null
    : !esCofianza
      ? resultadoVencido &&
        `${textoRevisionVencida('gestor', resultadoVencido)} Cuando lo cierre, le avisamos a quien creó el inmueble y al responsable del estudio.`
      : bloqueo?.codigo === 'ESTUDIO_VENCIDO'
        ? bloqueo.motivo
        : resultadoVencido && textoRevisionVencida('cofianza', resultadoVencido, true)
  if (textoVencido) {
    return (
      <TarjetaSiguientePaso
        tono="revision"
        icono={<IconClock size={18} />}
        titulo="El resultado de este estudio venció: qué sigue"
        descripcion={textoVencido}
      />
    )
  }

  const handleEnviarEnlace = async () => {
    setEnviandoEnlace(true)
    try {
      const res = await expedienteService.enviarEnlaceDocumentos(expedienteId)
      toast.success(t(`Enlace de carga enviado al solicitante (${res.email_destino}). El anterior ya no sirve.`))
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo enviar el enlace.')
    } finally {
      setEnviandoEnlace(false)
    }
  }

  const handleRecordar = async () => {
    setRecordando(true)
    try {
      const res = await expedienteService.recordarAnalista(expedienteId)
      toast.success(res.enviado_a === 1 ? 'Recordatorio enviado al analista asignado.' : 'Recordatorio enviado a los analistas de Cofianza.')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo enviar el recordatorio.')
    } finally {
      setRecordando(false)
    }
  }

  // Caso L: misma cascada, DataCrédito primaria; nadie elige la central (CORR §2).
  const handleReconsultar = async () => {
    if (!estudioSinCentrales || reconsultando) return
    setReconsultando(true)
    try {
      await estudioService.ejecutarEstudio(estudioSinCentrales)
      toast.success('Consultando de nuevo las centrales. El resultado aparecerá en el estudio en unos minutos.')
      onAprobado?.()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo volver a consultar las centrales.')
    } finally {
      setReconsultando(false)
    }
  }

  const handleAprobar = async () => {
    // Doble clic: el segundo llega antes de que se pinte «Aprobando…».
    if (aprobando.current || !evaluacionCompleta(evaluacion) || !motivoListo || errorFundamento || faltaNotaIdentidad) return
    aprobando.current = true
    setLoading(true)
    try {
      // Sin datos de contrato: solo aprueba. El contrato se crea después desde el estudio.
      const res = await expedienteService.aprobarCondicionado(expedienteId, {
        ...(catalogo ? motivosParaEnviar('aprobar', motivos, catalogo) : { fundamento: fundamento.trim() }),
        documentos_consultados: documentos,
        evaluacion,
        ...(sinInfoBuro ? { fuente_capacidad_verificada: fuenteCapacidad } : {}),
        ...(condicionAdicional && !quedaConSegundo ? { condicion_adicional: true } : {}),
        ...(notaIdentidad.trim() ? { nota_identidad: notaIdentidad.trim() } : {}),
      })
      setConfirmAprobarOpen(false)
      // El puntaje del modelo es interno: solo se le muestra a Cofianza, en
      // escala de 0 a 100 y con coma decimal.
      const p = res.puntaje_revision_manual
      const puntaje =
        esCofianza && p?.puntaje_normalizado != null
          ? ` Puntaje de la revisión: ${p.puntaje_normalizado.toLocaleString('es-CO', { maximumFractionDigits: 1 })} de 100.`
          : ''
      // Segundo pase del reporte de Gerencia: verificado el segundo firmante, el estudio puede quedar aprobado con
      // segundo firmante (la API responde 'condicionado'): no se dice «ya puede crear el contrato».
      const conSegundoFirmante = res.expediente?.estado
        ? res.expediente.estado === 'condicionado'
        : quedaConSegundo
      // Aprobado: si algo impide crear el contrato (`traba_contrato` de la misma respuesta: canon, segundo firmante
      // sin terminar, resultado vencido), se dice eso y no «ya puede crearlo». Sin el campo (no se pudo leer, o una
      // API anterior), el aviso de siempre.
      toast.success(
        conSegundoFirmante
          ? `Quedó aprobado con segundo firmante: falta un segundo firmante válido.${puntaje}`
          : `${avisoEstudioAprobado(res.traba_contrato, { sinInmueble })}${puntaje}`,
      )
      onAprobado?.()
    } catch (err) {
      if (err instanceof ApiClientError && err.code === 'NOTA_IDENTIDAD_REQUERIDA') {
        setPideNotaIdentidad(true)
        // El texto de la API dice qué verificación falta explicar y de quién; queda junto al campo.
        setMotivoNota(err.message || null)
        toast.error('Falta explicar una verificación: vea «Cómo hizo la verificación».')
        return
      }
      const msg = err instanceof Error ? err.message : 'No se pudo aprobar el estudio.'
      toast.error(msg)
    } finally {
      aprobando.current = false
      setLoading(false)
    }
  }

  // §15 exige coarrendatario al que no tiene historial, y en este canal no lo hay.
  const sinSalidaAprobable = canalDirecto && !!sinInfoBuro && !quedaConSegundo

  return (
    <>
    <TarjetaSiguientePaso
      tono="revision"
      icono={<IconShieldCheck size={18} />}
      titulo={
        <TituloConAyuda ayuda={AYUDA.condicionado}>
          {/* El mismo nombre del chip y de la franja para todos; «condicionado» es el estado interno. */}
          En revisión de Cofianza: qué sigue
        </TituloConAyuda>
      }
      descripcion={
        <>
          <p>
            {estudioSinCentrales && reconsultaParcial
              ? 'Una central de riesgo no respondió y la otra no devolvió puntaje de esta persona. No es un rechazo: Cofianza puede volver a consultar cuando la central responda.'
              : estudioSinCentrales
              ? 'Ninguna central de riesgo respondió cuando se consultó. No es un rechazo: falta la respuesta de las centrales.'
              : sinInfoBuro
                ? 'Las centrales de riesgo no tienen historial de esta persona. No es un rechazo: falta información para medir el riesgo.'
                : sinDetalle
                  ? 'Cofianza está revisando este estudio y le avisará el resultado. No es un rechazo.'
                : verMotivosArriba
                  ? 'La central sí evaluó a esta persona. No es un rechazo.'
                  : 'La central sí evaluó a esta persona; el motivo de la revisión está en «Evaluación crediticia», aquí abajo. No es un rechazo.'}
          </p>
          {verMotivosArriba && (
            <div className="mt-2">
              <MotivosRevision
                titulo="Por qué no se aprobó automáticamente:"
                motivos={motivosTitular}
                grupos={[{ etiqueta: 'Coarrendatario', motivos: motivosCoa }]}
              />
            </div>
          )}
          {estudioSinCentrales && esCofianza && (
            <Button
              variante="secondary"
              onClick={handleReconsultar}
              disabled={reconsultando || loading}
              className="mt-3 min-h-10"
            >
              <IconRefresh size={16} />
              {reconsultando ? 'Consultando…' : 'Volver a consultar las centrales'}
            </Button>
          )}
        </>
      }
      pie={
        <>
          <span className="font-semibold text-gray-800">Cuando se decida.</span>{' '}
          <strong className="font-semibold text-gray-800">Aprobado:</strong>{' '}
          {quedaConSegundo
            ? 'queda con segundo firmante; el contrato se crea cuando haya un segundo firmante válido.'
            : 'se crea el contrato desde este estudio. Si queda aprobado con segundo firmante, primero falta esa persona.'}{' '}
          <strong className="font-semibold text-gray-800">No aprobado:</strong> {t('no se puede hacer contrato con este solicitante para este inmueble.')}
        </>
      }
    >
      <SeccionPaso
        titulo={esCofianza ? 'Usted decide, como analista de Cofianza' : 'Lo decide un analista de Cofianza'}
        propio={esCofianza && !sinSalidaAprobable}
        icono={esCofianza && !sinSalidaAprobable ? <IconArrowRight size={16} /> : <IconUser size={16} className="text-gray-500" />}
      >
        {sinSalidaAprobable ? (
          <p>
            Sin historial en ninguna central, solo se puede aprobar con un {t('coarrendatario')}, y en
            inmuebles sin inmobiliaria esa opción todavía no existe (llega con el Convenio). Por eso el caso no
            puede aprobarse y se cierra con el motivo
            {esCofianza
              ? ': use «Cambiar estado», arriba.'
              : '. Lo cierra un analista de Cofianza y le avisamos por notificación y correo.'}
          </p>
        ) : esCofianza ? (
          <>
            <p>
              Revise el caso, los soportes y el coarrendatario si lo hay.{' '}
              {quedaConSegundo
                ? `Si lo aprueba, el estudio queda aprobado con segundo firmante: para el contrato falta un segundo firmante válido${canalDirecto ? ', y en inmuebles sin inmobiliaria todavía no se puede sumar' : ''}.`
                : desenlaceFinal === undefined
                  ? 'Si lo aprueba, el estudio pasa a Aprobado y se puede crear el contrato; si la persona no puede ir sola, queda aprobado con segundo firmante y todavía no hay contrato.'
                  : 'Si lo aprueba, el estudio pasa a Aprobado y se puede crear el contrato.'}{' '}
              Para no aprobarlo, use «Cambiar estado», arriba.
            </p>
            {/* Si con el ingreso el estudio quedó no aprobado, se recarga (onAprobado recarga el estudio). */}
            <IngresoVerificadoSection
              expedienteId={expedienteId}
              onRegistrado={(rechazado) => (rechazado ? onAprobado?.() : setVersionBloqueo((n) => n + 1))}
            />
            {bloqueo && (
              <div role="status" className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
                <IconAlertTriangle size={16} className="mt-0.5 shrink-0" />
                <div>
                  {/* Con BLOQUEO_DEFINITIVO el mensaje de la API ya dice qué hacer: no hay nada que esperar. */}
                  <p className="font-semibold">{BLOQUEO_DEFINITIVO.has(bloqueo.codigo) ? 'No se puede aprobar' : 'Todavía no se puede aprobar'}</p>
                  <p>{bloqueo.motivo}</p>
                  {!BLOQUEO_DEFINITIVO.has(bloqueo.codigo) && (
                    <p className="mt-1 text-red-700">Puede dejarlo en espera o pasarlo a «No aprobado» con «Cambiar estado».</p>
                  )}
                </div>
              </div>
            )}
            <div className="flex flex-col gap-2 pt-1 sm:flex-row sm:flex-wrap sm:items-center">
              <Button
                onClick={() => setConfirmAprobarOpen(true)}
                disabled={loading || enviandoEnlace || !!bloqueo}
                className="min-h-10 shadow-sm"
              >
                <IconCheck size={16} />
                {loading ? 'Aprobando…' : 'Aprobar estudio'}
              </Button>
              {/* Solo el administrador: le recuerda al analista (uno cada 2 horas). Secundario: no compite con aprobar. */}
              {userRol === 'administrador' && (
                <Button variante="secondary" onClick={handleRecordar} disabled={recordando} className="min-h-10">
                  <IconBell size={16} />
                  {recordando ? 'Enviando…' : 'Enviar recordatorio al analista'}
                </Button>
              )}
              {/* Resultado del cotejo y fotos guardadas de los intentos fallidos (nunca en «ver como»). */}
              <VerBiometria expedienteId={expedienteId} />
            </div>
          </>
        ) : (
          <p>
            Un analista revisa el caso y decide si lo aprueba. Usted no tiene que hacer nada para que avance: le
            avisamos a quien creó el inmueble y al responsable del estudio cuando decida.
          </p>
        )}
      </SeccionPaso>

      <SeccionPaso
        titulo={esCofianza ? 'Mientras tanto, se puede reforzar el caso (opcional)' : 'Mientras tanto, puede reforzar el caso (opcional)'}
        // Opcional: no es el turno de nadie (el coral queda para lo que sí le toca a quien mira).
        icono={esDueno ? <IconPaperclip size={16} className="text-gray-500" /> : <IconUsers size={16} className="text-gray-500" />}
      >
        <div>
          <p className="font-medium text-gray-900">{t('Pedir soportes al solicitante')}</p>
          <p className="mt-0.5">
            Le llega un enlace para cargar documentos (certificado laboral, extractos, etc.). Aparecen aquí y
            el analista los tiene en cuenta. Cada envío genera un enlace nuevo: el anterior deja de servir.
          </p>
          <Button
            variante="secondary"
            onClick={handleEnviarEnlace}
            disabled={loading || enviandoEnlace}
            className="mt-2 min-h-10"
          >
            <IconMail size={16} />
            {enviandoEnlace ? 'Enviando…' : t('Enviar enlace al solicitante')}
          </Button>
        </div>
        {/* Lo que el solicitante subió por el enlace: aquí el gestor revisa y
            descarga; quien carga es el solicitante (permitirSubir=false). */}
        <div>
          <p className="mb-1.5 font-medium text-gray-900">{t('Documentos de soporte del solicitante')}</p>
          <SoportesCondicionadoSection expedienteId={expedienteId} permitirSubir={false} />
        </div>
        {esCofianza && !canalDirecto && (
          <div>
            <p className="font-medium text-gray-900">{t('Sumar un coarrendatario (en el recuadro de abajo)')}</p>
            <p className="mt-0.5">
              {t(
                'Es el segundo firmante: firma el contrato con el titular y los dos responden solidariamente por todas las obligaciones del contrato. Se le hace su propia evaluación y el analista decide con los dos resultados. Si el coarrendatario tiene un impedimento que no admite excepciones (por ejemplo, aparecer en listas restrictivas), el estudio queda no aprobado.',
              )}
            </p>
          </div>
        )}
      </SeccionPaso>
    </TarjetaSiguientePaso>

    <Modal
      isOpen={confirmAprobarOpen}
      onClose={() => { if (!loading) setConfirmAprobarOpen(false) }}
      title="Aprobar estudio en revisión manual"
      size="xl"
      footer={
        <div className="space-y-2">
          {!loading && (faltantes.length > 0 ? (
            <div role="status" className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
              <p className="font-semibold">Para activar «Aprobar estudio» falta:</p>
              {/* En el celular el pie fijo no puede tapar el formulario: solo lo primero que falta. */}
              <p className="mt-0.5 sm:hidden">
                {faltantes.length > 1 ? faltantes[0].replace(/\.\s*$/, '') : faltantes[0]}
                {faltantes.length > 1 && ` (y ${faltantes.length - 1} ${faltantes.length === 2 ? 'cosa más' : 'cosas más'}).`}
              </p>
              <ul className="mt-1 hidden max-h-32 list-disc space-y-0.5 overflow-y-auto pl-5 sm:block">
                {faltantes.map((f) => <li key={f}>{f}</li>)}
              </ul>
            </div>
          ) : (
            <p role="status" className="flex items-center gap-1.5 text-sm font-medium text-primary-800">
              <IconCheck size={16} className="shrink-0" />
              Todo completo: revise «Al aprobar» y confirme.
            </p>
          ))}
          <ModalAcciones>
            <button
              type="button"
              onClick={() => setConfirmAprobarOpen(false)}
              disabled={loading}
              className={botonModal('secondary')}
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => { void handleAprobar() }}
              disabled={loading || !motivoListo || !evaluacionCompleta(evaluacion) || !!errorFundamento || faltaNotaIdentidad}
              aria-busy={loading || undefined}
              className={botonModal('primary')}
            >
              {loading && <IconLoader size={16} className="animate-spin" />}
              {loading ? 'Aprobando…' : 'Aprobar estudio'}
            </button>
          </ModalAcciones>
        </div>
      }
    >
      <div className="space-y-4">
        {revision && (revision.motivos.length > 0 || revision.datos) ? (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-gray-800">
            <p className="font-semibold text-gray-900">Por qué llegó a revisión</p>
            {revision.motivos.length > 0 ? (
              <ul className="mt-1 list-disc space-y-0.5 pl-5">
                {revision.motivos.map((m) => <li key={m}>{m}</li>)}
              </ul>
            ) : (
              <p className="mt-1">El motor no dejó un motivo escrito: revíselo en «Evaluación crediticia», en el estudio.</p>
            )}
            {revision.datos && <p className="mt-1 text-xs text-gray-600">{revision.datos}</p>}
            <p className="mt-2 text-xs font-medium text-amber-900">
              Apruebe solo si lo que verificó resuelve estos puntos.
              {docsCargados === 0 &&
                ' Este estudio no tiene documentos cargados: si necesita soportes de ingreso, cierre esta ventana y use «Enviar enlace al solicitante».'}
            </p>
          </div>
        ) : (
          <p className="text-sm text-gray-600">
            No hay un motivo escrito del motor: revíselo en «Evaluación crediticia», en el estudio. Complete los dos
            pasos; abajo verá lo que falta para aprobar.
          </p>
        )}
        {/* Dos columnas en pantallas anchas: a la izquierda por qué se aprueba; a la
            derecha lo que se verificó. Así el formulario cabe casi sin desplazarse. */}
        <div className="grid gap-6 lg:grid-cols-2">
        <section className="space-y-3">
          <PasoModal
            n={1}
            titulo="Por qué lo aprueba"
            ayuda="Marque solo lo que pasó en este caso. Queda en el registro interno de Cofianza: la inmobiliaria o el propietario solo reciben el aviso de que se aprobó."
            listo={motivoListo && !errorFundamento}
          />
        {cargandoMotivos ? (
          <CargandoMotivos />
        ) : catalogo ? (
          <SelectorMotivos tipo="aprobar" catalogo={catalogo} value={motivos} onChange={setMotivos} disabled={loading} noAplican={noAplicanTodos} errorLectura={errorMotivosLectura} onReintentar={reintentarMotivos} />
        ) : (
        <div>
          <label htmlFor="fundamento-revision" className="block text-sm font-medium text-gray-700 mb-1">
            Fundamento de la decisión <span className="text-red-500">*</span>
          </label>
          <textarea
            id="fundamento-revision"
            value={fundamento}
            onChange={(e) => setFundamento(e.target.value)}
            rows={3}
            disabled={loading}
            placeholder="Por qué aprueba este caso (mínimo 10 caracteres)"
            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 disabled:bg-gray-100"
          />
        </div>
        )}
        </section>
        <section className="space-y-4">
          <PasoModal
            n={2}
            titulo="Lo que verificó"
            ayuda={quedaConSegundo ? 'Queda en el registro de la decisión.' : 'Queda en el registro de la decisión y, si el estudio tiene puntaje, lo vuelve a calcular.'}
            listo={evaluacionCompleta(evaluacion) && !faltaNotaIdentidad}
          />
        <EvaluacionRevisionManual value={evaluacion} onChange={setEvaluacion} disabled={loading} />
        <DocumentosConsultados expedienteId={expedienteId} value={documentos} onChange={setDocumentos} disabled={loading} onCargados={setDocsCargados} />
        {pideNotaIdentidad && (
          <div>
            <label htmlFor="nota-identidad" className="block text-sm font-medium text-gray-700 mb-1">
              Cómo hizo la verificación <span className="text-red-500" aria-hidden="true">*</span>
            </label>
            <p id="nota-identidad-ayuda" className="mb-1 text-xs text-gray-600">
              {motivoNota ?? 'Antes de aprobar, explique cómo hizo la verificación que la revisión dejó pendiente.'}
            </p>
            <textarea
              id="nota-identidad"
              aria-describedby="nota-identidad-ayuda"
              value={notaIdentidad}
              onChange={(e) => setNotaIdentidad(e.target.value)}
              rows={2}
              maxLength={1000}
              disabled={loading}
              placeholder="Qué revisó o consultó y qué encontró (mínimo 10 caracteres)"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 disabled:bg-gray-100"
            />
          </div>
        )}
        {/* Con segundo firmante todavía no hay tarifa que cambiar: se asigna cuando el estudio quede aprobado. */}
        {!quedaConSegundo && <CondicionAdicional checked={condicionAdicional} onChange={setCondicionAdicional} disabled={loading} />}
        {sinInfoBuro && !quedaConSegundo && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-gray-700">
            <p>
              <strong>Sin historial en ninguna central:</strong> para aprobarlo se exige un coarrendatario
              evaluado con puntaje de 80 o más, que el canon no pase del 30 % del ingreso y al menos una fuente de
              capacidad de pago verificable.
            </p>
            <label className="mt-2 flex items-start gap-2">
              <input
                type="checkbox"
                checked={fuenteCapacidad}
                onChange={(e) => setFuenteCapacidad(e.target.checked)}
                disabled={loading}
                className="mt-0.5 h-4 w-4 rounded border-gray-300 text-primary-600 focus:ring-primary-500"
              />
              <span>
                Verifiqué al menos una fuente de capacidad de pago del solicitante (certificado laboral, extractos
                bancarios, declaración de renta u otra).
              </span>
            </label>
          </div>
        )}
        </section>
        </div>
        <div className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-700">
          <p className="font-semibold text-gray-900">Al aprobar</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">
            <li>
              {quedaConSegundo
                ? 'El estudio queda aprobado con segundo firmante: para crear el contrato falta un segundo firmante válido.'
                : desenlaceFinal === undefined
                  ? 'El estudio pasa a Aprobado; si la persona no puede ir sola, queda aprobado con segundo firmante y todavía no hay contrato.'
                : sinInmueble
                  ? 'El estudio pasa a Aprobado. Para crear el contrato, primero vincule el inmueble.'
                  : 'El estudio pasa a Aprobado y se puede crear el contrato.'}
            </li>
            {!canalDirecto && !quedaConSegundo && (
              <li>
                Si el segundo firmante ya terminó su evaluación y con las dos personas se aprueba, la decisión queda con las
                dos: pueden cambiar el canon aprobado y a nombre de quién va el contrato.
              </li>
            )}
            <li>
              {sinInmueble
                ? 'Se le avisa al solicitante.'
                : 'Se le avisa al solicitante y a la inmobiliaria o al propietario.'}
            </li>
            <li>Queda en el registro interno con su usuario, la fecha, los motivos y los documentos que marcó.</li>
          </ul>
        </div>
      </div>
    </Modal>
    </>
  )
}

/**
 * Título de la tarjeta con su ayuda, en texto corrido: si baja a dos líneas (a 390 px) el ícono sigue a la
 * última palabra, no suelto en el borde; y la burbuja se ancla al inicio del título, así no se sale de la
 * tarjeta (abierta desde el ícono quedaba fuera de la pantalla).
 */
function TituloConAyuda({ ayuda, children }: { ayuda: string; children: ReactNode }) {
  const t = useTextoA7()
  return (
    <span className="relative block">
      {typeof children === 'string' ? t(children) : children}
      <InfoTip texto={t(ayuda)} lado="derecha" anclada className="ml-1" />
    </span>
  )
}

function Paso({ n, titulo, propio, children }: { n: number; titulo: string; propio?: boolean; children: ReactNode }) {
  const t = useTextoA7()
  return (
    <li className="flex items-start gap-3">
      <span
        aria-hidden
        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
          propio ? 'bg-coral-100 text-coral-800' : 'bg-gray-100 text-gray-700'
        }`}
      >
        {n}
      </span>
      <div className="min-w-0 flex-1 text-sm leading-relaxed text-gray-700">
        <p className={`mb-1 font-semibold ${propio ? 'text-coral-800' : 'text-gray-900'}`}>{t(titulo)}</p>
        {children}
      </div>
    </li>
  )
}

/** Encabezado de cada bloque del modal de aprobación, con su estado (pendiente o listo). */
function PasoModal({ n, titulo, ayuda, listo }: { n: number; titulo: string; ayuda?: string; listo: boolean }) {
  return (
    <div>
    <h3 className="flex items-center gap-2 text-sm font-semibold text-gray-900">
      <span
        aria-hidden
        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
          listo ? 'bg-primary-600 text-white' : 'bg-gray-100 text-gray-600'
        }`}
      >
        {listo ? <IconCheck size={14} /> : n}
      </span>
      {titulo}
      <span className="sr-only">{listo ? '(completo)' : '(pendiente)'}</span>
    </h3>
    {ayuda && <p className="mt-0.5 pl-8 text-xs text-gray-500">{ayuda}</p>}
    </div>
  )
}
