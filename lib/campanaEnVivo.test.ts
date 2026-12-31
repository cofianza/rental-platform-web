import { test } from 'node:test'
import assert from 'node:assert/strict'
import { useAuthStore } from '../stores/auth.store'

// La librería real con un WebSocket falso: sin red. Anota con qué token entra el canal.
const enviados: Array<{ evento: string; token: string }> = []
const conexiones: WebSocketFalso[] = []

class WebSocketFalso {
  static CONNECTING = 0
  static OPEN = 1
  static CLOSING = 2
  static CLOSED = 3
  readyState = 0
  onopen: ((e: unknown) => void) | null = null
  onclose: ((e: unknown) => void) | null = null
  onmessage: ((e: { data: string }) => void) | null = null

  constructor() {
    conexiones.push(this)
    setTimeout(() => {
      this.readyState = 1
      this.onopen?.({})
    }, 1)
  }

  send(mensaje: string) {
    const [joinRef, ref, topic, evento, payload] = JSON.parse(mensaje)
    if (evento === 'phx_join' || evento === 'access_token') enviados.push({ evento, token: payload.access_token })
    if (evento === 'access_token') return
    const filtros = (payload.config?.postgres_changes ?? []).map((f: object, i: number) => ({ id: i + 1, ...f }))
    const respuesta = [joinRef, ref, topic, 'phx_reply', { status: 'ok', response: { postgres_changes: filtros } }]
    setTimeout(() => this.onmessage?.({ data: JSON.stringify(respuesta) }), 1)
  }

  close() {
    this.readyState = 3
  }

  caer() {
    this.readyState = 3
    this.onclose?.({ code: 1006 })
  }
}

// Los temporizadores largos de la librería (latidos, esperas) no detienen el fin de la corrida.
const setTimeoutReal = globalThis.setTimeout
globalThis.setTimeout = ((fn: () => void, ms?: number) => {
  const id = setTimeoutReal(fn, ms)
  return (ms ?? 0) > 5_000 ? id.unref() : id
}) as typeof setTimeout

const jwt = (usuario: string) => {
  const parte = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url')
  return `${parte({ alg: 'HS256' })}.${parte({ sub: usuario, exp: Math.floor(Date.now() / 1000) + 3600 })}.firma`
}

async function hasta(cumple: () => boolean) {
  const limite = Date.now() + 5_000
  while (!cumple()) {
    assert.ok(Date.now() < limite, 'no llegó a tiempo')
    await new Promise((r) => setTimeout(r, 10))
  }
}

test('la campana en vivo entra siempre con la sesión del usuario, también al reconectarse', async () => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://ejemplo.invalid'
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'sb_publishable_ejemplo'
  globalThis.WebSocket = WebSocketFalso as unknown as typeof WebSocket
  const { supabase } = await import('./supabase')

  const primero = jwt('usuario-1')
  useAuthStore.setState({ accessToken: primero })
  supabase.realtime.setAuth(primero)
  let estado = ''
  supabase
    .channel('notif:usuario-1')
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notificaciones', filter: 'user_id=eq.usuario-1' }, () => {})
    .subscribe((s) => {
      estado = s
    })
  await hasta(() => estado === 'SUBSCRIBED')

  // Un latido: el SDK vuelve a pedir el token.
  await supabase.realtime.setAuth()

  // Se corta la conexión y vuelve sola.
  conexiones[0].caer()
  await hasta(() => conexiones.length === 2 && estado === 'SUBSCRIBED')

  // Se renueva la sesión con el canal vivo.
  const segundo = jwt('usuario-1-renovado')
  useAuthStore.setState({ accessToken: segundo })
  await supabase.realtime.setAuth()

  assert.deepEqual(enviados, [
    { evento: 'phx_join', token: primero },
    { evento: 'phx_join', token: primero },
    { evento: 'access_token', token: segundo },
  ])
})
