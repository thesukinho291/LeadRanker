// Regras puras da tela Buscar: sugestões, nome do login, última busca e escolha da primeira loja.
import type { Lead } from './leads'

export const SUGESTOES = [
  'Padaria',
  'Salão de beleza',
  'Restaurante',
  'Academia',
  'Pet shop',
  'Dentista',
  'Oficina',
  'Farmácia',
] as const

export const QUANTIDADES = [5, 10, 20, 30] as const
export type Quantidade = typeof QUANTIDADES[number]

export const CHAVE_ULTIMA_BUSCA = 'ultima-busca'

export type UltimaBusca = {
  ramo: string
  cidade: string
  quantidade: Quantidade
}

function quantidadeValida(valor: unknown): Quantidade {
  const numero = Number(valor)
  return (QUANTIDADES as readonly number[]).includes(numero) ? (numero as Quantidade) : 10
}

/** Lê `full_name` ou `name` dos metadados do login e devolve só o primeiro nome. */
export function primeiroNome(dados: unknown): string {
  if (!dados || typeof dados !== 'object') return ''
  const meta = dados as Record<string, unknown>
  const completo = typeof meta.full_name === 'string' && meta.full_name.trim()
    ? meta.full_name.trim()
    : typeof meta.name === 'string'
      ? meta.name.trim()
      : ''
  return completo.split(/\s+/)[0] ?? ''
}

/** Converte o texto cru do localStorage na última busca válida, ou `null`. */
export function lerUltimaBusca(texto: string | null | undefined): UltimaBusca | null {
  if (!texto) return null
  try {
    const lido = JSON.parse(texto) as Record<string, unknown> | null
    if (!lido || typeof lido !== 'object' || Array.isArray(lido)) return null
    const ramo = typeof lido.ramo === 'string' ? lido.ramo.trim() : ''
    const cidade = typeof lido.cidade === 'string' ? lido.cidade.trim() : ''
    if (!ramo && !cidade) return null
    return { ramo, cidade, quantidade: quantidadeValida(lido.quantidade) }
  } catch {
    return null
  }
}

/** Prepara o texto JSON para guardar a última busca no localStorage. */
export function guardarUltimaBusca(busca: { ramo: string; cidade: string; quantidade: number }): string {
  return JSON.stringify({
    ramo: busca.ramo.trim(),
    cidade: busca.cidade.trim(),
    quantidade: quantidadeValida(busca.quantidade),
  })
}

/** Valores iniciais antes do perfil chegar: última busca, ou exemplo na demonstração. */
export function valoresIniciais(textoGuardado: string | null | undefined, anonimo: boolean): UltimaBusca & { exemplo: boolean } {
  const guardada = lerUltimaBusca(textoGuardado)
  if (guardada) return { ...guardada, exemplo: false }
  if (anonimo) return { ramo: 'padaria', cidade: 'Sorocaba', quantidade: 10, exemplo: true }
  return { ramo: '', cidade: '', quantidade: 10, exemplo: false }
}

/** Ordena da maior nota para a menor sem mexer na lista original. */
export function ordenarPorNota<T extends Pick<Lead, 'nota'>>(leads: readonly T[]): T[] {
  return [...leads].sort((a, b) => b.nota - a.nota)
}

/** Começa pela primeira empresa ainda não contatada (`novo`), ou pela primeira da lista. */
export function escolherPrimeira<T extends Pick<Lead, 'id' | 'etapa'>>(leads: readonly T[]): T | undefined {
  return leads.find((lead) => lead.etapa === 'novo') ?? leads[0]
}

const AVISO_VAZIO = {
  oferta: 'Diga o que você vende, em poucas palavras.',
  nome: 'Diga seu nome, para eu assinar a mensagem.',
  nicho: 'Diga o tipo de empresa, por exemplo padaria.',
  cidade: 'Diga em qual cidade procurar.',
}

/** O que dizer em cada campo em branco, na ordem da tela. Só olha os campos que vieram. */
export function camposVazios(campos: { [campo in keyof typeof AVISO_VAZIO]?: string }): Record<string, string> {
  const vazios: Record<string, string> = {}
  for (const campo of Object.keys(AVISO_VAZIO) as (keyof typeof AVISO_VAZIO)[]) {
    if (campos[campo] !== undefined && !campos[campo].trim()) vazios[campo] = AVISO_VAZIO[campo]
  }
  return vazios
}
