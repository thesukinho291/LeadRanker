import { describe, expect, it } from 'vitest'
import { conferirRegiao } from '../../server/ia/regiao'

describe('conferirRegiao', () => {
  const ofertaLocal = 'Faço sites aqui na região.'

  it.each([
    ['Sorocaba', 'sorocaba'],
    ['Sorocaba', 'Sorocaba, SP'],
    ['Sorocaba, SP', 'Sorocaba - SP'],
    ['São José dos Campos/SP', '  sao   jose dos campos (sp)  '],
    ['São Paulo SP', 'SÃO PAULO—SP'],
  ])('mantém a mensagem quando %s e %s são a mesma cidade', (empresa, remetente) => {
    expect(conferirRegiao(ofertaLocal, empresa, remetente)).toBe(ofertaLocal)
  })

  it.each([
    ['Bom Jesus - PI', 'Bom Jesus, RS'],
    ['Paracatu, MG', 'Sorocaba, SP'],
    ['Paracatu', ''],
    ['', 'Sorocaba'],
    ['', ' '],
    ['Não informado', 'não informado'],
  ])('tira a proximidade quando as cidades são %j e %j', (empresa, remetente) => {
    expect(conferirRegiao(ofertaLocal, empresa, remetente)).toBe('Faço sites.')
  })

  it.each([
    ['Fazemos sites e software AQUI NA REGIÃO. Quer ver uma ideia?', 'Fazemos sites e software. Quer ver uma ideia?'],
    ['Aqui é a Ana, faço sites aqui perto. Vi vocês em Paracatu.', 'Aqui é a Ana, faço sites. Vi vocês em Paracatu.'],
    ['Desenvolvo sites por aqui, tudo bem?', 'Desenvolvo sites, tudo bem?'],
    ['Faço sites aqui por perto. Quer ver uma ideia?', 'Faço sites. Quer ver uma ideia?'],
    ['Faço sites aqui em Paracatu - MG!', 'Faço sites!'],
  ])('corrige %j sem mexer no restante', (mensagem, esperada) => {
    expect(conferirRegiao(mensagem, 'Paracatu, MG', 'Sorocaba, SP')).toBe(esperada)
  })

  it.each([
    'Faço sites aqui em Sorocaba.',
    'Faço sites aqui em SOROCABA (SP) para pequenas empresas.',
    'Sou de Sorocaba. Vi vocês em Paracatu.',
    'Aqui é a Ana. Vi vocês em Paracatu. Posso mandar uma ideia por aqui?',
    'Encontrei vocês no mapa na região de Paracatu.',
    'Oi, aqui da PachBann, faço sites.',
    'Vi aqui no seu site que vocês trocam óleo.',
    'Achei vocês aqui no Google.',
    'Trabalho aqui em Sorocaba e atendo pela internet.',
    'Sou daqui de Sorocaba e faço sites.',
    'Sou de Sorocaba e atendo empresas de Paracatu.',
  ])('mantém uma frase verdadeira ou sem alegação de proximidade: %j', (mensagem) => {
    expect(conferirRegiao(mensagem, 'Paracatu', 'Sorocaba, SP')).toBe(mensagem)
  })

  it.each([
    'Somos aqui da região. Quer ver meu trabalho?',
    'A gente atende aqui perto de vocês.',
    'Sou seu vizinho e faço sites.',
    'Faço sites aqui na região de Paracatu.',
    'Faço sites aqui em Sorocaba do Sul.',
    'Faço sites aqui em Sorocaba, MG.',
    'Somos daqui e fazemos sites.',
    'Trabalho nesta região.',
    'Trabalho aqui no centro.',
    'Somos aqui da nossa cidade.',
    'Atendo aqui na Vila Nova.',
    'Sou de Paracatu e faço sites.',
    'Sou daqui de Paracatu.',
    'Moramos em Paracatu.',
    'Faço sites aqui em Paracatu, MG para vocês.',
    'Desenvolvo sites aqui na região e ofereço suporte presencial.',
  ])('recusa a frase quando tirar um trecho pode mudar o sentido: %j', (mensagem) => {
    expect(conferirRegiao(mensagem, 'Paracatu', 'Sorocaba, SP')).toBeNull()
  })

  it('aceita cidade escrita com símbolos no perfil', () => {
    expect(conferirRegiao('Sou de Paracatu.', 'Paracatu (região [MG', 'Sorocaba (centro')).toBe('Sou de Paracatu.')
  })

  it('verifica todas as frases, mesmo quando uma referência à cidade é verdadeira', () => {
    expect(conferirRegiao('Faço sites aqui em Sorocaba. Somos vizinhos!', 'Paracatu', 'Sorocaba'))
      .toBeNull()
  })

  it('confere a UF quando a mensagem cita o nome comum às duas cidades', () => {
    expect(conferirRegiao('Faço sites aqui em Bom Jesus, RS.', 'Bom Jesus, PI', 'Bom Jesus, RS'))
      .toBe('Faço sites aqui em Bom Jesus, RS.')
    expect(conferirRegiao('Faço sites aqui em Bom Jesus, PI.', 'Bom Jesus, PI', 'Bom Jesus, RS'))
      .toBe('Faço sites.')
    expect(conferirRegiao('Faço sites aqui em Bom Jesus.', 'Bom Jesus, PI', 'Bom Jesus, RS'))
      .toBeNull()
  })
})
