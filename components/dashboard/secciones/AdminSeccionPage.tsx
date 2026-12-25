/**
 * Wrapper de página para las secciones del Centro de Control que ahora viven
 * como rutas del sidebar (solo administrador). Aplica:
 *  - guard de rol (redirige a /dashboard si no es admin)
 * y renderiza la sección, que ya trae su encabezado, sus cifras y su tabla (sin
 * migas: con un solo nivel repetían el título).
 */

'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/hooks/useAuth'

interface Props {
  children: React.ReactNode
}

export function AdminSeccionPage({ children }: Props) {
  const router = useRouter()
  const { user } = useAuth()
  const isAdmin = user?.rol === 'administrador'

  useEffect(() => {
    if (user && !isAdmin) router.replace('/dashboard')
  }, [user, isAdmin, router])

  if (!isAdmin) return null

  return <>{children}</>
}
