import { describe, expect, it, vi } from 'vitest'
import { Hono } from 'hono'
import { criarAutenticar } from '../../server/auth/autenticar'
import { criarRotasLeads } from '../../server/rotas/leads'
import { repositorioLeads, type FiltrosLeads, type RepositorioLeads } from '../../server/leads/repositorio'
import type { Ambiente } from '../../server/tipos'

const { selecionar } = vi.hoisted(() => ({ selecionar: vi.fn() }))
vi.mock('../../server/db/servico', () => ({
  clienteServico: () => ({ from: () => ({ select: selecionar }) }),
}))

const autenticar = criarAutenticar({
  obterUsuario: async (t) => (t === 'jwt-bom' ? { id: 'u1', anonimo: false } : null),
  validarChave: async () => null,
})

function montar() {
  const chamadas: Array<{ ownerId: string; filtros: FiltrosLeads }> = []
  const repo: RepositorioLeads = {
    contar: repositorioLeads.contar,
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

describe('GET /leads/resumo', () => {
  const vazio = { novo: 0, contatado: 0, respondeu: 0, fechou: 0, perdido: 0 }

  function montarContagem(total: number, porEtapa: Record<string, number>, error: Error | null = null) {
    const filtrarEtapa = vi.fn((_campo: string, etapa: string) =>
      Promise.resolve({ count: porEtapa[etapa] ?? 0, error: etapa === 'novo' ? error : null }),
    )
    const filtrarConta = vi.fn((_campo: string, _dono: string) =>
      Object.assign(Promise.resolve({ count: total, error: null }), { eq: filtrarEtapa }),
    )
    selecionar.mockReset().mockReturnValue({ eq: filtrarConta })
    return { ...montar(), filtrarConta, filtrarEtapa }
  }

  it('sem login responde 401 e não consulta o banco', async () => {
    const { app } = montarContagem(0, {})
    expect((await app.request('/leads/resumo')).status).toBe(401)
    expect(selecionar).not.toHaveBeenCalled()
  })

  it('devolve zero em todas as etapas da conta vazia', async () => {
    const { app } = montarContagem(0, {})
    const r = await app.request('/leads/resumo', comToken)
    expect(r.status).toBe(200)
    expect(await r.json()).toEqual({ total: 0, por_etapa: vazio })
  })

  it('conta sem trazer linhas e usa só a conta do login', async () => {
    const por_etapa = { novo: 1200, contatado: 5, respondeu: 6, fechou: 7, perdido: 8 }
    const { app, filtrarConta, filtrarEtapa } = montarContagem(1226, por_etapa)
    const r = await app.request('/leads/resumo?owner_id=outra&ownerId=outra&etapa=novo', comToken)
    expect(r.status).toBe(200)
    expect(await r.json()).toEqual({ total: 1226, por_etapa })
    expect(selecionar.mock.calls).toEqual(Array.from({ length: 6 }, () => ['id', { count: 'exact', head: true }]))
    expect(filtrarConta.mock.calls).toEqual(Array.from({ length: 6 }, () => ['owner_id', 'u1']))
    expect(filtrarEtapa.mock.calls).toEqual(Object.keys(por_etapa).map((etapa) => ['etapa', etapa]))
  })

  it('encaminha o erro do banco ao tratador de erros', async () => {
    const erro = new Error('falha no banco')
    const { app } = montarContagem(0, {}, erro)
    const tratarErro = vi.fn((_erro: Error) => new Response(null, { status: 500 }))
    app.onError(tratarErro)
    expect((await app.request('/leads/resumo', comToken)).status).toBe(500)
    expect(tratarErro.mock.calls[0]?.[0]).toBe(erro)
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
