// Formato do lead como a API devolve, e os nomes que aparecem na tela.
// Na tela ele se chama "empresa"; "lead" fica para a API e o CRM.
import type { LojaDaRua } from '../rua/contrato'

export type Classificacao = 'quente' | 'bom' | 'medio' | 'frio'
export type Etapa = 'novo' | 'contatado' | 'respondeu' | 'fechou' | 'perdido'

export const NOMES_CONTATO = {
  telefone: 'Telefone',
  whatsapp: 'WhatsApp',
  site: 'Site',
  endereco: 'Endereço',
  instagram: 'Instagram',
  email: 'E-mail',
}

export type Contato = keyof typeof NOMES_CONTATO
export type Confianca = {
  nivel: 'alta' | 'media' | 'baixa'
  motivo: string
  origem: 'mapa' | 'site' | 'editado'
}

export const PARTES_NOTA = {
  falar: { titulo: 'Dá para falar com ela?', maximo: 30 },
  combina: { titulo: 'Combina com o que você vende?', maximo: 30 },
  funcionando: { titulo: 'Está funcionando?', maximo: 20 },
  confiaveis: { titulo: 'Dados confiáveis?', maximo: 20 },
} as const

export type ParteNota = keyof typeof PARTES_NOTA
type NotaPartes = Record<ParteNota, number> & { provisoria: boolean }
export type Sugestao = { campo: 'telefone' | 'site' | 'instagram'; valor: string; link: string; titulo: string }

export interface Lead {
  id: string
  nome: string
  telefone: string | null
  whatsapp: string | null
  site: string
  instagram: string
  email?: string
  endereco: string
  cidade: string
  nicho: string
  nota: number
  nota_partes?: Record<string, unknown> | null
  sugestoes?: Sugestao[]
  editados?: readonly string[]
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
    combina?: { nivel: 'alta' | 'media' | 'baixa' | 'incerto'; motivo: string; prova: string }
    prova_ativa?: string
    analise_falhou?: boolean
  } | null
  confianca: Partial<Record<Contato, Confianca | null>>
}

function temPartesNovas(partes: Lead['nota_partes']): partes is NotaPartes {
  return typeof partes?.provisoria === 'boolean' && Object.entries(PARTES_NOTA).every(([campo, { maximo }]) => {
    const pontos = partes[campo]
    return typeof pontos === 'number' && Number.isInteger(pontos) && pontos >= 0 && pontos <= maximo
  })
}

export function motivosDasPartes(lead: Pick<Lead, 'nota_partes' | 'motivos' | 'rede'>) {
  if (!temPartesNovas(lead.nota_partes)) return
  // A nota grava os motivos na ordem das partes e põe a trava de rede por último.
  const fim = lead.motivos.length - (lead.rede ? 1 : 0)
  return {
    pontos: lead.nota_partes,
    falar: lead.motivos.slice(0, 1),
    combina: lead.motivos.slice(1, 2),
    funcionando: lead.motivos.slice(2, fim - 1),
    confiaveis: lead.motivos.slice(fim - 1, fim),
    outros: lead.motivos.slice(fim),
  }
}

export function sugestoesDisponiveis(lead: Pick<Lead, 'sugestoes' | 'editados' | Sugestao['campo']>): Sugestao[] {
  return (lead.sugestoes ?? []).filter((s) =>
    (s?.campo === 'telefone' || s?.campo === 'site' || s?.campo === 'instagram') &&
    !lead[s.campo]?.trim() && !lead.editados?.includes(s.campo) &&
    typeof s.valor === 'string' && Boolean(s.valor.trim()) &&
    typeof s.link === 'string' && /^https:\/\//i.test(s.link) && Boolean(linkSite(s.link)),
  )
}

export function escolherLead<T extends Pick<Lead, 'id'>>(leads: readonly T[], id: string | null, computador: boolean): T | undefined {
  return leads.find((lead) => lead.id === id) ?? (computador ? leads[0] : undefined)
}

export const CAMPOS_EDICAO = ['nome', 'telefone', 'whatsapp', 'site', 'instagram', 'endereco'] as const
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

export function linkEmail(valor?: string | null): string | undefined {
  if (!valor || /[\r\n]/.test(valor)) return
  const email = valor.trim()
  // O mesmo formato que o servidor aceita: assim nada precisa ser codificado no link.
  if (!/^[a-z0-9_+-]+(?:\.[a-z0-9_+-]+)*@(?:[a-z0-9]+(?:-+[a-z0-9]+)*\.)+[a-z]{2,}$/i.test(email)) return
  return `mailto:${email}`
}

export const NOME_CLASSIFICACAO: Record<Classificacao, string> = {
  quente: 'Quente',
  bom: 'Boa',
  medio: 'Média',
  frio: 'Fria',
}

// A nota sempre vem com o que fazer com ela.
export const CONSELHO: Record<Classificacao, string> = {
  quente: 'fale primeiro',
  bom: 'vale a conversa',
  medio: 'se sobrar tempo',
  frio: 'deixe para depois',
}

export const NOME_ETAPA: Record<Etapa, string> = {
  novo: 'Para falar',
  contatado: 'Contatada',
  respondeu: 'Respondeu',
  fechou: 'Fechou',
  perdido: 'Perdida',
}

export const NOME_CONFIANCA: Record<Confianca['nivel'], string> = {
  alta: 'Confiável',
  media: 'Confira antes',
  baixa: 'Pode estar errado',
}

/** "Padaria em Sorocaba", com o que existir. */
export function ramoECidade({ nicho, cidade }: Pick<Lead, 'nicho' | 'cidade'>): string {
  const ramo = nicho.trim()
  const comMaiuscula = ramo.charAt(0).toUpperCase() + ramo.slice(1)
  return [comMaiuscula, cidade.trim()].filter(Boolean).join(' em ')
}

/** O motivo da nota em até duas frases: dá para falar? combina com o que a pessoa vende? */
export function motivoCurto(lead: Pick<Lead, 'nota_partes' | 'motivos' | 'rede'>): string {
  const partes = motivosDasPartes(lead)
  return (partes ? [...partes.falar, ...partes.combina] : lead.motivos).slice(0, 2).join(' ')
}

export function lojaDaRua({ id, nome, nicho, nota, classificacao }: Lead): LojaDaRua {
  return { id, nome, ramo: nicho, nota, temperatura: classificacao }
}

/** A próxima empresa com quem ainda não se falou, depois da atual; no fim da lista, volta ao começo. */
export function proximaParaFalar<T extends Pick<Lead, 'id' | 'etapa'>>(leads: readonly T[], id: string): T | undefined {
  const aqui = leads.findIndex((lead) => lead.id === id)
  return [...leads.slice(aqui + 1), ...leads.slice(0, Math.max(0, aqui))].find((lead) => lead.etapa === 'novo')
}
