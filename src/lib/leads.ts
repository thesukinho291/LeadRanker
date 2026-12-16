// Formato do lead como a API devolve, e os nomes que aparecem na tela.
export type Classificacao = 'quente' | 'bom' | 'medio' | 'frio'
export type Etapa = 'novo' | 'contatado' | 'respondeu' | 'fechou' | 'perdido'

export interface Lead {
  id: string
  nome: string
  telefone: string | null
  whatsapp: string | null
  site: string
  instagram: string
  endereco: string
  cidade: string
  nicho: string
  nota: number
  classificacao: Classificacao
  motivos: string[]
  mensagem: string
  etapa: Etapa
  ultimo_contato_em: string | null
  rede: boolean
  motivo_rede: string
  duplicado_de: string | null
}

export const NOME_CLASSIFICACAO: Record<Classificacao, string> = {
  quente: 'Quente',
  bom: 'Bom',
  medio: 'Médio',
  frio: 'Frio',
}

export const NOME_ETAPA: Record<Etapa, string> = {
  novo: 'Novo',
  contatado: 'Contatado',
  respondeu: 'Respondeu',
  fechou: 'Fechou',
  perdido: 'Perdido',
}
