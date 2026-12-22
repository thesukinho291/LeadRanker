import { describe, expect, it } from 'vitest'
import { Hono } from 'hono'
import { criarAutenticar } from '../../server/auth/autenticar'
import { criarRotasChaves, type BancoRotasChaves } from '../../server/rotas/chaves'
import type { Ambiente } from '../../server/tipos'

const autenticar = criarAutenticar({
  obterUsuario: async (t) => (t === 'dono' ? { id: 'u1', anonimo: false } : t === 'visitante' ? { id: 'a1', anonimo: true } : null),
  validarChave: async () => null,
})

type Linha = { id: string; owner_id: string; prefixo: string; hash: string; anonimo: boolean; criado_em: string; ultimo_uso_em: string | null; revogada_em: string | null }

function montar() {
  const linhas: Linha[] = []
  const banco: BancoRotasChaves = {
    criar: async (ownerId, l) => {
      const nova = { id: `k${linhas.length + 1}`, owner_id: ownerId, ...l, criado_em: '2026-12-16T12:00:00Z', ultimo_uso_em: null, revogada_em: null }
      linhas.push(nova)
      return { id: nova.id, criado_em: nova.criado_em }
    },
    listar: async (ownerId) =>
      linhas
        .filter((l) => l.owner_id === ownerId && !l.revogada_em)
        .map(({ id, prefixo, criado_em, ultimo_uso_em }) => ({ id, prefixo, criado_em, ultimo_uso_em })),
    revogar: async (ownerId, id) => {
      const l = linhas.find((x) => x.id === id && x.owner_id === ownerId && !x.revogada_em)
      if (!l) return false
      l.revogada_em = '2026-12-16T13:00:00Z'
      return true
    },
  }
  const app = new Hono<Ambiente>()
  app.route('/chaves', criarRotasChaves({ autenticar, banco }))
  return { app, linhas }
}

const comoDono = { Authorization: 'Bearer dono' }

describe('/chaves', () => {
  it('POST cria a chave, mostra ela uma vez e guarda só o hash', async () => {
    const { app, linhas } = montar()
    const r = await app.request('/chaves', { method: 'POST', headers: comoDono })
    expect(r.status).toBe(201)
    const corpo = await r.json()
    expect(corpo.chave).toMatch(/^lr_/)
    expect(corpo.prefixo).toBe(corpo.chave.slice(3, 11))
    expect(linhas[0].hash).not.toBe(corpo.chave)
    expect(JSON.stringify(linhas)).not.toContain(corpo.chave)
    expect(linhas[0].anonimo).toBe(false)
  })

  it('chave criada pelo visitante da demonstração fica marcada como da demonstração', async () => {
    const { app, linhas } = montar()
    await app.request('/chaves', { method: 'POST', headers: { Authorization: 'Bearer visitante' } })
    expect(linhas[0].anonimo).toBe(true)
  })

  it('GET lista as chaves sem mostrar a chave nem o hash', async () => {
    const { app } = montar()
    await app.request('/chaves', { method: 'POST', headers: comoDono })
    const r = await app.request('/chaves', { headers: comoDono })
    expect(r.status).toBe(200)
    const { chaves } = await r.json()
    expect(chaves).toHaveLength(1)
    expect(Object.keys(chaves[0]).sort()).toEqual(['criado_em', 'id', 'prefixo', 'ultimo_uso_em'])
  })

  it('limita a dez chaves ativas por conta e libera vaga ao revogar', async () => {
    const { app, linhas } = montar()
    const criar = (headers = comoDono) => app.request('/chaves', { method: 'POST', headers })
    const respostas = await Promise.all(Array.from({ length: 11 }, () => criar()))
    expect(respostas.filter((r) => r.status === 201)).toHaveLength(10)
    const bloqueada = respostas.find((r) => r.status === 409)
    expect((await bloqueada?.json()).erro.mensagem).toMatch(/revogue/i)
    expect(linhas).toHaveLength(10)
    expect((await criar({ Authorization: 'Bearer visitante' })).status).toBe(201)
    expect((await app.request('/chaves/k1', { method: 'DELETE', headers: comoDono })).status).toBe(204)
    expect((await criar()).status).toBe(201)
  })

  it('DELETE revoga (204) e a chave some da lista', async () => {
    const { app } = montar()
    await app.request('/chaves', { method: 'POST', headers: comoDono })
    const r = await app.request('/chaves/k1', { method: 'DELETE', headers: comoDono })
    expect(r.status).toBe(204)
    const { chaves } = await (await app.request('/chaves', { headers: comoDono })).json()
    expect(chaves).toEqual([])
  })

  it('DELETE de chave que não existe dá 404', async () => {
    const r = await montar().app.request('/chaves/k9', { method: 'DELETE', headers: comoDono })
    expect(r.status).toBe(404)
    expect((await r.json()).erro.codigo).toBe('chave_nao_encontrada')
  })

  it('sem login dá 401', async () => {
    const r = await montar().app.request('/chaves', { method: 'POST' })
    expect(r.status).toBe(401)
  })
})
