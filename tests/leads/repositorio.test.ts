import { beforeEach, describe, expect, it, vi } from 'vitest'
import { repositorioLeads } from '../../server/leads/repositorio'

const { daConta } = vi.hoisted(() => ({ daConta: vi.fn() }))
vi.mock('../../server/db/daConta', () => ({ daConta }))

it('conta com os mesmos filtros se a página estiver além do fim', async () => {
  const consultas: unknown[][] = []
  const foraDaFaixa = { code: 'PGRST103', details: '', message: 'Requested range not satisfiable' }
  daConta.mockReset().mockReturnValue({
    select: (tabela: string, colunas: string, opcoes: unknown) => {
      if (tabela === 'envios') return { eq: async () => ({ data: [{ lead_id: 'a' }], error: null }) }
      const chamadas: unknown[] = [colunas, opcoes]
      consultas.push(chamadas)
      const consulta = {
        eq: (...args: unknown[]) => { chamadas.push(args); return consulta },
        gte: (...args: unknown[]) => { chamadas.push(args); return consulta },
        in: (...args: unknown[]) => { chamadas.push(args); return consulta },
        order: () => consulta,
        range: async () => ({ data: null, count: null, error: foraDaFaixa }),
        then: (resolver: (r: unknown) => void) => resolver({ count: 1, error: null }),
      }
      return consulta
    },
  })
  const resultado = await repositorioLeads.listar('dono', { pagina: 99999999, etapa: 'novo', nota_min: 60, enviado: 'sim' })
  expect(resultado).toEqual({ leads: [], total: 1 })
  expect(consultas[1]?.slice(2)).toEqual(consultas[0]?.slice(2))
  expect(consultas[1]?.[1]).toEqual({ count: 'exact', head: true })
})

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
