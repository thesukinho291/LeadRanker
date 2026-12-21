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

const SEM_CONEXAO = 'Não consegui falar com o LeadRanker. Confira sua internet e tente de novo.'

/** `limiteMs`: desiste e trata como falta de conexão se a resposta não vier nesse tempo. */
export async function api<T>(
  metodo: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  caminho: string,
  corpo?: unknown,
  limiteMs?: number,
): Promise<T> {
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token
  const r = await fetch(`/api${caminho}`, {
    method: metodo,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(corpo !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    body: corpo !== undefined ? JSON.stringify(corpo) : undefined,
    signal: limiteMs ? AbortSignal.timeout(limiteMs) : undefined,
  }).catch(() => {
    throw new ErroApi(0, 'rede', SEM_CONEXAO)
  })
  const json = await r.json().catch(() => null)
  if (!r.ok) {
    const e = json?.erro
    throw new ErroApi(r.status, e?.codigo ?? 'erro', e?.mensagem ?? `Algo deu errado do nosso lado (erro ${r.status}). Tente de novo em instantes.`, e?.campos)
  }
  return json as T
}
