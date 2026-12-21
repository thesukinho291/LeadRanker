// Formato do lead como a API devolve, e os nomes que aparecem na tela.
export type Classificacao = 'quente' | 'bom' | 'medio' | 'frio'
export type Etapa = 'novo' | 'contatado' | 'respondeu' | 'fechou' | 'perdido'

export const NOMES_CONTATO = {
  telefone: 'Telefone',
  whatsapp: 'WhatsApp',
  site: 'Site',
  endereco: 'Endereço',
  instagram: 'Instagram',
}

export type Contato = keyof typeof NOMES_CONTATO
export type Confianca = {
  nivel: 'alta' | 'media' | 'baixa'
  motivo: string
  origem: 'mapa' | 'site' | 'editado'
}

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
  ia: {
    resumo: string
    parece_ativa: 'sim' | 'nao' | 'incerto'
    motivo_ativa: string
    explicacao_nota: string
    mensagem: string
  } | null
  confianca: Partial<Record<Contato, Confianca | null>>
}

export function escolherLead<T extends Pick<Lead, 'id'>>(leads: readonly T[], id: string | null, computador: boolean): T | undefined {
  return leads.find((lead) => lead.id === id) ?? (computador ? leads[0] : undefined)
}

export const CAMPOS_EDICAO = ['nome', 'telefone', 'whatsapp', 'site', 'instagram', 'endereco', 'mensagem'] as const
type CampoEdicao = typeof CAMPOS_EDICAO[number]
export type DadosEdicao = Record<CampoEdicao, string>

export function camposMudados(lead: Pick<Lead, CampoEdicao>, dados: DadosEdicao): Partial<DadosEdicao> {
  const mudancas: Partial<DadosEdicao> = {}
  for (const campo of CAMPOS_EDICAO) {
    if (dados[campo] !== (lead[campo] ?? '')) mudancas[campo] = dados[campo]
  }
  return mudancas
}

export function linkTelefone(valor: string | null): string | undefined {
  const telefone = valor?.trim()
  if (!telefone || !/^\+?[\d(). -]+$/.test(telefone) || !/\d/.test(telefone)) return
  return `tel:${telefone.replace(/[^\d+]/g, '')}`
}

export function linkSite(valor: string): string | undefined {
  const site = valor.trim()
  if (!site || /[\s\\]/.test(site)) return
  if (!/^https?:\/\//i.test(site) && !/^[\w-]+(?:\.[\w-]+)+(?:[/?#]|$)/.test(site)) return
  try {
    const url = new URL(/^https?:\/\//i.test(site) ? site : `https://${site}`)
    if (url.username || url.password) return
    return url.href
  } catch {
    return
  }
}

export function linkInstagram(valor: string): string | undefined {
  let usuario = valor.trim().replace(/^@/, '')
  const perfil = valor.trim().match(/^(?:https?:\/\/)?(?:www\.)?instagram\.com\/([^/?#]+)\/?(?:[?#].*)?$/i)
  if (perfil) usuario = perfil[1]
  if (!/^[a-z\d_](?:[a-z\d_.]{0,28}[a-z\d_])?$/i.test(usuario) || usuario.includes('..')) return
  return `https://www.instagram.com/${usuario}`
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
