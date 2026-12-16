// Cliente do Supabase no navegador. Usa só a chave pública: o que cada um vê é decidido pelo RLS e pela API.
import { createClient } from '@supabase/supabase-js'

export const supabase = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY)
