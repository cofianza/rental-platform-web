'use client'

import { useEffect, useRef, type RefObject } from 'react'

const ENFOCABLES =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

/**
 * Diálogo a pantalla completa (cámara, foto en grande): al abrir lleva el foco adentro, Tab no sale de él, Escape lo
 * cierra y al cerrar el foco vuelve a donde estaba (el botón que lo abrió). `raiz` necesita tabIndex={-1}.
 */
export function useTrampaFoco(raiz: RefObject<HTMLElement | null>, onCerrar: () => void): void {
  const cerrar = useRef(onCerrar)
  useEffect(() => {
    cerrar.current = onCerrar
  })

  useEffect(() => {
    const previo = document.activeElement instanceof HTMLElement ? document.activeElement : null
    if (raiz.current && !raiz.current.contains(document.activeElement)) raiz.current.focus()

    const alTeclear = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return
      if (e.key === 'Escape') {
        e.preventDefault()
        cerrar.current()
        return
      }
      const nodo = raiz.current
      if (e.key !== 'Tab' || !nodo) return
      const nodos = Array.from(nodo.querySelectorAll<HTMLElement>(ENFOCABLES)).filter((el) => el.offsetParent !== null)
      if (nodos.length === 0) {
        e.preventDefault()
        return
      }
      const primero = nodos[0]
      const ultimo = nodos[nodos.length - 1]
      const activo = document.activeElement
      const fuera = !nodo.contains(activo) || activo === nodo
      if (e.shiftKey && (activo === primero || fuera)) {
        e.preventDefault()
        ultimo.focus()
      } else if (!e.shiftKey && (activo === ultimo || fuera)) {
        e.preventDefault()
        primero.focus()
      }
    }
    document.addEventListener('keydown', alTeclear)
    return () => {
      document.removeEventListener('keydown', alTeclear)
      previo?.focus()
    }
  }, [raiz])
}

/**
 * Pantalla completa (cámara, foto en grande) que el botón atrás del celular cierra, en vez de sacar de la página: al
 * abrirla se agrega una entrada al historial y «atrás» la quita y la cierra. Si se cierra con su botón, la entrada que
 * se agregó se quita sin salir de la página.
 */
export function useCerrarConAtras(onCerrar: () => void): void {
  const cerrar = useRef(onCerrar)
  useEffect(() => {
    cerrar.current = onCerrar
  })

  useEffect(() => {
    let agregada = false
    const alVolver = () => {
      agregada = false
      cerrar.current()
    }
    // Un momento después: en desarrollo React monta, desmonta y vuelve a montar, y así se agrega una sola.
    const t = setTimeout(() => {
      window.history.pushState(null, '')
      agregada = true
      window.addEventListener('popstate', alVolver)
    }, 0)
    return () => {
      clearTimeout(t)
      window.removeEventListener('popstate', alVolver)
      if (agregada) window.history.back()
    }
  }, [])
}
