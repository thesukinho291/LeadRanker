import { afterEach, describe, expect, it } from 'vitest'
import { esquecerRascunho, guardarRascunho, lerRascunho, marcarFalha, temRascunho } from '../../src/lib/rascunhos'

afterEach(() => {
  for (const id of ['a', 'b']) esquecerRascunho(id)
})

describe('rascunhos de mensagem', () => {
  it('guarda por empresa, sem misturar', () => {
    guardarRascunho('a', 'oi padaria')
    guardarRascunho('b', 'oi oficina')
    expect(lerRascunho('a')).toEqual({ texto: 'oi padaria', falhou: false })
    expect(lerRascunho('b')?.texto).toBe('oi oficina')
  })

  it('salvou: some', () => {
    guardarRascunho('a', 'oi')
    esquecerRascunho('a', 'oi')
    expect(lerRascunho('a')).toBeUndefined()
    expect(temRascunho()).toBe(false)
  })

  it('a confirmação de um texto antigo não apaga o texto mais novo', () => {
    guardarRascunho('a', 'primeiro')
    guardarRascunho('a', 'segundo')
    esquecerRascunho('a', 'primeiro')
    expect(lerRascunho('a')?.texto).toBe('segundo')
  })

  it('marca a falha e diz se ela vale para o texto atual', () => {
    guardarRascunho('a', 'segundo')
    expect(marcarFalha('a', 'primeiro')).toBe(false)
    expect(lerRascunho('a')?.falhou).toBe(false)
    expect(marcarFalha('a', 'segundo')).toBe(true)
    expect(lerRascunho('a')).toEqual({ texto: 'segundo', falhou: true })
  })

  it('enquanto houver texto sem confirmação, avisa antes de fechar a página', () => {
    expect(temRascunho()).toBe(false)
    guardarRascunho('b', 'oi')
    expect(temRascunho()).toBe(true)
  })
})
