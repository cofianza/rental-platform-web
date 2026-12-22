/**
 * AccionContratoPendienteCard — señaliza al propietario/inmobiliaria/admin/operador
 * cuando un expediente está aprobado pero aún no tiene contrato generado.
 *
 * El propietario captura aquí la duración del contrato y la fecha de inicio.
 * Al hacer clic, el backend genera el contrato y queda en 'borrador' listo
 * para enviar a firma desde la pestaña Contratos.
 *
 * Flujo: estudio aprobado por el buró → expediente queda en 'aprobado'
 * SIN contrato (el orchestrator ya no lo auto-genera, decisión Gerencia
 * 5-may-2026) → este card pide los datos y dispara la generación.
 *
 * Contratos V3 (Entrega 3): con `contratosV3` (flag del API + inmueble de una
 * inmobiliaria) el card no abre el modal: lleva al asistente
 * /expedientes/:id/contrato, y si ya hay un borrador V3 ofrece "Continuar"
 * en vez de ocultarse. Sin el flag, todo queda como antes. Si la evaluación
 * ya no sirve (vencida, sin canon evaluado o sin margen de CRC para firmar), en
 * vez de "Crear contrato" (que el asistente bloquearía) ofrece evaluar de nuevo
 * en un estudio nuevo; en el flujo anterior, cuando el API lo dice al generar.
 *
 * Reporte de Gerencia (21-nov): con `traba` (traba_contrato del estudio: canon por encima del aprobado,
 * coarrendatario sin responder o resultado vencido) tampoco se ofrece crear el contrato, en ninguno de
 * los dos flujos: se dice qué lo impide y cómo seguir.
 */

'use client'

import { useCallback, useEffect, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { contratoService } from '@/services/contratoService'
import { contratoV3Service } from '@/services/contratoV3Service'
import {
  BloqueosContrato,
  DEL_CRC,
  SOLO_NUEVA_EVALUACION,
  avisoPrimaDeTraba,
  frenosDelContrato,
  type SalidasCanon,
} from '@/components/contratos/v3/BloqueosContrato'
import { useSegundoFirmanteContrato } from '@/hooks/useSegundoFirmanteContrato'
import { ContratoSegundoFirmanteAviso } from './ContratoSegundoFirmanteAviso'
import { miembroDebeCompletarPerfil } from '@/components/expedientes/PerfilPersonalIncompletoBanner'
import { usePuedeEditar } from '@/hooks/usePuedeEditar'
import { useUsuarioVista } from '@/components/expedientes/VerComo'
import type { Bloqueo } from '@/types/contratoV3'
import { Button, buttonClasses } from '@/components/ui/Button'
import { ErrorLectura } from '@/components/ui/ErrorLectura'
import { esFallaDeLectura } from '@/lib/erroresApi'
import { TarjetaSiguientePaso } from './TarjetaSiguientePaso'
import { IconAlertTriangle, IconArrowRight, IconBuilding2, IconFileText } from '@/components/icons'
import type { IContrato } from '@/types/contrato'
import type { ITrabaContrato } from '@/types/expediente'
import { GenerarContratoModal } from './GenerarContratoModal'
import { ReasignarEstudioModal } from './ReasignarEstudioModal'
import { useRefrescoExpediente } from '@/components/expedientes/ExpedienteRefresco'

interface AccionContratoPendienteCardProps {
  expedienteId: string
  expedienteEstado: string
  userRol?: string
  /** El contrato se crea con el asistente V3 (viene del detalle del expediente). */
  contratosV3?: boolean
  /** El contrato de otro estudio reservó el inmueble: no hay contrato que crear aquí por ahora. */
  inmuebleReservadoPorOtro?: boolean
  /** Inmueble de una inmobiliaria: el modal pide su comisión (P12). */
  conComision?: boolean
  /** traba_contrato del estudio: lo que impide crear el contrato aunque el asistente no lo diga todavía. */
  traba?: ITrabaContrato | null
  /** Las salidas del canon por encima del aprobado (las arma el detalle con la evaluación aprobada). */
  salidasCanon?: Omit<SalidasCanon, 'asistenteV3'>
  onGenerated?: () => void
}

export function AccionContratoPendienteCard({
  expedienteId,
  expedienteEstado,
  userRol,
  contratosV3,
  inmuebleReservadoPorOtro,
  conComision,
  traba,
  salidasCanon,
  onGenerated,
}: AccionContratoPendienteCardProps) {
  // Refresco en sitio cuando el detalle del estudio recarga.
  const version = useRefrescoExpediente()
  const [loading, setLoading] = useState(true)
  // Contrato vivo más reciente (null = ninguno). Antes bastaba un booleano; V3
  // necesita saber si es su borrador para ofrecer "Continuar".
  const [activo, setActivo] = useState<IContrato | null>(null)
  // Si nunca se pudieron leer los contratos, no se ofrece crear otro; con una lectura previa queda la última.
  const [leido, setLeido] = useState(false)
  const [errorCarga, setErrorCarga] = useState(false)
  const [modalOpen, setModalOpen] = useState(false)
  // Lo que impide crear el contrato (frenosDelContrato): la evaluación que solo se resuelve evaluando de
  // nuevo (el mismo veredicto del API: no se recalcula aquí la vigencia, que es calibrable), el canon por
  // encima del aprobado, lo del segundo firmante o del titular de la decisión y lo que dice traba_contrato.
  // Mientras siga, la tarjeta no ofrece crear el contrato.
  const [bloqueosV3, setBloqueosV3] = useState<Bloqueo[]>([])
  // El contrato del estudio que reservó el inmueble ya se firmó (INMUEBLE_ARRENDADO): no se libera al cancelar.
  const [arrendado, setArrendado] = useState<{ estudioId?: string; canonEvaluado: number | null; inmuebleId?: string } | null>(null)
  const [reasignar, setReasignar] = useState(false)
  // Flujo anterior: el API rechazó generar porque la evaluación ya no sirve.
  const [vencidaAlGenerar, setVencidaAlGenerar] = useState<Bloqueo | null>(null)
  const user = useUsuarioVista()
  const puedeEditar = usePuedeEditar() && !miembroDebeCompletarPerfil(user)

  // V3: el asistente es de admin/operador/inmobiliaria (el API no deja entrar
  // al propietario); el propietario ve el card informativo de abajo.
  const puedeCrearV3 =
    contratosV3 &&
    (userRol === 'administrador' || userRol === 'operador_analista' || userRol === 'inmobiliaria')

  const fetchContratos = useCallback(async () => {
    try {
      const [res, estadoV3] = await Promise.all([
        // Los mismos parámetros que ContratoEstadoCard y EstudioEstadoCard: comparten la petición.
        contratoService.getContratosForExpediente(expedienteId, { limit: 20 }),
        // Solo aprobado: en otro estado el asistente no tiene nada que decir aquí.
        puedeCrearV3 && expedienteEstado === 'aprobado'
          ? contratoV3Service.obtener(expedienteId).catch(() => null)
          : null,
      ])
      // Como antes (se pedía solo el más reciente): cuenta el último contrato, si no está cancelado.
      const activos = (res.data || []).slice(0, 1).filter((c) => c.estado !== 'cancelado')
      setActivo(activos[0] ?? null)
      setLeido(true)
      setErrorCarga(false)
      setBloqueosV3(estadoV3?.bloqueos ?? [])
      const b = estadoV3?.bloqueos.find((x) => x.codigo === 'INMUEBLE_ARRENDADO')
      setArrendado(
        b
          ? {
              estudioId: b.estudioId,
              canonEvaluado: estadoV3?.resumen?.canon.evaluadoCop ?? null,
              inmuebleId: estadoV3?.resumen?.inmueble.id,
            }
          : null,
      )
    } catch (err) {
      setErrorCarga(esFallaDeLectura(err))
    } finally {
      setLoading(false)
    }
  }, [expedienteId, puedeCrearV3, expedienteEstado])

  useEffect(() => { fetchContratos() }, [fetchContratos, version])

  // Flujo anterior (el contrato del propietario directo): no incluye al segundo firmante.
  const puedeGenerar =
    !contratosV3 && (
      userRol === 'administrador' ||
      userRol === 'operador_analista' ||
      userRol === 'inmobiliaria' ||
      userRol === 'propietario'
    )
  // I1: la API dice si el contrato de propietarios rechazaría este estudio (y por qué).
  const contratoAnteriorBloqueado = useSegundoFirmanteContrato(
    expedienteId,
    !!puedeGenerar && expedienteEstado === 'aprobado' && !loading && !activo && !(errorCarga && !leido),
    version,
  )

  // Sin el asistente (flujo anterior, o sin poder leerlo) solo frena lo que dice traba_contrato.
  const frenan = frenosDelContrato(bloqueosV3, traba)
  const avisoPrima = avisoPrimaDeTraba(traba)

  // Solo relevante cuando el expediente está APROBADO y no hay contrato aún.
  // En 'condicionado' se muestra AprobarCondicionadoCard, no este card.
  if (loading) return null
  if (expedienteEstado !== 'aprobado') return null
  if (errorCarga && !leido) {
    return <ErrorLectura texto="No pudimos comprobar si este estudio ya tiene contrato." onReintentar={fetchContratos} />
  }

  // El borrador V3 no oculta el card: es la puerta para retomarlo.
  const borradorV3 = contratosV3 && activo?.destinacion && activo.estado === 'borrador' ? activo : null
  if (activo && !(puedeCrearV3 && borradorV3)) return null

  if (puedeCrearV3 && inmuebleReservadoPorOtro && !borradorV3 && arrendado) {
    return (
      <div className="rounded-lg border border-amber-200 bg-amber-50 p-5">
        <div className="flex items-start gap-3">
          <IconAlertTriangle size={20} className="mt-0.5 shrink-0 text-amber-600" />
          <div className="space-y-3">
            <div>
              <p className="mb-0.5 text-sm font-semibold text-amber-900">El inmueble ya está arrendado</p>
              <p className="text-sm text-amber-800">
                El contrato de otro estudio sobre este inmueble ya está firmado, así que aquí no se puede crear otro. Para
                usar esta evaluación, reasígnela a otro inmueble.
              </p>
            </div>
            {puedeEditar && arrendado.estudioId && (
              <>
                <Button tamano="sm" variante="secondary" onClick={() => setReasignar(true)}>
                  <IconBuilding2 size={14} /> Reasignar a otra propiedad
                </Button>
                <ReasignarEstudioModal
                  isOpen={reasignar}
                  onClose={() => setReasignar(false)}
                  estudioId={arrendado.estudioId}
                  inmuebleActualId={arrendado.inmuebleId}
                  canonEvaluado={arrendado.canonEvaluado}
                  onReasignado={onGenerated}
                />
              </>
            )}
          </div>
        </div>
      </div>
    )
  }

  if (puedeCrearV3 && inmuebleReservadoPorOtro && !borradorV3) {
    return (
      <div className="rounded-lg border border-amber-200 bg-amber-50 p-5">
        <div className="flex items-start gap-3">
          <IconAlertTriangle size={20} className="mt-0.5 shrink-0 text-amber-600" />
          <div>
            <p className="mb-0.5 text-sm font-semibold text-amber-900">El inmueble está reservado para otro estudio</p>
            <p className="text-sm text-amber-800">
              Otro estudio ya inició el contrato de este inmueble. Si ese contrato se cancela, el inmueble vuelve a quedar
              disponible y podrá crear el de este estudio.
            </p>
          </div>
        </div>
      </div>
    )
  }

  // Sin borrador (con borrador, «Continuar» lleva al asistente, que trae la misma acción).
  // Con lo que frena el contrato a la vista no se dice «crear el contrato» como si se pudiera.
  // Bloque 4: con el resultado vencido (o sin margen para firmar) tampoco con borrador: «Continúe el
  // asistente» llevaba a un contrato que ya no se puede enviar a firma; lo que sigue es un estudio nuevo.
  const vencidoConBorrador = !!borradorV3 && traba?.codigo === 'vencido'
  if (puedeCrearV3 && frenan.length > 0 && (!borradorV3 || vencidoConBorrador)) {
    return (
      <BloqueosContrato
        bloqueos={vencidoConBorrador ? frenan.filter((b) => SOLO_NUEVA_EVALUACION.includes(b.codigo) || DEL_CRC.includes(b.codigo)) : frenan}
        para={vencidoConBorrador ? 'seguir con el contrato' : 'crear el contrato'}
        expedienteId={expedienteId}
        puedeEditar={puedeEditar}
        conBorrador={vencidoConBorrador}
        enElEstudio
        onCambio={onGenerated}
        salidasCanon={salidasCanon && { ...salidasCanon, asistenteV3: true }}
        avisoPrima={avisoPrima}
      />
    )
  }

  if (puedeCrearV3) {
    return (
      <CardAccion
        titulo={borradorV3 ? `Contrato ${borradorV3.numero ?? ''} en borrador` : 'Acción requerida: crear el contrato'}
        texto={
          borradorV3
            ? 'Continúe el asistente para completar los datos y generar la vista previa del contrato.'
            : 'El estudio está aprobado. Cree el contrato de vivienda con el asistente.'
        }
      >
        <Link href={`/expedientes/${expedienteId}/contrato`} className={buttonClasses('primary', 'md', 'min-h-10 shadow-sm')}>
          {borradorV3 ? 'Continuar' : 'Crear contrato'}
          <IconArrowRight size={16} />
        </Link>
      </CardAccion>
    )
  }

  if (puedeGenerar && vencidaAlGenerar) {
    return (
      <BloqueosContrato
        bloqueos={[vencidaAlGenerar]}
        para="generar el contrato"
        expedienteId={expedienteId}
        puedeEditar={puedeEditar}
        enElEstudio
      />
    )
  }

  // El contrato anterior no se puede hacer en este estudio (coarrendatario vinculado o titular distinto del
  // solicitante): la API lo rechazaría. Se dice por qué y cómo seguir (D1; a Cofianza, D4).
  if (puedeGenerar && contratoAnteriorBloqueado === undefined) return null
  if (puedeGenerar && contratoAnteriorBloqueado) {
    return (
      <ContratoSegundoFirmanteAviso
        titulo="El contrato de este estudio no se genera desde aquí"
        codigo={contratoAnteriorBloqueado.codigo}
        mensaje={contratoAnteriorBloqueado.motivo}
      />
    )
  }

  // Flujo anterior con traba_contrato: en vez de «Generar contrato», qué lo impide y cómo seguir.
  if (puedeGenerar && frenan.length > 0) {
    return (
      <BloqueosContrato
        bloqueos={frenan}
        para="generar el contrato"
        expedienteId={expedienteId}
        puedeEditar={puedeEditar}
        enElEstudio
        onCambio={onGenerated}
        salidasCanon={salidasCanon && { ...salidasCanon, asistenteV3: false }}
        avisoPrima={avisoPrima}
      />
    )
  }

  if (puedeGenerar) {
    return (
      <>
        <CardAccion
          titulo="Acción requerida: generar contrato"
          texto="El estudio está aprobado. Genere el contrato definiendo la fecha de inicio, la duración, la modalidad de fianza y quién paga los servicios públicos."
        >
          <button
            onClick={() => setModalOpen(true)}
            className={buttonClasses('primary', 'md', 'min-h-10 shadow-sm')}
          >
            Generar contrato
            <IconArrowRight size={16} />
          </button>
        </CardAccion>
        <GenerarContratoModal
          isOpen={modalOpen}
          expedienteId={expedienteId}
          conComision={conComision}
          onClose={() => setModalOpen(false)}
          onGenerated={() => {
            setModalOpen(false)
            fetchContratos()
            onGenerated?.()
          }}
          onEvaluacionVencida={(b) => {
            setModalOpen(false)
            setVencidaAlGenerar(b)
          }}
        />
      </>
    )
  }

  // Solo se monta para quien puede generar el contrato (la página filtra el rol).
  return null
}

function CardAccion({ titulo, texto, children }: { titulo: string; texto: string; children: ReactNode }) {
  return (
    <TarjetaSiguientePaso
      tono="accion"
      icono={<IconFileText size={18} />}
      titulo={titulo}
      descripcion={
        <>
          <p>{texto}</p>
          <div className="mt-3 flex flex-wrap gap-2">{children}</div>
        </>
      }
    />
  )
}
