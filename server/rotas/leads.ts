// Rotas de leads: listar e ver um lead. Todas pedem login (token de sessão ou chave lr_).
import { Hono, type MiddlewareHandler } from 'hono'
import { z } from 'zod'
import { autenticar as autenticarPadrao } from '../auth/autenticar'
import { responderErro } from '../http/erro'
import { validar } from '../http/validar'
import { repositorioLeads, type RepositorioLeads } from '../leads/repositorio'
import type { Ambiente } from '../tipos'

const filtrosListagem = z.object({
  etapa: z.enum(['novo', 'contatado', 'respondeu', 'fechou', 'perdido'], { error: 'Use novo, contatado, respondeu, fechou ou perdido.' }).optional(),
  classificacao: z.enum(['quente', 'bom', 'medio', 'frio'], { error: 'Use quente, bom, medio ou frio.' }).optional(),
  nota_min: z.coerce.number({ error: 'Precisa ser um número de 0 a 100.' }).int('Precisa ser um número inteiro.').min(0, 'O mínimo é 0.').max(100, 'O máximo é 100.').optional(),
  enviado: z.enum(['sim', 'nao'], { error: 'Use sim ou nao.' }).optional(),
  pagina: z.coerce.number({ error: 'Precisa ser um número.' }).int('Precisa ser um número inteiro.').min(1, 'A primeira página é 1.').default(1),
})

export type DepsLeads = { autenticar: MiddlewareHandler<Ambiente>; repo: RepositorioLeads }

export function criarRotasLeads(deps: DepsLeads = { autenticar: autenticarPadrao, repo: repositorioLeads }) {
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

  return rotas
}

export const rotasLeads = criarRotasLeads()
