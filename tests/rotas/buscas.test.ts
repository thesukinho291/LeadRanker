import { describe, expect, it } from 'vitest'
import { Hono } from 'hono'
import { criarAutenticar } from '../../server/auth/autenticar'
import { criarRotasBuscas, type DepsBuscas } from '../../server/rotas/buscas'
import { CidadeNaoEncontrada, MapaIndisponivel } from '../../server/fontes/openstreetmap'
import type { EmpresaBruta } from '../../server/fontes/tipos'
import type { Ambiente } from '../../server/tipos'

const autenticar = criarAutenticar({
  obterUsuario: async (t) => (t === 'jwt-bom' ? { id: 'u1', anonimo: false } : t === 'jwt-demo' ? { id: 'd1', anonimo: true } : null),
  validarChave: async () => null,
})

const umaEmpresa: EmpresaBruta = {
  osmType: 'node', osmId: 1, nome: 'Padaria', telefoneBruto: '', site: '', instagram: '', email: '', endereco: '',
  lat: 0, lon: 0, editadoEm: null, versao: null, camposPreenchidosOsm: 1, rede: false, motivoRede: '',
}

function montar(extra: Partial<DepsBuscas> = {}) {
  const salvas: Array<{ ownerId: string; empresas: EmpresaBruta[]; oferta?: string }> = []
  let buscasNaHora = 0
  const existentes = new Set<string>()
  const deps: DepsBuscas = {
    autenticar,
    fonte: { buscar: async () => [umaEmpresa] },
    lerCacheBusca: async () => null,
    usarLimite: async () => ++buscasNaHora <= 10,
    existentes: async () => new Set(existentes),
    lerPerfil: async () => null,
    salvar: async (ownerId, empresas, _cidade, _nicho, oferta) => {
      salvas.push({ ownerId, empresas, oferta })
      for (const e of empresas) existentes.add(`${e.osmType}/${e.osmId}`)
      return empresas.map((e) => ({ id: `id-${e.osmId}`, nome: e.nome }))
    },
    leadsDaDemo: async () => [{ id: 'demo-1', nome: 'Exemplo' }],
    agora: () => new Date('2026-12-16T14:37:00Z'),
    ...extra,
  }
  const app = new Hono<Ambiente>()
  app.route('/buscas', criarRotasBuscas(deps))
  return { app, salvas }
}

function buscar(app: Hono<Ambiente>, corpo: unknown, token = 'jwt-bom') {
  return app.request('/buscas', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(corpo),
  })
}

const valida = { cidade: 'Sorocaba', nicho: 'padaria', quantidade: 10 }

describe('POST /buscas', () => {
  it('passa a oferta do perfil para a nota da busca', async () => {
    const { app, salvas } = montar({ lerPerfil: async () => ({ oferta: 'criação de sites' }) })
    expect((await buscar(app, valida)).status).toBe(201)
    expect(salvas[0].oferta).toBe('criação de sites')
  })

  it('salva a busca com oferta neutra se a leitura do perfil falhar', async () => {
    const { app, salvas } = montar({ lerPerfil: async () => { throw new Error('Perfil indisponível') } })
    expect((await buscar(app, valida)).status).toBe(201)
    expect(salvas[0].oferta).toBeUndefined()
  })

  it('busca, salva e responde 201 com os leads', async () => {
    const { app, salvas } = montar()
    const r = await buscar(app, valida)
    expect(r.status).toBe(201)
    expect(await r.json()).toEqual({ leads: [{ id: 'id-1', nome: 'Padaria' }], restantes: 0 })
    expect(salvas[0].ownerId).toBe('u1')
  })

  it('pula empresas já salvas por tipo e ID, inclusive com o mapa fora', async () => {
    const empresas = [umaEmpresa, { ...umaEmpresa, osmType: 'way' as const }, { ...umaEmpresa, osmId: 2 }]
    const { app, salvas } = montar({
      fonte: { buscar: async () => { throw new MapaIndisponivel('504') } },
      lerCacheBusca: async () => ({ empresas, criadoEm: 0 }),
    })
    const pedido = { ...valida, quantidade: 1 }
    expect(await (await buscar(app, pedido)).json()).toMatchObject({ restantes: 2 })
    expect(await (await buscar(app, { ...pedido, novas: true })).json()).toMatchObject({ restantes: 1 })
    expect(salvas[1].empresas).toEqual([empresas[1]])
    expect(await (await buscar(app, { ...pedido, novas: true })).json()).toMatchObject({ restantes: 0 })
    expect(salvas[2].empresas).toEqual([empresas[2]])
  })

  it('quantidade 50 responde 400 apontando o campo', async () => {
    const r = await buscar(montar().app, { ...valida, quantidade: 50 })
    expect(r.status).toBe(400)
    expect((await r.json()).erro.campos.quantidade).toBeTruthy()
  })

  it('corpo que não é JSON responde 400', async () => {
    const r = await montar().app.request('/buscas', {
      method: 'POST', headers: { Authorization: 'Bearer jwt-bom', 'Content-Type': 'application/json' }, body: '{cidade',
    })
    expect(r.status).toBe(400)
    expect((await r.json()).erro.codigo).toBe('json_invalido')
  })

  it('cidade que o mapa não acha responde 404 com mensagem clara', async () => {
    const r = await buscar(montar({ fonte: { buscar: async () => { throw new CidadeNaoEncontrada('x') } } }).app, { ...valida, cidade: 'Sorocabaa' })
    expect(r.status).toBe(404)
    expect(await r.json()).toEqual({
      erro: { codigo: 'cidade_nao_encontrada', mensagem: "Não achei a cidade 'Sorocabaa' no mapa. Confira o nome." },
    })
  })

  it('mapa ocupado com busca guardada antiga devolve a guardada com aviso', async () => {
    const { app } = montar({
      fonte: { buscar: async () => { throw new MapaIndisponivel('504') } },
      lerCacheBusca: async () => ({ empresas: [umaEmpresa], criadoEm: Date.parse('2026-11-02T15:00:00Z') }),
    })
    const r = await buscar(app, valida)
    expect(r.status).toBe(201)
    const corpo = await r.json()
    expect(corpo.leads).toHaveLength(1)
    expect(corpo.aviso).toBe('O mapa está ocupado agora. Mostrei o resultado guardado de 02/11.')
  })

  it('mapa ocupado sem nada guardado responde 502', async () => {
    const r = await buscar(montar({ fonte: { buscar: async () => { throw new MapaIndisponivel('504') } } }).app, valida)
    expect(r.status).toBe(502)
    expect(await r.json()).toEqual({
      erro: { codigo: 'mapa_indisponivel', mensagem: 'O mapa está ocupado agora. Tente de novo em 1 minuto.' },
    })
  })

  it('a 11ª busca na mesma hora responde 429', async () => {
    const { app } = montar()
    for (let i = 0; i < 10; i++) expect((await buscar(app, valida)).status).toBe(201)
    const r = await buscar(app, valida)
    expect(r.status).toBe(429)
    expect(await r.json()).toEqual({
      erro: { codigo: 'limite_atingido', mensagem: 'Você chegou ao limite de 10 buscas por hora. Tente de novo às 12:00.' },
    })
  })

  it('na demonstração devolve o exemplo pronto, sem chamar o mapa', async () => {
    let chamouMapa = false
    const { app } = montar({ fonte: { buscar: async () => { chamouMapa = true; return [] } } })
    const r = await buscar(app, valida, 'jwt-demo')
    expect(r.status).toBe(201)
    const corpo = await r.json()
    expect(corpo.leads).toEqual([{ id: 'demo-1', nome: 'Exemplo' }])
    expect(corpo.restantes).toBe(0)
    expect(corpo.aviso).toBe('Na demonstração a busca mostra um exemplo pronto, sem consultar o mapa.')
    expect(chamouMapa).toBe(false)
  })
})
