// POST /api/buscas: procura empresas no mapa, dá a nota e salva como leads da conta.
import { Hono, type MiddlewareHandler } from 'hono'
import { z } from 'zod'
import { autenticar as autenticarPadrao } from '../auth/autenticar.js'
import { lerCorpoJson } from '../http/corpo.js'
import { responderErro } from '../http/erro.js'
import { validar } from '../http/validar.js'
import { cacheSupabase } from '../fontes/cacheSupabase.js'
import { CidadeNaoEncontrada, FonteOpenStreetMap, MapaIndisponivel, chaveBusca, type CacheMapa } from '../fontes/openstreetmap.js'
import type { EmpresaBruta, FonteDeEmpresas } from '../fontes/tipos.js'
import { repositorioLeads, type Lead } from '../leads/repositorio.js'
import { salvarBusca } from '../leads/salvarBusca.js'
import { mensagemLimite, usarLimite } from '../limites.js'
import type { Ambiente } from '../tipos.js'

const pedidoBusca = z.object({
  cidade: z.string({ error: 'Informe a cidade.' }).trim().min(2, 'A cidade precisa ter pelo menos 2 letras.').max(80, 'Cidade com no máximo 80 letras.'),
  nicho: z.string({ error: 'Informe o tipo de negócio.' }).trim().min(2, 'O tipo de negócio precisa ter pelo menos 2 letras.').max(60, 'Tipo de negócio com no máximo 60 letras.'),
  quantidade: z.number({ error: 'Precisa ser um número de 1 a 30.' }).int('Precisa ser um número inteiro.').min(1, 'O mínimo é 1.').max(30, 'O máximo é 30.'),
})

export type DepsBuscas = {
  autenticar: MiddlewareHandler<Ambiente>
  fonte: FonteDeEmpresas
  lerCacheBusca: CacheMapa['lerBusca']
  usarLimite: (ownerId: string) => Promise<boolean>
  salvar: (ownerId: string, empresas: EmpresaBruta[], cidade: string, nicho: string) => Promise<Lead[]>
  leadsDaDemo: (ownerId: string) => Promise<Lead[]>
  agora: () => Date
}

function depsPadrao(): DepsBuscas {
  return {
    autenticar: autenticarPadrao,
    fonte: new FonteOpenStreetMap({ fetch, cache: cacheSupabase }),
    lerCacheBusca: cacheSupabase.lerBusca,
    usarLimite: (ownerId) => usarLimite(ownerId, 'busca'),
    salvar: (ownerId, empresas, cidade, nicho) => salvarBusca(ownerId, empresas, cidade, nicho),
    leadsDaDemo: async (ownerId) => (await repositorioLeads.listar(ownerId, { pagina: 1 })).leads,
    agora: () => new Date(),
  }
}

const diaMes = (ms: number) => new Date(ms).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit' })

export function criarRotasBuscas(deps: DepsBuscas = depsPadrao()) {
  const rotas = new Hono<Ambiente>()
  rotas.use('*', deps.autenticar)

  rotas.post('/', async (c) => {
    const corpo = await lerCorpoJson(c)
    if (!corpo.ok) return corpo.resposta
    const v = validar(c, pedidoBusca, corpo.dados)
    if (!v.ok) return v.resposta
    const { cidade, nicho, quantidade } = v.dados
    const ownerId = c.get('ownerId')

    if (c.get('anonimo')) {
      const leads = await deps.leadsDaDemo(ownerId)
      return c.json({ leads, aviso: 'Na demonstração a busca mostra um exemplo pronto, sem consultar o mapa.' }, 201)
    }

    if (!(await deps.usarLimite(ownerId))) {
      return responderErro(c, 429, 'limite_atingido', mensagemLimite('busca', deps.agora()))
    }

    let empresas: EmpresaBruta[]
    let aviso: string | undefined
    try {
      empresas = await deps.fonte.buscar(cidade, nicho, quantidade)
    } catch (erro) {
      if (erro instanceof CidadeNaoEncontrada) {
        return responderErro(c, 404, 'cidade_nao_encontrada', `Não achei a cidade '${cidade}' no mapa. Confira o nome.`)
      }
      if (!(erro instanceof MapaIndisponivel)) throw erro
      const guardada = await deps.lerCacheBusca(chaveBusca(cidade, nicho))
      if (!guardada) return responderErro(c, 502, 'mapa_indisponivel', 'O mapa está ocupado agora. Tente de novo em 1 minuto.')
      empresas = guardada.empresas.slice(0, quantidade)
      aviso = `O mapa está ocupado agora. Mostrei o resultado guardado de ${diaMes(guardada.criadoEm)}.`
    }

    const leads = await deps.salvar(ownerId, empresas, cidade, nicho)
    return c.json(aviso ? { leads, aviso } : { leads }, 201)
  })

  return rotas
}

export const rotasBuscas = criarRotasBuscas()
