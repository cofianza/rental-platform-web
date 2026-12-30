/**
 * Servicio de Autenticación - HP-95
 * Llamadas a la API para login, logout, refresh, etc.
 */

import { apiClient, ApiClientError } from '@/lib/api'
import { descartarTodoEnVuelo } from '@/lib/requestCoalesce'
import { anotarCuenta, limpiarInventariosAlSalir } from '@/lib/inventario/cuenta'
import { olvidarAccesoDeLaCuenta } from '@/lib/inventario/acceso'
import { encenderPanel, guardarPanel, idRealDeLaSesion, leerPanelGuardado, olvidarPanel, panelActivo, type IDatosPanel } from '@/lib/verPanel'
import { useAuthStore } from '@/stores/auth.store'
import { AUTH_MESSAGES, API_BASE_URL } from '@/lib/constants'
import { esErrorTransitorio } from '@/lib/errorMessages'
import { haySesionEnEsteNavegador } from '@/lib/sesionMarcador'
import { ULTIMA_VISTA } from '@/lib/listaResultado'
import type { ILoginCredentials, ILoginResponse, IUser, IAuthError, IMeResponse, IRefreshResponse, IMyProfile, IUpdateMyProfilePayload, IEnlaceMagicoCanje } from '@/types/auth'
import type { PermissionsResponse } from '@/types/permissions'

// Nombre de la cookie de sesión para el middleware
const SESSION_COOKIE_NAME = 'hp-session'

// Clave de localStorage para el refresh token
const REFRESH_TOKEN_KEY = 'hp-rt'

/**
 * Si la API no responde al abrir la página, se reintenta a los 1, 3 y 7 s; pasado este tiempo no se empieza otro
 * intento. Menos de los 15 s que la captura del inventario espera a que se revise la sesión (sincronizar.ts).
 */
const LIMITE_AL_ABRIR_MS = 10_000

/**
 * Lo que una cuenta deja en sessionStorage y no debe heredar la siguiente que
 * entre en la misma pestaña: el borrador del asistente de estudio nuevo (datos
 * personales de un tercero, hooks/useExpedienteWizard.ts), los enlaces de
 * invitación pendientes y la última búsqueda de la lista de estudios.
 */
const BORRADOR_ESTUDIO = 'expediente_wizard_draft'
const DATOS_DE_LA_SESION = [BORRADOR_ESTUDIO, 'invitacion_token', 'invitacion_miembro_token', ULTIMA_VISTA]

function limpiarDatosDeLaSesion(claves: string[] = DATOS_DE_LA_SESION): void {
  try {
    for (const clave of claves) sessionStorage.removeItem(clave)
  } catch {
    // Storage bloqueado: no hay nada que limpiar.
  }
}

/**
 * Establece una cookie de sesión (para que el middleware detecte autenticación)
 * Dura 30 dias (alineada con el refresh token de Supabase, no con el access token)
 */
function setSessionCookie(): void {
  if (typeof document === 'undefined') return
  const thirtyDays = 30 * 24 * 60 * 60 * 1000
  const expires = new Date(Date.now() + thirtyDays).toUTCString()
  document.cookie = `${SESSION_COOKIE_NAME}=1; path=/; expires=${expires}; SameSite=Lax`
}

/**
 * Elimina la cookie de sesión
 */
function clearSessionCookie(): void {
  if (typeof document === 'undefined') return
  document.cookie = `${SESSION_COOKIE_NAME}=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT`
}

function perfilAUsuario(profile: IMeResponse): IUser {
  return {
    id: profile.id,
    email: profile.email,
    nombre_completo: profile.nombre_completo,
    rol: profile.rol,
    rol_miembro: profile.rol_miembro ?? null,
    es_gerencia_general: profile.es_gerencia_general === true,
    perfil_completo: profile.perfil_completo,
    documento_pendiente: profile.documento_pendiente,
    activo: profile.activo,
  }
}

class AuthService {
  private refreshTimerId: ReturnType<typeof setTimeout> | null = null
  private refreshPromise: Promise<string | null> | null = null
  /** La pestaña se está recargando porque hp-rt pasó a ser de otra cuenta (doRefreshToken). */
  private recargando = false
  /** La última renovación falló por el camino (sin red, un 429 o un 5xx), no porque la API la rechazara. */
  private renovacionSinRespuesta = false

  /**
   * Inicia sesión con email y contraseña
   */
  async login(credentials: ILoginCredentials): Promise<ILoginResponse> {
    const store = useAuthStore.getState()
    store.setLoading(true)
    store.clearError()

    try {
      const response = await apiClient.post<ILoginResponse>('/auth/login', credentials)
      const { user, session } = response.data

      // Sin permisos: useAuth recarga la página y checkSession los trae con el refresh.
      this.adoptarSesion({ id: user.id, email: user.email, rol: user.rol }, session, false)

      return response.data
    } catch (error) {
      const authError = this.handleAuthError(error)
      store.setError(authError)
      throw authError
    } finally {
      store.setLoading(false)
    }
  }

  /**
   * Deja abierta una sesión recién emitida por el API (login o registro): el
   * token en memoria, el refresh token donde lo lee checkSession, la cookie
   * que mira el middleware y el refresh programado. Sin esto el registro del
   * arrendatario perdía la sesión en la primera recarga.
   */
  adoptarSesion(
    user: IUser,
    session: { access_token: string; refresh_token: string; expires_at: number },
    cargarPermisos = true,
  ): void {
    // Otra cuenta en la misma pestaña sin cerrar sesión: no hereda el borrador de
    // la anterior. El enlace de invitación se deja: es el que trae a esta cuenta.
    const anterior = useAuthStore.getState().user?.id
    if (anterior && anterior !== user.id) limpiarDatosDeLaSesion([BORRADOR_ESTUDIO])
    // Una sesión nueva nunca hereda el «ver el panel» de la anterior (lib/verPanel.ts).
    olvidarPanel()
    useAuthStore.getState().login(user, session.access_token)
    localStorage.setItem(REFRESH_TOKEN_KEY, session.refresh_token)
    anotarCuenta(user.id)
    setSessionCookie()
    // expires_at es Unix timestamp
    this.scheduleTokenRefreshFromTimestamp(session.expires_at)
    // Permisos en background (no bloquear el redirect)
    if (cargarPermisos) this.fetchPermissions()
  }

  /**
   * Cierra sesión
   */
  async logout(): Promise<void> {
    const store = useAuthStore.getState()

    try {
      // Llamar al backend para invalidar el refresh token cookie
      await apiClient.post('/auth/logout')
    } catch {
      // Continuar con logout local aunque falle el servidor
    }

    // Limpiar estado local, cookie de sesión, refresh token y lo que la cuenta
    // dejó en la pestaña (quien entre después no lo hereda).
    store.logout()
    clearSessionCookie()
    localStorage.removeItem(REFRESH_TOKEN_KEY)
    limpiarDatosDeLaSesion()
    olvidarPanel()
    // Lo que la captura del inventario guardó para trabajar sin señal no queda a la vista de quien entre después.
    await limpiarInventariosAlSalir()
    // Si su inmobiliaria tiene los inventarios (piloto): quien entre después vuelve a preguntar.
    olvidarAccesoDeLaCuenta()
    // Segunda barrera (la primera es la recarga completa al salir): ninguna lectura en vuelo de esta cuenta se
    // comparte con la que entre después.
    descartarTodoEnVuelo()
    this.clearTokenRefreshTimer()
  }

  /**
   * Verifica la sesión actual (al cargar la app): el refresh trae el token,
   * el perfil y los permisos en una sola ida al API. Si la API no responde
   * (sin red, un 429 o un 5xx) se reintenta antes de mandar al ingreso.
   */
  async checkSession(): Promise<IUser | null> {
    const store = useAuthStore.getState()
    store.setLoading(true)

    // Usuario previo: si ya había uno (Mi cuenta tras guardar el perfil), el
    // refresh no lo toca y hay que releer /auth/me para ver el perfil al día.
    const antes = store.user
    const limite = Date.now() + LIMITE_AL_ABRIR_MS

    try {
      // Primero refrescar el token para tener accessToken en memoria
      const token = await this.reintentarHasta(limite, () => this.renovarAlAbrir())
      // Se está recargando (hp-rt es de otra cuenta): sin cerrar la sesión ni
      // borrar la cookie, o la recarga caería en el ingreso.
      if (!token && this.recargando) return null
      if (!token) {
        store.logout()
        clearSessionCookie()
        return null
      }

      // Al abrir la app el refresh ya deja perfil y permisos en el store. Si no
      // los trajo (no pudo leer el perfil) o el usuario ya estaba, se piden
      // aparte y a la vez. fetchPermissions nunca lanza; se espera también si
      // /auth/me falla, para que el logout del catch quede después y limpie lo
      // que traiga.
      let user = useAuthStore.getState().user
      if (!user || user === antes) {
        const response = await this.reintentarHasta(limite, () => {
          const permisos = this.fetchPermissions()
          return apiClient
            .get<IMeResponse>('/auth/me')
            .finally(() => permisos)
            .catch((error) => {
              // fetchPermissions los deja en null si falla: con la página abierta,
              // vuelven los de antes (`store` es la foto del comienzo) para que el
              // menú no se vacíe mientras se reintenta.
              if (antes) store.setPermissions(store.permissions)
              throw error
            })
        })
        user = perfilAUsuario(response.data)
        store.setUser(user)
      }

      // Renovar cookie de sesión
      setSessionCookie()
      anotarCuenta(user.id)

      // El administrador que estaba viendo el panel de una cuenta (lib/verPanel.ts) vuelve a él tras recargar.
      if (user.rol === 'administrador') user = (await this.restaurarPanel(user)) ?? user

      return user
    } catch (error) {
      // La página ya tenía la sesión abierta (Mi cuenta, Equipo) y solo faltó
      // releer el perfil: sigue como estaba, con su cookie (otra pestaña que no
      // logró abrir pudo borrarla). Salvo que otra pestaña haya cerrado la sesión.
      if (antes && esErrorTransitorio(error) && this.tieneTokenDeRenovacion()) {
        setSessionCookie()
        return antes
      }
      // Sesión inválida o expirada; o la API sigue sin responder. En ese caso
      // hp-rt se conserva: el ingreso vuelve a intentarlo al cargar y, si la API
      // ya responde, regresa a donde estaba sin pedir la contraseña.
      store.logout()
      clearSessionCookie()
      return null
    } finally {
      store.setLoading(false)
      store.setInitialized(true)
    }
  }

  /**
   * refreshToken sin cerrar la sesión si falla. null si la API la rechazó (o no
   * había); si la API no respondió, lanza un error transitorio.
   */
  private async renovarAlAbrir(): Promise<string | null> {
    const token = await this.refreshToken(false)
    if (!token && this.renovacionSinRespuesta) {
      throw new ApiClientError(AUTH_MESSAGES.NETWORK_ERROR, 0, 'NETWORK_ERROR')
    }
    return token
  }

  /**
   * Repite una petición que falló por el camino, con esperas de 1, 2, 4… s hasta
   * `limite`. No se reintenta sin señal (la captura del inventario abre con lo
   * guardado, sin esperar) ni sin la cookie de sesión: quien ya está en el
   * ingreso no espera para escribir su contraseña.
   */
  private async reintentarHasta<T>(limite: number, pedir: () => Promise<T>): Promise<T> {
    for (let espera = 1000; ; espera *= 2) {
      try {
        return await pedir()
      } catch (error) {
        const seguir =
          esErrorTransitorio(error) && navigator.onLine && haySesionEnEsteNavegador() && Date.now() + espera < limite
        if (!seguir) throw error
      }
      await new Promise((r) => setTimeout(r, espera))
    }
  }

  /**
   * «Ver el panel» guardado en esta pestaña: pide a la API el usuario y los
   * permisos de la cuenta (sin registrar en la bitácora; eso fue al entrar) y
   * los pone en el store. Desde aquí cada petición lleva `X-Ver-Panel`. Si no
   * se puede (cuenta desactivada, sin red), se olvida y queda la vista de
   * administrador, con un aviso. Nunca lanza.
   */
  private async restaurarPanel(real: IUser): Promise<IUser | null> {
    const guardado = leerPanelGuardado()
    if (!guardado) return null
    // De vuelta en la lista desde la que se entró (botón Atrás del navegador): es salir del panel.
    if (window.location.pathname === guardado.volverA || window.location.pathname.startsWith(`${guardado.volverA}/`)) {
      olvidarPanel()
      return null
    }
    try {
      const { data } = await apiClient.get<IDatosPanel>(`/admin/ver-panel/${guardado.perfilId}`)
      const panel = { ...guardado, nombre: data.nombre || guardado.nombre, rol: data.permisos.rol }
      guardarPanel(panel)
      encenderPanel(panel, real.id)
      const usuario = perfilAUsuario(data.usuario)
      const store = useAuthStore.getState()
      store.setUser(usuario)
      store.setPermissions(data.permisos.permissions)
      return usuario
    } catch (error) {
      olvidarPanel()
      const nombre = guardado.nombre ? ` de «${guardado.nombre}»` : ''
      // Con un 4xx la API dice la causa (p. ej. «La cuenta está desactivada…»); sin red o con un 5xx, no hay más que decir.
      const causa =
        error instanceof ApiClientError && error.statusCode >= 400 && error.statusCode < 500 && error.message
          ? `: ${error.message.replace(/\.?$/, '.')}`
          : '.'
      import('sonner')
        .then(({ toast }) => toast.error(`No se pudo abrir el panel${nombre}${causa} Volvió a su vista de Cofianza.`))
        .catch(() => {})
      return null
    }
  }

  /**
   * Si este navegador guarda el token de renovación. Un refresh que falla por red lo conserva; uno que la API
   * rechaza lo borra. Así se distingue «sin conexión con Cofianza» de «sin sesión».
   */
  tieneTokenDeRenovacion(): boolean {
    return localStorage.getItem(REFRESH_TOKEN_KEY) !== null
  }

  /**
   * Refresca el token de acceso.
   * Usa deduplicacion: si ya hay un refresh en curso, reutiliza esa promesa
   * para evitar que dos llamadas simultáneas roten el token y una falle.
   */
  async refreshToken(logoutOnFail = true): Promise<string | null> {
    if (this.refreshPromise) return this.refreshPromise

    this.refreshPromise = this.doRefreshToken(logoutOnFail)
    try {
      return await this.refreshPromise
    } finally {
      this.refreshPromise = null
    }
  }

  private async doRefreshToken(logoutOnFail: boolean): Promise<string | null> {
    this.renovacionSinRespuesta = false
    try {
      const refresh_token = localStorage.getItem(REFRESH_TOKEN_KEY)
      if (!refresh_token) {
        // Sin refresh token no hay forma de renovar (lo borró otra pestaña al
        // cerrar sesión, o se limpió el almacenamiento): se cierra aquí también,
        // en vez de dejar el panel abierto con cada sección en error.
        if (logoutOnFail) await this.logout()
        return null
      }

      const response = await apiClient.post<IRefreshResponse>('/auth/refresh', { refresh_token })
      const { access_token, refresh_token: new_refresh_token, expires_at } = response.data

      // hp-rt es de todas las pestañas: si otra abrió otra cuenta (p. ej. con un
      // enlace mágico), este token es de ESA cuenta. Nunca se instala junto al
      // usuario que muestra esta pestaña: se recarga y checkSession, con el store
      // vacío, trae el usuario de verdad (sin bucle: tras recargar no hay usuario
      // previo). Lo mismo si el refresh no dice de quién es. La rotación sí se
      // guarda (el refresh token enviado ya no sirve), salvo que hp-rt haya
      // cambiado mientras tanto. La rotación normal entre pestañas de la misma
      // cuenta no recarga: el id coincide.
      // Viendo el panel de una cuenta, el store tiene su usuario: la sesión es la del administrador.
      const actual = useAuthStore.getState().user
      if (actual && response.data.user?.id !== (idRealDeLaSesion() ?? actual.id)) {
        if (new_refresh_token && localStorage.getItem(REFRESH_TOKEN_KEY) === refresh_token) {
          localStorage.setItem(REFRESH_TOKEN_KEY, new_refresh_token)
        }
        this.recargando = true
        this.clearTokenRefreshTimer()
        window.location.reload()
        return null
      }

      useAuthStore.getState().setAccessToken(access_token)
      // Solo al abrir la app (sin usuario aún): a mitad de sesión no se cambia
      // el objeto user, que varias pantallas usan como dependencia.
      if (response.data.user && !useAuthStore.getState().user) {
        useAuthStore.getState().setUser(perfilAUsuario(response.data.user))
        useAuthStore.getState().setPermissions(response.data.permissions ?? null)
      }
      this.scheduleTokenRefreshFromTimestamp(expires_at)
      setSessionCookie()

      // Actualizar el refresh token almacenado (rotacion de tokens)
      if (new_refresh_token) {
        localStorage.setItem(REFRESH_TOKEN_KEY, new_refresh_token)
      }

      return access_token
    } catch (error) {
      // Solo un refresh token rechazado (400/401) cierra la sesión. Sin red, un
      // 5xx durante un deploy o un 429 lo conservan: el siguiente 401 reintenta.
      this.renovacionSinRespuesta = esErrorTransitorio(error)
      const invalido = error instanceof ApiClientError && (error.statusCode === 400 || error.statusCode === 401)
      if (invalido) {
        localStorage.removeItem(REFRESH_TOKEN_KEY)
        if (logoutOnFail) {
          await this.logout()
        }
      }
      return null
    }
  }

  // ============================================
  // RECUPERACIÓN DE CONTRASEÑA
  // ============================================

  /**
   * Solicita un enlace de recuperación de contraseña
   */
  async forgotPassword(email: string): Promise<{ message: string }> {
    const response = await apiClient.post<{ message: string }>('/auth/forgot-password', { email })
    return response.data
  }

  /**
   * Valida que un token de reset sea válido y no haya expirado
   */
  async validateResetToken(token: string): Promise<{ valid: boolean }> {
    const response = await apiClient.get<{ valid: boolean }>(`/auth/reset-password/${token}`)
    return response.data
  }

  /**
   * Restablece la contraseña usando un token válido
   */
  async resetPassword(token: string, password: string): Promise<{ message: string }> {
    const response = await apiClient.post<{ message: string }>('/auth/reset-password', { token, password })
    return response.data
  }

  // ============================================
  // ENLACE MÁGICO (H44): el arrendatario invitado entra sin contraseña
  // ============================================

  /**
   * Pide el enlace. La respuesta es la misma exista o no la cuenta. `datos`
   * solo se usa si el invitado aún no tiene cuenta (se le crea sin contraseña).
   */
  async solicitarEnlaceMagico(email: string, datos?: Record<string, unknown>): Promise<{ message: string }> {
    const response = await apiClient.post<{ message: string }>('/auth/enlace-magico', { email, datos })
    return response.data
  }

  /**
   * Canjea el enlace (un solo uso) SIN abrir la sesión: un enlace reenviado lo
   * puede abrir otra persona (auditoría 4-dic, #8). La página muestra a qué
   * cuenta se entra (el correo que devuelve la API, nunca el de la URL) y solo
   * si la persona confirma llama a adoptarSesion; si no, descartarSesionEmitida.
   */
  async canjearEnlaceMagico(tokenHash: string): Promise<IEnlaceMagicoCanje> {
    const response = await apiClient.post<IEnlaceMagicoCanje>('/auth/enlace-magico/verificar', { token_hash: tokenHash })
    return response.data
  }

  /**
   * «No soy yo»: cierra en la API la sesión recién emitida por el enlace, con su
   * propio token. fetch directo y no apiClient: este mandaría el token de la
   * sesión ya abierta en el navegador (cerraría esa) y ante un 401 la renovaría.
   * No toca el store, hp-rt ni la cookie. Si falla, la sesión queda huérfana:
   * sus tokens solo estuvieron en la memoria de la página.
   */
  async descartarSesionEmitida(accessToken: string): Promise<void> {
    try {
      await fetch(`${API_BASE_URL}/auth/logout`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}` },
      })
    } catch {
      // Sin red: ver arriba.
    }
  }

  /**
   * M7: con la sesión del enlace ya adoptada, la API registra la aceptación de
   * términos y datos de quien confirmó (su IP y su navegador). Nunca lanza: una
   * API anterior a esta ruta (404) ya la registró al canjear el enlace. Un corte
   * de red o un 5xx se reintenta (hasta tres intentos): el canje ya no la registra,
   * así que sin esta llamada la cuenta quedaría sin aceptación.
   */
  async registrarAceptacionEnlaceMagico(): Promise<void> {
    for (let intento = 1; intento <= 3; intento++) {
      try {
        await apiClient.post('/auth/enlace-magico/aceptacion')
        return
      } catch (err) {
        const status = err instanceof ApiClientError ? err.statusCode : 0
        // 4xx (404 incluido): reintentar no cambia nada; no frena la entrada.
        if (status >= 400 && status < 500) return
        if (intento < 3) await new Promise((r) => setTimeout(r, 800 * intento))
      }
    }
  }

  // ============================================
  // REGISTRO PUBLICO
  // ============================================

  async registerPropietario(data: Record<string, unknown>): Promise<{ message: string }> {
    const response = await apiClient.post<{ message: string }>('/auth/register/propietario', data)
    return response.data
  }

  async registerInmobiliaria(data: Record<string, unknown>): Promise<{ message: string }> {
    const response = await apiClient.post<{ message: string }>('/auth/register/inmobiliaria', data)
    return response.data
  }

  /** `rol` viene cuando la API lo conoce (para decir lo que sigue según la cuenta). */
  async verifyEmail(token: string): Promise<{ message: string; rol?: string }> {
    const response = await apiClient.get<{ message: string; rol?: string }>(`/auth/register/verify-email/${token}`)
    return response.data
  }

  async resendVerification(email: string): Promise<{ message: string }> {
    const response = await apiClient.post<{ message: string }>('/auth/register/resend-verification', { email })
    return response.data
  }

  // ============================================
  // MI CUENTA — perfil extendido editable por el usuario
  // ============================================

  async getMyProfile(): Promise<IMyProfile> {
    const response = await apiClient.get<IMyProfile>('/auth/me/perfil')
    return response.data
  }

  async updateMyProfile(payload: IUpdateMyProfilePayload): Promise<IMyProfile> {
    const response = await apiClient.patch<IMyProfile>('/auth/me/perfil', payload)
    return response.data
  }

  // ============================================
  // PERMISOS RBAC
  // ============================================

  /**
   * Carga los permisos del usuario desde el backend
   */
  async fetchPermissions(): Promise<void> {
    try {
      const response = await apiClient.get<PermissionsResponse>('/auth/permissions')
      // Viendo el panel de una cuenta, los permisos son los de ella (restaurarPanel), no los del administrador.
      if (panelActivo()) return
      useAuthStore.getState().setPermissions(response.data.permissions)
    } catch {
      if (panelActivo()) return
      useAuthStore.getState().setPermissions(null)
    }
  }

  // ============================================
  // MÉTODOS PRIVADOS
  // ============================================

  /**
   * Programa el refresh del token basándose en expires_at (Unix timestamp)
   */
  private scheduleTokenRefreshFromTimestamp(expiresAt: number): void {
    this.clearTokenRefreshTimer()

    // Calcular milisegundos hasta expiración
    const now = Date.now()
    const expiresAtMs = expiresAt * 1000 // Convertir Unix timestamp a ms
    const timeUntilExpiry = expiresAtMs - now

    // Refrescar 1 minuto antes de expirar
    const refreshTime = timeUntilExpiry - 60 * 1000

    if (refreshTime > 0) {
      this.refreshTimerId = setTimeout(() => {
        this.refreshToken()
      }, refreshTime)
    }
  }

  private clearTokenRefreshTimer(): void {
    if (this.refreshTimerId) {
      clearTimeout(this.refreshTimerId)
      this.refreshTimerId = null
    }
  }

  private handleAuthError(error: unknown): IAuthError {
    if (error instanceof ApiClientError) {
      if (error.statusCode === 401) {
        // El backend distingue EMAIL_NOT_CONFIRMED vs INVALID_CREDENTIALS
        // para que la UI muestre banner warning + CTA de reenvío.
        if (error.code === 'EMAIL_NOT_CONFIRMED') {
          return {
            code: 'EMAIL_NOT_CONFIRMED',
            message: AUTH_MESSAGES.EMAIL_NOT_CONFIRMED,
          }
        }
        return {
          code: 'INVALID_CREDENTIALS',
          message: AUTH_MESSAGES.INVALID_CREDENTIALS,
        }
      }
      if (error.statusCode === 403) {
        return {
          code: 'INACTIVE_ACCOUNT',
          message: AUTH_MESSAGES.INACTIVE_ACCOUNT,
        }
      }
      // Sin conexión y limitador: antes caían en "Error en el servidor".
      if (error.statusCode === 0) {
        return { code: 'NETWORK_ERROR', message: AUTH_MESSAGES.NETWORK_ERROR }
      }
      if (error.statusCode === 429) {
        return {
          code: 'RATE_LIMIT_EXCEEDED',
          message: 'Demasiados intentos de ingreso. Espere un minuto e inténtelo de nuevo.',
        }
      }
    }

    // Error de red
    if (error instanceof Error && error.message.includes('network')) {
      return {
        code: 'NETWORK_ERROR',
        message: AUTH_MESSAGES.NETWORK_ERROR,
      }
    }

    return {
      code: 'SERVER_ERROR',
      message: AUTH_MESSAGES.SERVER_ERROR,
    }
  }
}

// Instancia singleton
export const authService = new AuthService()
