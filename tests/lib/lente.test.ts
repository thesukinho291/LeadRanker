import { describe, expect, it } from 'vitest'
import { desvio, temLente } from '../../src/lib/lente'

describe('lente do vidro', () => {
  it('não mexe no miolo nem fora da peça', () => {
    expect(desvio(100, 30, 200, 60, 26)).toEqual([0, 0])
    expect(desvio(0, 0, 200, 60, 26)).toEqual([0, 0])
  })

  it('na borda puxa para dentro, e mais forte perto da beirada', () => {
    const [esquerda] = desvio(1, 30, 200, 60, 26)
    const [direita] = desvio(199, 30, 200, 60, 26)
    expect(esquerda).toBeGreaterThan(0)
    expect(direita).toBeCloseTo(-esquerda)
    expect(desvio(10, 30, 200, 60, 26)[0]).toBeLessThan(esquerda)
    expect(desvio(100, 1, 200, 60, 26)[1]).toBeGreaterThan(0)
  })

  it('só liga em navegador que desenha a lente', () => {
    expect(temLente({ userAgentData: { brands: [{ brand: 'Chromium' }] } })).toBe(true)
    expect(temLente({})).toBe(false)
  })
})
