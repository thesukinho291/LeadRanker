import { describe, expect, it } from 'vitest'
import { temaInicial } from '../../src/lib/tema'

describe('temaInicial', () => {
  it('sem escolha guardada, segue o computador', () => {
    expect(temaInicial(null, true)).toBe('escuro')
    expect(temaInicial(null, false)).toBe('claro')
  })

  it('a escolha da pessoa vale mais que a do computador', () => {
    expect(temaInicial('claro', true)).toBe('claro')
    expect(temaInicial('escuro', false)).toBe('escuro')
  })

  it('valor estranho guardado é ignorado', () => {
    expect(temaInicial('roxo', false)).toBe('claro')
  })
})
