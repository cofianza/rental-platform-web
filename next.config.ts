import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    // Las fotos se sirven tal cual desde Supabase, sin pasar por el optimizador de Vercel: con el cupo del plan agotado
    // respondía 402 (OPTIMIZED_IMAGE_REQUEST_PAYMENT_REQUIRED) y las fotos no cargaban (16-dic). Ya se comprimen al
    // subirlas (promedio ~94 KB).
    unoptimized: true,
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '*.supabase.co',
        pathname: '/storage/v1/object/public/**',
      },
    ],
  },
  // Alias de la ruta que usa el diseño nuevo; la canónica sigue siendo
  // /recuperar-contrasena (los correos ya enviados apuntan a ella).
  // Cabeceras de seguridad básicas (sin CSP completa). frame-ancestors 'none'
  // y X-Frame-Options DENY impiden que OTROS sitios embeban la web; los iframes
  // propios (srcdoc de plantillas/contratos, PDF firmado en Storage, Google
  // Maps) no se afectan: esas respuestas no salen de este servidor.
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Content-Security-Policy', value: "frame-ancestors 'none'" },
        ],
      },
      {
        // Captura del inventario sin conexión: el navegador revisa el service worker en cada visita (si no, una versión
        // vieja podría seguir sirviendo la página guardada).
        source: '/sw-inventario.js',
        headers: [{ key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' }],
      },
    ]
  },
  async redirects() {
    return [
      { source: '/recuperar-password', destination: '/recuperar-contrasena', permanent: true },
      // Reporte de la Oficina Virtual (25-nov), punto 13: «Datos para contrato» y «Mi Inmobiliaria» quedaron en un solo
      // lugar, «Datos de mi inmobiliaria». No permanentes (por si la página cambia de nombre); la consulta (?returnTo=)
      // pasa tal cual. Los correos y notificaciones ya enviados siguen llegando.
      { source: '/configuracion/datos-contrato', destination: '/configuracion/datos-inmobiliaria', permanent: false },
      { source: '/configuracion/mi-inmobiliaria', destination: '/configuracion/datos-inmobiliaria', permanent: false },
    ]
  },
  turbopack: {},
  webpack: (config) => {
    config.resolve.alias.canvas = false;
    config.resolve.alias['pdfjs-dist$'] = 'pdfjs-dist/build/pdf.min.mjs';
    return config;
  },
};

export default nextConfig;
