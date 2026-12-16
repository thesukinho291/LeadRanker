import { describe, expect, it } from 'vitest'
import { app } from '../../server/app'

describe('GET /api/saude', () => {
  it('responde 200 com ok, versão e hora', async () => {
    const r = await app.request('/api/saude')
    expect(r.status).toBe(200)
    const corpo = await r.json()
    expect(corpo.ok).toBe(true)
    expect(corpo.versao).toBe('2.0.0')
    expect(Number.isNaN(Date.parse(corpo.hora))).toBe(false)
  })
})
