/**
 * Pruebas de lib/rutasProtegidas (node:test). Correr con:
 * node --import <hook que resuelve imports relativos sin extensión a .ts> --test lib/rutasProtegidas.test.ts
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { DASHBOARD_SEGMENTOS, PUBLICO_SEGMENTOS, esRutaProtegida, esRutaAuth } from './rutasProtegidas'

const segmentosDe = (grupo: string) =>
  readdirSync(join(import.meta.dirname, '..', 'app', grupo), { withFileTypes: true })
    .filter((d) => d.isDirectory() && !d.name.startsWith('(') && !d.name.startsWith('_'))
    .map((d) => d.name)

test('cada segmento de app/(dashboard) y de app/(captura) está protegido', () => {
  for (const s of [...segmentosDe('(dashboard)'), ...segmentosDe('(captura)')]) {
    assert.ok((DASHBOARD_SEGMENTOS as readonly string[]).includes(s), `falta '${s}' en DASHBOARD_SEGMENTOS`)
  }
})

test('cada segmento de app/(public) está en PUBLICO_SEGMENTOS', () => {
  for (const s of segmentosDe('(public)')) {
    assert.ok((PUBLICO_SEGMENTOS as readonly string[]).includes(s), `falta '${s}' en PUBLICO_SEGMENTOS`)
  }
})

test('rutas del dashboard requieren sesión, incluidas las que antes faltaban', () => {
  for (const p of ['/dashboard', '/inmuebles/1', '/contratos', '/contratos/abc', '/citas', '/moras', '/admin/migracion/carga', '/plantillas-contrato/x', '/estudios', '/facturacion', '/captura-inventario/x']) {
    assert.equal(esRutaProtegida(p), true, p)
  }
})

test('rutas públicas, de auth y top-level no requieren sesión', () => {
  for (const p of ['/', '/vitrina', '/inmueble/123', '/privacidad', '/terminos', '/login', '/registro', '/registro/propietario', '/recuperar-contrasena', '/restablecer-contrasena', '/verificar-email', '/auth/confirmar', '/estudio/tok', '/autorizar/tok', '/firma/tok', '/pago/resultado', '/verificar/x', '/invitacion/x', '/invitacion-miembro/x', '/coarrendatario/x', '/visita/x', '/cargar-documentos/x', '/verificar-identidad/x', '/inventario-firmante/x', '/verificar-inventario/x']) {
    assert.equal(esRutaProtegida(p), false, p)
  }
})

test('comparación por segmento completo, no por prefijo', () => {
  assert.equal(esRutaProtegida('/inmueblesx'), false)
  assert.equal(esRutaProtegida('/estudio'), false)
})

test('rutas de auth: /login y /registro*, nunca los enlaces de correo', () => {
  assert.equal(esRutaAuth('/login'), true)
  assert.equal(esRutaAuth('/registro'), true)
  assert.equal(esRutaAuth('/registro/inmobiliaria'), true)
  assert.equal(esRutaAuth('/login/x'), false)
  assert.equal(esRutaAuth('/verificar-email'), false)
  assert.equal(esRutaAuth('/restablecer-contrasena'), false)
  assert.equal(esRutaAuth('/recuperar-contrasena'), false)
})

// ── El matcher de proxy.ts ───────────────────────────────────────────────────
// El proxy no corre en lo que su matcher no nombra, y Next solo acepta literales
// ahí (lo analiza al compilar): no puede salir de DASHBOARD_SEGMENTOS. Estas
// pruebas leen proxy.ts y lo comparan con las carpetas de app/ y con la lógica
// de arriba. Una ruta del panel fuera del matcher se queda sin la redirección
// al login.

const matcherDelProxy = (): string[] => {
  const fuente = readFileSync(join(import.meta.dirname, '..', 'proxy.ts'), 'utf8')
  const lista = /\bmatcher:\s*\[([^\]]*)\]/.exec(fuente)
  assert.ok(lista, 'proxy.ts no trae el matcher como lista de literales')
  return [...lista[1].matchAll(/'([^']*)'/g)].map((m) => m[1])
}

/**
 * ¿El matcher intercepta la ruta? Entiende solo las dos formas que usa proxy.ts
 * (comprobadas contra la expresión regular que Next 16 genera de cada una):
 * '/x' es esa ruta exacta y '/x/:path*' es /x y todo lo que cuelga de ella.
 */
const SUFIJO = '/:path*'
const cubre = (matcher: string[], pathname: string): boolean =>
  matcher.some((m) => {
    if (!m.endsWith(SUFIJO)) return pathname === m
    const base = m.slice(0, -SUFIJO.length)
    return pathname === base || pathname.startsWith(`${base}/`)
  })

/**
 * Las URL de las páginas (page.*, route.*) que hay bajo app/<carpeta>. Los
 * grupos '(x)' y los slots '@x' no son parte de la URL, las carpetas '_x' no
 * tienen rutas y un tramo dinámico '[id]' se prueba como 'x'.
 */
const rutasDe = (carpeta: string): string[] => {
  const rutas: string[] = []
  const recorrer = (dir: string, tramos: string[]) => {
    for (const d of readdirSync(dir, { withFileTypes: true })) {
      if (d.isDirectory()) {
        if (d.name.startsWith('_')) continue
        const enUrl = !d.name.startsWith('(') && !d.name.startsWith('@')
        recorrer(join(dir, d.name), enUrl ? [...tramos, d.name.startsWith('[') ? 'x' : d.name] : tramos)
      } else if (/^(page|route)\.[jt]sx?$/.test(d.name)) {
        rutas.push(`/${tramos.join('/')}`)
      }
    }
  }
  recorrer(join(import.meta.dirname, '..', 'app', carpeta), [])
  return rutas
}

test('el matcher del proxy solo usa las dos formas que esta prueba entiende', () => {
  const matcher = matcherDelProxy()
  assert.ok(matcher.length > 0, 'el matcher quedó vacío')
  for (const m of matcher) assert.match(m, /^\/[a-z0-9-]+(\/:path\*)?$/, `forma no reconocida: '${m}'`)
})

test('cada página de app/(dashboard) pasa por el proxy', () => {
  const matcher = matcherDelProxy()
  const rutas = rutasDe('(dashboard)')
  assert.ok(rutas.length > 0, 'no se encontraron páginas en app/(dashboard)')
  for (const ruta of rutas) {
    assert.ok(esRutaProtegida(ruta), `${ruta} no cuenta como ruta protegida`)
    assert.ok(cubre(matcher, ruta), `el matcher de proxy.ts no cubre ${ruta}: se abriría sin pasar por el login`)
  }
})

test('cada segmento protegido y cada ruta de auth están en el matcher, con todo lo que cuelga', () => {
  const matcher = matcherDelProxy()
  for (const s of DASHBOARD_SEGMENTOS) {
    for (const p of [`/${s}`, `/${s}/x`, `/${s}/x/y`]) assert.ok(cubre(matcher, p), `el matcher de proxy.ts no cubre ${p}`)
  }
  for (const p of ['/login', '/registro', '/registro/inmobiliaria']) assert.ok(cubre(matcher, p), p)
})

test('el matcher y el proxy coinciden en todas las páginas: ni falta ni sobra ninguna', () => {
  const matcher = matcherDelProxy()
  // Si sobra, el proxy vuelve a correr en páginas públicas, delante de su caché.
  for (const ruta of rutasDe('')) {
    assert.equal(cubre(matcher, ruta), esRutaProtegida(ruta) || esRutaAuth(ruta), ruta)
  }
  for (const m of matcher) {
    const base = m.endsWith(SUFIJO) ? m.slice(0, -SUFIJO.length) : m
    assert.ok(esRutaProtegida(base) || esRutaAuth(base), `'${m}' está en el matcher y el proxy no decide nada ahí`)
  }
})
