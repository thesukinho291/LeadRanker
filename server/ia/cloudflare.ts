// IA reserva: Cloudflare Workers AI.
import { DEMOROU, type RespostaIa } from './gemini.js'
import type { ResultadoIa } from './validar.js'

export type ConfigCloudflare = { accountId: string; token: string; modelo?: string }

const MODELO_PADRAO = '@cf/openai/gpt-oss-120b'

function tempoEsgotado(sinal: AbortSignal, erro: unknown) {
  return sinal.aborted || (erro instanceof Error && erro.name === 'TimeoutError')
}

export async function analisarComCloudflare(
  config: ConfigCloudflare,
  f: typeof fetch,
  sinal: AbortSignal,
  corpo: string,
  validar: (resposta: unknown) => ResultadoIa,
): Promise<RespostaIa> {
  const url = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(config.accountId)}/ai/run/${config.modelo || MODELO_PADRAO}`
  let status: number | undefined
  let code: number | undefined
  let motivo: 'limite' | 'lotado' | 'erro' = 'erro'
  try {
    const resposta = await f(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.token}` },
      body: corpo,
      signal: sinal,
    })
    if (sinal.aborted) {
      void resposta.body?.cancel().catch(() => {})
      return { ok: false, motivo: 'lotado' }
    }
    status = resposta.status
    const dados = await resposta.json().catch((erro: unknown) => {
      if (tempoEsgotado(sinal, erro)) throw erro
      return null
    }) as {
      success?: boolean
      result?: { response?: unknown; choices?: Array<{ message?: { content?: unknown } }> }
      errors?: Array<{ code?: number }>
    } | null
    const erros = Array.isArray(dados?.errors) ? dados.errors : []
    const codigo = erros[0]?.code
    code = typeof codigo === 'number' ? codigo : undefined
    if (status === 429) {
      motivo = erros.some((erro) => erro?.code === 3036) ? 'limite' : 'lotado'
      if (motivo === 'limite') code = 3036
    } else if (status === 408 || status >= 500 || sinal.aborted) {
      motivo = 'lotado'
    } else if (resposta.ok && dados?.success) {
      // Conforme o modelo, o texto vem em "response" ou em "choices", como na OpenAI.
      const ia = validar(dados.result?.response ?? dados.result?.choices?.[0]?.message?.content)
      return { ok: true, ia }
    }
  } catch (erro) {
    if (tempoEsgotado(sinal, erro)) motivo = 'lotado'
  }
  if (!sinal.aborted || sinal.reason === DEMOROU) console.error(`Cloudflare falhou (${motivo})`, { status: status ?? null, code: code ?? null })
  return { ok: false, motivo }
}
