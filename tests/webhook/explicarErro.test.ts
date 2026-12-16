import { describe, expect, it } from 'vitest'
import { explicarErro } from '../../server/webhook/explicarErro'

// 15:05 em UTC são 12:05 em Brasília.
const proxima = new Date('2026-12-16T15:05:00Z')

describe('explicarErro (tabela 7.4)', () => {
  it('demorou mais de 10 s', () => {
    expect(explicarErro(null, 'timeout', proxima)).toEqual({
      motivo: 'O CRM não respondeu em 10 segundos.',
      oQueFazer: 'Vamos tentar de novo às 12:05. Se repetir, veja se o CRM está fora do ar.',
    })
  })

  it('DNS: endereço não existe', () => {
    expect(explicarErro(null, 'dns', null)).toEqual({
      motivo: 'Não consegui chegar no endereço do webhook.',
      oQueFazer: 'Confira a URL na configuração.',
    })
  })

  it('conexão recusada, com nova tentativa marcada', () => {
    expect(explicarErro(null, 'rede', proxima)).toEqual({
      motivo: 'Não consegui chegar no endereço do webhook.',
      oQueFazer: 'Confira a URL na configuração. Nova tentativa automática às 12:05.',
    })
  })

  it.each([401, 403])('%s: assinatura', (status) => {
    expect(explicarErro(status, null, null)).toEqual({
      motivo: 'O CRM recusou a assinatura.',
      oQueFazer: 'Confira se o segredo é o mesmo nos dois lados.',
    })
  })

  it('404', () => {
    expect(explicarErro(404, null, null)).toEqual({
      motivo: 'Esse endereço de webhook não existe no CRM.',
      oQueFazer: 'Confira a URL.',
    })
  })

  it.each([422, 400])('%s: dados recusados, com o motivo que o CRM deu', (status) => {
    expect(explicarErro(status, null, null, '{"erro":"telefone sem DDD"}')).toEqual({
      motivo: 'O CRM recusou os dados: telefone sem DDD.',
      oQueFazer: 'Corrija o lead e reenvie. Reenviar sem corrigir vai dar o mesmo erro.',
    })
  })

  it('422 com resposta em texto puro usa o próprio texto', () => {
    expect(explicarErro(422, null, null, 'campo nome obrigatório').motivo).toBe('O CRM recusou os dados: campo nome obrigatório.')
  })

  it('429', () => {
    expect(explicarErro(429, null, proxima)).toEqual({
      motivo: 'O CRM pediu para ir mais devagar.',
      oQueFazer: 'Nova tentativa automática às 12:05.',
    })
  })

  it('5xx', () => {
    expect(explicarErro(500, null, proxima)).toEqual({
      motivo: 'Erro do lado do CRM (código 500).',
      oQueFazer: 'Nova tentativa automática às 12:05.',
    })
  })

  it('5xx depois da última tentativa', () => {
    expect(explicarErro(503, null, null)).toEqual({
      motivo: 'Erro do lado do CRM (código 503).',
      oQueFazer: 'Desisti depois de 5 tentativas. Quando o CRM voltar, use Reenviar.',
    })
  })

  it('URL recusada pela proteção (http, endereço interno)', () => {
    expect(explicarErro(null, 'url_recusada', null)).toEqual({
      motivo: 'O endereço do webhook não é aceito: precisa ser https e não pode ser um endereço interno.',
      oQueFazer: 'Confira a URL na configuração.',
    })
  })

  it('CRM respondeu com redirecionamento', () => {
    expect(explicarErro(null, 'redirecionamento', null)).toEqual({
      motivo: 'O CRM respondeu mandando para outro endereço (redirecionamento).',
      oQueFazer: 'Use na configuração o endereço final, sem redirecionamento.',
    })
  })

  it('no teste de conexão, erro passageiro não fala em tentativa automática', () => {
    expect(explicarErro(500, null, null, '', 'ping').oQueFazer).toBe('Teste de novo daqui a pouco. Se repetir, veja se o CRM está fora do ar.')
    expect(explicarErro(null, 'timeout', null, '', 'ping').oQueFazer).toBe('Teste de novo daqui a pouco. Se repetir, veja se o CRM está fora do ar.')
  })

  it('outro 4xx', () => {
    expect(explicarErro(405, null, null)).toEqual({
      motivo: 'O CRM recusou o envio (código 405).',
      oQueFazer: 'Confira a URL e o que o CRM espera receber.',
    })
  })
})
