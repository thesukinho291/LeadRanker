// Corpo (JSON) que vai para o CRM. Só os dados que o CRM precisa: nada interno,
// como o dono da conta, o texto do site ou a resposta da IA.
import type { Lead } from '../leads/repositorio.js'

export function montarPayload(lead: Lead, agora: Date) {
  const eOverture = lead.osm_type === 'overture'
  return {
    evento: 'lead.enviado' as const,
    enviado_em: agora.toISOString(),
    lead: {
      id: lead.id,
      nome: lead.nome,
      telefone: lead.telefone ?? null,
      whatsapp: lead.whatsapp ?? null,
      site: lead.site ?? '',
      instagram: lead.instagram ?? '',
      endereco: lead.endereco ?? '',
      cidade: lead.cidade ?? '',
      nicho: lead.nicho ?? '',
      nota: lead.nota,
      classificacao: lead.classificacao,
      motivos: lead.motivos ?? [],
      confianca: lead.confianca ?? {},
      etapa: lead.etapa,
      mensagem: lead.mensagem ?? '',
      origem: eOverture ? 'overture' as const : 'openstreetmap' as const,
      osm_url: eOverture ? '' : `https://www.openstreetmap.org/${lead.osm_type}/${lead.osm_id}`,
    },
  }
}

export function montarPing(agora: Date) {
  return { evento: 'ping' as const, enviado_em: agora.toISOString(), mensagem: 'Teste de conexão do LeadRanker.' }
}
