import { Hono } from 'hono'
import { expect, it, vi } from 'vitest'
import type { Ambiente } from '../../server/tipos.js'
import { criarRotasPolos, type DepsPolos } from '../../server/rotas/polos.js'

const banco = vi.hoisted(() => ({ daConta: vi.fn() }))
vi.mock('../../server/db/daConta.js', () => banco)
vi.mock('../../server/auth/autenticar.js', () => ({
  autenticar: async (...[c, next]: Parameters<DepsPolos['autenticar']>) => {
    c.set('ownerId', 'dono')
    c.set('anonimo', true)
    await next()
  },
}))

const oferta = 'Uniformes'
const publico = { alvos: ['beleza', 'saude', 'restaurante'] as const, concorrentes: [], falta_site_ajuda: false }

function montar(perfil: Awaited<ReturnType<DepsPolos['lerPerfil']>>, anonimo = false) {
  const deps = {
    autenticar: async (c, next) => {
      c.set('ownerId', 'dono')
      c.set('anonimo', anonimo)
      await next()
    },
    lerPerfil: vi.fn<DepsPolos['lerPerfil']>().mockResolvedValue(perfil),
    classificarOferta: vi.fn<DepsPolos['classificarOferta']>().mockResolvedValue({ ...publico, alvos: [...publico.alvos] }),
    gravarPublico: vi.fn<DepsPolos['gravarPublico']>(),
    cidadesDosLeads: vi.fn<DepsPolos['cidadesDosLeads']>().mockResolvedValue([]),
    agora: () => new Date('2026-12-22T12:00:00Z'),
  } satisfies DepsPolos
  return { deps, app: new Hono<Ambiente>().route('/api/polos', criarRotasPolos(deps)) }
}

it('reaproveita o público da oferta atual e lê só cidades de antes da segunda', async () => {
  const { deps, app } = montar({ oferta, publico: { ...publico, oferta } })
  const resposta = await app.request('/api/polos')
  expect(resposta.status).toBe(200)
  const dados = await resposta.json()
  expect(dados).toMatchObject({ oferta, personalizado: true, semana: { inicio: '2026-12-21', fim: '2026-12-27' } })
  expect(dados.polos).toHaveLength(5)
  expect(dados.polos[0]).toMatchObject({ semSite: null, concorrencia: null })
  expect(deps.classificarOferta).not.toHaveBeenCalled()
  expect(deps.cidadesDosLeads).toHaveBeenCalledWith('dono', '2026-12-21T03:00:00.000Z')
})

it('grava o público se a oferta mudou e a IA respondeu', async () => {
  const { deps, app } = montar({ oferta, publico: { ...publico, oferta: 'Contabilidade' } })
  expect((await app.request('/api/polos')).status).toBe(200)
  expect(deps.classificarOferta).toHaveBeenCalledWith(oferta)
  expect(deps.gravarPublico).toHaveBeenCalledWith('dono', { ...publico, oferta })
})

it('usa o público geral quando falta oferta ou a IA falha, sem gravar', async () => {
  const vazio = montar(null)
  expect(await (await vazio.app.request('/api/polos')).json()).toMatchObject({ oferta: '', personalizado: false })
  expect(vazio.deps.classificarOferta).not.toHaveBeenCalled()
  const falha = montar({ oferta, publico: null })
  falha.deps.classificarOferta.mockResolvedValue(null)
  expect(await (await falha.app.request('/api/polos')).json()).toMatchObject({ oferta, personalizado: false })
  expect(falha.deps.gravarPublico).not.toHaveBeenCalled()
})

it('mostra o exemplo de sites na demonstração sem consultar a IA', async () => {
  const { deps, app } = montar(null, true)
  const dados = await (await app.request('/api/polos')).json()
  expect(dados.polos).toHaveLength(5)
  expect(dados.polos[0].semSite).toBeTypeOf('number')
  expect(deps.classificarOferta).not.toHaveBeenCalled()
  expect(deps.lerPerfil).not.toHaveBeenCalled()
})

it('exclui uma cidade da segunda página de leads da conta', async () => {
  const paginas = vi.fn()
  const consulta = {
    lt: vi.fn().mockReturnThis(),
    order: vi.fn().mockReturnThis(),
    limit: vi.fn().mockReturnThis(),
    gt: vi.fn().mockReturnThis(),
    overrideTypes: paginas,
  }
  const select = vi.fn().mockReturnValue(consulta)
  banco.daConta.mockReturnValue({ select })
  const app = new Hono<Ambiente>().route('/api/polos', criarRotasPolos())
  paginas.mockResolvedValueOnce({ data: [] })
  const inicial = await (await app.request('/api/polos')).json()
  const { id, nome, uf } = inicial.polos[0]

  paginas.mockResolvedValueOnce({
    data: Array.from({ length: 1000 }, (_, i) => ({ id: String(i + 1), cidade: '' })),
  }).mockResolvedValueOnce({ data: [{ id: '1001', cidade: `${nome}/${uf}` }] })
  const resposta = await app.request('/api/polos')
  const dados = await resposta.json()
  expect(resposta.status).toBe(200)
  expect(banco.daConta).toHaveBeenLastCalledWith('dono')
  expect(select).toHaveBeenLastCalledWith('leads', 'id,cidade')
  expect(consulta.lt).toHaveBeenCalledWith('criado_em', expect.stringMatching(/T03:00:00\.000Z$/))
  expect(consulta.gt).toHaveBeenCalledExactlyOnceWith('id', '1000')
  expect(dados.polos).toHaveLength(5)
  expect(dados.polos).not.toContainEqual(expect.objectContaining({ id }))
})
