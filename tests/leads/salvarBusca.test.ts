import { describe, expect, it } from 'vitest'
import { montarLinhas, type LeadExistente } from '../../server/leads/salvarBusca'
import type { EmpresaBruta } from '../../server/fontes/tipos'

const agora = new Date('2026-12-16T12:00:00Z')

function empresa(extra: Partial<EmpresaBruta> = {}): EmpresaBruta {
  return {
    osmType: 'node',
    osmId: 10,
    nome: 'Padaria Exemplo',
    telefoneBruto: '(15) 3232-1010',
    site: '',
    instagram: '',
    endereco: 'Rua A, 1 - Centro',
    lat: -23.5,
    lon: -47.45,
    editadoEm: '2025-06-01T00:00:00Z',
    versao: 3,
    camposPreenchidosOsm: 4,
    rede: false,
    motivoRede: '',
    ...extra,
  }
}

describe('montarLinhas', () => {
  it('monta o lead com telefone padronizado, nota e confiança', () => {
    const [l] = montarLinhas([empresa()], [], 'Sorocaba', 'padaria', agora)
    expect(l.osm_type).toBe('node')
    expect(l.osm_id).toBe(10)
    expect(l.telefone).toBe('+551532321010')
    expect(l.cidade).toBe('Sorocaba')
    expect(l.nicho).toBe('padaria')
    expect(typeof l.nota).toBe('number')
    expect(['quente', 'bom', 'medio', 'frio']).toContain(l.classificacao)
    expect((l.confianca as Record<string, unknown>).telefone).toBeTruthy()
  })

  it('nunca manda etapa, para a busca repetida não mexer no funil', () => {
    const existente: LeadExistente = {
      id: 'a1', osm_type: 'node', osm_id: 10, nome: 'Padaria Exemplo', telefone: '+551532321010', whatsapp: null,
      site: '', instagram: '', endereco: 'Rua A, 1 - Centro', lat: -23.5, lon: -47.45, editados: [], site_analise: null,
    }
    const linhas = montarLinhas([empresa()], [existente], 'Sorocaba', 'padaria', agora)
    expect(linhas[0]).not.toHaveProperty('etapa')
    expect(linhas[0]).not.toHaveProperty('owner_id')
  })

  it('mantém o dado que a pessoa editou, em vez do que veio do mapa', () => {
    const existente: LeadExistente = {
      id: 'a1', osm_type: 'node', osm_id: 10, nome: 'Padaria Exemplo', telefone: '+5515999990000', whatsapp: null,
      site: '', instagram: '', endereco: 'Rua A, 1 - Centro', lat: -23.5, lon: -47.45, editados: ['telefone'], site_analise: null,
    }
    const [l] = montarLinhas([empresa()], [existente], 'Sorocaba', 'padaria', agora)
    expect(l.telefone).toBe('+5515999990000')
    expect((l.confianca as Record<string, { origem: string }>).telefone.origem).toBe('editado')
  })

  it('marca como duplicado quando outro lead da conta tem o mesmo telefone', () => {
    const outro: LeadExistente = {
      id: 'b2', osm_type: 'way', osm_id: 99, nome: 'Padaria do Centro', telefone: '+551532321010', whatsapp: null,
      site: '', instagram: '', endereco: '', lat: -23.6, lon: -47.5, editados: [], site_analise: null,
    }
    const [l] = montarLinhas([empresa()], [outro], 'Sorocaba', 'padaria', agora)
    expect(l.duplicado_de).toBe('b2')
  })

  it('sem telefone com DDD, deixa o telefone vazio em vez de inventar', () => {
    const [l] = montarLinhas([empresa({ telefoneBruto: '3232-1010' })], [], 'Sorocaba', 'padaria', agora)
    expect(l.telefone).toBeNull()
  })
})
