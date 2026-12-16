// Busca uma URL de fora (site de empresa ou webhook) com proteções:
// só http/https, nenhum endereço interno (checado de novo a cada redirecionamento),
// tempo máximo e tamanho máximo de resposta.
import { lookup } from 'node:dns/promises'
import { isIP } from 'node:net'
import { enderecoBloqueado } from './enderecoBloqueado.js'

export class UrlRecusada extends Error {}
export class TempoEsgotado extends Error {}

export type OpcoesBusca = {
  metodo?: 'GET' | 'POST'
  corpo?: string
  cabecalhos?: Record<string, string>
  timeoutMs: number
  maxBytes: number
  maxRedirects: number
  exigirHttps?: boolean
}

export type RespostaSegura = {
  status: number
  cabecalhos: Headers
  corpo: string
  truncado: boolean
  duracaoMs: number
  urlFinal: string
}

export type Dependencias = {
  resolver: (host: string) => Promise<string[]>
  fetch: typeof fetch
}

const padrao: Dependencias = {
  resolver: async (host) => (await lookup(host, { all: true })).map((r) => r.address),
  fetch: (...args) => fetch(...args),
}

async function conferirUrl(bruta: string, exigirHttps: boolean, resolver: Dependencias['resolver']) {
  let url: URL
  try {
    url = new URL(bruta)
  } catch {
    throw new UrlRecusada('URL inválida')
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new UrlRecusada('Só http e https')
  if (exigirHttps && url.protocol !== 'https:') throw new UrlRecusada('Precisa ser https')
  const host = url.hostname.replace(/^\[|\]$/g, '')
  let ips: string[]
  try {
    ips = isIP(host) ? [host] : await resolver(host)
  } catch {
    throw new UrlRecusada('Endereço não encontrado')
  }
  if (ips.length === 0 || ips.some(enderecoBloqueado)) throw new UrlRecusada('Endereço interno')
  return url
}

function charsetDe(tipo: string | null) {
  const m = tipo?.match(/charset=([^;]+)/i)
  return m ? m[1].trim().replace(/"/g, '').toLowerCase() : null
}

function decodificar(bytes: Uint8Array, tipo: string | null) {
  let charset = charsetDe(tipo)
  if (!charset) {
    const cabeca = new TextDecoder('latin1').decode(bytes.slice(0, 2048))
    charset = cabeca.match(/<meta[^>]+charset=["']?([\w-]+)/i)?.[1].toLowerCase() ?? 'utf-8'
  }
  try {
    return new TextDecoder(charset).decode(bytes)
  } catch {
    return new TextDecoder('utf-8').decode(bytes)
  }
}

async function lerAteLimite(resposta: Response, maxBytes: number) {
  if (!resposta.body) return { bytes: new Uint8Array(), truncado: false }
  const leitor = resposta.body.getReader()
  const partes: Uint8Array[] = []
  let total = 0
  let truncado = false
  while (true) {
    const { done, value } = await leitor.read()
    if (done) break
    if (total + value.length > maxBytes) {
      partes.push(value.slice(0, maxBytes - total))
      total = maxBytes
      truncado = true
      await leitor.cancel()
      break
    }
    partes.push(value)
    total += value.length
  }
  const bytes = new Uint8Array(total)
  let pos = 0
  for (const p of partes) {
    bytes.set(p, pos)
    pos += p.length
  }
  return { bytes, truncado }
}

export async function buscarSeguro(bruta: string, o: OpcoesBusca, deps: Dependencias = padrao): Promise<RespostaSegura> {
  const inicio = performance.now()
  const controle = new AbortController()
  const relogio = setTimeout(() => controle.abort(), o.timeoutMs)
  try {
    let atual = bruta
    for (let saltos = 0; ; saltos++) {
      const url = await conferirUrl(atual, Boolean(o.exigirHttps), deps.resolver)
      let resposta: Response
      try {
        resposta = await deps.fetch(url.toString(), {
          method: o.metodo ?? 'GET',
          body: o.corpo,
          headers: o.cabecalhos,
          redirect: 'manual',
          signal: controle.signal,
        })
      } catch (erro) {
        if (controle.signal.aborted) throw new TempoEsgotado('Tempo esgotado')
        throw erro
      }
      const destino = resposta.headers.get('location')
      if (resposta.status >= 300 && resposta.status < 400 && destino) {
        if (saltos >= o.maxRedirects) throw new UrlRecusada('Redirecionamentos demais')
        atual = new URL(destino, url).toString()
        continue
      }
      const { bytes, truncado } = await lerAteLimite(resposta, o.maxBytes)
      return {
        status: resposta.status,
        cabecalhos: resposta.headers,
        corpo: decodificar(bytes, resposta.headers.get('content-type')),
        truncado,
        duracaoMs: Math.round(performance.now() - inicio),
        urlFinal: url.toString(),
      }
    }
  } catch (erro) {
    if (controle.signal.aborted && !(erro instanceof UrlRecusada)) throw new TempoEsgotado('Tempo esgotado')
    throw erro
  } finally {
    clearTimeout(relogio)
  }
}
