import { describe, expect, it } from 'vitest'
import { arredondarComoPython } from '../../server/nota/arredondar'
import { calcularNota, type DadosParaNota } from '../../server/nota/calcularNota'
import { mensagemPadrao } from '../../server/nota/mensagemPadrao'

const A: DadosParaNota = {
  telefone: '(15) 3232-1010',
  endereco: 'Rua XV de Novembro, 100',
  site: '',
  instagram: '',
  siteBasico: false,
  siteMotivos: [],
  rede: false,
  motivoRede: '',
  camposPreenchidosOsm: 4,
}

describe('arredondarComoPython', () => {
  it('arredonda metade para o número par, como o round() do Python', () => {
    expect(arredondarComoPython(12.5)).toBe(12)
    expect(arredondarComoPython(13.5)).toBe(14)
    expect(arredondarComoPython(83.55)).toBe(84)
  })
})

describe('calcularNota', () => {
  it('empresa com telefone e sem site nem Instagram fica quente', () => {
    expect(calcularNota(A)).toMatchObject({
      nota: 84,
      partes: { contato: 90, presenca: 75, oportunidade: 90, dados: 78 },
      classificacao: 'quente',
    })
  })

  it('rede perde 35 pontos e ganha o motivo no fim', () => {
    const r = calcularNota({ ...A, rede: true, motivoRede: "nome contém 'subway'" })
    expect(r).toMatchObject({ nota: 40, classificacao: 'medio' })
    expect(r.motivos.at(-1)).toContain('Possível filial/rede')
  })

  it('empresa sem telefone e com site e Instagram fica fria', () => {
    const r = calcularNota({
      ...A,
      telefone: '',
      endereco: 'Endereço não informado',
      site: 'https://exemplo.com.br',
      instagram: '@exemplo',
      camposPreenchidosOsm: 2,
    })
    expect(r).toMatchObject({
      nota: 14,
      partes: { contato: 10, presenca: 0, oportunidade: 30, dados: 24 },
      classificacao: 'frio',
    })
  })

  it('limita os motivos a 8', () => {
    const r = calcularNota({ ...A, siteBasico: true, siteMotivos: ['Site não usa HTTPS.'], rede: true, motivoRede: 'x' })
    expect(r.motivos.length).toBeLessThanOrEqual(8)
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
