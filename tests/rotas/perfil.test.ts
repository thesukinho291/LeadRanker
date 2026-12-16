import { describe, expect, it } from 'vitest'
import { Hono } from 'hono'
import { criarAutenticar } from '../../server/auth/autenticar'
import { criarRotasPerfil } from '../../server/rotas/perfil'
import type { Perfil } from '../../server/ia/instrucao'
import type { Ambiente } from '../../server/tipos'

const autenticar = criarAutenticar({
  obterUsuario: async (t) => (t === 'jwt-bom' ? { id: 'u1', anonimo: false } : null),
  validarChave: async () => null,
})

function montar(inicial: Perfil | null = null) {
  const banco = new Map<string, Perfil>()
  if (inicial) banco.set('u1', inicial)
  const app = new Hono<Ambiente>()
  app.route('/perfil', criarRotasPerfil({
    autenticar,
    ler: async (ownerId) => banco.get(ownerId) ?? null,
    gravar: async (ownerId, p) => { banco.set(ownerId, p) },
  }))
  return { app, banco }
}

const auth = { Authorization: 'Bearer jwt-bom' }
const valido: Perfil = { nome: 'Mario', empresa: 'PachBann', oferta: 'sites para negócios locais', cidade: 'Sorocaba', exemplosTexto: '' }

describe('/perfil', () => {
  it('sem perfil salvo devolve os campos vazios', async () => {
    const r = await montar().app.request('/perfil', { headers: auth })
    expect(r.status).toBe(200)
    expect(await r.json()).toEqual({ perfil: { nome: '', empresa: '', oferta: '', cidade: '', exemplosTexto: '' } })
  })

  it('PUT salva e devolve o perfil', async () => {
    const { app, banco } = montar()
    const r = await app.request('/perfil', { method: 'PUT', headers: { ...auth, 'Content-Type': 'application/json' }, body: JSON.stringify(valido) })
    expect(r.status).toBe(200)
    expect(await r.json()).toEqual({ perfil: valido })
    expect(banco.get('u1')).toEqual(valido)
  })

  it('PUT sem nome e com oferta curta responde 400 nos dois campos', async () => {
    const r = await montar().app.request('/perfil', {
      method: 'PUT', headers: { ...auth, 'Content-Type': 'application/json' }, body: JSON.stringify({ ...valido, nome: '', oferta: 'ab' }),
    })
    expect(r.status).toBe(400)
    const campos = (await r.json()).erro.campos
    expect(campos.nome).toBeTruthy()
    expect(campos.oferta).toBeTruthy()
  })

  it('sem login responde 401', async () => {
    expect((await montar().app.request('/perfil')).status).toBe(401)
  })
})
