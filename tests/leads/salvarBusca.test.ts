import { describe, expect, it } from 'vitest'
import { montarLinhas, salvarBusca, type LeadExistente } from '../../server/leads/salvarBusca'
import type { EmpresaBruta } from '../../server/fontes/tipos'

const agora = new Date('2026-12-16T12:00:00Z')

function empresa(extra: Partial<EmpresaBruta> = {}): EmpresaBruta {
  return {
    osmType: 'node',
    osmId: 10,
    nome: 'Padaria Exemplo',
    telefoneBruto: '(15) 3232-1010',
    site: '',
    instagram: '',
    email: '',
    endereco: 'Rua A, 1 - Centro',
    lat: -23.5,
    lon: -47.45,
    editadoEm: '2025-06-01T00:00:00Z',
    versao: 3,
    camposPreenchidosOsm: 4,
    rede: false,
    motivoRede: '',
    ...extra,
  }
}

describe('montarLinhas', () => {
  it('prioriza o lead sem site para oferta digital e mantém o cadastro de site neutro para contabilidade', () => {
    const comSite = empresa({ site: 'padaria.exemplo', email: 'loja@exemplo.test', editadoEm: null, camposPreenchidosOsm: 5 })
    const semSite = empresa({ osmId: 11, telefoneBruto: '(15) 99876-5432', email: 'loja@exemplo.test', editadoEm: null })
    const semEmail = { ...semSite, osmId: 12, email: '', camposPreenchidosOsm: 3 }
    const empresas = [comSite, semSite, semEmail]
    const digitais = montarLinhas(empresas, [], 'Sorocaba', 'padaria', agora, 'criação de sites')
    const contabeis = montarLinhas(empresas, [], 'Sorocaba', 'padaria', agora, 'contabilidade')
    expect(digitais.map((lead) => lead.nota)).toEqual([38, 55, 55])
    expect(digitais[1].motivos).toEqual(expect.arrayContaining([expect.stringContaining('Não tem site cadastrado')]))
    expect(contabeis.map((lead) => lead.nota)).toEqual([38, 43, 43])
    const semSiteComFixo = { ...comSite, site: '', email: '', camposPreenchidosOsm: 3 }
    expect(montarLinhas([semSiteComFixo], [], 'Sorocaba', 'padaria', agora, 'contabilidade')[0].nota).toBe(contabeis[0].nota)
  })

  it('grava o e-mail e conta o contato na nota', () => {
    const [lead] = montarLinhas([empresa({ telefoneBruto: '', email: 'loja@exemplo.test' })], [], 'Sorocaba', 'padaria', agora)
    expect(lead).toMatchObject({ email: 'loja@exemplo.test', nota_partes: { falar: 6 } })
  })

  it('monta o lead com telefone padronizado, nota e confiança', () => {
    const [l] = montarLinhas([empresa()], [], 'Sorocaba', 'padaria', agora)
    expect(l.osm_type).toBe('node')
    expect(l.osm_id).toBe(10)
    expect(l.telefone).toBe('+551532321010')
    expect(l.cidade).toBe('Sorocaba')
    expect(l.nicho).toBe('padaria')
    expect(typeof l.nota).toBe('number')
    expect(l.nota_partes).toEqual({ falar: 20, combina: 12, funcionando: 0, confiaveis: 7, provisoria: true })
    expect(['quente', 'bom', 'medio', 'frio']).toContain(l.classificacao)
    expect((l.confianca as Record<string, unknown>).telefone).toBeTruthy()
  })

  it('nunca manda etapa, para a busca repetida não mexer no funil', () => {
    const existente: LeadExistente = {
      id: 'a1', osm_type: 'node', osm_id: 10, nome: 'Padaria Exemplo', telefone: '+551532321010', whatsapp: null,
      site: '', instagram: '', endereco: 'Rua A, 1 - Centro', lat: -23.5, lon: -47.45, editados: [], site_analise: null,
    }
    const linhas = montarLinhas([empresa()], [existente], 'Sorocaba', 'padaria', agora)
    expect(linhas[0]).not.toHaveProperty('etapa')
    expect(linhas[0]).not.toHaveProperty('owner_id')
  })

  it('mantém o dado que a pessoa editou, em vez do que veio do mapa', () => {
    const existente: LeadExistente = {
      id: 'a1', osm_type: 'node', osm_id: 10, nome: 'Padaria Exemplo', telefone: '+5515999990000', whatsapp: null,
      site: '', instagram: '', endereco: 'Rua A, 1 - Centro', lat: -23.5, lon: -47.45, editados: ['telefone'], site_analise: null,
    }
    const [l] = montarLinhas([empresa()], [existente], 'Sorocaba', 'padaria', agora)
    expect(l.telefone).toBe('+5515999990000')
    expect((l.confianca as Record<string, { origem: string }>).telefone.origem).toBe('editado')
  })

  it.each([false, true])('reaproveita a análise na busca repetida com analise_falhou=%s', (analiseFalhou) => {
    const existente: LeadExistente = {
      id: 'a1', osm_type: 'node', osm_id: 10, nome: 'Padaria Exemplo', telefone: '+551532321010', whatsapp: null,
      site: '', instagram: '', endereco: '', lat: -23.5, lon: -47.45, editados: [], site_analise: null,
      ia: {
        combina: { nivel: 'alta', motivo: 'Faz pães artesanais.', prova: 'Pães artesanais' },
        parece_ativa: 'sim', prova_ativa: 'Aberta de segunda a sábado', analise_falhou: analiseFalhou,
      },
    }
    const [lead] = montarLinhas([empresa()], [existente], 'Sorocaba', 'padaria', agora)
    expect(lead.nota_partes).toMatchObject({ combina: 30, funcionando: 12, provisoria: analiseFalhou })
    expect(lead).not.toHaveProperty('ia')
  })

  it('descarta o contato do site antigo quando o mapa troca o site', () => {
    const existente: LeadExistente = {
      id: 'a1', osm_type: 'node', osm_id: 10, nome: 'Padaria Exemplo', telefone: null,
      whatsapp: '+5515998765432', site: 'https://antigo.exemplo', instagram: '', endereco: '',
      lat: -23.5, lon: -47.45, editados: [],
      site_analise: {
        statusCode: 200, tempoResposta: 100, https: true, titulo: 'Padaria', temFormulario: true,
        temWhatsapp: true, temInstagram: false, telefonesSite: [], whatsappSite: '+5515998765432',
        siteBasico: false, textoLimpo: '', motivos: [],
      },
    }
    const [l] = montarLinhas([empresa({ telefoneBruto: '', site: 'https://novo.exemplo' })], [existente], 'Sorocaba', 'padaria', agora)
    expect(l).toMatchObject({ site_analise: null, whatsapp: null, nota_partes: { falar: 0, provisoria: true } })
  })

  it('marca como duplicado quando outro lead da conta tem o mesmo telefone', () => {
    const outro: LeadExistente = {
      id: 'b2', osm_type: 'way', osm_id: 99, nome: 'Padaria do Centro', telefone: '+551532321010', whatsapp: null,
      site: '', instagram: '', endereco: '', lat: -23.6, lon: -47.5, editados: [], site_analise: null,
    }
    const [l] = montarLinhas([empresa()], [outro], 'Sorocaba', 'padaria', agora)
    expect(l.duplicado_de).toBe('b2')
  })

  it('sem telefone com DDD, deixa o telefone vazio em vez de inventar', () => {
    const [l] = montarLinhas([empresa({ telefoneBruto: '3232-1010' })], [], 'Sorocaba', 'padaria', agora)
    expect(l.telefone).toBeNull()
  })
})

describe('salvarBusca', () => {
  it('acha o lead editado mesmo depois das primeiras 1.000 linhas', async () => {
    const outros = Array.from({ length: 1000 }, (_, i) => ({
      id: `a${i}`, osm_type: 'node', osm_id: 5000 + i, nome: `Outra ${i}`, telefone: null, whatsapp: null, site: '', instagram: '',
      endereco: '', lat: 0, lon: 0, editados: [], site_analise: null,
    }))
    const editado = { ...outros[0], id: 'z', osm_id: 10, nome: 'Padaria Exemplo', telefone: '+5515999998888', editados: ['telefone'] }
    const banco = [...outros, editado]
    let gravadas: Array<Record<string, unknown>> = []
    const conta = {
      select: () => ({ order: () => ({ range: async (de: number, ate: number) => ({ data: banco.slice(de, Math.min(ate, de + 999) + 1), error: null }) }) }),
      upsert: (_tabela: string, linhas: Array<Record<string, unknown>>) => {
        gravadas = linhas
        return { select: async () => ({ data: linhas, error: null }) }
      },
    }
    await salvarBusca('u1', [empresa()], 'Sorocaba', 'padaria', { agora, conta: conta as never, oferta: 'sites' })
    expect(gravadas[0].telefone).toBe('+5515999998888')
    expect(gravadas[0].motivos).toContain('Não tem site cadastrado. A análise pode confirmar se combina com sua oferta.')
  })
})
