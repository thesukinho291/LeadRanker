import { describe, expect, it } from 'vitest'
import { Hono } from 'hono'
import { criarAutenticar } from '../../server/auth/autenticar'
import type { Lead, RepositorioLeads } from '../../server/leads/repositorio'
import { criarRotasLeads } from '../../server/rotas/leads'
import type { Ambiente } from '../../server/tipos'

const ID = '11111111-1111-4111-8111-111111111111'
const agora = new Date('2026-12-16T15:00:00Z')

const autenticar = criarAutenticar({
  obterUsuario: async (t) => (t === 'jwt' ? { id: 'u1', anonimo: false } : null),
  validarChave: async () => null,
})

function montar(extra: Lead = {}) {
  const lead: Lead = {
    id: ID, nome: 'Padaria Real', telefone: '+551532321010', whatsapp: null, site: 'padaria.com.br', instagram: '',
    endereco: 'Rua A, 1', etapa: 'novo', ultimo_contato_em: null, editados: [], osm_editado_em: '2025-01-01T00:00:00Z',
    site_analise: { telefonesSite: ['+551532321010'], whatsappSite: null }, confianca: {},
    rede: false, motivo_rede: '', campos_preenchidos_osm: 3, ...extra,
  }
  const gravados: Lead[] = []
  const repo: RepositorioLeads = {
    contar: async () => { throw new Error('contar fora do cenário') },
    listar: async () => ({ leads: [lead], total: 1 }),
    pegar: async (_o, id) => (id === ID ? lead : null),
    atualizar: async (_o, id, valores) => {
      if (id !== ID) return null
      gravados.push(valores)
      return { ...lead, ...valores }
    },
    excluir: async () => [],
  }
  const app = new Hono<Ambiente>()
  app.route('/leads', criarRotasLeads({ autenticar, repo, agora: () => agora }))
  return { app, gravados }
}

function patch(app: Hono<Ambiente>, corpo: unknown, id = ID) {
  return app.request(`/leads/${id}`, {
    method: 'PATCH',
    headers: { Authorization: 'Bearer jwt', 'Content-Type': 'application/json' },
    body: JSON.stringify(corpo),
  })
}

describe('PATCH /leads/:id', () => {
  it('ao usar uma sugestão grava o contato, refaz a nota e limpa as sugestões do campo', async () => {
    const fonte = { link: 'https://exemplo.com', titulo: 'Padaria Real' }
    const site = { ...fonte, campo: 'site', valor: fonte.link }
    const { app } = montar({ sugestoes: [
      { ...fonte, campo: 'telefone', valor: '+5515998765432' },
      { ...fonte, campo: 'telefone', valor: '+5515998765433' },
      site,
    ] })
    const r = await patch(app, { telefone: '(15) 99876-5432' })
    expect(r.status).toBe(200)
    expect((await r.json()).lead).toMatchObject({
      telefone: '+5515998765432', sugestoes: [site], editados: ['telefone'], nota: expect.any(Number),
    })
  })

  it('mudar a etapa para contatado preenche o último contato com agora', async () => {
    const { app, gravados } = montar()
    const r = await patch(app, { etapa: 'contatado' })
    expect(r.status).toBe(200)
    expect(gravados[0]).toMatchObject({ etapa: 'contatado', ultimo_contato_em: agora.toISOString() })
    expect((await r.json()).lead.etapa).toBe('contatado')
  })

  it('se o último contato vier junto, usa o que veio', async () => {
    const { app, gravados } = montar()
    await patch(app, { etapa: 'respondeu', ultimo_contato_em: '2026-12-10T09:00:00-03:00' })
    expect(gravados[0].ultimo_contato_em).toBe('2026-12-10T09:00:00-03:00')
  })

  it('etapa que não existe dá 400 no campo etapa', async () => {
    const r = await patch(montar().app, { etapa: 'ganhou' })
    expect(r.status).toBe(400)
    expect((await r.json()).erro.campos.etapa).toBe('Use novo, contatado, respondeu, fechou ou perdido.')
  })

  it('campo desconhecido dá 400 dizendo qual é', async () => {
    const r = await patch(montar().app, { cor: 'azul' })
    expect(r.status).toBe(400)
    expect((await r.json()).erro.campos.corpo).toBe('Campo que não existe: cor.')
  })

  it('corpo vazio dá 400', async () => {
    const r = await patch(montar().app, {})
    expect(r.status).toBe(400)
    expect((await r.json()).erro.mensagem).toBe('Mande pelo menos um campo para alterar.')
  })

  it('telefone editado é normalizado, vira "editado" e a confiança é recalculada', async () => {
    const { app, gravados } = montar()
    const r = await patch(app, { telefone: '(15) 99876-5432' })
    expect(r.status).toBe(200)
    expect(gravados[0].telefone).toBe('+5515998765432')
    expect(gravados[0].editados).toEqual(['telefone'])
    expect((gravados[0].confianca as Record<string, { origem: string }>).telefone.origem).toBe('editado')
  })

  it('corrigir o contato refaz a nota e os motivos', async () => {
    const { app, gravados } = montar({
      telefone: null, nota: 1, classificacao: 'frio', nota_partes: { contato: 0 },
      ia: { combina: { nivel: 'media', motivo: 'Pode usar um catálogo.', prova: 'Padaria de bairro' }, parece_ativa: 'sim', prova_ativa: 'Aberta de segunda a sábado' },
    })
    await patch(app, { telefone: '(15) 99876-5432' })
    expect(gravados[0].nota).toBeGreaterThan(30)
    expect(gravados[0].classificacao).not.toBe('frio')
    expect(gravados[0].motivos).toContain('Possui telefone para contato.')
    expect(gravados[0].nota_partes).toMatchObject({ falar: 30, combina: 20, provisoria: false })
  })

  it('trocar o site joga fora a análise do site antigo', async () => {
    const { app, gravados } = montar({ site_analise: { siteBasico: true, motivos: ['Site não usa HTTPS.'], telefonesSite: ['+551532321010'], whatsappSite: null } })
    await patch(app, { site: 'https://novo.com.br' })
    expect(gravados[0].site_analise).toBeNull()
    expect((gravados[0].motivos as string[]).join()).not.toContain('Site pode melhorar')
  })

  it('mudar só a etapa ou a mensagem não mexe na nota', async () => {
    const { app, gravados } = montar()
    await patch(app, { etapa: 'fechou', mensagem: 'Oi' })
    expect(gravados[0]).not.toHaveProperty('nota')
  })

  it('telefone sem DDD dá 400 no campo telefone', async () => {
    const r = await patch(montar().app, { telefone: '3232-1010' })
    expect(r.status).toBe(400)
    expect((await r.json()).erro.campos.telefone).toBe('Telefone precisa ter DDD, ex.: (15) 99876-5432.')
  })

  it('apagar o telefone grava vazio', async () => {
    const { app, gravados } = montar()
    await patch(app, { telefone: '' })
    expect(gravados[0].telefone).toBeNull()
  })

  it('dado apagado não ganha selo de confiança', async () => {
    const { app, gravados } = montar()
    await patch(app, { telefone: '', whatsapp: '(15) 99876-5432' })
    const c = gravados[0].confianca as Record<string, { origem: string } | null>
    expect(c.telefone).toBeNull()
    expect(c.whatsapp?.origem).toBe('editado')
  })

  it('lead que não existe dá 404', async () => {
    const r = await patch(montar().app, { etapa: 'perdido' }, '22222222-2222-4222-8222-222222222222')
    expect(r.status).toBe(404)
    expect((await r.json()).erro.codigo).toBe('lead_nao_encontrado')
  })
})
