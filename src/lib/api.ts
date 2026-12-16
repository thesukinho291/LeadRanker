// Chamada à nossa API com o token da sessão. É o mesmo pedido que o Postman faz, só que pelo navegador.
import { supabase } from './supabase'

export class ErroApi extends Error {
  constructor(
    public status: number,
    public codigo: string,
    mensagem: string,
    public campos?: Record<string, string>,
  ) {
    super(mensagem)
  }
}

export async function api<T>(metodo: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', caminho: string, corpo?: unknown): Promise<T> {
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token
  const r = await fetch(`/api${caminho}`, {
    method: metodo,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(corpo !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    body: corpo !== undefined ? JSON.stringify(corpo) : undefined,
  })
  const json = await r.json().catch(() => null)
  if (!r.ok) {
    const e = json?.erro
    throw new ErroApi(r.status, e?.codigo ?? 'erro', e?.mensagem ?? `A API respondeu ${r.status}.`, e?.campos)
  }
  return json as T
}
