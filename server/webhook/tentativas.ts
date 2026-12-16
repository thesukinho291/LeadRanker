// Quando vale tentar de novo sozinho, e quanto esperar.
// Tenta de novo só o que pode passar sozinho: demora, queda de rede, 408, 429 e 5xx.
// Os outros 4xx não: mandar o mesmo dado de novo vai dar o mesmo erro.
export type CodigoErroRede = 'timeout' | 'rede' | 'dns' | 'url_recusada' | 'redirecionamento'

export function deveTentarDeNovo(status: number | null, erro: CodigoErroRede | null): boolean {
  if (erro) return erro === 'timeout' || erro === 'rede'
  if (status === null) return false
  return status === 408 || status === 429 || status >= 500
}

const ESPERAS_MIN = [1, 5, 15, 60]
export const MAX_TENTATIVAS = ESPERAS_MIN.length + 1

// numeroFeito = quantas tentativas já aconteceram. Depois da 5ª, null: desiste.
export function proximaTentativa(numeroFeito: number, agora: Date): Date | null {
  const espera = ESPERAS_MIN[numeroFeito - 1]
  return espera === undefined ? null : new Date(agora.getTime() + espera * 60_000)
}
