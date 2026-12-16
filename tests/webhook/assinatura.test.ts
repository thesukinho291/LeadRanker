import { createHmac } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { assinar, conferirAssinatura } from '../../server/webhook/assinatura'

const corpo = '{"a":1}'
const ts = 1700000000

describe('assinar', () => {
  it('é HMAC-SHA256 de "timestamp.corpo" com o segredo, em hex, com o prefixo sha256=', () => {
    const esperado = 'sha256=' + createHmac('sha256', 'segredo').update(`${ts}.${corpo}`).digest('hex')
    expect(assinar('segredo', ts, corpo)).toBe(esperado)
  })
})

describe('conferirAssinatura', () => {
  const certa = assinar('segredo', ts, corpo)

  it('assinatura certa, dentro de 5 minutos: ok', () => {
    expect(conferirAssinatura('segredo', ts, corpo, certa, ts + 100)).toBe('ok')
  })

  it('corpo alterado no caminho: invalida', () => {
    expect(conferirAssinatura('segredo', ts, '{"a":2}', certa, ts)).toBe('invalida')
  })

  it('segredo diferente: invalida', () => {
    expect(conferirAssinatura('outro', ts, corpo, certa, ts)).toBe('invalida')
  })

  it('timestamp trocado sem assinar de novo: invalida', () => {
    expect(conferirAssinatura('segredo', ts + 1, corpo, certa, ts)).toBe('invalida')
  })

  it('assinatura certa, mas de mais de 5 minutos atrás: expirada', () => {
    expect(conferirAssinatura('segredo', ts, corpo, certa, ts + 301)).toBe('expirada')
  })

  it('assinatura vazia ou cortada: invalida, sem quebrar', () => {
    expect(conferirAssinatura('segredo', ts, corpo, '', ts)).toBe('invalida')
    expect(conferirAssinatura('segredo', ts, corpo, certa.slice(0, 20), ts)).toBe('invalida')
  })
})
