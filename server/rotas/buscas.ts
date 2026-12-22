// POST /api/buscas: procura empresas no mapa, dá a nota e salva como leads da conta.
import { Hono, type MiddlewareHandler } from 'hono'
import { z } from 'zod'
import { autenticar as autenticarPadrao } from '../auth/autenticar.js'
import { daConta } from '../db/daConta.js'
import { lerCorpoJson } from '../http/corpo.js'
import { responderErro } from '../http/erro.js'
import { validar } from '../http/validar.js'
import { cacheSupabase } from '../fontes/cacheSupabase.js'
import { FonteComReserva } from '../fontes/comReserva.js'
import { CidadeNaoEncontrada, FonteOpenStreetMap, MapaIndisponivel, chaveBusca, type CacheMapa } from '../fontes/openstreetmap.js'
import { FonteOverture } from '../fontes/overture.js'
import type { EmpresaBruta, FonteDeEmpresas } from '../fontes/tipos.js'
import { lerPerfil } from '../leads/analisarLead.js'
import { repositorioLeads, type Lead } from '../leads/repositorio.js'
import { salvarBusca } from '../leads/salvarBusca.js'
import { mensagemLimite, usarLimite } from '../limites.js'
import type { Ambiente } from '../tipos.js'

const pedidoBusca = z.object({
  novas: z.boolean({ error: 'Informe verdadeiro ou falso.' }).default(false),
  cidade: z.string({ error: 'Informe a cidade.' }).trim().min(2, 'A cidade precisa ter pelo menos 2 letras.').max(80, 'Cidade com no máximo 80 letras.'),
  nicho: z.string({ error: 'Informe o tipo de negócio.' }).trim().min(2, 'O tipo de negócio precisa ter pelo menos 2 letras.').max(60, 'Tipo de negócio com no máximo 60 letras.'),
  quantidade: z.number({ error: 'Precisa ser um número de 1 a 30.' }).int('Precisa ser um número inteiro.').min(1, 'O mínimo é 1.').max(30, 'O máximo é 30.'),
})

export type DepsBuscas = {
  autenticar: MiddlewareHandler<Ambiente>
  fonte: FonteDeEmpresas
  lerCacheBusca: CacheMapa['lerBusca']
  usarLimite: (ownerId: string) => Promise<boolean>
  existentes: (ownerId: string, osmIds: number[]) => Promise<Set<string>>
  lerPerfil: (ownerId: string) => Promise<{ oferta: string } | null>
  salvar: (ownerId: string, empresas: EmpresaBruta[], cidade: string, nicho: string, oferta?: string) => Promise<Lead[]>
  leadsDaDemo: (ownerId: string) => Promise<Lead[]>
  agora: () => Date
}

async function buscarExistentes(ownerId: string, osmIds: number[]) {
  const chaves = new Set<string>()
  const conta = daConta(ownerId)
  // Cada ID pode ter até três tipos. O lote fica abaixo do limite de 1.000 linhas.
  for (let inicio = 0; inicio < osmIds.length; inicio += 250) {
    const { data, error } = await conta.select('leads', 'osm_type,osm_id')
      .in('osm_id', osmIds.slice(inicio, inicio + 250))
      .overrideTypes<Array<{ osm_type: string; osm_id: number }>, { merge: false }>()
    if (error) throw error
    for (const lead of data) chaves.add(`${lead.osm_type}/${lead.osm_id}`)
  }
  return chaves
}

const chaveOsm = (empresa: EmpresaBruta) => `${empresa.osmType}/${empresa.osmId}`

function depsPadrao(): DepsBuscas {
  return {
    autenticar: autenticarPadrao,
    fonte: new FonteComReserva(new FonteOverture(), new FonteOpenStreetMap({ fetch, cache: cacheSupabase })),
    lerCacheBusca: cacheSupabase.lerBusca,
    usarLimite: (ownerId) => usarLimite(ownerId, 'busca'),
    existentes: buscarExistentes,
    lerPerfil,
    salvar: (ownerId, empresas, cidade, nicho, oferta) => salvarBusca(ownerId, empresas, cidade, nicho, { oferta }),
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
    const { cidade, nicho, quantidade, novas } = v.dados
    const ownerId = c.get('ownerId')

    if (c.get('anonimo')) {
      const leads = await deps.leadsDaDemo(ownerId)
      return c.json({ leads, restantes: 0, aviso: 'Na demonstração a busca mostra um exemplo pronto, sem consultar o mapa.' }, 201)
    }

    if (!(await deps.usarLimite(ownerId))) {
      return responderErro(c, 429, 'limite_atingido', mensagemLimite('busca', deps.agora()))
    }

    let empresas: EmpresaBruta[]
    let aviso: string | undefined
    try {
      empresas = await deps.fonte.buscar(cidade, nicho)
    } catch (erro) {
      if (erro instanceof CidadeNaoEncontrada) {
        return responderErro(c, 404, 'cidade_nao_encontrada', `Não achei a cidade '${cidade}' no mapa. Confira o nome.`)
      }
      if (!(erro instanceof MapaIndisponivel)) throw erro
      const guardada = await deps.lerCacheBusca(chaveBusca(cidade, nicho))
      if (!guardada) return responderErro(c, 502, 'mapa_indisponivel', 'O mapa está ocupado agora. Tente de novo em 1 minuto.')
      empresas = guardada.empresas
      aviso = `O mapa está ocupado agora. Mostrei o resultado guardado de ${diaMes(guardada.criadoEm)}.`
    }

    const osmIds = [...new Set(empresas.map((empresa) => empresa.osmId))]
    const jaTem = osmIds.length ? await deps.existentes(ownerId, osmIds) : new Set<string>()
    const candidatas = (novas ? empresas.filter((empresa) => !jaTem.has(chaveOsm(empresa))) : empresas).slice(0, quantidade)
    const perfil = candidatas.length ? await deps.lerPerfil(ownerId).catch(() => null) : null
    const leads = await deps.salvar(ownerId, candidatas, cidade, nicho, perfil?.oferta)
    const salvas = new Set(candidatas.map(chaveOsm))
    const restantes = empresas.map(chaveOsm).filter((chave) => !jaTem.has(chave) && !salvas.has(chave)).length
    return c.json({ leads, restantes, aviso }, 201)
  })

  return rotas
}

export const rotasBuscas = criarRotasBuscas()
