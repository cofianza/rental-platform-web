/**
 * Next.js Proxy - Protección de rutas (HP-95)
 * Redirige usuarios no autenticados a /login
 * Redirige usuarios autenticados fuera de /login
 */

import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { esRutaProtegida, esRutaAuth } from '@/lib/rutasProtegidas'

// Las rutas protegidas salen de lib/rutasProtegidas (todos los segmentos de
// app/(dashboard), con una prueba que avisa si falta uno).

// Cookie de sesión establecida por authService después del login
const SESSION_COOKIE_NAME = 'hp-session'

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl

  // Verificar si hay cookie de sesión (establecida por authService.login)
  const hasSession = request.cookies.has(SESSION_COOKIE_NAME)

  // Ruta protegida sin sesión -> redirect a login
  const isProtectedRoute = esRutaProtegida(pathname)

  if (isProtectedRoute && !hasSession) {
    const loginUrl = new URL('/login', request.url)
    // La ruta original, con su consulta: un correo enlaza a una pestaña (?tab=…)
    loginUrl.searchParams.set('redirect', pathname + search)
    return NextResponse.redirect(loginUrl)
  }

  // Ruta de auth con sesión -> redirect a dashboard
  const isAuthRoute = esRutaAuth(pathname)

  if (isAuthRoute && hasSession) {
    return NextResponse.redirect(new URL('/dashboard', request.url))
  }

  return NextResponse.next()
}

// El proxy solo corre donde decide algo: el panel (sin sesión manda al login) y
// /login y /registro (con sesión mandan al panel). Landing, vitrina, ficha del
// inmueble y enlaces con token no pasan por aquí: su caché responde sin ejecutar
// esta función en cada visita ni en cada prefetch.
//
// Next analiza el matcher al compilar y solo acepta literales, así que no puede
// salir de DASHBOARD_SEGMENTOS. Una carpeta nueva de primer nivel en
// app/(dashboard) va aquí Y en lib/rutasProtegidas.ts: fuera del matcher se
// quedaría sin la redirección al login. lib/rutasProtegidas.test.ts lee este
// archivo y falla si falta alguna. '/x/:path*' es /x y todo lo que cuelga de
// ella; '/x' es solo esa ruta.
export const config = {
  matcher: [
    '/admin/:path*',
    '/bitacora/:path*',
    '/captura-inventario/:path*',
    '/citas/:path*',
    '/configuracion/:path*',
    '/contratos/:path*',
    '/dashboard/:path*',
    '/disponibilidad/:path*',
    '/estudios/:path*',
    '/expedientes/:path*',
    '/facturacion/:path*',
    '/ingresos/:path*',
    '/inmobiliarias/:path*',
    '/inmuebles/:path*',
    '/inquilinos/:path*',
    '/interesados/:path*',
    '/inventarios/:path*',
    '/moras/:path*',
    '/notificaciones/:path*',
    '/plantillas-contrato/:path*',
    '/propietarios/:path*',
    '/reportes/:path*',
    '/soporte/:path*',
    '/tipos-documento/:path*',
    '/usuarios/:path*',
    '/login',
    '/registro/:path*',
  ],
}
