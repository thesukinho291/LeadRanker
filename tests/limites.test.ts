import { afterEach, describe, expect, it, vi } from 'vitest'
import { LIMITES, inicioDaHora, mensagemLimite, usarLimite, usarLimiteBuscaExterna } from '../server/limites'

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }))
vi.mock('../server/db/servico', () => ({ clienteServico: () => ({ rpc }) }))

afterEach(() => {
  rpc.mockReset()
  vi.unstubAllEnvs()
})

describe('limites de uso', () => {
  it('usa só o contador global atômico para a busca externa', async () => {
    vi.stubEnv('LIMITE_BUSCA_DIA', '')
    rpc.mockResolvedValueOnce({ data: true }).mockResolvedValueOnce({ data: false })
    const agora = new Date('2026-12-17T02:59:59Z')
    expect(await usarLimiteBuscaExterna(agora)).toBe(true)
    vi.stubEnv('LIMITE_BUSCA_DIA', '10')
    expect(await usarLimiteBuscaExterna(agora)).toBe(false)
    expect(rpc.mock.calls).toEqual([
      ['usar_limite_global', { p_tipo: 'tavily', p_dia: '2026-12-16', p_max: 30 }],
      ['usar_limite_global', { p_tipo: 'tavily', p_dia: '2026-12-16', p_max: 10 }],
    ])
  })

  it('são 10 buscas, 60 análises e 60 envios por hora', () => {
    expect(LIMITES).toEqual({ busca: 10, analise: 60, envio: 60 })
  })

  it('a janela começa na hora cheia', () => {
    expect(inicioDaHora(new Date('2026-12-16T14:37:12Z')).toISOString()).toBe('2026-12-16T14:00:00.000Z')
  })

  it('a mensagem diz quando libera, no horário de Brasília', () => {
    // 14:37 UTC = 11:37 em Brasília; libera às 12:00.
    expect(mensagemLimite('busca', new Date('2026-12-16T14:37:12Z'))).toBe(
      'Você chegou ao limite de 10 buscas por hora. Tente de novo às 12:00.',
    )
  })

  it('conta primeiro a hora da conta e usa o dia de Brasília no teto da IA', async () => {
    vi.stubEnv('LIMITE_IA_DIA', '12')
    rpc.mockResolvedValueOnce({ data: true }).mockResolvedValueOnce({ data: false })
    const agora = new Date('2026-12-17T02:59:59Z')
    expect(await usarLimite('dono', 'analise', agora)).toBe(false)
    expect(rpc).toHaveBeenNthCalledWith(1, 'usar_limite', {
      p_owner: 'dono', p_tipo: 'analise', p_janela: '2026-12-17T02:00:00.000Z', p_max: 60,
    })
    expect(rpc).toHaveBeenNthCalledWith(2, 'usar_limite_global', {
      p_tipo: 'analise', p_dia: '2026-12-16', p_max: 12,
    })
  })

  it('usa 200 quando a configuração é inválida', async () => {
    vi.stubEnv('LIMITE_IA_DIA', '2.5')
    rpc.mockResolvedValue({ data: true })
    expect(await usarLimite('dono', 'analise', new Date('2026-12-17T03:00:00Z'))).toBe(true)
    expect(rpc).toHaveBeenNthCalledWith(2, 'usar_limite_global', {
      p_tipo: 'analise', p_dia: '2026-12-17', p_max: 200,
    })
  })

  it('pula o teto global quando a conta já atingiu o limite da hora', async () => {
    rpc.mockResolvedValue({ data: false })
    expect(await usarLimite('dono', 'analise')).toBe(false)
    expect(rpc).toHaveBeenCalledTimes(1)
  })
})
