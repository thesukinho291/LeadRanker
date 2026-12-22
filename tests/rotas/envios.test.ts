import { describe, expect, it } from 'vitest'
import { Hono } from 'hono'
import { criarAutenticar } from '../../server/auth/autenticar'
import type { DetalheEnvio, RepositorioEnvios, Tentativa } from '../../server/envios/repositorio'
import type { RepositorioLeads } from '../../server/leads/repositorio'
import { criarRotasEnvios, type DepsEnvios } from '../../server/rotas/envios'
import { criarRotasLeads } from '../../server/rotas/leads'
import type { Ambiente } from '../../server/tipos'
import type { StatusEnvio } from '../../server/webhook/entregar'

const L1 = '11111111-1111-4111-8111-111111111111'
const L2 = '22222222-2222-4222-8222-222222222222'
const L3 = '33333333-3333-4333-8333-333333333333'
const LX = '99999999-9999-4999-8999-999999999999'
const E1 = 'eeeeeeee-0000-4000-8000-000000000001'

const autenticar = criarAutenticar({
  obterUsuario: async (t) => (t === 'jwt' ? { id: 'u1', anonimo: false } : null),
  validarChave: async () => null,
})
const leadsRepo: RepositorioLeads = {
  contar: async () => { throw new Error('contar fora do cenário') },
  listar: async () => ({ leads: [], total: 0 }),
  pegar: async () => null,
  atualizar: async () => null,
  excluir: async () => [],
}

type Opcoes = {
  webhook?: string
  existentes?: Array<{ lead_id: string; id: string }>
  limite?: boolean
  resultado?: StatusEnvio
  envio?: DetalheEnvio | null
  liberar?: 'ok' | 'ja_entregue' | 'em_andamento'
  tentativas?: Tentativa[]
  criar?: RepositorioEnvios['criar']
}

function montar(o: Opcoes = {}) {
  const criados: string[][] = []
  const entregues: string[] = []
  const liberados: string[] = []
  const repo: RepositorioEnvios = {
    leadsDaConta: async (_dono, ids) => ids.filter((id) => [L1, L2, L3].includes(id)),
    existentes: async (_dono, ids) => (o.existentes ?? []).filter((e) => ids.includes(e.lead_id)),
    criar: o.criar ?? (async (_dono, ids) => {
      criados.push(ids)
      return { novos: ids.map((lead_id, i) => ({ lead_id, id: `novo-${i + 1}` })), repetidos: [] }
    }),
    listar: async () => [],
    pegar: async () => o.envio ?? null,
    tentativas: async () => o.tentativas ?? [],
    liberarParaReenvio: async (_dono, id) => {
      liberados.push(id)
      return o.liberar ?? 'ok'
    },
  }
  const deps: DepsEnvios = {
    autenticar,
    repo,
    entregar: async (id) => {
      entregues.push(id)
      return { status: o.resultado ?? 'enviado', statusHttp: 200, erroCodigo: null }
    },
    usarLimite: async () => o.limite ?? true,
    pegarIntegracao: async () => ({ webhook_url: o.webhook ?? 'https://crm.exemplo/webhook' }),
    agora: () => new Date('2026-12-16T15:00:00Z'),
  }
  const app = new Hono<Ambiente>()
  app.route('/leads', criarRotasLeads({ autenticar, repo: leadsRepo, envios: deps }))
  app.route('/envios', criarRotasEnvios(deps))
  return { app, criados, entregues, liberados }
}

const post = (corpo?: unknown) => ({
  method: 'POST',
  headers: { Authorization: 'Bearer jwt', 'Content-Type': 'application/json' },
  body: corpo === undefined ? undefined : JSON.stringify(corpo),
})
const get = { headers: { Authorization: 'Bearer jwt' } }

describe('POST /leads/enviar', () => {
  it('entrega só os envios que cada pedido ganhou na disputa pelo mesmo lead', async () => {
    const gravados = new Map<string, string>()
    const { app, entregues } = montar({
      criar: async (_dono, ids) => {
        const novos: Array<{ lead_id: string; id: string }> = []
        const repetidos: typeof novos = []
        for (const lead_id of ids) {
          const anterior = gravados.get(lead_id)
          const id = anterior ?? `envio-${lead_id}`
          gravados.set(lead_id, id)
          const destino = anterior ? repetidos : novos
          destino.push({ lead_id, id })
        }
        return { novos, repetidos }
      },
    })
    const respostas = await Promise.all([[L1], [L1, L2], [L1]].map((lead_ids) =>
      app.request('/leads/enviar', post({ lead_ids })),
    ))
    const corpos = await Promise.all(respostas.map((r) => r.json()))
    expect(respostas.some((r) => r.status === 409)).toBe(true)
    for (const [i, corpo] of corpos.entries()) {
      if (corpo.criados?.some((e: { lead_id: string }) => e.lead_id === L1)) continue
      expect(corpo.ignorados).toEqual([{ lead_id: L1, motivo: 'ja_enviado', envio_id: gravados.get(L1) }])
      expect(respostas[i].status).toBe(corpo.criados?.length ? 202 : 409)
    }
    expect(entregues).toEqual(expect.arrayContaining([...gravados.values()]))
    expect(entregues).toHaveLength(2)
  })
  it('202: cria os envios novos, entrega na hora e lista os que já tinham ido', async () => {
    const { app, criados, entregues } = montar({ existentes: [{ lead_id: L1, id: E1 }] })
    const r = await app.request('/leads/enviar', post({ lead_ids: [L1, L2] }))
    expect(r.status).toBe(202)
    expect(await r.json()).toEqual({
      criados: [{ lead_id: L2, envio_id: 'novo-1', status: 'enviado' }],
      ignorados: [{ lead_id: L1, motivo: 'ja_enviado', envio_id: E1 }],
    })
    expect(criados).toEqual([[L2]])
    expect(entregues).toEqual(['novo-1'])
  })

  it('409 quando todos já tinham sido enviados', async () => {
    const r = await montar({ existentes: [{ lead_id: L1, id: E1 }] }).app.request('/leads/enviar', post({ lead_ids: [L1] }))
    expect(r.status).toBe(409)
    const corpo = await r.json()
    expect(corpo.erro.codigo).toBe('ja_enviado')
    expect(corpo.ignorados).toEqual([{ lead_id: L1, motivo: 'ja_enviado', envio_id: E1 }])
  })

  it('forcar: true cria outro envio mesmo para lead já enviado', async () => {
    const { app, criados } = montar({ existentes: [{ lead_id: L1, id: E1 }] })
    const r = await app.request('/leads/enviar', post({ lead_ids: [L1], forcar: true }))
    expect(r.status).toBe(202)
    expect(criados).toEqual([[L1]])
  })

  it('lead que não é da conta aparece como não encontrado', async () => {
    const r = await montar().app.request('/leads/enviar', post({ lead_ids: [L2, LX] }))
    expect(r.status).toBe(202)
    expect((await r.json()).ignorados).toEqual([{ lead_id: LX, motivo: 'lead_nao_encontrado' }])
  })

  it('o mesmo id repetido na lista vira um envio só', async () => {
    const { app, criados } = montar()
    await app.request('/leads/enviar', post({ lead_ids: [L2, L2] }))
    expect(criados).toEqual([[L2]])
  })

  it('422 se não há URL de webhook configurada', async () => {
    const r = await montar({ webhook: '' }).app.request('/leads/enviar', post({ lead_ids: [L2] }))
    expect(r.status).toBe(422)
    expect((await r.json()).erro.codigo).toBe('sem_webhook')
  })

  it('400 com mais de 10 leads', async () => {
    const ids = Array.from({ length: 11 }, (_, i) => `11111111-1111-4111-8111-1111111111${String(i).padStart(2, '0')}`)
    const r = await montar().app.request('/leads/enviar', post({ lead_ids: ids }))
    expect(r.status).toBe(400)
    expect((await r.json()).erro.campos.lead_ids).toBe('No máximo 10 leads por vez.')
  })

  it('400 sem lead_ids', async () => {
    const r = await montar().app.request('/leads/enviar', post({}))
    expect(r.status).toBe(400)
    expect((await r.json()).erro.campos.lead_ids).toBe('Mande lead_ids: a lista de ids dos leads.')
  })

  it('429 quando passa do limite de envios por hora', async () => {
    const { app, criados, entregues } = montar({ limite: false })
    const r = await app.request('/leads/enviar', post({ lead_ids: [L2] }))
    expect(r.status).toBe(429)
    expect((await r.json()).erro.codigo).toBe('limite_atingido')
    expect(criados).toEqual([])
    expect(entregues).toEqual([])
  })

  it('envio que falhou volta com o status do erro', async () => {
    const r = await montar({ resultado: 'erro_aguardando' }).app.request('/leads/enviar', post({ lead_ids: [L2] }))
    expect((await r.json()).criados[0].status).toBe('erro_aguardando')
  })
})

describe('/envios', () => {
  const envio: DetalheEnvio = {
    id: E1, lead_id: L1, lead_nome: 'Padaria', status: 'erro_definitivo', tentativas: 1, ultimo_status_http: 422,
    ultimo_erro: 'O CRM recusou os dados: telefone sem DDD.', proxima_tentativa_em: null,
    criado_em: '2026-12-16T14:00:00Z', entregue_em: null, payload: { evento: 'lead.enviado' },
  }
  const tentativa: Tentativa = {
    numero: 1, iniciado_em: '2026-12-16T14:00:00Z', duracao_ms: 120, status_http: 422,
    resposta_trecho: '{"erro":"telefone sem DDD"}', erro_codigo: null, payload: {}, cabecalhos: { 'Idempotency-Key': E1 },
  }

  it('GET /envios/:id traz as tentativas e explica o erro', async () => {
    const r = await montar({ envio, tentativas: [tentativa] }).app.request(`/envios/${E1}`, get)
    expect(r.status).toBe(200)
    expect(await r.json()).toEqual({
      envio,
      tentativas: [tentativa],
      motivo: 'O CRM recusou os dados: telefone sem DDD.',
      oQueFazer: 'Corrija o lead e reenvie. Reenviar sem corrigir vai dar o mesmo erro.',
    })
  })

  it('GET /envios/:id que não existe dá 404', async () => {
    const r = await montar().app.request(`/envios/${E1}`, get)
    expect(r.status).toBe(404)
    expect((await r.json()).erro.codigo).toBe('envio_nao_encontrado')
  })

  it('POST /envios/:id/reenviar responde 202 e tenta na hora', async () => {
    const { app, entregues, liberados } = montar({ envio })
    const r = await app.request(`/envios/${E1}/reenviar`, post())
    expect(r.status).toBe(202)
    expect(liberados).toEqual([E1])
    expect(entregues).toEqual([E1])
  })

  it('reenviar o que já foi entregue dá 409', async () => {
    const r = await montar({ envio: { ...envio, status: 'enviado' } }).app.request(`/envios/${E1}/reenviar`, post())
    expect(r.status).toBe(409)
    expect((await r.json()).erro.codigo).toBe('ja_entregue')
  })

  it('reenviar o que está sendo entregue agora dá 409 e não entrega duas vezes', async () => {
    const { app, entregues } = montar({ envio: { ...envio, status: 'pendente' }, liberar: 'em_andamento' })
    const r = await app.request(`/envios/${E1}/reenviar`, post())
    expect(r.status).toBe(409)
    expect((await r.json()).erro.codigo).toBe('em_andamento')
    expect(entregues).toEqual([])
  })

  it('reenviar envio que não existe dá 404', async () => {
    const r = await montar().app.request(`/envios/${E1}/reenviar`, post())
    expect(r.status).toBe(404)
  })

  it('reenviar acima do limite por hora dá 429', async () => {
    const r = await montar({ envio, limite: false }).app.request(`/envios/${E1}/reenviar`, post())
    expect(r.status).toBe(429)
  })

  it('GET /envios com status que não existe dá 400', async () => {
    const r = await montar().app.request('/envios?status=voando', get)
    expect(r.status).toBe(400)
    expect((await r.json()).erro.campos.status).toBe('Use pendente, enviado, erro_aguardando, erro_definitivo ou desistiu.')
  })
})
