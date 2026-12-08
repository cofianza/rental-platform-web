/**
 * Política V4.1 §11: canal de apelación. Va en TODA pantalla del prospecto que
 * diga "No aprobable" — es lo que convierte el "por ahora" en algo accionable.
 * Sin constante de correo en lib/: el literal es el mismo de /privacidad.
 *
 * En su propio archivo (antes vivía en ExpedienteRechazadoBanner): el Inicio
 * solo usa esta nota y con ella se llevaba el banner y lo que el banner importa.
 */
export function NotaApelacion({ className = '' }: { className?: string }) {
  return (
    <p className={`text-xs text-slate-600 ${className}`}>
      Puede presentar una apelación escribiendo a{' '}
      <a href="mailto:hola@cofianza.co" className="font-medium text-primary-700 underline">
        hola@cofianza.co
      </a>{' '}
      dentro de los 15 días hábiles siguientes a esta notificación. Cofianza responde en máximo
      10 días hábiles. La apelación no detiene el proceso de arrendamiento.
    </p>
  )
}
