// O reenvio só pode pegar o envio que ninguém está entregando agora.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { repositorioEnvios } from '../server/envios/repositorio'

const { daConta } = vi.hoisted(() => ({ daConta: vi.fn() }))
vi.mock('../server/db/daConta', () => ({ daConta }))

let linhas: unknown[]
let statusAtual: string
let filtroOr: string

beforeEach(() => {
  filtroOr = ''
  const consulta = {
    eq: () => consulta,
    neq: () => consulta,
    or: (f: string) => {
      filtroOr = f
      return consulta
    },
    select: async () => ({ data: linhas, error: null }),
    maybeSingle: async () => ({ data: { status: statusAtual }, error: null }),
  }
  daConta.mockReturnValue({ update: () => consulta, select: () => consulta })
})

describe('criar envios', () => {
  it('usa a mesma chave por conta e lead e o banco só devolve os novos', async () => {
    const gravados = new Set<string>()
    const upsert = vi.fn((_tabela: string, linhas: Array<{ id: string; lead_id: string }>) => ({
      select: async () => {
        const novos = linhas.filter((l) => !gravados.has(l.id))
        for (const l of novos) gravados.add(l.id)
        return { data: novos, error: null }
      },
    }))
    daConta.mockReturnValue({ upsert })
    const primeiro = await repositorioEnvios.criar('dono', ['a'], false)
    const seguintes = await repositorioEnvios.criar('dono', ['a', 'b'], false)
    const outraConta = await repositorioEnvios.criar('outro', ['a'], false)

    expect(upsert).toHaveBeenCalledWith('envios', expect.any(Array), 'id', { ignoreDuplicates: true })
    expect(primeiro.novos[0].id).toMatch(/^[\da-f]{8}-[\da-f]{4}-8[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/)
    expect(seguintes.repetidos).toEqual([{ id: primeiro.novos[0].id, lead_id: 'a' }])
    expect(seguintes.novos.map((e) => e.lead_id)).toEqual(['b'])
    expect(outraConta.novos[0].id).not.toBe(primeiro.novos[0].id)
  })

  it('com forçar deixa o banco gerar uma chave nova', async () => {
    const insert = vi.fn(() => ({ select: async () => ({ data: [{ id: 'aleatorio', lead_id: 'a' }], error: null }) }))
    daConta.mockReturnValue({ insert })
    expect(await repositorioEnvios.criar('dono', ['a'], true)).toEqual({
      novos: [{ id: 'aleatorio', lead_id: 'a' }], repetidos: [],
    })
    expect(insert).toHaveBeenCalledWith('envios', [{ lead_id: 'a', status: 'pendente' }])
  })
})

describe('liberarParaReenvio', () => {
  it('só aceita pendente que está parado há mais de 5 minutos', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-21T12:00:00Z') })
    linhas = [{ id: 'e1' }]
    expect(await repositorioEnvios.liberarParaReenvio('dono', 'e1')).toBe('ok')
    expect(filtroOr).toBe('status.neq.pendente,reservado_em.lt.2026-12-21T11:55:00.000Z')
    vi.useRealTimers()
  })

  it('sem linha alterada, diz se já foi entregue ou se está em andamento', async () => {
    linhas = []
    statusAtual = 'pendente'
    expect(await repositorioEnvios.liberarParaReenvio('dono', 'e1')).toBe('em_andamento')
    statusAtual = 'enviado'
    expect(await repositorioEnvios.liberarParaReenvio('dono', 'e1')).toBe('ja_entregue')
  })
})
