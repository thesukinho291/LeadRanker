import { describe, expect, it } from 'vitest'
import { TempoEsgotado } from '../../server/rede/buscarSeguro'
import { conferirAssinatura } from '../../server/webhook/assinatura'
import { entregar, testarConexao, type DepsEntrega, type EnvioParaEntrega } from '../../server/webhook/entregar'

const agora = new Date('2026-12-16T15:00:00Z')
const segredo = 'segredo-de-teste'

type Pedido = { url: string; corpo: string; cabecalhos: Record<string, string> }

function montar(envio: Partial<EnvioParaEntrega>, resposta: { status: number; corpo: string } | Error) {
  const pedidos: Pedido[] = []
  const tentativas: Record<string, unknown>[] = []
  const atualizacoes: Record<string, unknown>[] = []
  const lead = { id: 'l1', nome: 'Padaria', telefone: '+5515998765432', osm_type: 'node', osm_id: 1, motivos: [] }
  const deps: DepsEntrega = {
    pegarEnvio: async (id) => ({ id, owner_id: 'dono', lead_id: 'l1', status: 'pendente', tentativas: 0, ...envio }),
    pegarLead: async () => lead,
    pegarIntegracao: async () => ({ webhook_url: 'https://crm.exemplo/webhook', segredo }),
    postar: async (url, corpo, cabecalhos) => {
      pedidos.push({ url, corpo, cabecalhos })
      if (resposta instanceof Error) throw resposta
      return resposta
    },
    gravarTentativa: async (t) => {
      tentativas.push(t)
    },
    atualizarEnvio: async (_dono, _id, valores) => {
      atualizacoes.push(valores)
    },
    agora: () => agora,
  }
  return { deps, pedidos, tentativas, atualizacoes, lead }
}

describe('entregar', () => {
  it('2xx: vira enviado, com a tentativa registrada', async () => {
    const { deps, tentativas, atualizacoes } = montar({}, { status: 200, corpo: '{"recebido":true}' })
    const r = await entregar('e1', deps)
    expect(r.status).toBe('enviado')
    expect(atualizacoes[0]).toMatchObject({ status: 'enviado', tentativas: 1, ultimo_status_http: 200, ultimo_erro: null, entregue_em: agora.toISOString(), proxima_tentativa_em: null })
    expect(tentativas[0]).toMatchObject({ envio_id: 'e1', numero: 1, status_http: 200, resposta_trecho: '{"recebido":true}', erro_codigo: null })
  })

  it('manda os cabeçalhos combinados e uma assinatura que confere', async () => {
    const { deps, pedidos } = montar({}, { status: 200, corpo: '' })
    await entregar('e1', deps)
    const { url, corpo, cabecalhos } = pedidos[0]
    expect(url).toBe('https://crm.exemplo/webhook')
    expect(cabecalhos['Content-Type']).toBe('application/json')
    expect(cabecalhos['X-LeadRanker-Evento']).toBe('lead.enviado')
    expect(cabecalhos['Idempotency-Key']).toBe('e1')
    const ts = Number(cabecalhos['X-LeadRanker-Timestamp'])
    expect(ts).toBe(Math.floor(agora.getTime() / 1000))
    expect(conferirAssinatura(segredo, ts, corpo, cabecalhos['X-LeadRanker-Assinatura'], ts)).toBe('ok')
    expect(JSON.parse(corpo).lead.telefone).toBe('+5515998765432')
  })

  it('guarda os cabeçalhos da tentativa com a assinatura cortada', async () => {
    const { deps, tentativas } = montar({}, { status: 200, corpo: '' })
    await entregar('e1', deps)
    const cab = tentativas[0].cabecalhos as Record<string, string>
    expect(cab['X-LeadRanker-Assinatura']).toMatch(/^sha256=.{5}…$/)
    expect(cab['Idempotency-Key']).toBe('e1')
  })

  it('500 na primeira tentativa: espera 1 minuto e tenta de novo', async () => {
    const { deps, atualizacoes } = montar({}, { status: 500, corpo: 'erro' })
    const r = await entregar('e1', deps)
    expect(r.status).toBe('erro_aguardando')
    expect(atualizacoes[0]).toMatchObject({
      status: 'erro_aguardando',
      tentativas: 1,
      ultimo_status_http: 500,
      ultimo_erro: 'Erro do lado do CRM (código 500).',
      proxima_tentativa_em: new Date(agora.getTime() + 60_000).toISOString(),
    })
  })

  it('500 na quinta tentativa: desiste', async () => {
    const { deps, atualizacoes } = montar({ tentativas: 4, status: 'pendente' }, { status: 500, corpo: '' })
    const r = await entregar('e1', deps)
    expect(r.status).toBe('desistiu')
    expect(atualizacoes[0]).toMatchObject({ status: 'desistiu', tentativas: 5, proxima_tentativa_em: null })
  })

  it('422: erro definitivo, com o motivo que o CRM deu', async () => {
    const { deps, atualizacoes } = montar({}, { status: 422, corpo: '{"erro":"telefone sem DDD"}' })
    const r = await entregar('e1', deps)
    expect(r.status).toBe('erro_definitivo')
    expect(atualizacoes[0]).toMatchObject({ status: 'erro_definitivo', ultimo_erro: 'O CRM recusou os dados: telefone sem DDD.', proxima_tentativa_em: null })
  })

  it('demorou demais: erro de timeout, tenta de novo', async () => {
    const { deps, tentativas, atualizacoes } = montar({}, new TempoEsgotado('Tempo esgotado'))
    const r = await entregar('e1', deps)
    expect(r.status).toBe('erro_aguardando')
    expect(tentativas[0]).toMatchObject({ status_http: null, erro_codigo: 'timeout' })
    expect(atualizacoes[0]).toMatchObject({ ultimo_status_http: null, ultimo_erro: 'O CRM não respondeu em 10 segundos.' })
  })

  it('envio já entregue não é mandado de novo', async () => {
    const { deps, pedidos } = montar({ status: 'enviado' }, { status: 200, corpo: '' })
    const r = await entregar('e1', deps)
    expect(r.status).toBe('enviado')
    expect(pedidos).toHaveLength(0)
  })

  it('sem URL de webhook: erro definitivo sem chamar ninguém', async () => {
    const { deps, pedidos, atualizacoes } = montar({}, { status: 200, corpo: '' })
    deps.pegarIntegracao = async () => ({ webhook_url: '', segredo })
    const r = await entregar('e1', deps)
    expect(r.status).toBe('erro_definitivo')
    expect(pedidos).toHaveLength(0)
    expect(atualizacoes[0]).toMatchObject({ ultimo_erro: 'Não há URL de webhook configurada.' })
  })
})

describe('testarConexao', () => {
  it('manda um ping assinado e devolve o que o CRM respondeu', async () => {
    const { deps, pedidos } = montar({}, { status: 200, corpo: '{"recebido":true}' })
    const r = await testarConexao('https://crm.exemplo/webhook', segredo, deps)
    expect(r).toMatchObject({ status: 200, resposta: '{"recebido":true}' })
    expect(pedidos[0].cabecalhos['X-LeadRanker-Evento']).toBe('ping')
    expect(JSON.parse(pedidos[0].corpo).evento).toBe('ping')
  })

  it('se não chega no CRM, explica o motivo', async () => {
    const { deps } = montar({}, new TempoEsgotado('Tempo esgotado'))
    const r = await testarConexao('https://crm.exemplo/webhook', segredo, deps)
    expect(r.status).toBeNull()
    expect(r.motivo).toBe('O CRM não respondeu em 10 segundos.')
  })
})
