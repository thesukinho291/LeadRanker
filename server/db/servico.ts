// Cliente do Supabase com a chave de serviço: passa por cima do RLS.
// Só pode ser usado por daConta (que sempre filtra pelo dono) e por rotas internas.
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

let cliente: SupabaseClient | null = null

export function clienteServico(): SupabaseClient {
  if (!cliente) {
    const url = process.env.SUPABASE_URL
    const chave = process.env.SUPABASE_SERVICE_ROLE_KEY
    if (!url || !chave) throw new Error('SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY precisam estar configuradas')
    cliente = createClient(url, chave, { auth: { persistSession: false, autoRefreshToken: false } })
  }
  return cliente
}
