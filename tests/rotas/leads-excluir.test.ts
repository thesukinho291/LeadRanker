import { describe, expect, it } from 'vitest'
import { Hono } from 'hono'
import { criarAutenticar } from '../../server/auth/autenticar'
import type { RepositorioLeads } from '../../server/leads/repositorio'
import { criarRotasLeads } from '../../server/rotas/leads'
import type { Ambiente } from '../../server/tipos'

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const autenticar = criarAutenticar({
  obterUsuario: async (t) => (t === 'jwt-bom' ? { id: 'u1', anonimo: false } : null),
  validarChave: async () => null,
})

function montar(daConta: string[]) {
  const pedidos: Array<[string, string[]]> = []
  const repo: RepositorioLeads = {
    contar: async () => { throw new Error('contar fora do cenário') },
    listar: async () => ({ leads: [], total: 0 }),
    pegar: async () => null,
    atualizar: async () => null,
    excluir: async (dono, ids) => {
      pedidos.push([dono, ids])
      return ids.filter((i) => daConta.includes(i))
    },
  }
  const app = new Hono<Ambiente>()
  app.route('/leads', criarRotasLeads({ autenticar, repo }))
  const excluir = (corpo: unknown, token = 'jwt-bom') => app.request('/leads/excluir', {
    method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(corpo),
  })
  return { excluir, pedidos }
}

describe('POST /leads/excluir', () => {
  it('exclui os leads da conta e diz quais foram', async () => {
    const { excluir, pedidos } = montar([id(1), id(2)])
    const r = await excluir({ lead_ids: [id(1), id(2), id(1), id(9)] })
    expect(r.status).toBe(200)
    expect(await r.json()).toEqual({ excluidos: [id(1), id(2)] })
    expect(pedidos).toEqual([['u1', [id(1), id(2), id(9)]]])
  })

  it('responde 404 se nenhum lead é da conta', async () => {
    expect((await montar([]).excluir({ lead_ids: [id(1)] })).status).toBe(404)
  })

  it.each([
    ['lista vazia', { lead_ids: [] }],
    ['sem lista', {}],
    ['id inválido', { lead_ids: ['todos'] }],
    ['mais de 50', { lead_ids: Array.from({ length: 51 }, (_, i) => id(i)) }],
    ['campo desconhecido', { lead_ids: [id(1)], todos: true }],
  ])('recusa %s sem excluir nada', async (_nome, corpo) => {
    const { excluir, pedidos } = montar([id(1)])
    expect((await excluir(corpo)).status).toBe(400)
    expect(pedidos).toEqual([])
  })

  it('sem login não exclui', async () => {
    const { excluir, pedidos } = montar([id(1)])
    expect((await excluir({ lead_ids: [id(1)] }, 'ruim')).status).toBe(401)
    expect(pedidos).toEqual([])
  })
})
