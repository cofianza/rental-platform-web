/**
 * Cliente Supabase - HP-95
 * Solo para el Realtime de notificaciones: la autenticación va por el backend
 * (sin Google desde P15), así que este cliente nunca guarda una sesión propia.
 */

import { createClient } from '@supabase/supabase-js'
import { useAuthStore } from '@/stores/auth.store'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error(
    'Faltan variables de entorno de Supabase. ' +
    'Asegúrate de configurar NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_ANON_KEY en .env.local'
  )
}

// El JWT lo da siempre el auth.store. Sin esta función, el SDK lo cambia por la
// llave pública en cada latido (aunque se le ponga con realtime.setAuth) y, al
// reconectarse, el canal entra sin usuario y la base lo rechaza.
export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  accessToken: async () => useAuthStore.getState().accessToken,
})
