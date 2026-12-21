// Análise de um lead: abre o site, recalcula a nota com o que achou e pede à IA o resumo e a mensagem.
// Se a IA falhar, o lead ganha a mensagem padrão e a resposta avisa o motivo.
import { analisarComIa as analisarComIaPadrao, type EntradaIa, type RespostaIa } from '../ia/gemini.js'
import type { Perfil } from '../ia/instrucao.js'
import { daConta } from '../db/daConta.js'
import { verificarLimite, type PeriodoLimite } from '../limites.js'
import { calcularNota } from '../nota/calcularNota.js'
import { mensagemPadrao } from '../nota/mensagemPadrao.js'
import { avaliarConfianca } from '../qualidade/confianca.js'
import { analisarSite as analisarSitePadrao, type AnaliseSite } from '../site/analisarSite.js'
import type { Lead } from './repositorio.js'

export type DepsAnalise = {
  lerPerfil: (ownerId: string) => Promise<Perfil | null>
  verificarLimite: (ownerId: string, agora: Date) => Promise<PeriodoLimite | null>
  analisarSite: (site: string) => Promise<AnaliseSite>
  analisarComIa: (entrada: EntradaIa, perfil: Perfil) => Promise<RespostaIa>
  agora: () => Date
}

export async function lerPerfil(ownerId: string): Promise<Perfil | null> {
  const { data, error } = await daConta(ownerId).select('perfis', 'nome,empresa,oferta,cidade,exemplos_texto').maybeSingle()
  if (error) throw error
  if (!data) return null
  const p = data as unknown as Record<string, string>
  return { nome: p.nome, empresa: p.empresa, oferta: p.oferta, cidade: p.cidade, exemplosTexto: p.exemplos_texto }
}

export const depsAnalisePadrao: DepsAnalise = {
  lerPerfil,
  verificarLimite: (ownerId, agora) => verificarLimite(ownerId, 'analise', agora),
  analisarSite: (site) => analisarSitePadrao(site),
  analisarComIa: (entrada, perfil) => analisarComIaPadrao(entrada, perfil),
  agora: () => new Date(),
}

// Nome e o que a pessoa oferece são o mínimo para a IA escrever em nome dela.
export function perfilCompleto(p: Perfil | null): p is Perfil {
  return Boolean(p && p.nome.trim() && p.oferta.trim())
}

const AVISO_IA = {
  limite: 'Não consegui usar a IA agora (limite do plano grátis).',
  lotado: 'A IA do Google está lotada agora. Tente de novo em alguns minutos.',
  erro: 'Não consegui usar a IA agora.',
}

const texto = (v: unknown) => (typeof v === 'string' ? v : '')

// A nota a partir do lead como está agora. WhatsApp vale como telefone: dá para falar com a empresa.
export function notaDoLead(lead: Lead, analise: Pick<AnaliseSite, 'siteBasico' | 'motivos'> | null) {
  return calcularNota({
    telefone: texto(lead.telefone) || texto(lead.whatsapp),
    endereco: texto(lead.endereco),
    site: texto(lead.site),
    instagram: texto(lead.instagram),
    siteBasico: analise?.siteBasico ?? false,
    siteMotivos: analise?.motivos ?? [],
    rede: Boolean(lead.rede),
    motivoRede: texto(lead.motivo_rede),
    camposPreenchidosOsm: Number(lead.campos_preenchidos_osm ?? 0),
  })
}

export async function analisarLead(lead: Lead, perfil: Perfil, deps: DepsAnalise): Promise<{ valores: Lead; avisoIa?: string }> {
  const site = texto(lead.site)
  const analise = site ? await deps.analisarSite(site) : null
  const editados = Array.isArray(lead.editados) ? (lead.editados as string[]) : []

  // Se a pessoa corrigiu ou apagou o WhatsApp, vale o que ela deixou.
  const doSite = editados.includes('whatsapp') ? null : (analise?.whatsappSite ?? null)
  const whatsapp = texto(lead.whatsapp) || doSite
  const nota = notaDoLead({ ...lead, whatsapp }, analise)

  const confianca = avaliarConfianca(
    {
      telefoneMapa: texto(lead.telefone) || null,
      telefonesSite: analise?.telefonesSite ?? [],
      whatsapp,
      whatsappSite: doSite,
      editadoEm: (lead.osm_editado_em as string | null) ?? null,
      site,
      endereco: texto(lead.endereco),
      instagram: texto(lead.instagram),
      editados,
    },
    deps.agora(),
  )

  // Só dados públicos da empresa vão para a IA.
  const dadosPublicos = {
    nome: lead.nome, nicho: lead.nicho, cidade: lead.cidade, endereco: lead.endereco,
    telefone: lead.telefone, site, instagram: lead.instagram,
  }
  const resposta = await deps.analisarComIa({ lead: dadosPublicos, nota, textoSite: analise?.textoLimpo ?? '' }, perfil)

  const base: Lead = {
    site_analise: analise,
    whatsapp,
    nota: nota.nota,
    nota_partes: nota.partes,
    classificacao: nota.classificacao,
    motivos: nota.motivos,
    confianca,
    atualizado_em: deps.agora().toISOString(),
  }

  if (resposta.ok) return { valores: { ...base, ia: resposta.ia, mensagem: resposta.ia.mensagem } }

  // A pessoa pode ter escrito essa mensagem: uma falha da IA não pode apagá-la.
  if (texto(lead.mensagem).trim()) return { valores: base, avisoIa: `${AVISO_IA[resposta.motivo]} Mantive a mensagem que já estava.` }

  const mensagem = mensagemPadrao({
    nicho: texto(lead.nicho), cidade: texto(lead.cidade), site, instagram: texto(lead.instagram),
    siteBasico: analise?.siteBasico ?? false, siteMotivos: analise?.motivos ?? [],
  })
  return { valores: { ...base, mensagem }, avisoIa: `${AVISO_IA[resposta.motivo]} Usei a mensagem padrão.` }
}
