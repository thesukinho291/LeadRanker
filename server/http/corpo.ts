// Lê o corpo do pedido como JSON. Se vier quebrado, responde 400 em vez de estourar um 500.
import type { Context } from 'hono'
import { responderErro } from './erro.js'

export async function lerCorpoJson(c: Context): Promise<{ ok: true; dados: unknown } | { ok: false; resposta: Response }> {
  try {
    return { ok: true, dados: await c.req.json() }
  } catch {
    return {
      ok: false,
      resposta: responderErro(c, 400, 'json_invalido', 'O corpo do pedido não é um JSON válido. Confira vírgulas e aspas.'),
    }
  }
}
