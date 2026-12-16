import type { Context } from 'hono'

export type StatusDeErro = 400 | 401 | 403 | 404 | 409 | 422 | 429 | 500 | 502

// Todo erro da API sai no mesmo formato, com a mensagem em português.
export function responderErro(
  c: Context,
  status: StatusDeErro,
  codigo: string,
  mensagem: string,
  campos?: Record<string, string>,
): Response {
  const erro = campos ? { codigo, mensagem, campos } : { codigo, mensagem }
  return c.json({ erro }, status)
}
