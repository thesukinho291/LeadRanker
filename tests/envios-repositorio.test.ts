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
