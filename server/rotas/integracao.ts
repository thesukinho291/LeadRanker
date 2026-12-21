// GET/PUT /api/integracao, POST /api/integracao/segredo e POST /api/integracao/testar.
// Toda conta nova começa apontando para o próprio CRM de teste.
import { randomBytes } from 'node:crypto'
import { Hono, type Context, type MiddlewareHandler } from 'hono'
import { z } from 'zod'
import { autenticar as autenticarPadrao } from '../auth/autenticar.js'
import { daConta } from '../db/daConta.js'
import { lerCorpoJson } from '../http/corpo.js'
import { responderErro } from '../http/erro.js'
import { validar } from '../http/validar.js'
import { mensagemLimite, usarLimite } from '../limites.js'
import type { Ambiente } from '../tipos.js'
import { testarConexao, type ResultadoTeste } from '../webhook/entregar.js'

export type Integracao = { webhook_url: string; segredo: string }

export type DepsIntegracao = {
  autenticar: MiddlewareHandler<Ambiente>
  usarLimite: (ownerId: string, agora: Date) => Promise<boolean>
  agora: () => Date
  banco: {
    pegar: (ownerId: string) => Promise<Integracao | null>
    salvar: (ownerId: string, valores: Partial<Integracao>) => Promise<Integracao>
  }
  testar: (url: string, segredo: string) => Promise<ResultadoTeste>
  gerarSegredo: () => string
}

const depsPadrao: DepsIntegracao = {
  autenticar: autenticarPadrao,
  usarLimite: (ownerId, agora) => usarLimite(ownerId, 'envio', agora),
  agora: () => new Date(),
  banco: {
    pegar: async (dono) => {
      const { data, error } = await daConta(dono).select('integracoes', 'webhook_url, segredo').maybeSingle()
      if (error) throw error
      return data as Integracao | null
    },
    salvar: async (dono, valores) => {
      const conta = daConta(dono)
      const { data: atual } = await conta.select('integracoes', 'webhook_url, segredo').maybeSingle()
      const nova = { ...(atual as Integracao | null), ...valores, atualizado_em: new Date().toISOString() }
      const { error } = await conta.upsert('integracoes', [nova], 'owner_id')
      if (error) throw error
      return { webhook_url: nova.webhook_url ?? '', segredo: nova.segredo ?? '' }
    },
  },
  testar: (url, segredo) => testarConexao(url, segredo),
  gerarSegredo: () => randomBytes(32).toString('hex'),
}

const esquemaPut = z.strictObject(
  { url: z.url({ error: 'Isso não é uma URL. Ex.: https://seu-crm.com/webhook.' }) },
  { error: (p) => (p.code === 'unrecognized_keys' ? `Campo que não existe: ${p.keys.join(', ')}.` : undefined) },
)

export function criarRotasIntegracao(deps: DepsIntegracao = depsPadrao) {
  const rotas = new Hono<Ambiente>()
  rotas.use('*', deps.autenticar)

  const urlCrmTeste = (c: Context<Ambiente>) => `${new URL(c.req.url).origin}/api/crm-teste/${c.get('ownerId')}/webhook`
  const garantir = async (c: Context<Ambiente>) =>
    (await deps.banco.pegar(c.get('ownerId'))) ??
    deps.banco.salvar(c.get('ownerId'), { webhook_url: urlCrmTeste(c), segredo: deps.gerarSegredo() })
  const responder = (c: Context<Ambiente>, i: Integracao) =>
    c.json({ integracao: { webhook_url: i.webhook_url, segredo: i.segredo, crm_teste_url: urlCrmTeste(c), travada: c.get('anonimo') } })

  rotas.get('/', async (c) => responder(c, await garantir(c)))

  rotas.put('/', async (c) => {
    const corpo = await lerCorpoJson(c)
    if (!corpo.ok) return corpo.resposta
    const v = validar(c, esquemaPut, corpo.dados)
    if (!v.ok) return v.resposta
    const url = v.dados.url
    const doCrmTeste = url === urlCrmTeste(c)
    if (c.get('anonimo') && !doCrmTeste) {
      return responderErro(c, 403, 'demo_url_travada', 'Na demonstração o envio vai só para o CRM de teste.')
    }
    if (!doCrmTeste && !url.startsWith('https://')) {
      return responderErro(c, 400, 'dados_invalidos', 'Confira os campos destacados.', { url: 'Use um endereço https, ex.: https://seu-crm.com/webhook.' })
    }
    await garantir(c)
    return responder(c, await deps.banco.salvar(c.get('ownerId'), { webhook_url: url }))
  })

  rotas.post('/segredo', async (c) => {
    await garantir(c)
    return responder(c, await deps.banco.salvar(c.get('ownerId'), { segredo: deps.gerarSegredo() }))
  })

  rotas.post('/testar', async (c) => {
    const i = await garantir(c)
    if (!i.webhook_url) return responderErro(c, 422, 'sem_webhook', 'Configure a URL do webhook antes de testar.')
    const agora = deps.agora()
    if (!(await deps.usarLimite(c.get('ownerId'), agora))) {
      return responderErro(c, 429, 'limite_atingido', mensagemLimite('envio', agora))
    }
    return c.json({ resultado: await deps.testar(i.webhook_url, i.segredo) })
  })

  return rotas
}

export const rotasIntegracao = criarRotasIntegracao()
