// Rotas de leads: listar, ver um lead e analisar. Todas pedem login (token de sessão ou chave lr_).
import { Hono, type MiddlewareHandler } from 'hono'
import { z } from 'zod'
import { autenticar as autenticarPadrao } from '../auth/autenticar'
import { responderErro } from '../http/erro'
import { validar } from '../http/validar'
import { analisarLead, depsAnalisePadrao, perfilCompleto, type DepsAnalise } from '../leads/analisarLead'
import { repositorioLeads, type RepositorioLeads } from '../leads/repositorio'
import { mensagemLimite } from '../limites'
import type { Ambiente } from '../tipos'

const filtrosListagem = z.object({
  etapa: z.enum(['novo', 'contatado', 'respondeu', 'fechou', 'perdido'], { error: 'Use novo, contatado, respondeu, fechou ou perdido.' }).optional(),
  classificacao: z.enum(['quente', 'bom', 'medio', 'frio'], { error: 'Use quente, bom, medio ou frio.' }).optional(),
  nota_min: z.coerce.number({ error: 'Precisa ser um número de 0 a 100.' }).int('Precisa ser um número inteiro.').min(0, 'O mínimo é 0.').max(100, 'O máximo é 100.').optional(),
  enviado: z.enum(['sim', 'nao'], { error: 'Use sim ou nao.' }).optional(),
  pagina: z.coerce.number({ error: 'Precisa ser um número.' }).int('Precisa ser um número inteiro.').min(1, 'A primeira página é 1.').default(1),
})

export type DepsLeads = { autenticar: MiddlewareHandler<Ambiente>; repo: RepositorioLeads; analise?: DepsAnalise }

export function criarRotasLeads(deps: DepsLeads = { autenticar: autenticarPadrao, repo: repositorioLeads }) {
  const analise = deps.analise ?? depsAnalisePadrao
  const rotas = new Hono<Ambiente>()
  rotas.use('*', deps.autenticar)

  rotas.get('/', async (c) => {
    const v = validar(c, filtrosListagem, c.req.query())
    if (!v.ok) return v.resposta
    const filtros = Object.fromEntries(Object.entries(v.dados).filter(([, valor]) => valor !== undefined)) as typeof v.dados
    const { leads, total } = await deps.repo.listar(c.get('ownerId'), filtros)
    return c.json({ leads, pagina: filtros.pagina, total })
  })

  rotas.get('/:id', async (c) => {
    const lead = await deps.repo.pegar(c.get('ownerId'), c.req.param('id'))
    if (!lead) return responderErro(c, 404, 'lead_nao_encontrado', 'Não achei esse lead.')
    return c.json({ lead })
  })

  rotas.post('/:id/analisar', async (c) => {
    const ownerId = c.get('ownerId')
    const id = c.req.param('id')
    const lead = await deps.repo.pegar(ownerId, id)
    if (!lead) return responderErro(c, 404, 'lead_nao_encontrado', 'Não achei esse lead.')

    // Na demonstração os leads já vêm analisados; não gasta o mapa nem a IA.
    if (c.get('anonimo')) return c.json({ lead })

    const perfil = await analise.lerPerfil(ownerId)
    if (!perfilCompleto(perfil)) {
      return responderErro(c, 422, 'perfil_incompleto', "Preencha 'Meu perfil' antes de analisar com IA.")
    }
    if (!(await analise.usarLimite(ownerId))) {
      return responderErro(c, 429, 'limite_atingido', mensagemLimite('analise', analise.agora()))
    }

    const { valores, avisoIa } = await analisarLead(lead, perfil, analise)
    const atualizado = await deps.repo.atualizar(ownerId, id, valores)
    if (!atualizado) return responderErro(c, 404, 'lead_nao_encontrado', 'Não achei esse lead.')
    return c.json(avisoIa ? { lead: atualizado, avisoIa } : { lead: atualizado })
  })

  return rotas
}

export const rotasLeads = criarRotasLeads()
