// Limite de uso por conta e por hora, para não estourar o mapa, a IA nem o CRM de ninguém.
// A contagem fica na tabela limites_uso; a função usar_limite do banco soma 1 de forma atômica.
import { clienteServico } from './db/servico.js'

export type TipoLimite = 'busca' | 'analise' | 'envio'

export const LIMITES: Record<TipoLimite, number> = { busca: 10, analise: 60, envio: 60 }

const NOMES: Record<TipoLimite, string> = { busca: 'buscas', analise: 'análises', envio: 'envios' }

export function inicioDaHora(d: Date): Date {
  const h = new Date(d)
  h.setUTCMinutes(0, 0, 0)
  return h
}

export function mensagemLimite(tipo: TipoLimite, agora: Date): string {
  const libera = new Date(inicioDaHora(agora).getTime() + 3600_000)
  const hora = libera.toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' })
  return `Você chegou ao limite de ${LIMITES[tipo]} ${NOMES[tipo]} por hora. Tente de novo às ${hora}.`
}

// Devolve true se ainda cabe (e já conta este uso), false se passou do limite.
export async function usarLimite(ownerId: string, tipo: TipoLimite, agora = new Date()): Promise<boolean> {
  const { data, error } = await clienteServico().rpc('usar_limite', {
    p_owner: ownerId,
    p_tipo: tipo,
    p_janela: inicioDaHora(agora).toISOString(),
    p_max: LIMITES[tipo],
  })
  if (error) throw error
  return data === true
}
