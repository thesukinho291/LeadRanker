import { describe, expect, it } from 'vitest'
import type { LinhaCidade } from '../../server/polos/cidades.js'
import type { Publico } from '../../server/ia/publico.js'
import { montarRanking, semanaEm, selecionarPolos } from '../../server/polos/ranking.js'

const publico: Publico = { alvos: ['beleza', 'barbearia'], concorrentes: ['tatuagem'], falta_site_ajuda: true }

function cidade(nome: string, uf = 'MG', pop = 10_000, cresc = 10, com = [80, 40, 5]): LinhaCidade {
  return [nome, uf, pop, cresc, 10, com, [60, 20, 5]]
}

describe('polos da semana', () => {
  it('conta os ramos certos, elimina cidades abaixo de 100 e mede a concorrência entre as elegíveis', () => {
    const ranking = montarRanking([
      cidade('Córrego', 'MG', 10_000, 8, [80, 40, 30]),
      cidade('Extrema', 'MG', 10_000, 12),
      cidade('Média', 'MG', 10_000, 10, [80, 40, 15]),
      cidade('Pequena', 'MG', 10_000, 100, [60, 39, 0]),
    ], publico)
    expect(ranking.map((p) => [p.id, p.concorrencia])).toEqual([
      ['extrema-mg', 'baixa'], ['media-mg', 'media'], ['corrego-mg', 'alta'],
    ])
    expect(ranking[0]).toMatchObject({
      cresceu: 12, alvos: 120, semSite: 80,
      ramos: [{ chave: 'beleza', quantidade: 80 }, { chave: 'barbearia', quantidade: 40 }],
    })
  })

  it('cidade saturada fica atrás, mesmo crescendo mais', () => {
    const ranking = montarRanking([
      cidade('Saturada', 'MG', 10_000, 90, [80, 40, 60]), cidade('Calma', 'MG', 10_000, 1), cidade('Meio', 'MG', 10_000, 2, [80, 40, 15]),
    ], publico)
    expect(ranking.at(-1)).toMatchObject({ id: 'saturada-mg', concorrencia: 'alta' })
  })

  it('vira a semana à meia-noite em São Paulo', () => {
    expect(semanaEm(new Date('2026-12-21T02:59:59Z'))).toMatchObject({ inicio: '2026-12-14', fim: '2026-12-20' })
    expect(semanaEm(new Date('2026-12-21T03:00:00Z'))).toMatchObject({ inicio: '2026-12-21', fim: '2026-12-27', corte: '2026-12-21T03:00:00.000Z' })
  })

  it('avança cinco por semana e completa com cidades além das 30', () => {
    const cidades = Array.from({ length: 35 }, (_, i) => cidade('Cidade ' + i, 'MG', 10_000, 35 - i))
    const ranking = montarRanking(cidades, publico)
    const semana = semanaEm(new Date('2026-12-21T12:00:00Z'))
    const primeira = selecionarPolos(ranking, cidades, 'dono', semana, [])
    const segunda = selecionarPolos(ranking, cidades, 'dono', semanaEm(new Date('2026-12-28T12:00:00Z')), [])
    expect(primeira).toHaveLength(5)
    expect(segunda).toHaveLength(5)
    expect(segunda.some((p) => primeira.some((q) => q.id === p.id))).toBe(false)
    const usadas = ranking.slice(0, 29).map((p) => p.nome + '/MG')
    expect(selecionarPolos(ranking, cidades, 'dono', semana, usadas).map((p) => p.id))
      .toEqual(ranking.slice(29, 34).map((p) => p.id))
  })

  it('exclui só a cidade mais populosa quando o lead não tem UF, mesmo fora do ranking', () => {
    const cidades = [cidade('São João', 'SP', 20_000, 10, [1, 2, 3]), cidade('São João', 'MG'), cidade('Açu', 'RN')]
    const ranking = montarRanking(cidades, publico)
    const semana = semanaEm(new Date('2026-12-21T12:00:00Z'))
    expect(selecionarPolos(ranking, cidades, 'dono', semana, ['sao joao', 'Acu - RN']).map((p) => p.id)).toEqual(['sao-joao-mg'])
    expect(selecionarPolos(ranking, cidades, 'dono', semana, ['SÃO JOÃO, MG', 'Açu/RN'])).toEqual([])
  })
})
