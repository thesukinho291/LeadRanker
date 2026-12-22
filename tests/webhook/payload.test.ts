import { describe, expect, it } from 'vitest'
import { montarPayload, montarPing } from '../../server/webhook/payload'

const lead = {
  id: 'l1', owner_id: 'dono', osm_type: 'node', osm_id: 123, nome: 'Padaria', telefone: '+5515998765432', whatsapp: null,
  site: 'padaria.com.br', instagram: '@padaria', endereco: 'Rua A, 1', cidade: 'Sorocaba', nicho: 'padaria', nota: 80,
  classificacao: 'quente', motivos: ['Possui telefone.'], confianca: { telefone: { nivel: 'alta' } }, etapa: 'novo',
  mensagem: 'Oi!', site_analise: { textoLimpo: 'muito texto' }, ia: { resumo: 'x' }, editados: [],
}

describe('montarPayload', () => {
  const agora = new Date('2026-12-16T15:00:00Z')
  const p = montarPayload(lead, agora)

  it('tem o evento, a hora e os campos do lead combinados com o CRM', () => {
    expect(p.evento).toBe('lead.enviado')
    expect(p.enviado_em).toBe('2026-12-16T15:00:00.000Z')
    expect(Object.keys(p.lead).sort()).toEqual(
      ['classificacao', 'cidade', 'confianca', 'endereco', 'etapa', 'id', 'instagram', 'mensagem', 'motivos', 'nicho', 'nome', 'nota', 'origem', 'osm_url', 'site', 'telefone', 'whatsapp'].sort(),
    )
  })

  it('aponta para o lugar no OpenStreetMap', () => {
    expect(p.lead.origem).toBe('openstreetmap')
    expect(p.lead.osm_url).toBe('https://www.openstreetmap.org/node/123')
  })

  it('identifica o Overture sem link do OpenStreetMap', () => {
    expect(montarPayload({ ...lead, osm_type: 'overture' }, agora).lead).toMatchObject({ origem: 'overture', osm_url: '' })
  })

  it('não leva dado interno (dono, texto do site, IA)', () => {
    const texto = JSON.stringify(p)
    expect(texto).not.toContain('dono')
    expect(texto).not.toContain('muito texto')
  })
})

describe('montarPing', () => {
  it('é um evento ping com a hora', () => {
    expect(montarPing(new Date('2026-12-16T15:00:00Z'))).toEqual({
      evento: 'ping',
      enviado_em: '2026-12-16T15:00:00.000Z',
      mensagem: 'Teste de conexão do LeadRanker.',
    })
  })
})
