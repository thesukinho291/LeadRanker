import { describe, expect, it } from 'vitest'
import { deveTentarDeNovo, proximaTentativa, type CodigoErroRede } from '../../server/webhook/tentativas'

describe('deveTentarDeNovo', () => {
  const casos: Array<[number | null, CodigoErroRede | null, boolean]> = [
    [null, 'timeout', true],
    [null, 'rede', true],
    [null, 'dns', false],
    [null, 'url_recusada', false],
    [null, 'redirecionamento', false],
    [408, null, true],
    [429, null, true],
    [500, null, true],
    [502, null, true],
    [503, null, true],
    [400, null, false],
    [401, null, false],
    [403, null, false],
    [404, null, false],
    [422, null, false],
  ]
  it.each(casos)('status %s, erro %s → %s', (status, erro, esperado) => {
    expect(deveTentarDeNovo(status, erro)).toBe(esperado)
  })
})

describe('proximaTentativa', () => {
  const agora = new Date('2026-12-16T15:00:00Z')
  const depois = (min: number) => new Date(agora.getTime() + min * 60_000)

  it('espera 1, 5, 15 e 60 minutos depois das tentativas 1 a 4', () => {
    expect(proximaTentativa(1, agora)).toEqual(depois(1))
    expect(proximaTentativa(2, agora)).toEqual(depois(5))
    expect(proximaTentativa(3, agora)).toEqual(depois(15))
    expect(proximaTentativa(4, agora)).toEqual(depois(60))
  })

  it('depois da 5ª tentativa desiste', () => {
    expect(proximaTentativa(5, agora)).toBeNull()
  })
})
