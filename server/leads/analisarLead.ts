// Análise de um lead: abre o site, recalcula a nota com o que achou e pede à IA o resumo e a mensagem.
// Se a IA falhar, o lead ganha a mensagem padrão e a resposta avisa o motivo.
import { analisarComIa as analisarComIaPadrao, type EntradaIa, type RespostaIa } from '../ia/gemini.js'
import type { Perfil } from '../ia/instrucao.js'
import { lerConclusoesIa } from '../ia/validar.js'
import { daConta } from '../db/daConta.js'
import { buscarTavily } from '../busca/tavily.js'
import { usarLimiteBuscaExterna, verificarLimite, type PeriodoLimite } from '../limites.js'
import { calcularNota } from '../nota/calcularNota.js'
import { mensagemPadrao } from '../nota/mensagemPadrao.js'
import { avaliarConfianca, type Confianca } from '../qualidade/confianca.js'
import { analisarSite as analisarSitePadrao, type AnaliseSite } from '../site/analisarSite.js'
import type { Lead } from './repositorio.js'

export type DepsAnalise = {
  lerPerfil: (ownerId: string) => Promise<Perfil | null>
  verificarLimite: (ownerId: string, agora: Date) => Promise<PeriodoLimite | null>
  analisarSite: (site: string) => Promise<AnaliseSite>
  buscar: (entrada: Parameters<typeof buscarTavily>[0], agora: Date) => ReturnType<typeof buscarTavily>
  analisarComIa: (entrada: EntradaIa, perfil: Perfil) => Promise<RespostaIa>
  agora: () => Date
}

const buscaVazia = { sugestoes: [], textoParaIa: '' }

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
  buscar: async (entrada, agora) => {
    if (!entrada.nome.trim() || !process.env.TAVILY_API_KEY?.trim() || !(await usarLimiteBuscaExterna(agora))) return buscaVazia
    return buscarTavily(entrada)
  },
  analisarComIa: (entrada, perfil) => analisarComIaPadrao(entrada, perfil),
  agora: () => new Date(),
}

// Nome e o que a pessoa oferece são o mínimo para a IA escrever em nome dela.
export function perfilCompleto(p: Perfil | null): p is Perfil {
  return Boolean(p && p.nome.trim() && p.oferta.trim())
}

const AVISO_IA = {
  limite: 'Não consegui usar a IA agora (limite do plano grátis).',
  lotado: 'A IA está lotada agora. Tente de novo em alguns minutos.',
  erro: 'Não consegui usar a IA agora.',
}

const texto = (v: unknown) => (typeof v === 'string' ? v : '')

export function notaDoLead(lead: Lead, site: AnaliseSite | null, confianca: Confianca, agora: Date) {
  const ia = lerConclusoesIa(lead.ia)
  const iaFalhou = (lead.ia as { analise_falhou?: boolean } | null)?.analise_falhou === true
  return calcularNota({
    telefone: texto(lead.telefone),
    whatsapp: texto(lead.whatsapp),
    instagram: texto(lead.instagram),
    email: texto(lead.email),
    site,
    rede: Boolean(lead.rede),
    motivoRede: texto(lead.motivo_rede),
    camposPreenchidosOsm: Number(lead.campos_preenchidos_osm ?? 0),
    editadoEm: texto(lead.osm_editado_em),
    confianca,
    agora,
    ia,
    iaFalhou,
  })
}

// Frases que a IA pode copiar como prova. Não ter site também é um fato, e muda o que dá para oferecer.
export function fatosDoLead(lead: Lead, site: AnaliseSite | null): string[] {
  const abre = site !== null && site.statusCode >= 200 && site.statusCode < 300
  return [
    `O tipo de negócio desta empresa é ${texto(lead.nicho) || 'desconhecido'}.`,
    !texto(lead.site).trim() ? 'Não tem site cadastrado.' : abre ? 'O site cadastrado está no ar.' : 'O site cadastrado não abriu.',
    ...(abre && !site.temWhatsapp ? ['O site não tem botão de WhatsApp.'] : []),
    ...(abre && !site.temFormulario ? ['O site não tem formulário de contato.'] : []),
    texto(lead.instagram).trim() ? 'Tem Instagram cadastrado.' : 'Não tem Instagram cadastrado.',
  ]
}

export async function analisarLead(lead: Lead, perfil: Perfil, deps: DepsAnalise): Promise<{ valores: Lead; avisoIa?: string }> {
  const site = texto(lead.site)
  const editados = Array.isArray(lead.editados) ? (lead.editados as string[]) : []
  const falta = (campo: string) => !texto(lead[campo]).trim() && !editados.includes(campo)
  const precisaBuscar = (falta('telefone') && !texto(lead.whatsapp).trim()) || falta('site') || falta('instagram')
  const agora = deps.agora()
  const [analise, busca] = await Promise.all([
    site ? deps.analisarSite(site) : null,
    precisaBuscar
      ? deps.buscar({ nome: texto(lead.nome), nicho: texto(lead.nicho), cidade: texto(lead.cidade), editados }, agora).catch(() => buscaVazia)
      : buscaVazia,
  ])

  // Se a pessoa corrigiu ou apagou o WhatsApp, vale o que ela deixou.
  const doSite = editados.includes('whatsapp') ? null : (analise?.whatsappSite ?? null)
  const whatsappAnterior = texto(lead.whatsapp)
  const siteAnterior = lead.site_analise as AnaliseSite | null
  const whatsapp = !editados.includes('whatsapp') && whatsappAnterior === siteAnterior?.whatsappSite
    ? doSite
    : whatsappAnterior || doSite

  const confianca = avaliarConfianca(
    {
      telefoneMapa: texto(lead.telefone) || null,
      telefonesSite: analise?.telefonesSite ?? [],
      whatsapp,
      whatsappSite: whatsapp === doSite ? doSite : null,
      editadoEm: (lead.osm_editado_em as string | null) ?? null,
      site,
      endereco: texto(lead.endereco),
      instagram: texto(lead.instagram),
      editados,
    },
    agora,
  )

  // Só dados públicos da empresa vão para a IA.
  const dadosPublicos = {
    nome: lead.nome, nicho: lead.nicho, cidade: lead.cidade, endereco: lead.endereco,
    telefone: lead.telefone, whatsapp, site, instagram: lead.instagram,
  }
  const resposta = await deps.analisarComIa({
    lead: dadosPublicos, fatos: fatosDoLead(lead, analise), textoSite: analise?.textoLimpo ?? '', textoBusca: busca.textoParaIa.slice(0, 5_000),
  }, perfil)
  const iaAnterior = lead.ia && typeof lead.ia === 'object' ? lead.ia : null
  const ia = resposta.ok ? resposta.ia : iaAnterior && { ...iaAnterior, analise_falhou: true }
  const nota = notaDoLead({ ...lead, whatsapp, ia }, analise, confianca, agora)

  const base: Lead = {
    sugestoes: busca.sugestoes.filter(({ campo }) => falta(campo)),
    site_analise: analise,
    whatsapp,
    nota: nota.nota,
    nota_partes: nota.partes,
    classificacao: nota.classificacao,
    motivos: nota.motivos,
    confianca,
    ia,
    atualizado_em: agora.toISOString(),
  }

  if (resposta.ok) return { valores: { ...base, mensagem: resposta.ia.mensagem } }

  // A pessoa pode ter escrito essa mensagem: uma falha da IA não pode apagá-la.
  if (texto(lead.mensagem).trim()) return { valores: base, avisoIa: `${AVISO_IA[resposta.motivo]} Mantive a mensagem que já estava.` }

  const mensagem = mensagemPadrao({
    nicho: texto(lead.nicho), cidade: texto(lead.cidade), site, instagram: texto(lead.instagram),
    siteBasico: analise?.siteBasico ?? false, siteMotivos: analise?.motivos ?? [],
  })
  return { valores: { ...base, mensagem }, avisoIa: `${AVISO_IA[resposta.motivo]} Usei a mensagem padrão.` }
}
