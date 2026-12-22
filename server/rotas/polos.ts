import { Hono, type MiddlewareHandler } from 'hono'
import { autenticar } from '../auth/autenticar.js'
import { daConta } from '../db/daConta.js'
import { classificarOferta, esquemaPublicoSalvo, type Publico, type PublicoSalvo } from '../ia/publico.js'
import { CIDADES } from '../polos/cidades.js'
import { MUNICIPIOS } from '../polos/municipios.js'
import { montarRanking, semanaEm, selecionarPolos } from '../polos/ranking.js'
import { CHAVES_RAMOS } from '../polos/ramos.js'
import type { Ambiente } from '../tipos.js'

type PerfilPolos = { oferta: string; publico: unknown }

export type DepsPolos = {
  autenticar: MiddlewareHandler<Ambiente>
  lerPerfil: (ownerId: string) => Promise<PerfilPolos | null>
  gravarPublico: (ownerId: string, publico: PublicoSalvo) => Promise<void>
  classificarOferta: (oferta: string) => Promise<Publico | null>
  cidadesDosLeads: (ownerId: string, corte: string) => Promise<string[]>
  agora: () => Date
}

const ramosExcluidos = ['marketing', 'software', 'grafica', 'industria', 'transporte']
const publicoGeral: Publico = {
  alvos: CHAVES_RAMOS.filter((chave) => !ramosExcluidos.includes(chave)),
  concorrentes: [],
  falta_site_ajuda: false,
}
const publicoDemo: PublicoSalvo = {
  oferta: 'Criação de sites',
  alvos: ['beleza', 'restaurante', 'saude', 'pet', 'academia', 'imobiliaria', 'hospedagem'],
  concorrentes: ['software', 'marketing'],
  falta_site_ajuda: true,
}

const padrao: DepsPolos = {
  autenticar,
  agora: () => new Date(),
  classificarOferta,
  lerPerfil: async (ownerId) => {
    const { data, error } = await daConta(ownerId).select('perfis', 'oferta,publico').maybeSingle()
      .overrideTypes<PerfilPolos, { merge: false }>()
    if (error) throw error
    return data
  },
  gravarPublico: async (ownerId, publico) => {
    // Se a oferta mudou enquanto a IA respondia, a resposta antiga não entra no perfil.
    const { error } = await daConta(ownerId).update('perfis', { publico }).eq('oferta', publico.oferta)
    if (error) throw error
  },
  cidadesDosLeads: async (ownerId, corte) => {
    const conta = daConta(ownerId)
    const cidades = new Set<string>()
    let cursor: string | undefined
    const tamanho = 1000
    do {
      const consulta = conta.select('leads', 'id,cidade').lt('criado_em', corte).order('id').limit(tamanho)
      const { data, error } = await (cursor === undefined ? consulta : consulta.gt('id', cursor))
        .overrideTypes<Array<{ id: string; cidade: string }>, { merge: false }>()
      if (error) throw error
      for (const { cidade } of data) cidades.add(cidade)
      cursor = data.length === tamanho ? data[tamanho - 1].id : undefined
    } while (cursor !== undefined)
    return [...cidades]
  },
}

async function publicoDaOferta(ownerId: string, perfil: PerfilPolos | null, deps: DepsPolos) {
  if (!perfil?.oferta.trim()) return null
  const salvo = esquemaPublicoSalvo.safeParse(perfil.publico)
  if (salvo.success && salvo.data.oferta === perfil.oferta) return salvo.data
  const classificado = await deps.classificarOferta(perfil.oferta)
  if (!classificado) return null
  const publico = { ...classificado, oferta: perfil.oferta }
  await deps.gravarPublico(ownerId, publico)
  return publico
}

export function criarRotasPolos(deps: DepsPolos = padrao) {
  const rotas = new Hono<Ambiente>()
  rotas.use('*', deps.autenticar)
  rotas.get('/', async (c) => {
    const ownerId = c.get('ownerId')
    const anonimo = c.get('anonimo')
    const semana = semanaEm(deps.agora())
    const [perfil, usadas] = await Promise.all([
      anonimo ? null : deps.lerPerfil(ownerId),
      deps.cidadesDosLeads(ownerId, semana.corte),
    ])
    const publico = anonimo ? publicoDemo : await publicoDaOferta(ownerId, perfil, deps)
    const ranking = montarRanking(CIDADES, publico ?? publicoGeral)
    return c.json({
      semana: { inicio: semana.inicio, fim: semana.fim },
      oferta: publico?.oferta ?? (perfil?.oferta.trim() ? perfil.oferta : ''),
      personalizado: !anonimo && publico !== null,
      polos: selecionarPolos(ranking, CIDADES, ownerId, semana, usadas, MUNICIPIOS),
    })
  })
  return rotas
}

export const rotasPolos = criarRotasPolos()
