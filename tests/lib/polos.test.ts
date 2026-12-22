import { describe, expect, it } from 'vitest'
import {
  formatarInteiro,
  formatarPorcentagem,
  lerBuscaDaUrl,
  linkBuscaPolo,
  textoConcorrencia,
  textoPeriodo,
} from '../../src/lib/polos'

describe('textoPeriodo', () => {
  it('formata semana dentro do mesmo mês', () => {
    expect(textoPeriodo({ inicio: '2026-12-21', fim: '2026-12-27' })).toBe('de 21 a 27 de dezembro')
  })

  it('remove zero à esquerda nos dias', () => {
    expect(textoPeriodo({ inicio: '2026-03-02', fim: '2026-03-08' })).toBe('de 2 a 8 de março')
  })

  it('formata semana que muda de mês', () => {
    expect(textoPeriodo({ inicio: '2026-11-30', fim: '2026-12-06' })).toBe('de 30 de novembro a 6 de dezembro')
  })

  it('formata semana que muda de ano', () => {
    expect(textoPeriodo({ inicio: '2026-12-28', fim: '2027-01-03' })).toBe('de 28 de dezembro a 3 de janeiro')
  })

  it('trata início e fim no mesmo dia', () => {
    expect(textoPeriodo({ inicio: '2026-12-21', fim: '2026-12-21' })).toBe('em 21 de dezembro')
  })

  it('devolve vazio quando a data é inválida ou ausente', () => {
    expect(textoPeriodo(null)).toBe('')
    expect(textoPeriodo(undefined)).toBe('')
    expect(textoPeriodo({ inicio: '2026-02-30', fim: '2026-03-05' })).toBe('')
    expect(textoPeriodo({ inicio: 'invalido', fim: '2026-12-27' })).toBe('')
  })
})

describe('formatarPorcentagem', () => {
  it('usa vírgula decimal com uma casa', () => {
    expect(formatarPorcentagem(27.5)).toBe('27,5%')
    expect(formatarPorcentagem(12.34)).toBe('12,3%')
    expect(formatarPorcentagem(12.36)).toBe('12,4%')
  })

  it('omite ,0 quando o valor arredondado é inteiro', () => {
    expect(formatarPorcentagem(27)).toBe('27%')
    expect(formatarPorcentagem(27.02)).toBe('27%')
    expect(formatarPorcentagem(0)).toBe('0%')
  })

  it('devolve vazio para valores não finitos', () => {
    expect(formatarPorcentagem(Number.NaN)).toBe('')
    expect(formatarPorcentagem(Number.POSITIVE_INFINITY)).toBe('')
  })
})

describe('textoConcorrencia', () => {
  it('traduz os três níveis corretamente', () => {
    expect(textoConcorrencia('baixa')).toBe('Pouca concorrência')
    expect(textoConcorrencia('media')).toBe('Concorrência média')
    expect(textoConcorrencia('alta')).toBe('Muita concorrência')
  })

  it('devolve vazio quando não informado', () => {
    expect(textoConcorrencia(null)).toBe('')
    expect(textoConcorrencia(undefined)).toBe('')
  })
})

describe('formatarInteiro', () => {
  it('formata números inteiros em português', () => {
    expect(formatarInteiro(293)).toBe('293')
    expect(formatarInteiro(1293)).toBe('1.293')
    expect(formatarInteiro(Number.NaN)).toBe('0')
  })
})

describe('linkBuscaPolo', () => {
  it('monta o endereço de busca com ramo e cidade codificados', () => {
    expect(linkBuscaPolo('Beleza', 'Extrema', 'MG')).toBe('/buscar?ramo=Beleza&cidade=Extrema%2C%20MG')
  })

  it('codifica acentos, espaços e caracteres especiais', () => {
    expect(linkBuscaPolo('Salão de beleza', 'São José dos Campos', 'SP')).toBe(
      '/buscar?ramo=Sal%C3%A3o%20de%20beleza&cidade=S%C3%A3o%20Jos%C3%A9%20dos%20Campos%2C%20SP',
    )
  })

  it('funciona mesmo sem UF', () => {
    expect(linkBuscaPolo('Padaria', 'Sorocaba', '')).toBe('/buscar?ramo=Padaria&cidade=Sorocaba')
  })
})

describe('lerBuscaDaUrl', () => {
  it('lê ramo e cidade válidos limpando espaços', () => {
    const params = new URLSearchParams('ramo=%20Beleza%20&cidade=%20Extrema%2C%20MG%20')
    expect(lerBuscaDaUrl(params)).toEqual({ ramo: 'Beleza', cidade: 'Extrema, MG' })
  })

  it('ignora quando falta ramo ou cidade', () => {
    expect(lerBuscaDaUrl(new URLSearchParams('ramo=Beleza'))).toBeNull()
    expect(lerBuscaDaUrl(new URLSearchParams('cidade=Extrema, MG'))).toBeNull()
    expect(lerBuscaDaUrl(new URLSearchParams('ramo=%20&cidade=Extrema'))).toBeNull()
  })

  it('aceita exatamente nos limites de 60 e 80 letras', () => {
    const params = new URLSearchParams({ ramo: 'a'.repeat(60), cidade: 'b'.repeat(80) })
    expect(lerBuscaDaUrl(params)).toEqual({ ramo: 'a'.repeat(60), cidade: 'b'.repeat(80) })
  })

  it('ignora quando ramo passa de 60 letras ou cidade passa de 80', () => {
    expect(lerBuscaDaUrl(new URLSearchParams({ ramo: 'a'.repeat(61), cidade: 'Extrema, MG' }))).toBeNull()
    expect(lerBuscaDaUrl(new URLSearchParams({ ramo: 'Beleza', cidade: 'b'.repeat(81) }))).toBeNull()
  })
})
