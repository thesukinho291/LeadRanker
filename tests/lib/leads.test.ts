import { describe, expect, it } from 'vitest'
import { camposMudados, escolherLead, linkInstagram, linkSite, linkTelefone, type DadosEdicao } from '../../src/lib/leads'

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
    mensagem: 'Olá!',
  }
  const dados: DadosEdicao = { ...lead, telefone: '' }

  it('trata contato nulo e campo vazio como iguais', () => {
    expect(camposMudados(lead, dados)).toEqual({})
  })

  it('envia só os campos alterados, inclusive quando um valor é apagado', () => {
    expect(camposMudados(lead, { ...dados, nome: 'Nova loja', instagram: '', mensagem: 'Oi!' }))
      .toEqual({ nome: 'Nova loja', instagram: '', mensagem: 'Oi!' })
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
})
