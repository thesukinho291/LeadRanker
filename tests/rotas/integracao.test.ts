import { describe, expect, it } from 'vitest'
import { Hono } from 'hono'
import { criarAutenticar } from '../../server/auth/autenticar'
import { criarRotasIntegracao, type DepsIntegracao, type Integracao } from '../../server/rotas/integracao'
import type { Ambiente } from '../../server/tipos'

const autenticar = criarAutenticar({
  obterUsuario: async (t) => (t === 'dono' ? { id: 'u1', anonimo: false } : t === 'visitante' ? { id: 'a1', anonimo: true } : null),
  validarChave: async () => null,
})

function montar(inicial?: Integracao, limite = true) {
  const banco = new Map<string, Integracao>()
  if (inicial) banco.set('u1', inicial)
  const testes: Array<[string, string]> = []
  let n = 0
  const deps: DepsIntegracao = {
    autenticar,
    usarLimite: async (dono) => {
      expect(dono).toBe('u1')
      return limite
    },
    agora: () => new Date('2026-12-16T14:37:12Z'),
    banco: {
      pegar: async (dono) => banco.get(dono) ?? null,
      salvar: async (dono, valores) => {
        const nova = { webhook_url: '', segredo: '', ...banco.get(dono), ...valores }
        banco.set(dono, nova)
        return nova
      },
    },
    testar: async (url, segredo) => {
      testes.push([url, segredo])
      return { status: 200, duracaoMs: 42, resposta: '{"recebido":true}' }
    },
    gerarSegredo: () => `segredo-${++n}`,
  }
  const app = new Hono<Ambiente>()
  app.route('/integracao', criarRotasIntegracao(deps))
  return { app, banco, testes }
}

const como = (quem: string, metodo = 'GET', corpo?: unknown) => ({
  method: metodo,
  headers: { Authorization: `Bearer ${quem}`, 'Content-Type': 'application/json' },
  body: corpo === undefined ? undefined : JSON.stringify(corpo),
})

describe('/integracao', () => {
  it('conta nova já começa apontando para o próprio CRM de teste', async () => {
    const r = await montar().app.request('/integracao', como('dono'))
    expect(r.status).toBe(200)
    expect((await r.json()).integracao).toEqual({
      webhook_url: 'http://localhost/api/crm-teste/u1/webhook',
      segredo: 'segredo-1',
      crm_teste_url: 'http://localhost/api/crm-teste/u1/webhook',
      travada: false,
    })
  })

  it('PUT com URL https salva', async () => {
    const { app, banco } = montar()
    const r = await app.request('/integracao', como('dono', 'PUT', { url: 'https://meu-crm.com/webhook' }))
    expect(r.status).toBe(200)
    expect(banco.get('u1')?.webhook_url).toBe('https://meu-crm.com/webhook')
  })

  it('PUT com http comum dá 400 no campo url', async () => {
    const r = await montar().app.request('/integracao', como('dono', 'PUT', { url: 'http://meu-crm.com/webhook' }))
    expect(r.status).toBe(400)
    expect((await r.json()).erro.campos.url).toBe('Use um endereço https, ex.: https://seu-crm.com/webhook.')
  })

  it('PUT com algo que não é URL dá 400', async () => {
    const r = await montar().app.request('/integracao', como('dono', 'PUT', { url: 'meu crm' }))
    expect(r.status).toBe(400)
    expect((await r.json()).erro.campos.url).toBe('Isso não é uma URL. Ex.: https://seu-crm.com/webhook.')
  })

  it('na demonstração, a URL fica presa ao CRM de teste', async () => {
    const { app } = montar()
    const r = await app.request('/integracao', como('visitante', 'PUT', { url: 'https://meu-crm.com/webhook' }))
    expect(r.status).toBe(403)
    expect((await r.json()).erro).toEqual({ codigo: 'demo_url_travada', mensagem: 'Na demonstração o envio vai só para o CRM de teste.' })
    expect((await (await app.request('/integracao', como('visitante'))).json()).integracao.travada).toBe(true)
  })

  it('na demonstração, voltar para a URL do CRM de teste pode', async () => {
    const r = await montar().app.request('/integracao', como('visitante', 'PUT', { url: 'http://localhost/api/crm-teste/a1/webhook' }))
    expect(r.status).toBe(200)
  })

  it('POST /segredo gera outro segredo', async () => {
    const { app } = montar({ webhook_url: 'https://meu-crm.com/webhook', segredo: 'antigo' })
    const r = await app.request('/integracao/segredo', como('dono', 'POST'))
    expect(r.status).toBe(200)
    expect((await r.json()).integracao.segredo).toBe('segredo-1')
  })

  it('POST /testar manda o ping para a URL salva, com o segredo salvo', async () => {
    const { app, testes } = montar({ webhook_url: 'https://meu-crm.com/webhook', segredo: 's1' })
    const r = await app.request('/integracao/testar', como('dono', 'POST'))
    expect(r.status).toBe(200)
    expect((await r.json()).resultado).toEqual({ status: 200, duracaoMs: 42, resposta: '{"recebido":true}' })
    expect(testes).toEqual([['https://meu-crm.com/webhook', 's1']])
  })

  it('POST /testar sem URL avisa e não gasta o limite', async () => {
    const { app } = montar({ webhook_url: '', segredo: 's1' }, false)
    expect((await app.request('/integracao/testar', como('dono', 'POST'))).status).toBe(422)
  })

  it('POST /testar bloqueia o ping quando acaba o limite de envios da conta', async () => {
    const { app, testes } = montar(undefined, false)
    const r = await app.request('/integracao/testar', como('dono', 'POST'))
    expect(r.status).toBe(429)
    expect((await r.json()).erro).toEqual({
      codigo: 'limite_atingido',
      mensagem: 'Você chegou ao limite de 60 envios por hora. Tente de novo às 12:00.',
    })
    expect(testes).toEqual([])
  })
})
