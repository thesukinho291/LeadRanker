import { describe, expect, it, vi } from 'vitest'
import { Hono } from 'hono'
import { criarAutenticar } from '../../server/auth/autenticar'
import { criarRotasLeads } from '../../server/rotas/leads'
import { alegaFalhaDoSite, semAfirmarQueNaoTemSite, type DepsAnalise } from '../../server/leads/analisarLead'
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

const padrao = mensagemPadrao({ nome: 'Padaria Exemplo', site: 'https://padaria.exemplo', perfil: perfilCompleto })

const analiseSite = {
  siteBasico: true, statusCode: 200, tempoResposta: 300, https: true, titulo: 'Padaria', temFormulario: false,
  temWhatsapp: false, temInstagram: false, telefonesSite: [], whatsappSite: null, textoLimpo: 'pães', motivos: ['Não tem formulário de contato.'],
}

function montar(extra: Partial<DepsAnalise> = {}, mudancas: Lead = {}) {
  const lead: Lead = { ...leadBase, ...mudancas }
  const atualizacoes: Lead[] = []
  const repo: RepositorioLeads = {
    contar: async () => { throw new Error('contar fora do cenário') },
    listar: async () => ({ leads: [], total: 0 }),
    pegar: async (ownerId, id) => (id === 'l1' ? { ...lead } : null),
    atualizar: async (ownerId, id, valores) => {
      atualizacoes.push(valores)
      return { ...lead, ...valores }
    },
    excluir: async () => [],
  }
  const analise: DepsAnalise = {
    lerPerfil: async () => perfilCompleto,
    verificarLimite: async () => null,
    analisarSite: async () => analiseSite,
    buscar: async () => ({ sugestoes: [], textoParaIa: '' }),
    analisarComIa: async () => ({
      ok: true,
      ia: {
        resumo: 'Padaria de bairro.', parece_ativa: 'sim', motivo_ativa: 'Site no ar.', prova_ativa: 'Padaria Exemplo',
        combina: { nivel: 'alta', motivo: 'Pode usar um catálogo.', prova: 'Padaria Exemplo' },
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
  it('busca em paralelo e guarda só sugestões de campos vazios e sem edição', async () => {
    const fonte = { link: 'https://exemplo.com', titulo: 'Padaria Exemplo' }
    const instagram = { ...fonte, campo: 'instagram' as const, valor: 'https://www.instagram.com/padaria/' }
    const buscar = vi.fn<DepsAnalise['buscar']>(async () => ({
      sugestoes: [instagram, { ...fonte, campo: 'telefone' as const, valor: '+5515998765432' }, { ...fonte, campo: 'site' as const, valor: fonte.link }],
      textoParaIa: 'a'.repeat(10_000),
    }))
    let concluirSite!: (resultado: typeof analiseSite) => void
    const sitePendente = new Promise<typeof analiseSite>((resolve) => { concluirSite = resolve })
    const analisarSite = vi.fn(() => sitePendente)
    const analisarComIa = vi.fn<DepsAnalise['analisarComIa']>(async () => ({ ok: false, motivo: 'erro' }))
    const { app } = montar({ buscar, analisarSite, analisarComIa }, { telefone: null, editados: ['telefone'] })
    const requisicao = analisar(app)
    try {
      await vi.waitFor(() => expect(buscar).toHaveBeenCalledTimes(1))
      expect(analisarSite).toHaveBeenCalledTimes(1)
    } finally {
      concluirSite(analiseSite)
    }
    const { lead } = await (await requisicao).json()
    expect(buscar.mock.calls[0]).toEqual([
      { nome: 'Padaria Exemplo', nicho: 'padaria', cidade: 'Sorocaba', editados: ['telefone'] },
      expect.any(Date),
    ])
    expect(lead).toMatchObject({ sugestoes: [instagram], instagram: '', telefone: null, site: leadBase.site })
    expect(analisarComIa.mock.calls[0]?.[0]).toMatchObject({ textoBusca: 'a'.repeat(5_000) })
  })

  it('pula a busca com todos os contatos preenchidos e na demonstração', async () => {
    const buscar = vi.fn(async () => ({ sugestoes: [], textoParaIa: '' }))
    const { app } = montar({ buscar }, { instagram: '@padaria' })
    expect((await analisar(app)).status).toBe(200)
    expect((await analisar(montar({ buscar }).app, 'l1', 'jwt-demo')).status).toBe(200)
    expect(buscar).not.toHaveBeenCalled()
  })

  it('continua a análise se a busca falhar', async () => {
    const { app } = montar({ buscar: async () => { throw new Error('busca indisponível') } })
    const { lead } = await (await analisar(app)).json()
    expect(lead.sugestoes).toEqual([])
    expect(lead.ia.combina.nivel).toBe('alta')
  })

  it('analisa o site, usa a IA e salva a mensagem', async () => {
    const { app, atualizacoes } = montar()
    const r = await analisar(app)
    expect(r.status).toBe(200)
    const corpo = await r.json()
    expect(corpo.lead.mensagem).toBe('Oi, aqui é o Mario.')
    expect(corpo.avisoIa).toBeUndefined()
    expect(atualizacoes[0].site_analise).toBeTruthy()
    expect(atualizacoes[0].ia).toMatchObject({ combina: { nivel: 'alta' } })
    expect(atualizacoes[0].nota_partes).toMatchObject({ combina: 30, provisoria: false })
  })

  it.each([
    ['Tentei abrir o site mas ele não carregou.', 'Pode usar um catálogo.'],
    ['Oi, aqui é o Mario.', 'A página está fora do ar.'],
    ['O endereço do seu site parece indisponível.', 'Pode usar um catálogo.'],
    ['Não consegui acessar a página de vocês.', 'Pode usar um catálogo.'],
  ])('não salva alegações sobre falha do site (%s / %s)', async (mensagem, motivo) => {
    const analisarComIa = vi.fn<DepsAnalise['analisarComIa']>(async () => ({
      ok: true, ia: {
        resumo: 'Padaria de bairro.', parece_ativa: 'incerto', motivo_ativa: '', prova_ativa: '',
        combina: { nivel: 'alta', motivo, prova: 'Padaria Exemplo' }, mensagem,
        telefone_normalizado: null, instagram_normalizado: null,
      },
    }))
    const { app } = montar({ analisarComIa, analisarSite: async () => ({
      ...analiseSite, statusCode: 0, siteBasico: true, motivos: ['Site não usa HTTPS.'],
    }) })
    const { lead } = await (await analisar(app)).json()
    const entrada = analisarComIa.mock.calls[0][0]
    expect(entrada).toMatchObject({ siteIncerto: true, textoSite: '' })
    expect(entrada.fatos?.join(' ')).not.toMatch(/site/i)
    expect(JSON.stringify(entrada.lead)).not.toContain('siteIncerto')
    expect(lead.ia.combina).toMatchObject({ nivel: 'incerto', prova: '' })
    expect(lead.nota_partes).toMatchObject({ combina: 12, provisoria: true })
    expect(lead.motivos.join(' ')).not.toMatch(/site/i)
    expect(lead.mensagem).toBe(padrao)
    expect(lead.ia.mensagem).toBe(lead.mensagem)
  })

  it('mantém a mensagem padrão sem alegar falha quando a IA não responde', async () => {
    const { app } = montar({
      analisarSite: async () => ({ ...analiseSite, statusCode: 429, siteBasico: true, motivos: ['Site não usa HTTPS.'] }),
      analisarComIa: async () => ({ ok: false, motivo: 'erro' }),
    })
    const { lead } = await (await analisar(app)).json()
    expect(lead.mensagem).toBe(padrao)
    expect(lead.motivos.join(' ')).not.toMatch(/abr|carreg|fora do ar|https/i)
  })

  it.each([404, 410])('envia somente o erro observado como fato sobre o site (HTTP %i)', async (statusCode) => {
    const analisarComIa = vi.fn<DepsAnalise['analisarComIa']>(async () => ({ ok: false, motivo: 'erro' }))
    const { app } = montar({ analisarComIa, analisarSite: async () => ({ ...analiseSite, statusCode }) })
    await analisar(app)
    expect(analisarComIa.mock.calls[0][0]).toMatchObject({ siteIncerto: false, textoSite: '' })
    expect(analisarComIa.mock.calls[0][0].fatos?.filter(fato => /site/i.test(fato)))
      .toEqual([`Site retornou erro HTTP ${statusCode}.`])
  })

  it('com a IA no limite, usa a mensagem padrão e avisa', async () => {
    const { app } = montar({ analisarComIa: async () => ({ ok: false, motivo: 'limite' }) })
    const r = await analisar(app)
    expect(r.status).toBe(200)
    const corpo = await r.json()
    expect(corpo.lead.mensagem).toBe(
      padrao,
    )
    expect(corpo.lead.nota_partes.provisoria).toBe(true)
    expect(corpo.avisoIa).toBe('Não consegui usar a IA agora (limite do plano grátis). Usei a mensagem padrão.')
  })

  it('com a IA lotada, avisa que é para tentar de novo em alguns minutos', async () => {
    const { app } = montar({ analisarComIa: async () => ({ ok: false, motivo: 'lotado' }) })
    const corpo = await (await analisar(app)).json()
    expect(corpo.avisoIa).toBe('A IA está lotada agora. Tente de novo em alguns minutos. Usei a mensagem padrão.')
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

  it('WhatsApp achado no site conta como contato na nota', async () => {
    const semContato = { telefone: null, whatsapp: null }
    const sem = montar({ analisarSite: async () => ({ ...analiseSite, whatsappSite: null }) }, semContato)
    const com = montar({ analisarSite: async () => ({ ...analiseSite, whatsappSite: '+5515998765432' }) }, semContato)
    const nota = async (m: ReturnType<typeof montar>) => (await (await analisar(m.app)).json()).lead.nota as number
    expect(await nota(com)).toBeGreaterThan(await nota(sem))
  })

  it('WhatsApp que a pessoa apagou não volta quando analisa de novo', async () => {
    const m = montar({ analisarSite: async () => ({ ...analiseSite, whatsappSite: '+5515998765432' }) }, { editados: ['whatsapp'] })
    const lead = (await (await analisar(m.app)).json()).lead
    expect(lead.whatsapp).toBeNull()
    expect(lead.confianca.whatsapp).toBeNull()
  })

  it('WhatsApp achado no site continua valendo quando o site não responde na análise seguinte', async () => {
    const antes = { whatsapp: '+5515998765432', site_analise: { ...analiseSite, whatsappSite: '+5515998765432' } }
    const fora = async () => ({ ...analiseSite, statusCode: 0, situacao: 'incerto' as const, whatsappSite: null })
    const { lead } = await (await analisar(montar({ analisarSite: fora }, antes).app)).json()
    expect(lead.whatsapp).toBe('+5515998765432')
    expect(lead.site_analise.whatsappSite).toBe('+5515998765432')
    // Se o site respondeu e o link sumiu, o número antigo sai.
    const semLink = await (await analisar(montar({}, antes).app)).json()
    expect(semLink.lead.whatsapp).toBeNull()
  })

  it('mensagem que finge ser da cidade perde o trecho falso, ou vira a padrão', async () => {
    const comMensagem = (mensagem: string) => montar({
      lerPerfil: async () => ({ ...perfilCompleto, cidade: 'Paracatu' }),
      analisarComIa: async () => ({ ok: true, ia: {
        resumo: '', parece_ativa: 'incerto', motivo_ativa: '', prova_ativa: '', combina: { nivel: 'incerto', motivo: '', prova: '' },
        mensagem, telefone_normalizado: null, instagram_normalizado: null,
      } }),
    }).app
    const { lead } = await (await analisar(comMensagem('Oi! Faço sites aqui na região. Quer ver?'))).json()
    expect(lead.mensagem).toBe('Oi! Faço sites. Quer ver?')
    expect(lead.ia.mensagem).toBe(lead.mensagem)
    expect((await (await analisar(comMensagem('Oi, sou seu vizinho!'))).json()).lead.mensagem).toBe(padrao)
  })

  it.each([
    ['Aqui é o Mário, faço sites. Vi que o Sr Bicho ainda não tem site. Posso ajudar?', 'Aqui é o Mário, faço sites. Não achei o site de vocês. Posso ajudar?'],
    ['Oi! Vi que a DS não tem um site na internet para mostrar os serviços.', 'Oi! Não achei o site de vocês.'],
    ['Oi, a DS não tem site cadastrado, quer ver uma ideia?', 'Oi, não achei o site de vocês, quer ver uma ideia?'],
    ['Como vocês não têm site, posso criar um?', 'Não achei o site de vocês, posso criar um?'],
    ['Sou a Maria, faço sites e vi que vocês não têm site.', 'Sou a Maria, faço sites e não achei o site de vocês.'],
    ['Faço sites e vocês não têm site.', 'Faço sites e não achei o site de vocês.'],
    ['Vi que vocês não têm site e trabalho com criação de sites.', 'Não achei o site de vocês e trabalho com criação de sites.'],
    ['Vi que a Banho e Tosa do Zé ainda não tem site. Quer ver?', 'Não achei o site de vocês. Quer ver?'],
    ['A Padaria e Confeitaria Real não tem site.', 'Não achei o site de vocês.'],
    ['Oi, tudo bem\nVi que vocês não têm site\nPosso mandar uma ideia?', 'Oi, tudo bem\nNão achei o site de vocês\nPosso mandar uma ideia?'],
    ['Não achei o site de vocês.', 'Não achei o site de vocês.'],
    ['Vi que não tem sites parecidos.', 'Vi que não tem sites parecidos.'],
  ])('%s não afirma o que o mapa não prova', (dita, esperada) => {
    expect(semAfirmarQueNaoTemSite(dita)).toBe(esperada)
  })

  it('troca a mensagem padrão antiga, que podia falar mal do site sem certeza', async () => {
    const antiga = 'Boa tarde, tudo bem? Estava pesquisando sobre empresas de padaria em Sorocaba e percebi uma oportunidade de melhorar o site atual, principalmente porque o site não abriu.'
    const m = montar({ analisarComIa: async () => ({ ok: false, motivo: 'lotado' }) }, { mensagem: antiga })
    expect((await (await analisar(m.app)).json()).lead.mensagem).toBe(padrao)
  })

  it.each([
    ['Tentei abrir o site mas ele não carregou.', true],
    ['O site da loja está fora do ar.', true],
    ['O site apresentou erro.', true],
    ['A página de vocês está bloqueada.', true],
    ['Vi o site de vocês; como a loja não abre aos domingos, pensei em um catálogo.', false],
    ['Oficina com site cadastrado e Instagram inativo.', false],
    ['Vi o site. O telefone não funciona.', false],
    ['No mapa não aparece site.', false],
  ])('%s fala de falha do site: %s', (frase, esperado) => {
    expect(alegaFalhaDoSite(frase)).toBe(esperado)
  })

  it('se a IA falhar, mantém a mensagem que já existia e avisa', async () => {
    const m = montar({ analisarComIa: async () => ({ ok: false, motivo: 'lotado' }) }, { mensagem: 'Escrevi à mão.' })
    const corpo = await (await analisar(m.app)).json()
    expect(corpo.lead.mensagem).toBe('Escrevi à mão.')
    expect(corpo.avisoIa).toBe('A IA está lotada agora. Tente de novo em alguns minutos. Mantive a mensagem que já estava.')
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
