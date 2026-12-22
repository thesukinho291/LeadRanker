// Envio de leads ao CRM:
//   POST /api/leads/enviar         cria os envios e já tenta a primeira entrega (202)
//   GET  /api/envios               lista
//   GET  /api/envios/:id           detalhe, com as tentativas e o erro explicado
//   POST /api/envios/:id/reenviar  tenta de novo na hora, com a mesma chave de idempotência
import { Hono, type Context, type MiddlewareHandler } from 'hono'
import { z } from 'zod'
import { autenticar as autenticarPadrao } from '../auth/autenticar.js'
import { daConta } from '../db/daConta.js'
import { repositorioEnvios, type RepositorioEnvios } from '../envios/repositorio.js'
import { lerCorpoJson } from '../http/corpo.js'
import { responderErro } from '../http/erro.js'
import { validar } from '../http/validar.js'
import { mensagemLimite, usarLimite } from '../limites.js'
import type { Ambiente } from '../tipos.js'
import { entregar, type ResultadoEntrega } from '../webhook/entregar.js'
import { explicarErro } from '../webhook/explicarErro.js'
import type { CodigoErroRede } from '../webhook/tentativas.js'

export type DepsEnvios = {
  autenticar: MiddlewareHandler<Ambiente>
  repo: RepositorioEnvios
  entregar: (envioId: string) => Promise<ResultadoEntrega>
  usarLimite: (ownerId: string) => Promise<boolean>
  pegarIntegracao: (ownerId: string) => Promise<{ webhook_url: string } | null>
  agora: () => Date
}

export const depsEnviosPadrao: DepsEnvios = {
  autenticar: autenticarPadrao,
  repo: repositorioEnvios,
  entregar: (id) => entregar(id),
  usarLimite: (dono) => usarLimite(dono, 'envio'),
  pegarIntegracao: async (dono) => {
    const { data, error } = await daConta(dono).select('integracoes', 'webhook_url').maybeSingle()
    if (error) throw error
    return data as { webhook_url: string } | null
  },
  agora: () => new Date(),
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const STATUS = z.enum(['pendente', 'enviado', 'erro_aguardando', 'erro_definitivo', 'desistiu'], {
  error: 'Use pendente, enviado, erro_aguardando, erro_definitivo ou desistiu.',
})

const esquemaEnviar = z.strictObject(
  {
    lead_ids: z
      .array(z.string().regex(UUID, 'Id de lead inválido.'), { error: 'Mande lead_ids: a lista de ids dos leads.' })
      .min(1, 'Mande pelo menos um lead.')
      .max(10, 'No máximo 10 leads por vez.'),
    forcar: z.boolean({ error: 'Use true ou false.' }).optional(),
  },
  { error: (p) => (p.code === 'unrecognized_keys' ? `Campo que não existe: ${p.keys.join(', ')}.` : undefined) },
)

type Ignorado = { lead_id: string; motivo: 'ja_enviado' | 'lead_nao_encontrado'; envio_id?: string }

export async function enviarLeads(c: Context<Ambiente>, deps: DepsEnvios) {
  const corpo = await lerCorpoJson(c)
  if (!corpo.ok) return corpo.resposta
  const v = validar(c, esquemaEnviar, corpo.dados)
  if (!v.ok) return v.resposta
  const ownerId = c.get('ownerId')
  const ids = [...new Set(v.dados.lead_ids.map((id) => id.toLowerCase()))]
  const forcar = v.dados.forcar === true

  const integracao = await deps.pegarIntegracao(ownerId)
  if (!integracao?.webhook_url) {
    return responderErro(c, 422, 'sem_webhook', 'Configure a URL do webhook na tela Integração antes de enviar.')
  }

  const daConta = await deps.repo.leadsDaConta(ownerId, ids)
  const ignorados: Ignorado[] = ids.filter((id) => !daConta.includes(id)).map((lead_id) => ({ lead_id, motivo: 'lead_nao_encontrado' }))
  let paraCriar = ids.filter((id) => daConta.includes(id))

  // A busca também encontra os envios antigos, criados com id aleatório.
  if (!forcar) {
    const jaTem = await deps.repo.existentes(ownerId, paraCriar)
    for (const e of jaTem) ignorados.push({ lead_id: e.lead_id, motivo: 'ja_enviado', envio_id: e.id })
    paraCriar = paraCriar.filter((id) => !jaTem.some((e) => e.lead_id === id))
  }

  if (paraCriar.length === 0 && ignorados.every((i) => i.motivo === 'lead_nao_encontrado')) {
    return responderErro(c, 404, 'lead_nao_encontrado', 'Não achei esses leads.')
  }

  // O limite vem antes da gravação para o agendador só achar envios autorizados.
  for (let i = 0; i < paraCriar.length; i++) {
    if (!(await deps.usarLimite(ownerId))) return responderErro(c, 429, 'limite_atingido', mensagemLimite('envio', deps.agora()))
  }

  const { novos, repetidos } = paraCriar.length
    ? await deps.repo.criar(ownerId, paraCriar, forcar)
    : { novos: [], repetidos: [] }
  for (const e of repetidos) ignorados.push({ lead_id: e.lead_id, motivo: 'ja_enviado', envio_id: e.id })
  if (novos.length === 0) {
    return c.json(
      { erro: { codigo: 'ja_enviado', mensagem: 'Esses leads já foram enviados. Para mandar de novo, use "forcar": true.' }, ignorados },
      409,
    )
  }
  const criados = await Promise.all(
    novos.map(async (e) => {
      let status: string = 'pendente'
      try {
        status = (await deps.entregar(e.id)).status
      } catch {
        // fica pendente; o agendador pega de novo depois de 5 minutos
      }
      return { lead_id: e.lead_id, envio_id: e.id, status }
    }),
  )
  // 202 (Accepted): o pedido foi aceito, mas a entrega pode continuar depois, nas novas tentativas.
  return c.json({ criados, ignorados }, 202)
}

export function criarRotasEnvios(deps: DepsEnvios = depsEnviosPadrao) {
  const rotas = new Hono<Ambiente>()
  rotas.use('*', deps.autenticar)

  rotas.get('/', async (c) => {
    const v = validar(c, z.object({ status: STATUS.optional(), lead_id: z.string().regex(UUID, 'Id de lead inválido.').optional() }), c.req.query())
    if (!v.ok) return v.resposta
    return c.json({ envios: await deps.repo.listar(c.get('ownerId'), v.dados) })
  })

  rotas.get('/:id', async (c) => {
    const ownerId = c.get('ownerId')
    const envio = await deps.repo.pegar(ownerId, c.req.param('id'))
    if (!envio) return responderErro(c, 404, 'envio_nao_encontrado', 'Não achei esse envio.')
    const tentativas = await deps.repo.tentativas(ownerId, envio.id)
    const ultima = tentativas.at(-1)
    if (envio.status === 'enviado' || envio.status === 'pendente') return c.json({ envio, tentativas })
    const explicacao = ultima
      ? explicarErro(
          ultima.status_http,
          ultima.erro_codigo as CodigoErroRede | null,
          envio.proxima_tentativa_em ? new Date(envio.proxima_tentativa_em) : null,
          ultima.resposta_trecho ?? '',
        )
      : { motivo: envio.ultimo_erro ?? 'Erro sem detalhes.', oQueFazer: 'Confira a configuração e reenvie.' }
    return c.json({ envio, tentativas, ...explicacao })
  })

  rotas.post('/:id/reenviar', async (c) => {
    const ownerId = c.get('ownerId')
    const id = c.req.param('id')
    const envio = await deps.repo.pegar(ownerId, id)
    if (!envio) return responderErro(c, 404, 'envio_nao_encontrado', 'Não achei esse envio.')
    const jaEntregue = () =>
      responderErro(c, 409, 'ja_entregue', 'Esse envio já foi entregue. Para mandar o lead de novo, use POST /api/leads/enviar com "forcar": true.')
    if (envio.status === 'enviado') return jaEntregue()
    if (!(await deps.usarLimite(ownerId))) return responderErro(c, 429, 'limite_atingido', mensagemLimite('envio', deps.agora()))
    const liberado = await deps.repo.liberarParaReenvio(ownerId, id)
    if (liberado === 'ja_entregue') return jaEntregue()
    if (liberado === 'em_andamento') {
      return responderErro(c, 409, 'em_andamento', 'Esse envio está sendo entregue agora. Atualize a página em alguns minutos.')
    }
    const resultado = await deps.entregar(id)
    return c.json({ envio: await deps.repo.pegar(ownerId, id), resultado }, 202)
  })

  return rotas
}

export const rotasEnvios = criarRotasEnvios()
