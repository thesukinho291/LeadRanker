import { describe, expect, it } from 'vitest'
import { perdeuAcentos } from '../../server/ia/acentos'

describe('perdeuAcentos', () => {
  it.each([
    'Aqui e o Mario da Pachbann, faco sites... Se fizer sentido para voces',
    'NAO, obrigado.',
    'Posso mostrar uma pagina do nosso catalogo?',
    'Ola! Posso mostrar nossa pagina de serviço?',
  ])('detecta sinais em %s', (texto) => {
    expect(perdeuAcentos(texto)).toBe(true)
  })

  it('não confunde o nome da empresa, que pode vir sem acento no cadastro', () => {
    const mensagem = 'Oi! Vi a Auto Mecanica Ja Otima no mapa.'
    expect(perdeuAcentos(mensagem)).toBe(true)
    expect(perdeuAcentos(mensagem, 'AUTO MECANICA JA OTIMA')).toBe(false)
    expect(perdeuAcentos(mensagem + ' Faco sites.', 'AUTO MECANICA JA OTIMA')).toBe(true)
  })

  it.each([
    '', 'Oi, tudo bem?', 'Posso falar sobre o seu site?',
    'Eu catalogo produtos.', 'Secretaria, secretaria!',
    'Olá! Faço sites e posso mostrar um catálogo para vocês.',
    'Vocês querem ver a página?', 'Oi! Veja https://exemplo.com/pagina/servico ou @faco.',
    'Veja servico.com.br para saber mais.', 'Por favor, ate os fios.',
  ])('aceita %s', (texto) => {
    expect(perdeuAcentos(texto)).toBe(false)
  })
})
