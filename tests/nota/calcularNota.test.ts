import { describe, expect, it } from 'vitest'
import { arredondarComoPython } from '../../server/nota/arredondar'
import { calcularNota, type DadosParaNota } from '../../server/nota/calcularNota'
import { mensagemPadrao } from '../../server/nota/mensagemPadrao'

const A: DadosParaNota = {
  telefone: '(15) 3232-1010', whatsapp: '', instagram: '', email: '', site: null,
  rede: false, motivoRede: '', camposPreenchidosOsm: 4, editadoEm: null,
  agora: new Date('2026-12-16'),
  confianca: { telefone: { nivel: 'media', origem: 'mapa', motivo: '' }, whatsapp: null, site: null, endereco: null, instagram: null },
}

describe('arredondarComoPython', () => {
  it('arredonda metade para o número par, como o round() do Python', () => {
    expect(arredondarComoPython(12.5)).toBe(12)
    expect(arredondarComoPython(13.5)).toBe(14)
    expect(arredondarComoPython(83.55)).toBe(84)
  })
})

describe('calcularNota', () => {
  const ia = { combina: { nivel: 'alta' as const, motivo: 'Pode usar um catálogo.' }, parece_ativa: 'sim' as const }
  const site = { statusCode: 200, temFormulario: true, temWhatsapp: false, telefonesSite: [] }

  it('dá 6 pontos ao e-mail e limita a soma de contatos indiretos a 12', () => {
    const entrada = { ...A, telefone: '', email: 'loja@exemplo.test' }
    const nota = calcularNota(entrada)
    expect(nota.partes.falar).toBe(6)
    expect(nota.motivos[0]).toContain('e-mail')
    expect(calcularNota({ ...entrada, instagram: '@exemplo', site }).partes.falar).toBe(12)
  })

  it('busca tem quatro partes e nota provisória', () => {
    expect(calcularNota(A)).toMatchObject({
      nota: 37, classificacao: 'medio',
      partes: { falar: 20, combina: 12, funcionando: 2, confiaveis: 3, provisoria: true },
    })
  })

  it('contato direto com baixa confiança perde pontos', () => {
    const baixa = calcularNota({ ...A, confianca: { ...A.confianca, telefone: { nivel: 'baixa', origem: 'mapa', motivo: '' } } })
    expect(baixa.partes.falar).toBeLessThan(calcularNota(A).partes.falar)
  })

  it('site com contato e Instagram valem menos que telefone', () => {
    expect(calcularNota({ ...A, telefone: '', instagram: '@exemplo', site }).partes.falar).toBe(12)
    expect(calcularNota({ ...A, telefone: 'sem número', site: { ...site, temFormulario: false } }).partes.falar).toBe(0)
  })

  it('quem não precisa da oferta não passa de Médio, e rede não ganha ponto por combinar', () => {
    const forte = { ...A, site: { ...site, temWhatsapp: true }, editadoEm: '2026-12-01', confianca: { ...A.confianca, telefone: { nivel: 'alta' as const, origem: 'mapa' as const, motivo: '' } } }
    expect(calcularNota({ ...forte, ia }).nota).toBeGreaterThanOrEqual(70)
    expect(calcularNota({ ...forte, ia: { ...ia, combina: { nivel: 'baixa', motivo: 'Já tem um bom site.' } } }).nota).toBeLessThanOrEqual(49)
    expect(calcularNota({ ...forte, ia, rede: true }).partes.combina).toBe(5)
  })

  it('franquia fica em Frio, rede local e falta de contato travam em Médio', () => {
    const confianca = Object.fromEntries(Object.keys(A.confianca).map((c) => [c, { nivel: 'alta', origem: 'mapa', motivo: '' }])) as DadosParaNota['confianca']
    const entrada = { ...A, ia, confianca, site: { ...site, temFormulario: false } }
    expect(calcularNota(entrada).classificacao).toBe('quente')
    for (const motivoRede of ["nome contém 'sorridents'", 'possui marca cadastrada no OSM']) {
      expect(calcularNota({ ...entrada, rede: true, motivoRede })).toMatchObject({ nota: 25, classificacao: 'frio' })
    }
    // Três lojas com o mesmo nome podem ser de um dono só, da própria cidade.
    for (const motivoRede of ['nome aparece 3 vezes nesta busca', 'tag branch indica filial', '']) {
      expect(calcularNota({ ...entrada, rede: true, motivoRede })).toMatchObject({ nota: 49, classificacao: 'medio' })
    }
    expect(calcularNota({ ...entrada, telefone: '' })).toMatchObject({ nota: 49, classificacao: 'medio' })
  })

  it('prova de fechamento prevalece mesmo com site ativo', () => {
    expect(calcularNota({ ...A, site, ia: { ...ia, parece_ativa: 'nao' } })).toMatchObject({ nota: 29, classificacao: 'frio' })
    expect(calcularNota({ ...A, site, ia: { ...ia, parece_ativa: 'incerto' } }).partes.provisoria).toBe(false)
  })

  it('limita os motivos a 8', () => {
    expect(calcularNota({ ...A, rede: true, motivoRede: 'Nome de franquia.' }).motivos.length).toBeLessThanOrEqual(8)
  })
})

describe('mensagemPadrao', () => {
  it('sem site e sem Instagram fala de presença digital', () => {
    const m = mensagemPadrao({ nicho: 'Padaria', cidade: 'Sorocaba', site: '', instagram: '', siteBasico: false, siteMotivos: [] })
    expect(m).toContain('criar uma presença digital mais forte')
    expect(m).toContain('sobre empresas de padaria em Sorocaba')
  })

  it('site básico com motivo cita o motivo', () => {
    const m = mensagemPadrao({ nicho: '', cidade: '', site: 'http://x.com', instagram: '@x', siteBasico: true, siteMotivos: ['Site não usa HTTPS.'] })
    expect(m).toContain('melhorar o site atual, principalmente porque site não usa https')
  })
})
