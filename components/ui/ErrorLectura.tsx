'use client'

import { useState } from 'react'
import { IconRefresh } from '@/components/icons'
import { cn } from '@/lib/utils'

interface ErrorLecturaProps {
  /** Qué no se pudo leer, en palabras de la plataforma («No pudimos cargar las visitas de este estudio.»). */
  texto: string
  /** La lectura que falló. Si devuelve una promesa, el botón espera a que termine. */
  onReintentar: () => unknown
  className?: string
}

/** Una lectura que falló no es «no hay»: se dice y se ofrece repetirla. */
export function ErrorLectura({ texto, onReintentar, className }: ErrorLecturaProps) {
  const [reintentando, setReintentando] = useState(false)

  const reintentar = async () => {
    setReintentando(true)
    try {
      await onReintentar()
    } finally {
      setReintentando(false)
    }
  }

  return (
    <div role="alert" className={cn('flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4', className)}>
      <p className="min-w-0 text-sm text-red-700">{texto}</p>
      <button
        type="button"
        onClick={() => void reintentar()}
        disabled={reintentando}
        className="inline-flex min-h-10 shrink-0 items-center gap-2 rounded-lg border border-red-300 bg-white px-4 py-2 text-sm font-semibold text-red-700 hover:bg-red-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 disabled:cursor-not-allowed disabled:opacity-60"
      >
        <IconRefresh size={16} className={reintentando ? 'animate-spin' : undefined} />
        {reintentando ? 'Cargando…' : 'Reintentar'}
      </button>
    </div>
  )
}
