import { describe, expect, it } from 'vitest'
import { camposMudados, escolherLead, linkEmail, linkInstagram, linkSite, linkTelefone, lojaDaRua, motivoCurto, motivosDasPartes, proximaParaFalar, ramoECidade, sugestoesDisponiveis, type DadosEdicao, type Lead, type Sugestao } from '../../src/lib/leads'

describe('motivosDasPartes', () => {
  const lead = {
    nota_partes: { falar: 24, combina: 20, funcionando: 13, confiaveis: 12, provisoria: false },
    motivos: ['Tem telefone.', 'Combina com a oferta.', 'O site abre.', 'O mapa é recente.', 'Os dados têm boa confiança.', 'Possível rede.'],
    rede: true,
  }

  it('mantém os motivos antigos quando as partes não estão no formato novo', () => {
    expect(motivosDasPartes({ ...lead, nota_partes: { contato: 20 } })).toBeUndefined()
  })

  it('separa os motivos da atividade e da trava de rede', () => {
    expect(motivosDasPartes(lead)).toEqual({
      pontos: lead.nota_partes,
      falar: ['Tem telefone.'], combina: ['Combina com a oferta.'],
      funcionando: ['O site abre.', 'O mapa é recente.'],
      confiaveis: ['Os dados têm boa confiança.'], outros: ['Possível rede.'],
    })
  })
})

describe('sugestoesDisponiveis', () => {
  it('ignora fontes inseguras e campos preenchidos ou editados', () => {
    const sugestao: Sugestao = { campo: 'site', valor: 'https://loja.example', link: 'https://loja.example/origem', titulo: 'Loja' }
    const lead = { telefone: '11987654321', site: '', instagram: '', editados: ['instagram'] as const, sugestoes: [
      sugestao,
      { ...sugestao, link: 'javascript:alert(1)' },
      { ...sugestao, campo: 'telefone' as const },
      { ...sugestao, campo: 'instagram' as const },
    ] }
    expect(sugestoesDisponiveis(lead)).toEqual([sugestao])
    expect(sugestoesDisponiveis({ ...lead, sugestoes: undefined })).toEqual([])
  })
})

describe('escolherLead', () => {
  const lista = [{ id: 'a' }, { id: 'b' }]

  it.each([true, false])('abre um ID presente na lista (computador: %s)', (computador) => {
    expect(escolherLead(lista, 'b', computador)).toBe(lista[1])
    expect(escolherLead([], 'b', computador)).toBeUndefined()
  })

  it.each([null, 'fora'])('usa o primeiro no computador e volta à lista no celular para %s', (id) => {
    expect(escolherLead(lista, id, true)).toBe(lista[0])
    expect(escolherLead(lista, id, false)).toBeUndefined()
  })
})

describe('camposMudados', () => {
  const lead = {
    nome: 'Loja',
    telefone: null,
    whatsapp: '11987654321',
    site: 'loja.example',
    instagram: '@loja',
    endereco: 'Rua Um',
  }
  const dados: DadosEdicao = { ...lead, telefone: '' }

  it('trata contato nulo e campo vazio como iguais', () => {
    expect(camposMudados(lead, dados)).toEqual({})
  })

  it('envia só os campos alterados, inclusive quando um valor é apagado', () => {
    expect(camposMudados(lead, { ...dados, nome: 'Nova loja', instagram: '' }))
      .toEqual({ nome: 'Nova loja', instagram: '' })
  })
})

describe('links de contato', () => {
  it('limpa a formatação do telefone antes de criar o link', () => {
    expect(linkTelefone(' +55 (11) 98765-4321 ')).toBe('tel:+5511987654321')
    expect(linkTelefone(null)).toBeUndefined()
    expect(linkTelefone('javascript:123')).toBeUndefined()
  })

  it.each(['@loja.oficial', 'loja.oficial', 'http://instagram.com/loja.oficial/', 'https://www.instagram.com/loja.oficial/?igsh=abc'])(
    'converte %s para o link do perfil',
    (valor) => expect(linkInstagram(valor)).toBe('https://www.instagram.com/loja.oficial'),
  )

  it.each(['https://instagram.com.example/loja', 'https://instagram.com/p/abc', 'javascript:alert(1)', '@loja..oficial', 'loja oficial'])(
    'deixa o Instagram %s como texto',
    (valor) => expect(linkInstagram(valor)).toBeUndefined(),
  )

  it('aceita site HTTP, HTTPS ou com domínio sem protocolo', () => {
    expect(linkSite('http://loja.example')).toBe('http://loja.example/')
    expect(linkSite('https://loja.example/contato')).toBe('https://loja.example/contato')
    expect(linkSite('loja.example/contato')).toBe('https://loja.example/contato')
  })

  it.each(['javascript:alert(1)', 'ftp://loja.example', 'https://', 'https://loja.example@outro.example', 'site da loja'])(
    'deixa o site %s como texto',
    (valor) => expect(linkSite(valor)).toBeUndefined(),
  )

  it('cria mailto: só para e-mail simples válido', () => {
    expect(linkEmail('contato@loja.com.br')).toBe('mailto:contato@loja.com.br')
    expect(linkEmail(' vendas+site@sub.loja-1.example ')).toBe('mailto:vendas+site@sub.loja-1.example')
    expect(linkEmail(undefined)).toBeUndefined()
    expect(linkEmail('')).toBeUndefined()
  })

  it.each([
    'contato @loja.com',
    'contato@loja.com\n',
    'contato@loja.com\r\nbcc=outro@loja.com',
    'contato@loja.com?subject=oi',
    'contato@loja.com&cc=outro@loja.com',
    'mailto:contato@loja.com',
    'loja#vendas@loja.com',
    'loja%0A@loja.com',
    'contato@loja',
    'contato@loja..com',
    '.contato@loja.com',
    'contato.@loja.com',
    'a@b@c.com',
  ])(
    'deixa o e-mail %s como texto',
    (valor) => expect(linkEmail(valor)).toBeUndefined(),
  )
})

describe('textos da empresa', () => {
  it('junta ramo e cidade com o que existir', () => {
    expect(ramoECidade({ nicho: 'pet shop', cidade: 'Sorocaba' })).toBe('Pet shop em Sorocaba')
    expect(ramoECidade({ nicho: '', cidade: 'Sorocaba' })).toBe('Sorocaba')
    expect(ramoECidade({ nicho: 'ótica', cidade: ' ' })).toBe('Ótica')
    expect(ramoECidade({ nicho: '', cidade: '' })).toBe('')
  })

  it('resume o motivo em até duas frases: falar e combinar', () => {
    const nova = {
      nota_partes: { falar: 24, combina: 20, funcionando: 13, confiaveis: 12, provisoria: false },
      motivos: ['Tem WhatsApp.', 'Combina com a oferta.', 'O site abre.', 'O mapa é recente.', 'Dados bons.'],
      rede: false,
    }
    expect(motivoCurto(nova)).toBe('Tem WhatsApp. Combina com a oferta.')
    expect(motivoCurto({ ...nova, nota_partes: null })).toBe('Tem WhatsApp. Combina com a oferta.')
    expect(motivoCurto({ ...nova, nota_partes: null, motivos: [] })).toBe('')
  })

  it('leva para a rua só o que a fachada mostra', () => {
    const lead = { id: 'a', nome: 'Loja', nicho: 'padaria', nota: 71, classificacao: 'quente', telefone: '1' } as Lead
    expect(lojaDaRua(lead)).toEqual({ id: 'a', nome: 'Loja', ramo: 'padaria', nota: 71, temperatura: 'quente' })
  })
})

describe('proximaParaFalar', () => {
  const leads = [
    { id: 'a', etapa: 'novo' }, { id: 'b', etapa: 'contatado' }, { id: 'c', etapa: 'novo' }, { id: 'd', etapa: 'perdido' },
  ] as const

  it('pula quem já foi contatado e, no fim, volta ao começo', () => {
    expect(proximaParaFalar(leads, 'a')?.id).toBe('c')
    expect(proximaParaFalar(leads, 'c')?.id).toBe('a')
  })

  it('não devolve a própria empresa quando ela é a única', () => {
    expect(proximaParaFalar([leads[0]], 'a')).toBeUndefined()
    expect(proximaParaFalar([], 'a')).toBeUndefined()
  })

  it('funciona quando a atual não está na lista', () => {
    expect(proximaParaFalar(leads, 'zzz')?.id).toBe('a')
  })
})
