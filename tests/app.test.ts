import { describe, expect, it } from 'vitest'
import { app } from '../server/app'

describe('app', () => {
  it('rota inexistente responde 404 no formato de erro', async () => {
    const r = await app.request('/api/nao-existe')
    expect(r.status).toBe(404)
    expect(await r.json()).toEqual({
      erro: { codigo: 'rota_nao_encontrada', mensagem: 'Essa rota não existe.' },
    })
  })
})
