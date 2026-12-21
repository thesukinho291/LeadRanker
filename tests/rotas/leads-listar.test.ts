import { describe, expect, it } from 'vitest'
import { Hono } from 'hono'
import { criarAutenticar } from '../../server/auth/autenticar'
import { criarRotasLeads } from '../../server/rotas/leads'
import type { FiltrosLeads, RepositorioLeads } from '../../server/leads/repositorio'
import type { Ambiente } from '../../server/tipos'

const autenticar = criarAutenticar({
  obterUsuario: async (t) => (t === 'jwt-bom' ? { id: 'u1', anonimo: false } : null),
  validarChave: async () => null,
})

function montar() {
  const chamadas: Array<{ ownerId: string; filtros: FiltrosLeads }> = []
  const repo: RepositorioLeads = {
    listar: async (ownerId, filtros) => {
      chamadas.push({ ownerId, filtros })
      return { leads: [{ id: 'l1', nome: 'Padaria', nota: 80 }], total: 1 }
    },
    pegar: async (ownerId, id) => (ownerId === 'u1' && id === 'l1' ? { id: 'l1', nome: 'Padaria', nota: 80 } : null),
    atualizar: async () => null,
    excluir: async () => [],
  }
  const app = new Hono<Ambiente>()
  app.route('/leads', criarRotasLeads({ autenticar, repo }))
  return { app, chamadas }
}

const comToken = { headers: { Authorization: 'Bearer jwt-bom' } }

describe('GET /leads', () => {
  it('sem token responde 401', async () => {
    const r = await montar().app.request('/leads')
    expect(r.status).toBe(401)
  })

  it('lista os leads da conta, na página 1 por padrão', async () => {
    const { app, chamadas } = montar()
    const r = await app.request('/leads', comToken)
    expect(r.status).toBe(200)
    expect(await r.json()).toEqual({ leads: [{ id: 'l1', nome: 'Padaria', nota: 80 }], pagina: 1, total: 1 })
    expect(chamadas[0]).toEqual({ ownerId: 'u1', filtros: { pagina: 1 } })
  })

  it('passa os filtros para o banco', async () => {
    const { app, chamadas } = montar()
    await app.request('/leads?etapa=contatado&classificacao=quente&nota_min=70&enviado=nao&pagina=2', comToken)
    expect(chamadas[0].filtros).toEqual({ etapa: 'contatado', classificacao: 'quente', nota_min: 70, enviado: 'nao', pagina: 2 })
  })

  it('nota_min que não é número responde 400 apontando o campo', async () => {
    const r = await montar().app.request('/leads?nota_min=abc', comToken)
    expect(r.status).toBe(400)
    const corpo = await r.json()
    expect(corpo.erro.codigo).toBe('dados_invalidos')
    expect(corpo.erro.campos.nota_min).toBeTruthy()
  })

  it('etapa que não existe responde 400', async () => {
    const r = await montar().app.request('/leads?etapa=quase', comToken)
    expect(r.status).toBe(400)
    expect((await r.json()).erro.campos.etapa).toBeTruthy()
  })
})

describe('GET /leads/:id', () => {
  it('devolve o lead da conta', async () => {
    const r = await montar().app.request('/leads/l1', comToken)
    expect(r.status).toBe(200)
    expect(await r.json()).toEqual({ lead: { id: 'l1', nome: 'Padaria', nota: 80 } })
  })

  it('id que não existe responde 404', async () => {
    const r = await montar().app.request('/leads/outro', comToken)
    expect(r.status).toBe(404)
    expect(await r.json()).toEqual({ erro: { codigo: 'lead_nao_encontrado', mensagem: 'Não achei esse lead.' } })
  })
})
