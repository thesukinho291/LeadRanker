// POST/GET/DELETE /api/chaves: gerar, listar e revogar chaves de API.
// A chave aparece uma vez só, na resposta do POST. Depois disso só o prefixo.
import { Hono, type MiddlewareHandler } from 'hono'
import { autenticar as autenticarPadrao } from '../auth/autenticar.js'
import { gerarChave } from '../auth/chaves.js'
import { daConta } from '../db/daConta.js'
import { responderErro } from '../http/erro.js'
import type { Ambiente } from '../tipos.js'

type ChaveListada = { id: string; prefixo: string; criado_em: string; ultimo_uso_em: string | null }

export type BancoRotasChaves = {
  criar: (ownerId: string, linha: { prefixo: string; hash: string; anonimo: boolean }) => Promise<{ id: string; criado_em: string }>
  listar: (ownerId: string) => Promise<ChaveListada[]>
  revogar: (ownerId: string, id: string) => Promise<boolean>
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const LIMITE_CHAVES_ATIVAS = 10

const bancoPadrao: BancoRotasChaves = {
  criar: async (ownerId, linha) => {
    const { data, error } = await daConta(ownerId).insert('api_chaves', [linha]).select('id, criado_em').single()
    if (error) throw error
    return data as { id: string; criado_em: string }
  },
  listar: async (ownerId) => {
    const { data, error } = await daConta(ownerId)
      .select('api_chaves', 'id, prefixo, criado_em, ultimo_uso_em')
      .is('revogada_em', null)
      .order('criado_em', { ascending: false })
    if (error) throw error
    return data as unknown as ChaveListada[]
  },
  revogar: async (ownerId, id) => {
    if (!UUID.test(id)) return false
    const { data, error } = await daConta(ownerId)
      .update('api_chaves', { revogada_em: new Date().toISOString() })
      .eq('id', id)
      .is('revogada_em', null)
      .select('id')
    if (error) throw error
    return (data ?? []).length > 0
  },
}

export function criarRotasChaves(deps: { autenticar: MiddlewareHandler<Ambiente>; banco: BancoRotasChaves } = { autenticar: autenticarPadrao, banco: bancoPadrao }) {
  const rotas = new Hono<Ambiente>()
  // Na mesma instância, cada conta espera a criação anterior antes de checar o limite.
  const criacoesPendentes = new Map<string, Promise<Response>>()
  rotas.use('*', deps.autenticar)

  rotas.post('/', async (c) => {
    const conta = c.get('ownerId')
    const criar = async () => {
      const chavesAtivas = await deps.banco.listar(conta)
      if (chavesAtivas.length >= LIMITE_CHAVES_ATIVAS) {
        return responderErro(c, 409, 'limite_chaves_ativas', 'Revogue uma chave de API antes de criar outra.')
      }
      const { chave, prefixo, hash } = gerarChave()
      const criada = await deps.banco.criar(conta, { prefixo, hash, anonimo: c.get('anonimo') })
      return c.json({ id: criada.id, chave, prefixo, criado_em: criada.criado_em }, 201)
    }

    const anterior = criacoesPendentes.get(conta)
    const atual = anterior ? anterior.then(criar, criar) : criar()
    criacoesPendentes.set(conta, atual)
    try {
      return await atual
    } finally {
      if (criacoesPendentes.get(conta) === atual) criacoesPendentes.delete(conta)
    }
  })

  rotas.get('/', async (c) => c.json({ chaves: await deps.banco.listar(c.get('ownerId')) }))

  rotas.delete('/:id', async (c) => {
    const revogada = await deps.banco.revogar(c.get('ownerId'), c.req.param('id'))
    if (!revogada) return responderErro(c, 404, 'chave_nao_encontrada', 'Não achei essa chave.')
    return c.body(null, 204)
  })

  return rotas
}

export const rotasChaves = criarRotasChaves()
