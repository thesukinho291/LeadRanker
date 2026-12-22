import { describe, expect, it } from 'vitest'
import { arredondarComoPython } from '../../server/nota/arredondar'
import { calcularNota, ofertaDigital, type DadosParaNota } from '../../server/nota/calcularNota'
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
      nota: 35, classificacao: 'medio',
      partes: { falar: 20, combina: 12, funcionando: 0, confiaveis: 3, provisoria: true },
    })
  })

  it('contato direto com baixa confiança perde pontos', () => {
    const baixa = calcularNota({ ...A, confianca: { ...A.confianca, telefone: { nivel: 'baixa', origem: 'mapa', motivo: '' } } })
    expect(baixa.partes.falar).toBeLessThan(calcularNota(A).partes.falar)
  })

  it('distingue celular, fixo e WhatsApp confirmado', () => {
    const fixo = calcularNota(A)
    const entrada = { ...A, telefone: '+55 (15) 99876-5432' }
    const celular = calcularNota(entrada)
    const whatsapp = calcularNota({
      ...entrada, whatsapp: entrada.telefone,
      confianca: { ...A.confianca, whatsapp: { nivel: 'alta', origem: 'site', motivo: '' } },
    })
    expect(fixo.motivos[0]).toContain('Tem telefone fixo')
    expect(celular.motivos[0]).toContain('Tem celular')
    expect(celular.motivos[0]).not.toContain('WhatsApp')
    expect(celular.partes.falar).toBeGreaterThan(fixo.partes.falar)
    expect(celular.partes.falar).toBeLessThan(whatsapp.partes.falar)
    expect(whatsapp.partes.falar).toBe(30)
  })

  it.each(['Sites', 'Website', 'página', 'loja virtual', 'software', 'sistema', 'aplicativo', 'marketing digital'])(
    'prioriza quem não tem site cadastrado para a oferta %s', (oferta) => {
      const semSite = calcularNota({ ...A, oferta, siteCadastrado: ' ' })
      const comSite = calcularNota({ ...A, oferta, siteCadastrado: 'loja.exemplo' })
      expect(semSite.nota).toBeGreaterThan(comSite.nota)
      expect(semSite.motivos[1]).toContain('Não tem site cadastrado')
      expect(semSite.partes.provisoria).toBe(true)
    },
  )

  it.each(['', 'contabilidade', 'uniformes para visitas', 'serviços sistêmicos', 'marketing impresso'])(
    'trata o cadastro de site como neutro para a oferta %s', (oferta) => {
      expect(calcularNota({ ...A, oferta, siteCadastrado: '' }))
        .toEqual(calcularNota({ ...A, oferta, siteCadastrado: 'loja.exemplo' }))
    },
  )

  it('respeita os tetos e faz as partes somarem a nota', () => {
    const confianca = Object.fromEntries(Object.keys(A.confianca).map((c) => [c, { nivel: 'alta', origem: 'site', motivo: '' }])) as DadosParaNota['confianca']
    const forte = { ...A, whatsapp: A.telefone, site: { ...site, temWhatsapp: true }, editadoEm: '2026-12-01', confianca }
    const cenarios = [
      [calcularNota(forte), 69],
      [calcularNota({ ...forte, ia: { ...ia, combina: { nivel: 'incerto', motivo: '' } } }), 69],
      [calcularNota({ ...forte, ia: { ...ia, combina: { nivel: 'media', motivo: 'Site bem completo.' } } }), 69],
      [calcularNota({ ...forte, ia: { ...ia, combina: { nivel: 'baixa', motivo: 'Site bem completo.' } } }), 49],
      [calcularNota({ ...forte, ia, rede: true, motivoRede: "nome contém 'sorridents'" }), 25],
      [calcularNota({ ...forte, ia: { ...ia, parece_ativa: 'nao' } }), 29],
    ] as const
    for (const [{ nota, partes: { falar, combina, funcionando, confiaveis } }, teto] of cenarios) {
      expect(nota).toBe(teto)
      expect(falar + combina + funcionando + confiaveis).toBe(nota)
    }
  })

  it('limita a 69 o site completo que a IA considerou combinação média', () => {
    const alta = { nivel: 'alta', origem: 'site', motivo: '' } as const
    const nota = calcularNota({
      ...A, whatsapp: '(15) 99876-5432', site: { ...site, temWhatsapp: true },
      confianca: { ...A.confianca, whatsapp: alta, site: alta, endereco: A.confianca.telefone },
      ia: { ...ia, combina: { nivel: 'media', motivo: 'Site bem completo.' } },
    })
    expect(nota).toMatchObject({
      nota: 69, classificacao: 'bom',
      partes: { falar: 30, combina: 20, funcionando: 15, confiaveis: 4, provisoria: false },
    })
    expect(nota.motivos[1]).toContain('Site bem completo.')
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
  const perfil = { nome: 'Ana', empresa: 'Conta Certa', oferta: 'Contabilidade para pequenos negócios.' }

  it('diz quem escreve, o que oferece e onde achou a empresa', () => {
    expect(mensagemPadrao({ nome: 'Padaria Exemplo', site: '', perfil })).toBe(
      'Oi, tudo bem? Meu nome é Ana, da Conta Certa, e trabalho com contabilidade para pequenos negócios. ' +
      'Encontrei Padaria Exemplo no mapa. Posso te mostrar como funciona?',
    )
  })

  it('só fala da falta de site para quem vende site, e só quando não há site cadastrado', () => {
    const site = { ...perfil, empresa: '', oferta: 'sites e software' }
    expect(mensagemPadrao({ nome: 'Padaria Exemplo', site: '', perfil: site })).toContain('no mapa, mas não achei o site de vocês.')
    expect(mensagemPadrao({ nome: 'Padaria Exemplo', site: 'https://x.com', perfil: site })).not.toMatch(/achei/)
    expect(mensagemPadrao({ nome: 'Padaria Exemplo', site: '', perfil: { ...site, oferta: 'Faço sites' } })).toContain('Meu nome é Ana, e faço sites. ')
    expect(mensagemPadrao({ nome: '', site: 'https://x.com', perfil: { ...site, oferta: 'TI para lojas' } }))
      .toBe('Oi, tudo bem? Meu nome é Ana, e trabalho com TI para lojas. Encontrei vocês no mapa. Posso te mostrar como funciona?')
  })
})

describe('ofertaDigital', () => {
  it.each(['sites e software', 'Criação de sites', 'aplicativo', 'Loja virtual', 'sistemas de gestão', 'páginas de venda'])('%s é digital', (o) => {
    expect(ofertaDigital(o)).toBe(true)
  })
  it.each(['', 'sistemas de energia solar', 'manutenção de sítios', 'contabilidade', 'sistema de segurança', 'marmitas'])('%j não é', (o) => {
    expect(ofertaDigital(o)).toBe(false)
  })
})
