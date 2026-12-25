/**
 * Asistente de contratos V3 (Entrega 3) — /expedientes/[id]/contrato.
 *
 * El borrador es la fila `contratos` en borrador y vive en el servidor (D1):
 * cada paso se guarda con "Guardar y continuar" y se retoma desde cualquier
 * equipo. Antes de iniciar se muestra una vista sin efectos con los bloqueos;
 * "Iniciar contrato" asigna el número y reserva el inmueble (D2). Los bloqueos
 * y faltantes los decide el API; la página solo los pinta junto a su paso.
 * Entrega 5: enviado a firma, el contrato ya no se edita y la página muestra
 * su estado (EN FIRMA, FIRMA INCOMPLETA o FIANZA ACTIVA) con EstadoFirma.
 */

'use client'

import { esRolInterno } from '@/components/expedientes/textoVisible'
import { useEffect, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { useParams, useRouter, useSearchParams } from 'next/navigation'
import { toast } from 'sonner'
import { Button } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { EmptyState } from '@/components/ui/EmptyState'
import { PageHeader } from '@/components/ui/PageHeader'
import { IconAlertTriangle, IconArrowLeft, IconFileText, IconLoader, IconRefresh } from '@/components/icons'
import { WizardStepIndicator } from '@/components/expedientes/wizard/WizardStepIndicator'
import { miembroDebeCompletarPerfil } from '@/components/expedientes/PerfilPersonalIncompletoBanner'
import { AvisosContrato, BloqueosContrato } from '@/components/contratos/v3/BloqueosContrato'
import { Paso1Confirmacion, ResumenContrato } from '@/components/contratos/v3/Paso1Confirmacion'
import { Paso2Inmueble } from '@/components/contratos/v3/Paso2Inmueble'
import { Paso3Condiciones } from '@/components/contratos/v3/Paso3Condiciones'
import { Paso4Clausulas } from '@/components/contratos/v3/Paso4Clausulas'
import { Paso5Notificaciones, VistaPreviaContrato } from '@/components/contratos/v3/Paso5Notificaciones'
import { EstadoFirma } from '@/components/contratos/v3/EstadoFirma'
import { Aviso, EncabezadoPaso, enfocarPrimerError } from '@/components/contratos/v3/campos'
import { useAuthStore } from '@/stores/auth.store'
import { usePuedeEditar } from '@/hooks/usePuedeEditar'
import { useAccesoInmueble } from '@/hooks/useAccesoInmueble'
import {
  useContratoV3,
  validarPaso1,
  validarPaso2,
  validarPaso3,
  validarPaso4,
  validarPaso5,
  entradaPaso4,
  type Borrador,
  type ErroresPaso,
  type FormPaso4,
} from '@/hooks/useContratoV3'
import type { UserRole } from '@/types/auth'
import type {
  EstadoAsistente,
  GuardarPasoBody,
  MarcaFirma,
  NumeroPaso,
  Paso1,
  Paso2,
  Paso3,
  Paso5,
} from '@/types/contratoV3'
import type { ParteFirma } from '@/components/contratos/v3/UbicarFirmas'
import { ROL_FIRMANTE } from '@/components/contratos/v3/Paso5Notificaciones'
import { formatNumeroEstudio } from '@/lib/utils'
import { formatDateTime } from '@/lib/constants'
import { avisoNotariaSinMargen } from '@/lib/notariaSinMargen'

// Mismo roleGuard que el GET del API; propietario y solicitante no llegan aquí.
const ROLES_PERMITIDOS: UserRole[] = ['administrador', 'operador_analista', 'gerencia_consulta', 'inmobiliaria']
const PASOS = ['Confirmación', 'Inmueble', 'Condiciones', 'Cláusulas', 'Notificaciones'] as const
const NUMEROS: NumeroPaso[] = [1, 2, 3, 4, 5]

type Contrato = NonNullable<EstadoAsistente['contrato']>
type V3 = ReturnType<typeof useContratoV3>

export default function ContratoV3Page() {
  const params = useParams()
  const id = params.id as string
  const router = useRouter()
  const rol = useAuthStore((s) => s.user?.rol)
  const permitido = !!rol && ROLES_PERMITIDOS.includes(rol)

  useEffect(() => {
    if (rol && !permitido) router.replace('/dashboard/403')
  }, [rol, permitido, router])

  // Sin montar el hook para un rol sin acceso: el GET le daría 403.
  if (!permitido) return null
  return <ContratoV3 expedienteId={id} />
}

function ContratoV3({ expedienteId }: { expedienteId: string }) {
  const router = useRouter()
  const user = useAuthStore((s) => s.user)
  const puedeEditar = usePuedeEditar()
  // Mismo gate que las tarjetas de acción del estudio: el miembro con perfil
  // personal incompleto no administra (el API también lo bloquea).
  const bloqueadoPorPerfil = miembroDebeCompletarPerfil(user)
  const editable = puedeEditar && !bloqueadoPorPerfil
  const esTitular = user?.rol_miembro === 'owner'
  const v3 = useContratoV3(expedienteId)
  const { estado, isLoading, error, recargar } = v3
  // El asesor restringido trabaja estudios asignados sobre inmuebles de un
  // compañero cuya ficha no abre: ahí no se ofrece «Editar en el inmueble».
  const inmuebleAccesible = useAccesoInmueble(estado?.resumen?.inmueble.id)

  const volver = (
    <Link
      href={`/expedientes/${expedienteId}`}
      className="inline-flex items-center gap-1.5 text-sm text-gray-500 transition-colors hover:text-gray-900"
    >
      <IconArrowLeft size={16} /> Volver al estudio
    </Link>
  )

  if (isLoading) {
    return (
      <div className="mx-auto max-w-4xl space-y-6" aria-busy="true">
        <div className="h-4 w-36 animate-pulse rounded bg-gray-200" />
        <div className="h-8 w-72 max-w-full animate-pulse rounded bg-gray-200" />
        <div className="h-12 w-full animate-pulse rounded-xl bg-gray-200" />
        <div className="h-96 w-full animate-pulse rounded-2xl bg-gray-200" />
      </div>
    )
  }

  if (error || !estado) {
    return (
      <div className="mx-auto max-w-4xl space-y-6">
        {volver}
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <IconAlertTriangle size={48} className="mb-4 text-red-400" />
          <p className="mb-2 text-lg font-medium text-gray-900">No pudimos cargar el contrato</p>
          <p className="mb-4 text-sm text-gray-500">{error}</p>
          <Button onClick={() => recargar()}>
            <IconRefresh size={16} /> Reintentar
          </Button>
        </div>
      </div>
    )
  }

  if (!estado.habilitado) {
    return (
      <div className="mx-auto max-w-4xl space-y-6">
        {volver}
        <EmptyState
          icon={IconFileText}
          title="El asistente de contratos no está disponible para este estudio"
          action={{ label: 'Volver al estudio', onClick: () => router.push(`/expedientes/${expedienteId}`) }}
        />
      </div>
    )
  }

  // El aviso del perfil incompleto ya sale arriba, en OficinaVirtualShell.
  const banner = !puedeEditar && !bloqueadoPorPerfil ? <Aviso>Su acceso es de solo lectura.</Aviso> : null

  const comun = { estado, expedienteId, editable, esTitular, inmuebleAccesible, banner, v3 }
  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-12">
      {volver}
      {estado.enviado ? (
        <EstadoFirma
          key={estado.enviado.id}
          enviado={estado.enviado}
          expedienteId={expedienteId}
          editable={editable}
          banner={banner}
          v3={v3}
        />
      ) : estado.contrato ? (
        // key: si el borrador cambia (cancelado y reiniciado en otra sesión),
        // los formularios se vuelven a armar desde el servidor.
        <Asistente key={estado.contrato.id} contrato={estado.contrato} {...comun} />
      ) : (
        <PreIniciar {...comun} />
      )}
    </div>
  )
}

interface VistaProps {
  estado: EstadoAsistente
  expedienteId: string
  editable: boolean
  esTitular: boolean
  /** Puede abrir la ficha del inmueble (el asesor restringido, solo lo suyo o asignado); null mientras se consulta. */
  inmuebleAccesible: boolean | null
  banner: ReactNode
  v3: V3
}

/** Vista sin efectos: bloqueos, avisos y resumen; "Iniciar contrato" solo sin bloqueos. */
function PreIniciar({ estado, expedienteId, editable, esTitular, inmuebleAccesible, banner, v3 }: VistaProps) {
  const [confirmar, setConfirmar] = useState(false)
  const { bloqueos, avisos, resumen } = estado
  const iniciando = v3.accion === 'iniciar'
  const porQueNo = editable && bloqueos.length > 0

  return (
    <>
      <PageHeader
        className="mb-0"
        title="Nuevo contrato de vivienda"
        subtitle={resumen ? `Estudio ${formatNumeroEstudio(resumen.expedienteNumero)}` : undefined}
        actions={
          <div className="flex flex-col gap-1 sm:items-end">
            <Button
              variante="primary"
              disabled={bloqueos.length > 0 || !editable || iniciando}
              onClick={() => setConfirmar(true)}
              aria-describedby={porQueNo ? 'por-que-no-iniciar' : undefined}
            >
              {iniciando && <IconLoader size={16} className="animate-spin" />}
              Iniciar contrato
            </Button>
            {/* Apagado sin explicación parecía una falla. Solo lectura ya lo dice el banner. */}
            {porQueNo && (
              <p id="por-que-no-iniciar" className="text-xs text-gray-500">
                Primero resuelva lo pendiente de abajo.
              </p>
            )}
          </div>
        }
      />
      {banner}
      <BloqueosContrato
        bloqueos={bloqueos}
        para="iniciar el contrato"
        expedienteId={expedienteId}
        inmuebleId={resumen?.inmueble.id}
        inmuebleAccesible={inmuebleAccesible}
        esTitular={esTitular}
        puedeEditar={editable}
        onCambio={v3.recargar}
        evaluadoA5D={resumen?.canon.evaluadoA5D}
      />
      <AvisosContrato avisos={avisos} />
      {resumen && (
        <ResumenContrato
          resumen={resumen}
          expedienteId={expedienteId}
          esTitular={esTitular}
          inmuebleAccesible={inmuebleAccesible}
        />
      )}

      <ConfirmDialog
        isOpen={confirmar}
        onClose={() => setConfirmar(false)}
        onConfirm={async () => {
          if (await v3.iniciar()) toast.success('Contrato iniciado')
        }}
        title="¿Iniciar el contrato?"
        message="Se asignará el número de contrato, el inmueble quedará reservado para este estudio y saldrá de la vitrina. Los demás candidatos con estudios en curso sobre este inmueble recibirán un aviso, y las visitas que otras personas tengan pendientes se cancelarán y se les avisará. Si cancela el borrador, el número queda anulado y el inmueble se libera."
        confirmLabel="Iniciar contrato"
        isLoading={iniciando}
      />
    </>
  )
}

type Formularios = { 1: Borrador<Paso1>; 2: Borrador<Paso2>; 3: Borrador<Paso3>; 4: FormPaso4; 5: Borrador<Paso5> }

/** Formulario del paso 4 armado desde lo guardado en el servidor (o la lista del contrato cancelado). */
const form4De = (g: Contrato['guardados'][4] | Contrato['prefill'][4]): FormPaso4 => ({
  elegidas:
    g && 'clausulas' in g
      ? g.clausulas.map((c) => ({ clausulaId: c.clausulaId, valores: c.valores ?? {}, origen: c.origen }))
      : [],
  acepto: false,
})

/** Bloqueos del paso 4 que se resuelven volviendo a guardarlo (y aceptando el aviso vigente). */
const REGUARDAR_PASO4 = ['CLAUSULA_MODELO_ALTERADO', 'ACEPTACION_PENDIENTE']

function Asistente({
  estado,
  contrato,
  expedienteId,
  editable,
  esTitular,
  inmuebleAccesible,
  banner,
  v3,
}: VistaProps & { contrato: Contrato }) {
  const { guardados, prefill, faltantes, adicionales } = contrato
  const { bloqueos, avisos, resumen } = estado
  const { accion, guardarPaso, limpiarErrorPaso } = v3
  const ocupado = accion !== null
  const rol = useAuthStore((s) => s.user?.rol)
  // Cofianza lee el proveedor de firma y su costo; la inmobiliaria y el propietario, «firma electrónica».
  const interno = esRolInterno(rol)
  const enlaceFirma = interno ? 'el enlace de Auco para firmar' : 'el enlace para firmar'
  const bloqueadoPorPerfil = miembroDebeCompletarPerfil(useAuthStore((s) => s.user))
  // Adenda 1 de contratos, resp. 14: el exceso de cláusulas lo autoriza solo la Gerencia General.
  const esGerencia = useAuthStore((s) => s.user?.es_gerencia_general === true)

  // Se retoma en el primer paso sin guardar (en la Ruta B el 4 no se guarda: no aplica).
  const [paso, setPaso] = useState<NumeroPaso>(
    () => NUMEROS.find((n) => !guardados[n] && !(n === 4 && guardados[1]?.ruta === 'B')) ?? 5,
  )
  // Adenda 7 §3.4: desde la pantalla de resultado, «Crear contrato por $X» trae el canon que alcanza. Solo prellena el
  // paso 1 sin guardar (el campo sigue editable) y la API revisa el canon al guardar.
  const canonPedido = Number(useSearchParams().get('canon'))
  const canonDeLaPantalla = Number.isInteger(canonPedido) && canonPedido > 0 ? canonPedido : null
  const [forms, setForms] = useState<Formularios>(() => ({
    1: guardados[1] ?? { ruta: 'A', ...prefill[1], ...(canonDeLaPantalla ? { canonCop: canonDeLaPantalla } : {}) },
    2: guardados[2] ?? { ...prefill[2] },
    3: guardados[3] ?? { ...prefill[3] },
    4: form4De(guardados[4] ?? prefill[4]),
    5: guardados[5] ?? { ...prefill[5] },
  }))
  const [errores, setErrores] = useState<ErroresPaso>({})
  // Pasos con cambios sin guardar: activan el aviso del navegador al salir.
  const [sucios, setSucios] = useState<NumeroPaso[]>([])
  // Ruta B: firmas ubicadas sin guardar, ligadas al PDF sobre el que se marcaron (con otro, no valen).
  const [firmas, setFirmas] = useState<{ sha256: string; marcas: MarcaFirma[] } | null>(null)
  const borradorFirmas = firmas && firmas.sha256 === contrato.propio?.sha256 ? firmas.marcas : null
  const hayCambios = sucios.length > 0 || borradorFirmas !== null
  const [confirmarCancelar, setConfirmarCancelar] = useState(false)
  const [confirmarEnvio, setConfirmarEnvio] = useState(false)
  // Ruta B con un arrendatario que no es el solicitante: quien envía confirma que su PDF lo nombra a él.
  const [confirmaArrendatario, setConfirmaArrendatario] = useState(false)
  // Si el aviso de responsabilidad cambia (409 AVISO_CAMBIADO y recarga), hay que leerlo y aceptarlo de nuevo.
  const [avisoLeido, setAvisoLeido] = useState(adicionales.aviso.version)
  if (avisoLeido !== adicionales.aviso.version) {
    setAvisoLeido(adicionales.aviso.version)
    setForms((f) => ({ ...f, 4: { ...f[4], acepto: false } }))
  }
  // Sin cambios propios en el paso 4, la lista en pantalla es la guardada: si una recarga (409,
  // otro paso guardado, otra sesión) trae otra, se rearma desde el servidor. Así el administrador
  // autoriza la huella de la lista que ve, y nadie sigue viendo una lista que ya no está.
  const huella4 = guardados[4] ? ('clausulas' in guardados[4] ? guardados[4].huella : 'omitido') : null
  const [huellaVista, setHuellaVista] = useState(huella4)
  if (huellaVista !== huella4 && !sucios.includes(4)) {
    setHuellaVista(huella4)
    setForms((f) => ({ ...f, 4: form4De(guardados[4]) }))
  }

  useEffect(() => {
    if (!hayCambios) return
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [hayCambios])

  // Navegar DENTRO de la app (menú, migas, «Editar en el inmueble») no dispara
  // beforeunload: con cambios sin guardar se pregunta antes de salir.
  const router = useRouter()
  const [salirA, setSalirA] = useState<string | null>(null)
  useEffect(() => {
    if (!hayCambios) return
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      const a = (e.target as HTMLElement | null)?.closest?.('a[href]') as HTMLAnchorElement | null
      if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download')) return
      const url = new URL(a.href, window.location.href)
      if (url.origin !== window.location.origin || url.pathname === window.location.pathname) return
      e.preventDefault()
      e.stopPropagation()
      setSalirA(url.pathname + url.search + url.hash)
    }
    document.addEventListener('click', onClick, true)
    return () => document.removeEventListener('click', onClick, true)
  }, [hayCambios])

  const poner =
    <N extends keyof Formularios>(n: N) =>
    (v: Formularios[N]) => {
      setForms((f) => ({ ...f, [n]: v }))
      setSucios((s) => (s.includes(n) ? s : [...s, n]))
      // Los hallazgos del último 422 apuntan a filas por índice: cualquier cambio los invalida.
      if (n === 4) limpiarErrorPaso()
    }

  const irA = (n: NumeroPaso) => {
    setErrores({})
    setPaso(n)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const conCoarrendatario = !!resumen?.coarrendatario
  // Ruta guardada (el API decide con ella): en B no hay paso 4 (§4.8) y el paso 5 carga el PDF propio.
  const rutaB = guardados[1]?.ruta === 'B'

  // Paso 4 (Entrega 4): solo la inmobiliaria arma la lista y acepta el aviso; los
  // roles internos solo omiten el paso o ven lo guardado (el API es la puerta).
  const incorpora = editable && rol === 'inmobiliaria'
  const g4 = guardados[4]
  const guardado4 = g4 && 'clausulas' in g4 ? g4 : null
  // Estos bloqueos piden "vuelve a guardar el paso 4" (un modelo ya no coincide, o la aceptación no
  // cubre las propias y los datos de los modelos o es de un aviso anterior): para la inmobiliaria
  // cuentan como cambio, así ve la casilla y "Guardar y continuar".
  const sinCambios4 =
    !sucios.includes(4) && !(incorpora && bloqueos.some((b) => REGUARDAR_PASO4.includes(b.codigo)))
  // Lo guardado sigue valiendo: sin cambios y, si hubo aceptación (solo con propias), del aviso vigente.
  const vigente4 =
    !!g4 && sinCambios4 && (!guardado4?.aceptacion || guardado4.aceptacion.avisoVersion === adicionales.aviso.version)
  const primario4: { etiqueta: string; guarda: boolean } =
    rutaB
      ? { etiqueta: 'Continuar', guarda: false }
      : !incorpora && guardado4
        ? { etiqueta: 'Siguiente', guarda: false }
        : vigente4
          ? { etiqueta: 'Continuar', guarda: false }
          : forms[4].elegidas.length === 0
            ? { etiqueta: 'Omitir y continuar', guarda: true }
            : { etiqueta: 'Guardar y continuar', guarda: true }

  // Cuerpo del PUT del paso actual + validación inmediata (el API es la puerta).
  const armar = (): { body: GuardarPasoBody; errs: ErroresPaso } => {
    switch (paso) {
      case 1:
        return { body: { paso: 1, datos: forms[1] as Paso1 }, errs: validarPaso1(forms[1]) }
      case 2: {
        const f = forms[2]
        const d = { ...f, nombreCopropiedad: f.propiedadHorizontal ? f.nombreCopropiedad : null }
        return { body: { paso: 2, datos: d as Paso2 }, errs: validarPaso2(d) }
      }
      case 3: {
        const ph = forms[2].propiedadHorizontal
        const d = { ...forms[3], administracion: ph ? (forms[3].administracion ?? null) : null }
        return { body: { paso: 3, datos: d as Paso3 }, errs: validarPaso3(d, { propiedadHorizontal: ph }) }
      }
      case 4: {
        const f = forms[4]
        // Las claves de `valores` son los [[campo]] de cada cláusula (se crean al agregarla).
        const campos = Object.fromEntries(f.elegidas.map((e) => [e.clausulaId, Object.keys(e.valores)]))
        return {
          body: { paso: 4, datos: entradaPaso4(f, adicionales.aviso.version) },
          errs: validarPaso4(f, { campos, conCoarrendatario }),
        }
      }
      case 5: {
        const c = forms[5].contactos ?? {}
        const d = {
          ...forms[5],
          contactos: { ...c, coarrendatario: conCoarrendatario ? (c.coarrendatario ?? {}) : null },
        }
        return { body: { paso: 5, datos: d as Paso5 }, errs: validarPaso5(d, { conCoarrendatario }) }
      }
    }
  }

  const guardarYContinuar = async () => {
    // Solo lectura, o paso 4 sin nada que guardar: se navega sin guardar.
    if (!editable || (paso === 4 && !primario4.guarda)) {
      if (paso < 5) irA((paso + 1) as NumeroPaso)
      return
    }
    const { body, errs } = armar()
    setErrores(errs)
    if (Object.keys(errs).length > 0) {
      toast.error('Revise los campos marcados.')
      enfocarPrimerError()
      return
    }
    const nuevo = await guardarPaso(body)
    if (!nuevo) return
    const pendientesOtros = sucios.filter((n) => n !== body.paso)
    setSucios(pendientesOtros)
    // Guardado, pero bloqueado en este mismo paso (p. ej. el canon): se queda aquí, con el bloqueo a la vista.
    if (nuevo.bloqueos.some((b) => b.paso === body.paso)) {
      toast.warning('Se guardó, pero este paso tiene un bloqueo: resuélvalo antes de seguir.')
      window.scrollTo({ top: 0, behavior: 'smooth' })
      return
    }
    if (body.paso < 5) {
      irA((body.paso + 1) as NumeroPaso)
      return
    }
    // Paso 5 con todo listo: se genera el documento de una vez (un clic menos antes de enviar).
    const c = nuevo.contrato
    const listo = !!c && nuevo.bloqueos.length === 0 && c.faltantes.length === 0 && pendientesOtros.length === 0
    if (!listo) {
      toast.success('Datos guardados')
      return
    }
    if (await v3.generar()) {
      toast.success(rutaB ? 'Datos guardados y Anexo generado: revíselo abajo.' : 'Datos guardados y vista previa generada: revísela abajo.')
      document.getElementById('vista-previa')?.scrollIntoView({ behavior: 'smooth' })
    }
  }

  const cancelarBorrador = async () => {
    // La transición a cancelado exige motivo (precondición MOTIVO_REQUERIDO del API).
    if (!(await v3.cancelar(contrato.id, 'Borrador cancelado desde el asistente', 'borrador'))) return
    setSucios([])
    toast.success(`Borrador ${contrato.numero} cancelado`)
  }

  const enviarAFirma = async () => {
    if (!contrato.documento) return
    // Ruta B con otro arrendatario que el solicitante: sin la casilla marcada no sale.
    // La casilla se limpia al cerrar el diálogo (onClose), cuando termina el envío: no durante «Procesando…».
    if (rutaB && resumen?.arrendatarioEsSolicitante === false && !confirmaArrendatario) return
    const tras = await v3.enviar({
      generacion: contrato.documento.generacion,
      propioSha256: rutaB ? contrato.propio?.sha256 : undefined,
      firmasHuella: rutaB ? contrato.propio?.firmasHuella : undefined,
    })
    // Lo que de verdad pasó (el envío decide con las partes congeladas), no lo que se anticipaba.
    if (tras) {
      const enviado = tras.enviado
      toast.success(
        enviado?.notaria
          ? `Contrato ${contrato.numero} listo para firmar en notaría: descárguelo, hágalo autenticar en notaría y regístrelo con la fecha del sello.`
          : enviado && enviado.identidadPendientes > 0
            ? enviado.cotejo
              ? `Contrato ${contrato.numero}: enviamos el enlace del cotejo de identidad. La firma sale cuando todas las personas lo aprueben.`
              : `Contrato ${contrato.numero}: enviamos el correo de verificación de identidad. La firma sale cuando todos terminen.`
            : `Contrato ${contrato.numero} enviado a firma`,
      )
    }
  }

  // Orden de firma = orden de las partes: arrendatario, coarrendatario y el representante
  // legal por la inmobiliaria. Los celulares son los del paso 5 guardado (a donde va el WhatsApp).
  const c5 = guardados[5]?.contactos
  const ordenFirma = [
    { rol: ROL_FIRMANTE.arrendatario, nombre: resumen?.arrendatario.nombre ?? 'Arrendatario', celular: c5?.arrendatario.telefono },
    ...(resumen?.coarrendatario
      ? [{ rol: ROL_FIRMANTE.coarrendatario, nombre: resumen.coarrendatario.nombre, celular: c5?.coarrendatario?.telefono }]
      : []),
    {
      rol: 'Arrendador',
      nombre: `${resumen?.arrendador.representanteLegal ?? 'Representante legal'} por ${resumen?.arrendador.razonSocial ?? 'la inmobiliaria'}`,
      celular: c5?.arrendador.telefono,
    },
  ]
  // Ausente (un API anterior) = el solicitante: no se pide la casilla.
  const pideConfirmarArrendatario = rutaB && resumen?.arrendatarioEsSolicitante === false
  const crc = resumen?.fianza?.crc
  // Ruta B: las mismas partes, para ubicar sus firmas sobre el contrato de la inmobiliaria.
  const partesFirma: ParteFirma[] = [
    { parte: 'arrendatario', nombre: resumen?.arrendatario.nombre ?? '' },
    ...(resumen?.coarrendatario ? [{ parte: 'coarrendatario' as const, indice: 0, nombre: resumen.coarrendatario.nombre }] : []),
    { parte: 'arrendador', nombre: resumen?.arrendador.representanteLegal ?? resumen?.arrendador.razonSocial ?? '' },
  ]

  // Ruta B: el paso 4 no aplica (ni cuenta como pendiente ni como cambio sin guardar).
  const pendientesSinGuardar = sucios.filter((n) => !(rutaB && n === 4)).sort()
  const documentoTexto = rutaB ? 'el Anexo' : 'la vista previa'
  // Pasos con algo por hacer (sin guardar o con faltantes), para decir cuáles y no "los pendientes".
  const pasosIncompletos = [
    ...new Set([
      ...NUMEROS.filter((n) => !(rutaB && n === 4) && !guardados[n]),
      ...faltantes.map((f) => f.paso),
    ]),
  ].sort()
  const listaPasos = (ns: number[]) =>
    ns.length === 1 ? `el paso ${ns[0]}` : `los pasos ${ns.slice(0, -1).join(', ')} y ${ns[ns.length - 1]}`
  // Adenda 1 contratos §2.4: el canon sobre el tope no impide intentar generar: el API
  // bloquea igual y es ese intento el que envía el caso a la Gerencia General.
  const bloqueosQueFrenan = bloqueos.filter((b) => b.codigo !== 'CANON_EXCEDE_TOPE')
  const motivoNoGenerar = !editable
    ? bloqueadoPorPerfil
      ? 'Complete sus datos personales en Mi cuenta.'
      : 'Su acceso es de solo lectura.'
    : pendientesSinGuardar.length > 0
      ? `Tiene cambios sin guardar en ${listaPasos(pendientesSinGuardar)}.`
      : // El paso 5 llega prellenado: sin tocar nada parece listo, pero falta guardarlo
        // (su faltante no se pinta mientras se llena).
        !guardados[5]
        ? `Guarde el paso 5 (Notificaciones) antes de generar ${documentoTexto}.`
        : bloqueosQueFrenan.length > 0
          ? `Resuelva ${bloqueosQueFrenan.length === 1 ? 'el punto pendiente' : 'los puntos pendientes'} de arriba antes de generar ${documentoTexto}.`
          : pasosIncompletos.length > 0
            ? `Complete ${listaPasos(pasosIncompletos)} antes de generar ${documentoTexto}.`
            : null

  // Los bloqueos con paso se pintan arriba de su paso; los demás (y los de
  // otros pasos, con "Ir al paso N") arriba del indicador.
  const bloqueosArriba = bloqueos.filter((b) => b.paso !== paso)
  const bloqueosDelPaso = bloqueos.filter((b) => b.paso === paso)
  // "Falta guardar este paso" sobra mientras se llena: solo se muestran los
  // faltantes de un paso ya guardado.
  const faltantesDelPaso = guardados[paso] ? faltantes.filter((f) => f.paso === paso) : []

  // dd/mm/aaaa; un API anterior (despliegue a medias) no trae la fecha.
  const reservadoHasta = contrato.reservadoHasta?.split('-').reverse().join('/')

  const etiquetaPrimario = !editable
    ? 'Siguiente'
    : paso === 4
      ? primario4.etiqueta
      : paso === 5
        ? 'Guardar'
        : 'Guardar y continuar'

  return (
    <>
      <PageHeader
        className="mb-0"
        title={`Contrato N° ${contrato.numero} · Borrador`}
        subtitle={resumen ? `Estudio ${formatNumeroEstudio(resumen.expedienteNumero)}` : undefined}
        actions={
          editable && (
            <Button variante="secondary" onClick={() => setConfirmarCancelar(true)} disabled={ocupado}>
              Cancelar borrador
            </Button>
          )
        }
      />
      {banner}
      {/* Adenda 1 contratos, respuesta 15: la reserva vence a los días hábiles del parámetro.
          Condicional: un API anterior (despliegue a medias) no trae la fecha. */}
      {reservadoHasta && (
        <Aviso>
          El inmueble está reservado hasta el {reservadoHasta}
          {contrato.reservaDiasHabiles ? ` (${contrato.reservaDiasHabiles} días hábiles desde que se inició el contrato)` : ''}.
          Si el contrato no se {contrato.firmaNotaria ? 'prepara para la firma en notaría' : 'envía a firma'} antes, el borrador se cancela solo y el inmueble se libera; lo que ya llenó
          se conserva para cuando lo vuelva a iniciar.
        </Aviso>
      )}

      {/* La evaluación nueva va en un estudio nuevo: el punto trae la acción y su diálogo avisa que el borrador se cancela. */}
      <BloqueosContrato
        bloqueos={bloqueosArriba}
        expedienteId={expedienteId}
        inmuebleId={resumen?.inmueble.id}
        inmuebleAccesible={inmuebleAccesible}
        esTitular={esTitular}
        puedeEditar={editable}
        conBorrador
        onIrPaso={irA}
        onCambio={v3.recargar}
        evaluadoA5D={resumen?.canon.evaluadoA5D}
      />
      <AvisosContrato avisos={avisos} />
      {/* Textos sin aprobar previstos con lo guardado; con el documento ya generado los muestra la vista previa. */}
      {!(paso === 5 && contrato.documento) && <AvisosContrato avisos={contrato.textosPendientes} tono="aviso" />}

      <WizardStepIndicator
        steps={PASOS}
        currentStep={paso}
        completados={NUMEROS.filter((n) => guardados[n] || (rutaB && n === 4))}
        onStepClick={(n) => irA(n as NumeroPaso)}
      />

      {/* Los del canon (paso 1) también ofrecen evaluar de nuevo con otro canon del inmueble. */}
      <BloqueosContrato
        bloqueos={bloqueosDelPaso}
        faltantes={faltantesDelPaso}
        expedienteId={expedienteId}
        inmuebleId={resumen?.inmueble.id}
        inmuebleAccesible={inmuebleAccesible}
        esTitular={esTitular}
        puedeEditar={editable}
        conBorrador
        onCambio={v3.recargar}
        evaluadoA5D={resumen?.canon.evaluadoA5D}
      />

      <fieldset
        disabled={!editable}
        className="min-w-0 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm sm:p-7"
      >
        {paso === 1 && (
          <Paso1Confirmacion
            value={forms[1]}
            onChange={poner(1)}
            errores={errores}
            resumen={resumen}
            expedienteId={expedienteId}
            esTitular={esTitular}
            inmuebleAccesible={inmuebleAccesible}
            modalidadConvenio={contrato.modalidadConvenio ?? undefined}
            rutaBFirmaHabilitada={contrato.rutaBFirmaHabilitada}
          />
        )}
        {paso === 2 && (
          <Paso2Inmueble value={forms[2]} onChange={poner(2)} errores={errores} />
        )}
        {paso === 3 && (
          <Paso3Condiciones
            value={forms[3]}
            onChange={poner(3)}
            errores={errores}
            propiedadHorizontal={forms[2].propiedadHorizontal}
            canonCop={forms[1].canonCop}
          />
        )}
        {paso === 4 && rutaB && (
          <div className="space-y-6">
            <EncabezadoPaso titulo="Cláusulas adicionales" />
            <Aviso>
              En la Ruta B no hay cláusulas adicionales: se firma el contrato de la inmobiliaria tal como lo cargue,
              seguido de una página divisoria y del Anexo de condiciones de Cofianza.
            </Aviso>
          </div>
        )}
        {paso === 4 && !rutaB && (
          <Paso4Clausulas
            value={forms[4]}
            onChange={poner(4)}
            errores={errores}
            errorPaso={v3.errorPaso}
            adicionales={adicionales}
            guardado={guardado4}
            sinCambios={sinCambios4}
            incorpora={incorpora}
            esAdmin={editable && esGerencia}
            excedeLimite={bloqueos.some((b) => b.codigo === 'ADICIONALES_EXCEDEN_LIMITE')}
            autorizando={accion === 'autorizar'}
            onAutorizar={v3.autorizarExceso}
            contratoNumero={contrato.numero}
            expedienteNumero={resumen?.expedienteNumero ?? null}
            expedienteId={expedienteId}
          />
        )}
        {paso === 5 && (
          <Paso5Notificaciones
            value={forms[5]}
            onChange={poner(5)}
            errores={errores}
            conCoarrendatario={conCoarrendatario}
            correosSinEntrega={contrato.correosSinEntrega}
            bloqueado={!editable || ocupado}
          />
        )}
      </fieldset>

      <div className="flex items-center justify-between gap-3">
        <Button variante="secondary" onClick={() => irA((paso - 1) as NumeroPaso)} disabled={paso === 1 || ocupado}>
          Anterior
        </Button>
        {(editable || paso < 5) && (
          <Button
            variante="primary"
            onClick={guardarYContinuar}
            // "Guardar y continuar" del paso 4 exige aceptar el aviso de responsabilidad.
            disabled={ocupado || (editable && paso === 4 && primario4.etiqueta === 'Guardar y continuar' && !forms[4].acepto)}
          >
            {accion === 'guardar' && <IconLoader size={16} className="animate-spin" />}
            {accion === 'guardar' ? 'Guardando…' : etiquetaPrimario}
          </Button>
        )}
      </div>

      {paso === 5 && (
        <VistaPreviaContrato
          contrato={contrato}
          rutaB={rutaB}
          editable={editable}
          v3={v3}
          // Los del paso 5 ya se ven arriba del formulario.
          pendientes={faltantes.filter((f) => f.paso !== 5)}
          onIrPaso={irA}
          motivoNoGenerar={motivoNoGenerar}
          onEnviar={() => setConfirmarEnvio(true)}
          partesFirma={partesFirma}
          borradorFirmas={borradorFirmas}
          onBorradorFirmas={(marcas) =>
            setFirmas(marcas && contrato.propio ? { sha256: contrato.propio.sha256, marcas } : null)
          }
        />
      )}

      <ConfirmDialog
        isOpen={confirmarEnvio}
        onClose={() => {
          setConfirmarEnvio(false)
          setConfirmaArrendatario(false)
        }}
        onConfirm={enviarAFirma}
        title={contrato.firmaNotaria ? '¿Preparar el contrato para firma en notaría?' : '¿Enviar el contrato a firma?'}
        confirmDisabled={pideConfirmarArrendatario && !confirmaArrendatario}
        message={
          <div className="space-y-3">
            {resumen?.avisoPartes && <Aviso tono="aviso">{resumen.avisoPartes}</Aviso>}
            {/* Adenda 6 §2: sin el cotejo aprobado de todas las personas no hay firma digital. Decisión del 30-nov-2026: sin
                margen para la firma digital, también notaría (con su fecha límite), con el cotejo aprobado o sin hacer. */}
            {contrato.firmaNotaria && contrato.firmaNotariaSinMargenHasta ? (
              <Aviso tono="aviso">{avisoNotariaSinMargen(formatDateTime(contrato.firmaNotariaSinMargenHasta))}</Aviso>
            ) : contrato.firmaNotaria ? (
              <Aviso tono="aviso">
                Con los datos de hoy, al menos una persona arrendataria no completó el cotejo de identidad: el contrato
                se firmará con firma autenticada en notaría, a costo del arrendatario. Después de prepararlo, lo descarga, lo
                hace autenticar en notaría y lo registra aquí con la fecha del sello; la fianza se activa con ese registro.
              </Aviso>
            ) : null}
            <p>
              {contrato.firmaNotaria
                ? 'Partes del contrato:'
                : contrato.cotejoFirma
                ? `Primero les llega por correo un enlace para el cotejo de identidad (una foto del documento y una selfie) al arrendatario y, si hay, al coarrendatario. Si todos lo aprueban, cada parte recibirá por WhatsApp ${enlaceFirma}, en este orden y una a la vez; si alguno no lo completa, el contrato se firmará en notaría, a costo del arrendatario:`
                : contrato.biometriaFirma
                ? `Primero les llega por correo un enlace para verificar su identidad al arrendatario y, si hay, al coarrendatario. Cuando todos terminen, cada parte recibirá por WhatsApp ${enlaceFirma}, en este orden y una a la vez:`
                : `Cada parte recibirá por WhatsApp ${enlaceFirma}, en este orden y una a la vez:`}
            </p>
            {/* En notaría no hay orden de firma ni WhatsApp: la lista va sin números ni celulares. */}
            <ol className={contrato.firmaNotaria ? 'list-disc space-y-1 pl-5' : 'list-decimal space-y-1 pl-5'}>
              {ordenFirma.map((f, i) => (
                <li key={i} className="break-words">
                  <span className="text-gray-600">{f.rol}: </span>
                  <span className="font-medium text-gray-900">{f.nombre}</span>
                  {f.celular && !contrato.firmaNotaria && ` (${f.celular})`}
                </li>
              ))}
            </ol>
            <p>
              {crc ? `Se adjunta el certificado del estudio N.º ${crc.codigo}.` : 'Se adjunta el certificado del estudio.'}
              {rutaB &&
                ' El PDF de la inmobiliaria va sin modificaciones, seguido de una página divisoria y del Anexo de condiciones. Cada parte firma donde usted ubicó su firma en el contrato de la inmobiliaria y sobre su línea en el Anexo.'}
            </p>
            {pideConfirmarArrendatario && (
              <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-amber-900">
                {/* Foco inicial aquí: el botón de enviar empieza deshabilitado hasta marcarla. */}
                <input
                  type="checkbox"
                  autoFocus
                  checked={confirmaArrendatario}
                  onChange={(e) => setConfirmaArrendatario(e.target.checked)}
                  disabled={accion === 'enviar'}
                  className="mt-0.5 h-4 w-4 shrink-0 rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                />
                <span>
                  Confirmo que el contrato cargado nombra a{' '}
                  <span className="font-semibold">{resumen?.arrendatario.nombre ?? 'la persona del resumen'}</span> como
                  arrendatario.
                </span>
              </label>
            )}
            <p className="font-medium text-gray-900">
              Después de {contrato.firmaNotaria ? 'prepararlo' : 'enviarlo'}, el contrato no se puede editar.
              {interno && !contrato.firmaNotaria ? ' Cada envío consume un crédito de firma.' : ''}
            </p>
          </div>
        }
        confirmLabel={contrato.firmaNotaria ? 'Preparar para notaría' : 'Enviar a firma'}
        isLoading={accion === 'enviar'}
      />

      <ConfirmDialog
        isOpen={confirmarCancelar}
        onClose={() => setConfirmarCancelar(false)}
        onConfirm={cancelarBorrador}
        title="¿Cancelar el borrador?"
        message={`El número ${contrato.numero} quedará anulado y el inmueble volverá a estar disponible (fuera de la vitrina).`}
        confirmLabel="Cancelar borrador"
        cancelLabel="Volver"
        variant="danger"
        isLoading={accion === 'cancelar'}
      />

      <ConfirmDialog
        isOpen={salirA !== null}
        onClose={() => setSalirA(null)}
        onConfirm={() => {
          const destino = salirA
          setSucios([])
          setFirmas(null)
          if (destino) router.push(destino)
        }}
        title="¿Salir sin guardar?"
        message="Tiene cambios sin guardar en el contrato. Si sale ahora se pierden."
        confirmLabel="Salir sin guardar"
        cancelLabel="Seguir aquí"
        variant="danger"
      />
    </>
  )
}
