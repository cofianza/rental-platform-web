/**
 * Al abrir o recargar la página, una API que no responde no saca a nadie de su sesión (authService.checkSession).
 * Corre el servicio de verdad con un navegador y una API de mentira; las esperas entre intentos no duran nada.
 */
import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'

type Respuesta = { status: number; body?: unknown } | 'sin_red'

const guardado = new Map<string, string>()
const almacen = {
  getItem: (k: string) => guardado.get(k) ?? null,
  setItem: (k: string, v: string) => void guardado.set(k, v),
  removeItem: (k: string) => void guardado.delete(k),
}
const cookies = new Map<string, string>()
const documento = {
  get cookie() {
    return [...cookies].map(([k, v]) => `${k}=${v}`).join('; ')
  },
  set cookie(texto: string) {
    const [par] = texto.split(';')
    const [nombre, valor] = par.split('=')
    if (texto.includes('01 Jan 1970')) cookies.delete(nombre)
    else cookies.set(nombre, valor)
  },
}
const navegador = { onLine: true }

let reloj = 0
let esperas: number[] = []
let pedidas: string[] = []
/** Respuestas en orden por ruta; la última se repite. */
let api: Record<string, Respuesta[]> = {}

const poner = (nombre: string, value: unknown) =>
  Object.defineProperty(globalThis, nombre, { value, configurable: true, writable: true })
poner('localStorage', almacen)
poner('sessionStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} })
poner('document', documento)
poner('navigator', navegador)
Date.now = () => reloj
// Las esperas del reintento adelantan el reloj; las largas (renovación programada) no se disparan.
poner('setTimeout', (fn: () => void, ms = 0) => {
  if (ms <= 10_000) {
    esperas.push(ms)
    reloj += ms
    queueMicrotask(fn)
  }
  return 0
})
poner('fetch', async (url: string) => {
  const ruta = url.slice(url.indexOf('/auth/'))
  pedidas.push(ruta)
  const cola = api[ruta]
  assert.ok(cola, `petición no esperada: ${ruta}`)
  const r = cola.length > 1 ? cola.shift()! : cola[0]
  if (r === 'sin_red') throw new TypeError('fetch failed')
  return new Response(JSON.stringify(r.body ?? { success: false, errorCode: 'X', message: 'x' }), { status: r.status })
})

const perfil = { id: 'u1', email: 'a@ejemplo.co', nombre_completo: 'Ana Ejemplo', rol: 'inmobiliaria', activo: true }
const renovada = (user: unknown = perfil): Respuesta => ({
  status: 200,
  body: {
    success: true,
    data: { access_token: 'acceso', refresh_token: 'nuevo', expires_at: 9_999_999, user, permissions: { inmuebles: ['read'] } },
  },
})
const yo: Respuesta = { status: 200, body: { success: true, data: perfil } }
const permisos: Respuesta = { status: 200, body: { success: true, data: { permissions: { inmuebles: ['read'] } } } }
const falla = (status: number): Respuesta => ({ status })

const cargar = async () => ({
  authService: (await import('@/services/authService')).authService,
  useAuthStore: (await import('@/stores/auth.store')).useAuthStore,
})

beforeEach(async () => {
  const { useAuthStore } = await cargar()
  useAuthStore.setState({ user: null, accessToken: null, isAuthenticated: false, isInitialized: false, permissions: null })
  guardado.clear()
  guardado.set('hp-rt', 'viejo')
  cookies.clear()
  cookies.set('hp-session', '1')
  navegador.onLine = true
  reloj = 1_000_000
  esperas = []
  pedidas = []
  api = { '/auth/logout': [{ status: 204 }] }
})

const renovaciones = () => pedidas.filter((r) => r === '/auth/refresh').length

for (const [nombre, primera] of [
  ['503', falla(503)],
  ['429', falla(429)],
  ['sin respuesta de red', 'sin_red'],
] as const) {
  test(`abrir con ${nombre}: reintenta y entra, sin pasar por el ingreso`, async () => {
    const { authService, useAuthStore } = await cargar()
    api['/auth/refresh'] = [primera, renovada()]
    const user = await authService.checkSession()
    assert.equal(user?.id, 'u1')
    assert.equal(useAuthStore.getState().isAuthenticated, true)
    assert.equal(guardado.get('hp-rt'), 'nuevo')
    assert.ok(cookies.has('hp-session'))
    assert.deepEqual(esperas, [1000])
  })
}

test('mientras reintenta no se da la sesión por revisada (el panel no salta al ingreso)', async () => {
  const { authService, useAuthStore } = await cargar()
  api['/auth/refresh'] = [falla(503), falla(503), renovada()]
  const vistos: boolean[] = []
  const quitar = useAuthStore.subscribe((s) => void (s.isInitialized && vistos.push(s.isAuthenticated)))
  await authService.checkSession()
  quitar()
  assert.deepEqual(vistos, [true])
})

test('la API rechaza la renovación (401): va al ingreso al primer intento', async () => {
  const { authService, useAuthStore } = await cargar()
  api['/auth/refresh'] = [falla(401)]
  assert.equal(await authService.checkSession(), null)
  assert.equal(renovaciones(), 1)
  assert.equal(guardado.has('hp-rt'), false)
  assert.equal(cookies.has('hp-session'), false)
  assert.equal(useAuthStore.getState().isInitialized, true)
})

test('la cuenta está desactivada (403 al renovar): va al ingreso sin reintentar, también con la página abierta', async () => {
  const { authService, useAuthStore } = await cargar()
  api['/auth/refresh'] = [falla(403)]
  assert.equal(await authService.checkSession(), null)
  assert.equal(renovaciones(), 1)
  assert.deepEqual(esperas, [])
  assert.equal(cookies.has('hp-session'), false)

  api['/auth/refresh'] = [renovada(), falla(403)]
  await authService.checkSession()
  assert.equal(await authService.checkSession(), null)
  assert.equal(useAuthStore.getState().isAuthenticated, false)
})

test('la API no vuelve: a los 7 s deja de intentar, sin cookie (no hay vaivén con el ingreso) y con hp-rt', async () => {
  const { authService, useAuthStore } = await cargar()
  api['/auth/refresh'] = [falla(503)]
  assert.equal(await authService.checkSession(), null)
  assert.deepEqual(esperas, [1000, 2000, 4000])
  assert.equal(renovaciones(), 4)
  assert.equal(guardado.get('hp-rt'), 'viejo')
  assert.equal(cookies.has('hp-session'), false)
  assert.equal(useAuthStore.getState().isInitialized, true)

  // Ya en el ingreso: un solo intento (el formulario no espera) y, si la API volvió, entra sin contraseña.
  esperas = []
  api['/auth/refresh'] = [falla(503)]
  assert.equal(await authService.checkSession(), null)
  assert.deepEqual(esperas, [])
  api['/auth/refresh'] = [renovada()]
  assert.equal((await authService.checkSession())?.id, 'u1')
  assert.ok(cookies.has('hp-session'))
})

test('sin señal no se espera (la captura del inventario abre con lo guardado) y hp-rt se conserva', async () => {
  const { authService } = await cargar()
  navegador.onLine = false
  api['/auth/refresh'] = ['sin_red']
  assert.equal(await authService.checkSession(), null)
  assert.deepEqual(esperas, [])
  assert.equal(guardado.get('hp-rt'), 'viejo')
})

test('sin sesión guardada (visitante): una sola pasada, sin esperas ni peticiones', async () => {
  const { authService } = await cargar()
  guardado.clear()
  assert.equal(await authService.checkSession(), null)
  assert.deepEqual(pedidas, [])
  assert.deepEqual(esperas, [])
})

test('la renovación no trajo el perfil y /auth/me falla una vez: se repite solo esa lectura', async () => {
  const { authService } = await cargar()
  api['/auth/refresh'] = [renovada(null)]
  api['/auth/permissions'] = [permisos]
  api['/auth/me'] = [falla(503), yo]
  assert.equal((await authService.checkSession())?.id, 'u1')
  assert.equal(renovaciones(), 1)
  assert.deepEqual(esperas, [1000])
})

test('con la sesión abierta (Mi cuenta, Equipo) y la API caída: la sesión y sus permisos quedan como estaban', async () => {
  const { authService, useAuthStore } = await cargar()
  api['/auth/refresh'] = [renovada()]
  await authService.checkSession()
  const antes = useAuthStore.getState()

  api['/auth/me'] = [falla(503)]
  api['/auth/permissions'] = [falla(503)]
  // Otra pestaña que no logró abrir borró la cookie, que es de todas.
  api['/auth/refresh'] = [falla(503)]
  cookies.clear()
  assert.equal((await authService.checkSession())?.id, 'u1')
  assert.ok(cookies.has('hp-session'))

  api['/auth/refresh'] = [renovada()]
  assert.equal((await authService.checkSession())?.id, 'u1')
  const despues = useAuthStore.getState()
  assert.equal(despues.isAuthenticated, true)
  assert.equal(despues.user, antes.user)
  assert.deepEqual(despues.permissions, antes.permissions)
  assert.ok(cookies.has('hp-session'))
})

test('/auth/me dice que la cuenta ya no entra (403): se cierra aunque la página estuviera abierta', async () => {
  const { authService, useAuthStore } = await cargar()
  api['/auth/refresh'] = [renovada()]
  await authService.checkSession()
  api['/auth/me'] = [falla(403)]
  api['/auth/permissions'] = [falla(403)]
  assert.equal(await authService.checkSession(), null)
  assert.equal(useAuthStore.getState().isAuthenticated, false)
})

test('otra pestaña cerró la sesión mientras se releía el perfil: aquí también queda cerrada', async () => {
  const { authService, useAuthStore } = await cargar()
  api['/auth/refresh'] = [renovada()]
  await authService.checkSession()
  api['/auth/permissions'] = [permisos]
  api['/auth/me'] = [falla(503)]
  const quitar = useAuthStore.subscribe(() => {
    if (pedidas.includes('/auth/me')) guardado.delete('hp-rt')
  })
  assert.equal(await authService.checkSession(), null)
  quitar()
  assert.equal(useAuthStore.getState().isAuthenticated, false)
  assert.equal(useAuthStore.getState().permissions, null)
  assert.equal(cookies.has('hp-session'), false)
})
