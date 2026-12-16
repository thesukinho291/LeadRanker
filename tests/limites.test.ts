import { describe, expect, it } from 'vitest'
import { LIMITES, inicioDaHora, mensagemLimite } from '../server/limites'

describe('limites de uso', () => {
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
})
