// Limite de uso por conta e por hora, para não estourar o mapa, a IA nem o CRM de ninguém.
// A contagem fica na tabela limites_uso; a função usar_limite do banco soma 1 de forma atômica.
import { clienteServico } from './db/servico.js'

export type TipoLimite = 'busca' | 'analise' | 'envio'

export const LIMITES: Record<TipoLimite, number> = { busca: 10, analise: 60, envio: 60 }

const NOMES: Record<TipoLimite, string> = { busca: 'buscas', analise: 'análises', envio: 'envios' }
const FUSO = 'America/Sao_Paulo'
const DIA = new Intl.DateTimeFormat('sv-SE', { timeZone: FUSO, dateStyle: 'short' })

export type PeriodoLimite = 'hora' | 'dia'

export function inicioDaHora(d: Date): Date {
  const h = new Date(d)
  h.setUTCMinutes(0, 0, 0)
  return h
}

export function mensagemLimite(tipo: TipoLimite, agora: Date, periodo: PeriodoLimite = 'hora'): string {
  if (periodo === 'dia') return 'O app chegou ao limite diário de análises com IA. Tente de novo amanhã, no horário de Brasília.'
  const libera = new Date(inicioDaHora(agora).getTime() + 3600_000)
  const hora = libera.toLocaleTimeString('pt-BR', { timeZone: FUSO, hour: '2-digit', minute: '2-digit' })
  return `Você chegou ao limite de ${LIMITES[tipo]} ${NOMES[tipo]} por hora. Tente de novo às ${hora}.`
}

// Devolve true se ainda cabe (e já conta este uso), false se passou do limite.
export async function usarLimite(ownerId: string, tipo: TipoLimite, agora = new Date()): Promise<boolean> {
  return (await verificarLimite(ownerId, tipo, agora)) === null
}

export async function verificarLimite(ownerId: string, tipo: TipoLimite, agora = new Date()): Promise<PeriodoLimite | null> {
  const cliente = clienteServico()
  const { data, error } = await cliente.rpc('usar_limite', {
    p_owner: ownerId,
    p_tipo: tipo,
    p_janela: inicioDaHora(agora).toISOString(),
    p_max: LIMITES[tipo],
  })
  if (error) throw error
  if (data !== true) return 'hora'
  if (tipo !== 'analise') return null

  return await usarLimiteGlobal(tipo, agora, process.env.LIMITE_IA_DIA, 200) ? null : 'dia'
}

export function usarLimiteBuscaExterna(agora: Date): Promise<boolean> {
  return usarLimiteGlobal('tavily', agora, process.env.LIMITE_BUSCA_DIA, 30)
}

async function usarLimiteGlobal(tipo: 'analise' | 'tavily', agora: Date, configurado: string | undefined, padrao: number): Promise<boolean> {
  const valor = Number(configurado)
  const maximo = Number.isInteger(valor) && valor > 0 && valor <= 2_147_483_647 ? valor : padrao
  const global = await clienteServico().rpc('usar_limite_global', {
    p_tipo: tipo,
    p_dia: DIA.format(agora),
    p_max: maximo,
  })
  if (global.error) throw global.error
  return global.data === true
}
