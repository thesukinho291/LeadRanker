import { describe, expect, it } from 'vitest'
import {
  camposVazios,
  escolherPrimeira,
  guardarUltimaBusca,
  lerUltimaBusca,
  ordenarPorNota,
  primeiroNome,
  QUANTIDADES,
  SUGESTOES,
  valoresIniciais,
} from '../../src/lib/busca'

describe('SUGESTOES e QUANTIDADES', () => {
  it('mantém as sugestões e quantidades do plano', () => {
    expect(SUGESTOES).toEqual([
      'Padaria',
      'Salão de beleza',
      'Restaurante',
      'Academia',
      'Pet shop',
      'Dentista',
      'Oficina',
      'Farmácia',
    ])
    expect(QUANTIDADES).toEqual([5, 10, 20, 30])
  })
})

describe('primeiroNome', () => {
  it('lê full_name primeiro e devolve só a primeira palavra', () => {
    expect(primeiroNome({ full_name: '  Maria   Clara Silva ', name: 'Outra Pessoa' })).toBe('Maria')
  })

  it('usa name quando full_name está ausente ou em branco', () => {
    expect(primeiroNome({ full_name: '   ', name: 'João Pedro' })).toBe('João')
    expect(primeiroNome({ name: 'Ana' })).toBe('Ana')
  })

  it('devolve vazio quando não há nome válido', () => {
    expect(primeiroNome(undefined)).toBe('')
    expect(primeiroNome(null)).toBe('')
    expect(primeiroNome({})).toBe('')
    expect(primeiroNome({ full_name: 123, name: '   ' })).toBe('')
  })
})

describe('lerUltimaBusca e guardarUltimaBusca', () => {
  it('guarda e lê de volta limpando espaços', () => {
    const salvo = guardarUltimaBusca({ ramo: ' padaria ', cidade: ' Sorocaba ', quantidade: 20 })
    expect(lerUltimaBusca(salvo)).toEqual({ ramo: 'padaria', cidade: 'Sorocaba', quantidade: 20 })
  })

  it('volta para 10 quando a quantidade guardada está fora das opções', () => {
    expect(lerUltimaBusca('{"ramo":"oficina","cidade":"Itu","quantidade":17}')).toEqual({
      ramo: 'oficina',
      cidade: 'Itu',
      quantidade: 10,
    })
  })

  it.each([null, undefined, '', 'texto solto', '[]', '{"ramo":" ","cidade":""}'])(
    'devolve null para %s',
    (texto) => expect(lerUltimaBusca(texto)).toBeNull(),
  )
})

describe('valoresIniciais', () => {
  it('usa a última busca guardada mesmo na demonstração', () => {
    const texto = guardarUltimaBusca({ ramo: 'dentista', cidade: 'Campinas', quantidade: 5 })
    expect(valoresIniciais(texto, true)).toEqual({
      ramo: 'dentista',
      cidade: 'Campinas',
      quantidade: 5,
      exemplo: false,
    })
  })

  it('preenche padaria e Sorocaba na demonstração sem busca guardada', () => {
    expect(valoresIniciais(null, true)).toEqual({
      ramo: 'padaria',
      cidade: 'Sorocaba',
      quantidade: 10,
      exemplo: true,
    })
  })

  it('começa em branco na conta real sem busca guardada', () => {
    expect(valoresIniciais(null, false)).toEqual({
      ramo: '',
      cidade: '',
      quantidade: 10,
      exemplo: false,
    })
  })
})

describe('ordenarPorNota e escolherPrimeira', () => {
  const lista = [
    { id: 'media', nota: 54, etapa: 'novo' as const },
    { id: 'quente-contatada', nota: 92, etapa: 'contatado' as const },
    { id: 'boa-nova', nota: 78, etapa: 'novo' as const },
  ]

  it('ordena da maior nota para a menor sem alterar o array original', () => {
    const copia = [...lista]
    const ordenados = ordenarPorNota(lista)
    expect(ordenados.map((l) => l.id)).toEqual(['quente-contatada', 'boa-nova', 'media'])
    expect(lista).toEqual(copia)
  })

  it('começa pela primeira com etapa novo na ordem das notas', () => {
    const ordenados = ordenarPorNota(lista)
    expect(escolherPrimeira(ordenados)?.id).toBe('boa-nova')
  })

  it('cai para a primeira da lista quando todas já mudaram de etapa', () => {
    const todasContatadas = ordenarPorNota(lista).map((l) => ({ ...l, etapa: 'contatado' as const }))
    expect(escolherPrimeira(todasContatadas)?.id).toBe('quente-contatada')
    expect(escolherPrimeira([])).toBeUndefined()
  })
})

describe('camposVazios', () => {
  it('não reclama quando está tudo preenchido', () => {
    expect(camposVazios({ oferta: 'sites', nome: 'Ana', nicho: 'padaria', cidade: 'Itu' })).toEqual({})
  })

  it('avisa cada campo em branco, contando só espaços como vazio', () => {
    expect(Object.keys(camposVazios({ oferta: ' ', nome: '', nicho: '  ', cidade: '' }))).toEqual([
      'oferta',
      'nome',
      'nicho',
      'cidade',
    ])
  })

  it('só olha os campos que a tela está mostrando', () => {
    expect(Object.keys(camposVazios({ nicho: 'padaria', cidade: '' }))).toEqual(['cidade'])
  })
})
