import { beforeEach, describe, expect, it, vi } from 'vitest'
import { repositorioLeads } from '../../server/leads/repositorio'

const { daConta } = vi.hoisted(() => ({ daConta: vi.fn() }))
vi.mock('../../server/db/daConta', () => ({ daConta }))

describe('excluir leads', () => {
  let resposta: { data: unknown; error: unknown }
  const chamadas: unknown[][] = []
  beforeEach(() => {
    chamadas.length = 0
    daConta.mockReset().mockReturnValue({
      delete: (tabela: string) => ({
        in: (coluna: string, ids: string[]) => {
          chamadas.push([tabela, coluna, ids])
          return { select: async () => resposta }
        },
      }),
    })
  })

  it('apaga só os ids pedidos, só na conta do dono, e devolve os apagados', async () => {
    resposta = { data: [{ id: 'a' }], error: null }
    expect(await repositorioLeads.excluir('dono', ['a', 'b'])).toEqual(['a'])
    expect(daConta).toHaveBeenCalledWith('dono')
    expect(chamadas).toEqual([['leads', 'id', ['a', 'b']]])
  })

  it('erro do banco não passa por sucesso', async () => {
    resposta = { data: null, error: new Error('banco fora') }
    await expect(repositorioLeads.excluir('dono', ['a'])).rejects.toThrow('banco fora')
  })
})
