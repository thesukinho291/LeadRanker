// Confere os dados que chegam (query ou corpo) com um esquema zod.
// Se algo estiver errado, a rota responde 400 dizendo qual campo e por quê.
import type { Context } from 'hono'
import type { z } from 'zod'
import { responderErro } from './erro.js'

export type Validado<T> = { ok: true; dados: T } | { ok: false; resposta: Response }

export function validar<T extends z.ZodType>(c: Context, esquema: T, entrada: unknown): Validado<z.infer<T>> {
  const r = esquema.safeParse(entrada)
  if (r.success) return { ok: true, dados: r.data }
  const campos: Record<string, string> = {}
  for (const problema of r.error.issues) {
    const campo = problema.path.join('.') || 'corpo'
    if (!campos[campo]) campos[campo] = problema.message
  }
  return { ok: false, resposta: responderErro(c, 400, 'dados_invalidos', 'Confira os campos destacados.', campos) }
}
