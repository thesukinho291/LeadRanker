import type { ResultadoIa } from '../ia/validar.js'
import { matrizDecide } from '../fontes/rede.js'
import type { Confianca } from '../qualidade/confianca.js'
import { normalizarTelefone } from '../qualidade/telefone.js'
import type { AnaliseSite } from '../site/analisarSite.js'

export type DadosParaNota = {
  telefone: string
  whatsapp: string
  instagram: string
  email: string
  site: Pick<AnaliseSite, 'statusCode' | 'temFormulario' | 'temWhatsapp' | 'telefonesSite'> | null
  siteCadastrado?: string
  oferta?: string
  rede: boolean
  motivoRede: string
  camposPreenchidosOsm: number
  editadoEm: string | null
  agora: Date
  confianca: Confianca
  ia?: {
    combina: Pick<ResultadoIa['combina'], 'nivel' | 'motivo'>
    parece_ativa: ResultadoIa['parece_ativa']
  }
  iaFalhou?: boolean
}

export type Classificacao = 'quente' | 'bom' | 'medio' | 'frio'
export type ResultadoNota = {
  nota: number
  partes: { falar: number; combina: number; funcionando: number; confiaveis: number; provisoria: boolean }
  classificacao: Classificacao
  motivos: string[]
}

const PONTOS_COMBINA = { alta: 30, media: 20, baixa: 5, incerto: 12 }
const PONTOS_WHATSAPP = { alta: 30, media: 26, baixa: 14 }
const PONTOS_CELULAR = { alta: 28, media: 25, baixa: 23 }
const PONTOS_FIXO = { alta: 22, media: 20, baixa: 14 }
const PONTOS_CONFIANCA = { alta: 4, media: 3, baixa: 1 }
const ANO_MS = 365 * 24 * 60 * 60 * 1000
// "Sistema" e "página" sozinhos servem para outras coisas (sistema de energia solar, página de jornal).
const OFERTA_DIGITAL = /^(?:paginas?|sistemas?)$|\b(?:sites?|websites?|web|paginas? (?:de vendas?|na internet|online)|landing pages?|lojas? (?:virtual|virtuais|online)|e-?commerces?|softwares?|sistemas? (?:online|de gestao|sob medida|para (?:empresas?|comercios?|lojas?|internet))|aplicativos?|apps?|saas|marketing digital|presenca digital)\b/

export function ofertaDigital(oferta: string): boolean {
  return OFERTA_DIGITAL.test(oferta.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim())
}

export function classificar(nota: number): Classificacao {
  if (nota >= 70) return 'quente'
  if (nota >= 50) return 'bom'
  if (nota >= 30) return 'medio'
  return 'frio'
}

function parteFalar(d: DadosParaNota, siteAbre: boolean): [number, string] {
  const numero = normalizarTelefone(d.telefone)
  const celular = numero?.length === 14 // +55, DDD e nove dígitos começando com 9.
  const confiancaTelefone = d.confianca.telefone?.nivel ?? 'media'
  const telefone = numero ? (celular ? PONTOS_CELULAR : PONTOS_FIXO)[confiancaTelefone] : 0
  const whatsapp = normalizarTelefone(d.whatsapp) ? PONTOS_WHATSAPP[d.confianca.whatsapp?.nivel ?? 'media'] : 0
  if (whatsapp && whatsapp >= telefone) {
    return [whatsapp, whatsapp === 14 ? 'WhatsApp com confiança baixa.' : 'Possui WhatsApp para contato.']
  }
  if (telefone) {
    const tipo = celular ? 'Tem celular' : 'Tem telefone fixo'
    return [telefone, confiancaTelefone === 'baixa' ? `${tipo}, com confiança baixa.` : `${tipo}.`]
  }

  const instagram = d.instagram.trim() ? (d.confianca.instagram?.nivel === 'baixa' ? 3 : 6) : 0
  const site = siteAbre && (d.site?.temFormulario || d.site?.temWhatsapp || d.site?.telefonesSite.some(normalizarTelefone))
    ? (d.confianca.site?.nivel === 'baixa' ? 3 : 6) : 0
  if (d.email.trim()) {
    const canais = ['por e-mail']
    if (instagram) canais.push('pelo Instagram')
    if (site) canais.push('pelo site')
    return [Math.min(12, 6 + instagram + site), `Dá para falar ${canais.join(' ou ')}.`]
  }
  if (instagram && site) return [instagram + site, 'Dá para falar pelo Instagram ou pelo site.']
  if (instagram) return [instagram, 'Dá para falar pelo Instagram.']
  if (site) return [site, 'O site tem um canal de contato.']
  return [0, 'Nenhum contato encontrado.']
}

function parteCombina(d: DadosParaNota, nivel: keyof typeof PONTOS_COMBINA): [number, string] {
  const motivo = (nivel !== 'incerto' && d.ia?.combina.motivo) || 'Ainda não deu para saber se combina com sua oferta.'
  if (d.rede) return [PONTOS_COMBINA.baixa, motivo]

  if (!d.ia && d.siteCadastrado !== undefined && ofertaDigital(d.oferta ?? '')) {
    return d.siteCadastrado.trim()
      ? [PONTOS_COMBINA.incerto, 'Tem site cadastrado. Ainda falta avaliar se combina com sua oferta.']
      : [24, 'Não tem site cadastrado. A análise pode confirmar se combina com sua oferta.']
  }
  return [PONTOS_COMBINA[nivel], motivo]
}

function parteFuncionando(d: DadosParaNota, siteAbre: boolean): { pontos: number; incerto: boolean; motivos: string[] } {
  if (d.ia?.parece_ativa === 'nao') return { pontos: 0, incerto: false, motivos: ['A empresa parece fechada.'] }

  const idade = d.editadoEm ? d.agora.getTime() - Date.parse(d.editadoEm) : NaN
  const recente = idade >= 0 && idade <= ANO_MS
  const whatsappSite = siteAbre && d.site?.temWhatsapp
  const preenchido = d.ia && d.camposPreenchidosOsm >= 4 ? 2 : 0
  const pontos = (siteAbre ? 8 : 0) + (whatsappSite ? 5 : 0) + (recente ? 5 : 0) + preenchido
  const motivos: string[] = []
  if (siteAbre) motivos.push(whatsappSite ? 'O site abre e tem WhatsApp.' : 'O site está no ar.')
  else if (d.site) motivos.push('Não consegui abrir o site.')
  if (recente) motivos.push('Cadastro do mapa atualizado no último ano.')
  if (preenchido) motivos.push('Cadastro do mapa bem preenchido.')
  if (siteAbre || recente) return { pontos, incerto: false, motivos }
  if (d.ia?.parece_ativa === 'sim') return { pontos: pontos + 10, incerto: false, motivos: [...motivos, 'A empresa parece ativa.'] }
  return { pontos, incerto: true, motivos: [...motivos, 'Ainda não deu para saber se a empresa está ativa.'] }
}

export function calcularNota(d: DadosParaNota): ResultadoNota {
  const siteAbre = d.site !== null && d.site.statusCode >= 200 && d.site.statusCode < 300
  const [falar, motivoFalar] = parteFalar(d, siteAbre)
  const nivelCombina = d.ia?.combina.nivel ?? 'incerto'
  const [combina, motivoCombina] = parteCombina(d, nivelCombina)
  const atividade = parteFuncionando(d, siteAbre)
  const funcionando = atividade.pontos
  // Um endereço de site no mapa, sozinho, ainda não foi verificado.
  const confianca = d.ia || siteAbre ? d.confianca : { ...d.confianca, site: null }
  const confiaveis = Object.values(confianca).reduce((total, campo) => total + (campo ? PONTOS_CONFIANCA[campo.nivel] : 0), 0)
  const provisoria = !d.ia || Boolean(d.iaFalhou) || nivelCombina === 'incerto' || atividade.incerto
  const partes = { falar, combina, funcionando, confiaveis, provisoria }
  const soma = falar + combina + funcionando + confiaveis
  let teto = nivelCombina === 'alta' ? 100 : 69
  if (!falar || d.rede || nivelCombina === 'baixa') teto = 49
  if (d.rede && matrizDecide(d.motivoRede)) teto = 25
  if (d.ia?.parece_ativa === 'nao') teto = Math.min(teto, 29)

  const nota = Math.min(soma, teto)
  let excesso = soma - nota
  // Preserve primeiro os pontos de contato e de combinação ao aplicar o teto.
  for (const campo of ['confiaveis', 'funcionando', 'combina', 'falar'] as const) {
    const desconto = Math.min(partes[campo], excesso)
    partes[campo] -= desconto
    excesso -= desconto
  }
  const motivoConfianca = confiaveis >= 12 ? 'Vários dados têm boa confiança.' : 'Faltam dados de confiança.'
  const motivos = [
    motivoFalar,
    teto === 69 && soma > teto ? motivoCombina + ' Para chegar a Quente, uma análise concluída precisa indicar combinação alta.' : motivoCombina,
    ...atividade.motivos,
    soma > teto ? motivoConfianca + ` O teto de ${teto} pontos reduziu a soma das partes.` : motivoConfianca,
  ]

  if (d.rede) motivos.push(d.motivoRede ? 'Possível rede ou franquia. ' + d.motivoRede : 'Possível rede ou franquia.')

  return { nota, partes, classificacao: classificar(nota), motivos: motivos.slice(0, 8) }
}
