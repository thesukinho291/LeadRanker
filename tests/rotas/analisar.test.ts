import { describe, expect, it } from 'vitest'
import { Hono } from 'hono'
import { criarAutenticar } from '../../server/auth/autenticar'
import { criarRotasLeads } from '../../server/rotas/leads'
import type { DepsAnalise } from '../../server/leads/analisarLead'
import type { Lead, RepositorioLeads } from '../../server/leads/repositorio'
import type { Perfil } from '../../server/ia/instrucao'
import { mensagemPadrao } from '../../server/nota/mensagemPadrao'
import type { Ambiente } from '../../server/tipos'

const autenticar = criarAutenticar({
  obterUsuario: async (t) => (t === 'jwt-bom' ? { id: 'u1', anonimo: false } : t === 'jwt-demo' ? { id: 'd1', anonimo: true } : null),
  validarChave: async () => null,
})

const leadBase: Lead = {
  id: 'l1', nome: 'Padaria Exemplo', telefone: '+551532321010', whatsapp: null, site: 'https://padaria.exemplo',
  instagram: '', endereco: 'Rua A, 1', cidade: 'Sorocaba', nicho: 'padaria', rede: false, motivo_rede: '',
  campos_preenchidos_osm: 4, osm_editado_em: '2025-06-01T00:00:00Z', editados: [], mensagem: '', ia: null,
}

const perfilCompleto: Perfil = { nome: 'Mario', empresa: 'PachBann', oferta: 'sites', cidade: 'Sorocaba', exemplosTexto: '' }

const analiseSite = {
  siteBasico: true, statusCode: 200, tempoResposta: 300, https: true, titulo: 'Padaria', temFormulario: false,
  temWhatsapp: false, temInstagram: false, telefonesSite: [], whatsappSite: null, textoLimpo: 'pães', motivos: ['Não tem formulário de contato.'],
}

function montar(extra: Partial<DepsAnalise> = {}) {
  const atualizacoes: Lead[] = []
  const repo: RepositorioLeads = {
    listar: async () => ({ leads: [], total: 0 }),
    pegar: async (ownerId, id) => (id === 'l1' ? { ...leadBase } : null),
    atualizar: async (ownerId, id, valores) => {
      atualizacoes.push(valores)
      return { ...leadBase, ...valores }
    },
  }
  const analise: DepsAnalise = {
    lerPerfil: async () => perfilCompleto,
    verificarLimite: async () => null,
    analisarSite: async () => analiseSite,
    analisarComIa: async () => ({
      ok: true,
      ia: {
        resumo: 'Padaria de bairro.', parece_ativa: 'sim', motivo_ativa: 'Site no ar.', explicacao_nota: 'Boa nota.',
        mensagem: 'Oi, aqui é o Mario.', telefone_normalizado: null, instagram_normalizado: null,
      },
    }),
    agora: () => new Date('2026-12-16T14:37:00Z'),
    ...extra,
  }
  const app = new Hono<Ambiente>()
  app.route('/leads', criarRotasLeads({ autenticar, repo, analise }))
  return { app, atualizacoes }
}

function analisar(app: Hono<Ambiente>, id = 'l1', token = 'jwt-bom') {
  return app.request(`/leads/${id}/analisar`, { method: 'POST', headers: { Authorization: `Bearer ${token}` } })
}

describe('POST /leads/:id/analisar', () => {
  it('analisa o site, usa a IA e salva a mensagem', async () => {
    const { app, atualizacoes } = montar()
    const r = await analisar(app)
    expect(r.status).toBe(200)
    const corpo = await r.json()
    expect(corpo.lead.mensagem).toBe('Oi, aqui é o Mario.')
    expect(corpo.avisoIa).toBeUndefined()
    expect(atualizacoes[0].site_analise).toBeTruthy()
    expect(atualizacoes[0].ia).toBeTruthy()
  })

  it('com a IA no limite, usa a mensagem padrão e avisa', async () => {
    const { app } = montar({ analisarComIa: async () => ({ ok: false, motivo: 'limite' }) })
    const r = await analisar(app)
    expect(r.status).toBe(200)
    const corpo = await r.json()
    expect(corpo.lead.mensagem).toBe(
      mensagemPadrao({ nicho: 'padaria', cidade: 'Sorocaba', site: 'https://padaria.exemplo', instagram: '', siteBasico: true, siteMotivos: ['Não tem formulário de contato.'] }),
    )
    expect(corpo.avisoIa).toBe('Não consegui usar a IA agora (limite do plano grátis). Usei a mensagem padrão.')
  })

  it('com a IA lotada, avisa que é para tentar de novo em alguns minutos', async () => {
    const { app } = montar({ analisarComIa: async () => ({ ok: false, motivo: 'lotado' }) })
    const corpo = await (await analisar(app)).json()
    expect(corpo.avisoIa).toBe('A IA do Google está lotada agora. Tente de novo em alguns minutos. Usei a mensagem padrão.')
  })

  it('sem perfil preenchido responde 422', async () => {
    const { app } = montar({ lerPerfil: async () => null })
    const r = await analisar(app)
    expect(r.status).toBe(422)
    expect(await r.json()).toEqual({
      erro: { codigo: 'perfil_incompleto', mensagem: "Preencha 'Meu perfil' antes de analisar com IA." },
    })
  })

  it('lead que não existe responde 404', async () => {
    const r = await analisar(montar().app, 'nao-existe')
    expect(r.status).toBe(404)
  })

  it('passou do limite de análises responde 429', async () => {
    const r = await analisar(montar({ verificarLimite: async () => 'hora' }).app)
    expect(r.status).toBe(429)
    expect((await r.json()).erro).toMatchObject({ codigo: 'limite_atingido', mensagem: expect.stringContaining('por hora') })
  })

  it('avisa quando o teto diário de IA do app acaba', async () => {
    const r = await analisar(montar({ verificarLimite: async () => 'dia' }).app)
    expect(r.status).toBe(429)
    expect((await r.json()).erro).toMatchObject({ codigo: 'limite_atingido', mensagem: expect.stringContaining('limite diário') })
  })

  it('na demonstração devolve o lead como está, sem chamar a IA', async () => {
    let chamouIa = false
    const { app } = montar({ analisarComIa: async () => { chamouIa = true; return { ok: false, motivo: 'erro' } } })
    const r = await analisar(app, 'l1', 'jwt-demo')
    expect(r.status).toBe(200)
    expect(chamouIa).toBe(false)
  })
})
