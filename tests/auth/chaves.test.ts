import { describe, expect, it } from 'vitest'
import { Hono } from 'hono'
import { criarAutenticar } from '../../server/auth/autenticar'
import { gerarChave, hashDaChave, validarChave, type BancoChaves, type ChaveGuardada } from '../../server/auth/chaves'
import type { Ambiente } from '../../server/tipos'

function bancoFalso(linhas: ChaveGuardada[]) {
  const usos: string[] = []
  const banco: BancoChaves = {
    porHash: async (hash) => linhas.find((l) => l.hash === hash) ?? null,
    marcarUso: async (id) => {
      usos.push(id)
    },
  }
  return { banco, usos }
}

describe('gerarChave', () => {
  it('começa com lr_, o prefixo são os 8 primeiros depois do lr_ e só o hash é guardado', () => {
    const { chave, prefixo, hash } = gerarChave()
    expect(chave).toMatch(/^lr_[A-Za-z0-9_-]{43}$/)
    expect(prefixo).toBe(chave.slice(3, 11))
    expect(hash).toMatch(/^[0-9a-f]{64}$/)
    expect(hash).not.toBe(chave)
    expect(hash).toBe(hashDaChave(chave))
  })

  it('duas chaves geradas nunca são iguais', () => {
    expect(gerarChave().chave).not.toBe(gerarChave().chave)
  })
})

describe('validarChave', () => {
  const { chave, hash } = gerarChave()

  it('chave válida devolve o dono e marca o uso', async () => {
    const { banco, usos } = bancoFalso([{ id: 'k1', owner_id: 'u1', hash, revogada_em: null, anonimo: false }])
    expect(await validarChave(chave, banco)).toEqual({ ownerId: 'u1', anonimo: false })
    expect(usos).toEqual(['k1'])
  })

  it('chave revogada não vale', async () => {
    const { banco } = bancoFalso([{ id: 'k1', owner_id: 'u1', hash, revogada_em: '2026-12-16T10:00:00Z', anonimo: false }])
    expect(await validarChave(chave, banco)).toBeNull()
  })

  it('chave com uma letra trocada não vale', async () => {
    const { banco } = bancoFalso([{ id: 'k1', owner_id: 'u1', hash, revogada_em: null, anonimo: false }])
    const trocada = chave.slice(0, -1) + (chave.endsWith('A') ? 'B' : 'A')
    expect(await validarChave(trocada, banco)).toBeNull()
  })
})

describe('autenticar com chave lr_', () => {
  const { chave, hash } = gerarChave()

  function app(anonimo: boolean) {
    const { banco } = bancoFalso([{ id: 'k1', owner_id: 'dono-1', hash, revogada_em: null, anonimo }])
    const autenticar = criarAutenticar({ obterUsuario: async () => null, validarChave: (k) => validarChave(k, banco) })
    const a = new Hono<Ambiente>()
    a.use('*', autenticar)
    a.get('/quem', (c) => c.json({ ownerId: c.get('ownerId'), anonimo: c.get('anonimo') }))
    return a
  }

  it('a chave identifica o dono', async () => {
    const r = await app(false).request('/quem', { headers: { Authorization: `Bearer ${chave}` } })
    expect(r.status).toBe(200)
    expect(await r.json()).toEqual({ ownerId: 'dono-1', anonimo: false })
  })

  it('chave criada na demonstração continua sendo da demonstração', async () => {
    const r = await app(true).request('/quem', { headers: { Authorization: `Bearer ${chave}` } })
    expect(await r.json()).toEqual({ ownerId: 'dono-1', anonimo: true })
  })

  it('chave desconhecida dá 401', async () => {
    const r = await app(false).request('/quem', { headers: { Authorization: 'Bearer lr_naoexiste' } })
    expect(r.status).toBe(401)
  })
})
