import { describe, expect, it } from 'vitest'
import { Hono } from 'hono'
import { criarAutenticar } from '../../server/auth/autenticar'
import type { Ambiente } from '../../server/tipos'

function appCom(deps: Parameters<typeof criarAutenticar>[0]) {
  const app = new Hono<Ambiente>()
  app.use('*', criarAutenticar(deps))
  app.get('/eu', (c) => c.json({ ownerId: c.get('ownerId'), anonimo: c.get('anonimo') }))
  return app
}

const deps = {
  obterUsuario: async (t: string) => (t === 'jwt-bom' ? { id: 'u1', anonimo: false } : t === 'jwt-demo' ? { id: 'd1', anonimo: true } : null),
  validarChave: async (c: string) => (c === 'lr_boa' ? { ownerId: 'u1' } : null),
}

describe('autenticar', () => {
  it('sem cabeçalho responde 401', async () => {
    const r = await appCom(deps).request('/eu')
    expect(r.status).toBe(401)
    expect(await r.json()).toEqual({ erro: { codigo: 'nao_autenticado', mensagem: 'Faça login ou mande uma chave de API válida.' } })
  })
  it('token inválido responde 401', async () => {
    const r = await appCom(deps).request('/eu', { headers: { Authorization: 'Bearer jwt-ruim' } })
    expect(r.status).toBe(401)
  })
  it('token de sessão válido coloca o dono no contexto', async () => {
    const r = await appCom(deps).request('/eu', { headers: { Authorization: 'Bearer jwt-bom' } })
    expect(await r.json()).toEqual({ ownerId: 'u1', anonimo: false })
  })
  it('usuário da demonstração vem marcado como anônimo', async () => {
    const r = await appCom(deps).request('/eu', { headers: { Authorization: 'Bearer jwt-demo' } })
    expect(await r.json()).toEqual({ ownerId: 'd1', anonimo: true })
  })
  it('chave lr_ válida coloca o dono no contexto', async () => {
    const r = await appCom(deps).request('/eu', { headers: { Authorization: 'Bearer lr_boa' } })
    expect(await r.json()).toEqual({ ownerId: 'u1', anonimo: false })
  })
  it('chave lr_ inválida responde 401', async () => {
    const r = await appCom(deps).request('/eu', { headers: { Authorization: 'Bearer lr_ruim' } })
    expect(r.status).toBe(401)
  })
})
