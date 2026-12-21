import { describe, expect, it } from 'vitest'
import { normalizarTelefone } from '../../server/qualidade/telefone'
import { avaliarConfianca, confiancaGeral } from '../../server/qualidade/confianca'
import { acharDuplicado } from '../../server/qualidade/duplicados'

const agora = new Date('2026-12-16T12:00:00Z')

describe('normalizarTelefone', () => {
  it('pega o primeiro número válido de uma lista', () => {
    expect(normalizarTelefone('(15) 3232-1010; (15) 99876-5432')).toBe('+551532321010')
  })
  it('aceita número com +55 e espaços', () => {
    expect(normalizarTelefone('+55 15 99876 5432')).toBe('+5515998765432')
  })
  it('aceita zero de operadora antes do DDD', () => {
    expect(normalizarTelefone('015 3232-1010')).toBe('+551532321010')
  })
  it('não inventa DDD', () => {
    expect(normalizarTelefone('3232-1010')).toBeNull()
  })
  it('vazio vira null', () => {
    expect(normalizarTelefone('')).toBeNull()
  })
})

const base = {
  telefoneMapa: '+551532321010',
  telefonesSite: [] as string[],
  whatsapp: null as string | null,
  whatsappSite: null as string | null,
  editadoEm: '2026-01-10T00:00:00Z',
  site: 'https://exemplo.com.br',
  endereco: 'Rua A, 10',
  instagram: '',
  editados: [] as string[],
}

describe('avaliarConfianca', () => {
  it('mesmo número no mapa e no site é confiança alta', () => {
    const c = avaliarConfianca({ ...base, telefonesSite: ['+551532321010'] }, agora)
    expect(c.telefone).toEqual({ nivel: 'alta', motivo: 'Mesmo número no mapa e no site.', origem: 'mapa' })
  })
  it('números diferentes ficam média e mostram os dois', () => {
    const c = avaliarConfianca({ ...base, telefonesSite: ['+5515998765432'] }, agora)
    expect(c.telefone?.nivel).toBe('media')
    expect(c.telefone?.motivo).toContain('+551532321010')
    expect(c.telefone?.motivo).toContain('+5515998765432')
  })
  it('só no mapa com cadastro de 4 anos é confiança baixa', () => {
    const c = avaliarConfianca({ ...base, editadoEm: '2022-11-01T00:00:00Z' }, agora)
    expect(c.telefone?.nivel).toBe('baixa')
  })
  it('dado corrigido pelo usuário é confiança alta', () => {
    const c = avaliarConfianca({ ...base, editados: ['telefone'] }, agora)
    expect(c.telefone).toEqual({ nivel: 'alta', motivo: 'Você corrigiu esse dado.', origem: 'editado' })
  })
  it('sem telefone em lugar nenhum fica null', () => {
    const c = avaliarConfianca({ ...base, telefoneMapa: null }, agora)
    expect(c.telefone).toBeNull()
  })
  it('link de WhatsApp no site vira whatsapp de confiança alta', () => {
    const c = avaliarConfianca({ ...base, whatsappSite: '+5515998765432' }, agora)
    expect(c.whatsapp).toMatchObject({ nivel: 'alta', origem: 'site' })
  })
})

describe('confiancaGeral', () => {
  it('é a menor entre telefone e site', () => {
    const c = avaliarConfianca({ ...base, editadoEm: '2022-11-01T00:00:00Z' }, agora)
    expect(confiancaGeral(c)).toBe('baixa')
  })
  it('sem telefone e sem site é baixa', () => {
    const c = avaliarConfianca({ ...base, telefoneMapa: null, site: '' }, agora)
    expect(confiancaGeral(c)).toBe('baixa')
  })
})

describe('acharDuplicado', () => {
  const existente = { id: 'a', telefone: '+551532321010', site: 'https://www.padaria.com.br', nome: 'Padaria Real', lat: -23.5, lon: -47.45 }
  it('acha por telefone igual', () => {
    expect(acharDuplicado({ telefone: '+551532321010', site: '', nome: 'Outra', lat: 0, lon: 0 }, [existente])).toBe('a')
  })
  it('acha por domínio igual', () => {
    expect(acharDuplicado({ telefone: null, site: 'padaria.com.br/contato', nome: 'X', lat: 0, lon: 0 }, [existente])).toBe('a')
  })
  it('acha por nome igual a 60 m', () => {
    expect(acharDuplicado({ telefone: null, site: '', nome: 'padaria real', lat: -23.50054, lon: -47.45 }, [existente])).toBe('a')
  })
  it('não acha com nome igual a 300 m', () => {
    expect(acharDuplicado({ telefone: null, site: '', nome: 'Padaria Real', lat: -23.5027, lon: -47.45 }, [existente])).toBeNull()
  })
  it('não compara com ele mesmo', () => {
    expect(acharDuplicado({ ...existente }, [existente])).toBeNull()
  })
})
