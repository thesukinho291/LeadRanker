// Entrega de um envio ao CRM: monta o JSON com os dados ATUAIS do lead, assina, manda,
// registra a tentativa e decide o próximo passo (enviado, tentar de novo, erro definitivo ou desistir).
import { randomUUID } from 'node:crypto'
import { daConta } from '../db/daConta.js'
import { clienteServico } from '../db/servico.js'
import type { Lead } from '../leads/repositorio.js'
import { buscarSeguro, TempoEsgotado, UrlRecusada } from '../rede/buscarSeguro.js'
import { assinar } from './assinatura.js'
import { explicarErro, type Explicacao } from './explicarErro.js'
import { montarPayload, montarPing } from './payload.js'
import { deveTentarDeNovo, proximaTentativa, type CodigoErroRede } from './tentativas.js'

export type StatusEnvio = 'pendente' | 'enviado' | 'erro_aguardando' | 'erro_definitivo' | 'desistiu'
export type EnvioParaEntrega = { id: string; owner_id: string; lead_id: string; status: string; tentativas: number }
export type RespostaCrm = { status: number; corpo: string }

export type DepsEntrega = {
  pegarEnvio: (envioId: string) => Promise<EnvioParaEntrega | null>
  pegarLead: (ownerId: string, leadId: string) => Promise<Lead | null>
  pegarIntegracao: (ownerId: string) => Promise<{ webhook_url: string; segredo: string } | null>
  postar: (url: string, corpo: string, cabecalhos: Record<string, string>) => Promise<RespostaCrm>
  gravarTentativa: (tentativa: Record<string, unknown>) => Promise<void>
  atualizarEnvio: (ownerId: string, envioId: string, valores: Record<string, unknown>) => Promise<void>
  agora: () => Date
}

export type ResultadoEntrega = { status: StatusEnvio; statusHttp: number | null; erroCodigo: CodigoErroRede | null }

const USER_AGENT = 'LeadRanker/2.0 (+https://github.com/thesukinho291/LeadRanker)'
const TIMEOUT_MS = 10_000
const MAX_RESPOSTA = 65_536

export function cabecalhosAssinados(evento: string, chaveIdempotencia: string, segredo: string, corpo: string, agora: Date) {
  const ts = Math.floor(agora.getTime() / 1000)
  return {
    'Content-Type': 'application/json',
    'User-Agent': USER_AGENT,
    'X-LeadRanker-Evento': evento,
    'X-LeadRanker-Timestamp': String(ts),
    'X-LeadRanker-Assinatura': assinar(segredo, ts, corpo),
    'Idempotency-Key': chaveIdempotencia,
  }
}

// O que fica guardado para mostrar na tela: a assinatura vai cortada.
function paraGuardar(cabecalhos: Record<string, string>) {
  return { ...cabecalhos, 'X-LeadRanker-Assinatura': `${cabecalhos['X-LeadRanker-Assinatura'].slice(0, 12)}…` }
}

export function codigoDoErro(e: unknown): CodigoErroRede {
  if (e instanceof TempoEsgotado) return 'timeout'
  if (e instanceof UrlRecusada) {
    if (e.message === 'Endereço não encontrado') return 'dns'
    if (e.message === 'Redirecionamentos demais') return 'redirecionamento'
    return 'url_recusada'
  }
  return 'rede'
}

export async function entregar(envioId: string, deps: DepsEntrega = depsEntregaPadrao): Promise<ResultadoEntrega> {
  const envio = await deps.pegarEnvio(envioId)
  if (!envio) throw new Error(`Envio ${envioId} não existe.`)
  if (envio.status === 'enviado') return { status: 'enviado', statusHttp: null, erroCodigo: null }

  const agora = deps.agora()
  const [lead, integracao] = await Promise.all([deps.pegarLead(envio.owner_id, envio.lead_id), deps.pegarIntegracao(envio.owner_id)])

  if (!lead || !integracao?.webhook_url) {
    await deps.atualizarEnvio(envio.owner_id, envio.id, {
      status: 'erro_definitivo',
      ultimo_erro: lead ? 'Não há URL de webhook configurada.' : 'O lead não existe mais.',
      proxima_tentativa_em: null,
    })
    return { status: 'erro_definitivo', statusHttp: null, erroCodigo: null }
  }

  const numero = envio.tentativas + 1
  const payload = montarPayload(lead, agora)
  const corpo = JSON.stringify(payload)
  // A chave de idempotência é o id do envio: é a mesma em todas as tentativas desse envio.
  const cabecalhos = cabecalhosAssinados('lead.enviado', envio.id, integracao.segredo, corpo, agora)

  let statusHttp: number | null = null
  let resposta = ''
  let erroCodigo: CodigoErroRede | null = null
  const inicio = performance.now()
  try {
    const r = await deps.postar(integracao.webhook_url, corpo, cabecalhos)
    statusHttp = r.status
    resposta = r.corpo
  } catch (e) {
    erroCodigo = codigoDoErro(e)
  }
  const duracaoMs = Math.round(performance.now() - inicio)

  await deps.gravarTentativa({
    owner_id: envio.owner_id,
    envio_id: envio.id,
    numero,
    iniciado_em: agora.toISOString(),
    payload,
    cabecalhos: paraGuardar(cabecalhos),
    duracao_ms: duracaoMs,
    status_http: statusHttp,
    resposta_trecho: resposta.slice(0, 2048),
    erro_codigo: erroCodigo,
  })

  const ok = statusHttp !== null && statusHttp >= 200 && statusHttp < 300
  let status: StatusEnvio
  let proxima: Date | null = null
  if (ok) {
    status = 'enviado'
  } else if (deveTentarDeNovo(statusHttp, erroCodigo)) {
    proxima = proximaTentativa(numero, agora)
    status = proxima ? 'erro_aguardando' : 'desistiu'
  } else {
    status = 'erro_definitivo'
  }

  await deps.atualizarEnvio(envio.owner_id, envio.id, {
    status,
    tentativas: numero,
    proxima_tentativa_em: proxima ? proxima.toISOString() : null,
    ultimo_status_http: statusHttp,
    ultimo_erro: ok ? null : explicarErro(statusHttp, erroCodigo, proxima, resposta).motivo,
    payload,
    entregue_em: ok ? agora.toISOString() : null,
  })
  return { status, statusHttp, erroCodigo }
}

export type ResultadoTeste = { status: number | null; duracaoMs: number; resposta: string } & Partial<Explicacao>

// "Testar conexão": manda um ping assinado e mostra o que voltou. Não vira envio.
export async function testarConexao(url: string, segredo: string, deps: Pick<DepsEntrega, 'postar' | 'agora'> = depsEntregaPadrao): Promise<ResultadoTeste> {
  const agora = deps.agora()
  const corpo = JSON.stringify(montarPing(agora))
  const cabecalhos = cabecalhosAssinados('ping', `ping-${randomUUID()}`, segredo, corpo, agora)
  const inicio = performance.now()
  try {
    const r = await deps.postar(url, corpo, cabecalhos)
    const duracaoMs = Math.round(performance.now() - inicio)
    const resposta = r.corpo.slice(0, 2048)
    if (r.status >= 200 && r.status < 300) return { status: r.status, duracaoMs, resposta }
    return { status: r.status, duracaoMs, resposta, ...explicarErro(r.status, null, null, r.corpo, 'ping') }
  } catch (e) {
    const duracaoMs = Math.round(performance.now() - inicio)
    return { status: null, duracaoMs, resposta: '', ...explicarErro(null, codigoDoErro(e), null, '', 'ping') }
  }
}

// No computador (fora da Vercel), o CRM de teste fica em localhost, que a proteção
// contra endereços internos bloquearia. Só esse caso passa direto.
function ehCrmDeTesteLocal(url: string) {
  if (process.env.VERCEL) return false
  try {
    const u = new URL(url)
    return ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname) && u.pathname.startsWith('/api/crm-teste/')
  } catch {
    return false
  }
}

export async function postarPadrao(url: string, corpo: string, cabecalhos: Record<string, string>): Promise<RespostaCrm> {
  if (ehCrmDeTesteLocal(url)) {
    try {
      const r = await fetch(url, { method: 'POST', body: corpo, headers: cabecalhos, redirect: 'manual', signal: AbortSignal.timeout(TIMEOUT_MS) })
      return { status: r.status, corpo: (await r.text()).slice(0, MAX_RESPOSTA) }
    } catch (e) {
      if (e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError')) throw new TempoEsgotado('Tempo esgotado')
      throw e
    }
  }
  const r = await buscarSeguro(url, {
    metodo: 'POST',
    corpo,
    cabecalhos,
    timeoutMs: TIMEOUT_MS,
    maxBytes: MAX_RESPOSTA,
    maxRedirects: 0,
    exigirHttps: true,
  })
  return { status: r.status, corpo: r.corpo }
}

export const depsEntregaPadrao: DepsEntrega = {
  // Lido sem filtro de dono porque quem chama pode ser o agendador, que não é dono de nada.
  // Logo depois, tudo é lido e gravado com daConta(dono do envio).
  pegarEnvio: async (envioId) => {
    const { data, error } = await clienteServico()
      .from('envios')
      .select('id, owner_id, lead_id, status, tentativas')
      .eq('id', envioId)
      .maybeSingle()
    if (error) throw error
    return data as EnvioParaEntrega | null
  },
  pegarLead: async (ownerId, leadId) => {
    const { data, error } = await daConta(ownerId).select('leads').eq('id', leadId).maybeSingle()
    if (error) throw error
    return data as Lead | null
  },
  pegarIntegracao: async (ownerId) => {
    const { data, error } = await daConta(ownerId).select('integracoes', 'webhook_url, segredo').maybeSingle()
    if (error) throw error
    return data as { webhook_url: string; segredo: string } | null
  },
  postar: postarPadrao,
  gravarTentativa: async (t) => {
    const { error } = await daConta(String(t.owner_id)).insert('envio_tentativas', [t])
    if (error) throw error
  },
  atualizarEnvio: async (ownerId, envioId, valores) => {
    const { error } = await daConta(ownerId).update('envios', valores).eq('id', envioId)
    if (error) throw error
  },
  agora: () => new Date(),
}
