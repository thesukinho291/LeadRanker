// Análise de um lead: abre o site, recalcula a nota com o que achou e pede à IA o resumo e a mensagem.
// Se a IA falhar, o lead ganha a mensagem padrão e a resposta avisa o motivo.
import { analisarComIa as analisarComIaPadrao, type EntradaIa, type RespostaIa } from '../ia/gemini.js'
import type { Perfil } from '../ia/instrucao.js'
import { conferirRegiao } from '../ia/regiao.js'
import { lerConclusoesIa, type ResultadoIa } from '../ia/validar.js'
import { daConta } from '../db/daConta.js'
import { buscarTavily } from '../busca/tavily.js'
import { usarLimiteBuscaExterna, verificarLimite, type PeriodoLimite } from '../limites.js'
import { calcularNota } from '../nota/calcularNota.js'
import { ehPadraoAntiga, mensagemPadrao } from '../nota/mensagemPadrao.js'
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

function siteRespondeu(site: AnaliseSite | null) {
  return site !== null && site.situacao !== 'incerto' && site.statusCode >= 200 && site.statusCode < 300
}

function problemaDoSite(site: AnaliseSite | null) {
  if (site?.situacao === 'incerto') return ''
  if (site?.statusCode === 404 || site?.statusCode === 410) return `Site retornou erro HTTP ${site.statusCode}.`
  return site?.situacao === 'problema' ? site.motivos[0] ?? '' : ''
}

// Diz que o site falha? Olha frase por frase, e ignora quando a falha é de outra coisa
// ("o Instagram está inativo", "a loja não abre aos domingos").
export function alegaFalhaDoSite(valor: unknown) {
  const site = /\b(?:site|pagina|link|dominio|endereco (?:web|eletronico)|url|homepage)\b/
  const foraDoAr = /\b(?:fora do ar|off-?line|indisponivel|inacessivel|inexistente|inativ[oa]|erros?|bloquead[oa]|quebrad[oa]|nao encontrad[oa])\b/
  const falha = /\bnao (?:(?:esta|estava|anda) )?(?:abr[ei]\w*|carreg\w*|respond\w*|funcion\w*|exist\w*|(?:esta|estava) (?:no ar|acessivel|disponivel)|foi encontrad[oa])\b/
  const tentativa = /\b(?:nao (?:consegui\w*|deu (?:para|pra)|foi possivel|obtive)|sem sucesso ao|dificuldade (?:em|para|ao)|(?:falha|erro|problemas?) (?:ao|para|de))\b[^.!?]{0,45}\b(?:abrir|acessar|carregar|visualizar|resposta|conexao)\b/
  const erroHttp = /\b(?:erro|http|retornou|respondeu)\s+(?:http\s+)?[45]\d\d\b/
  const outroAssunto = /(?<!\bd[aeo]s? )\b(?:instagram|facebook|whatsapp|telefone|numero|loja|oficina|empresa|negocio|padaria|restaurante)\b/
  return texto(valor).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().split(/[.!?;\n]+/).some((frase) => {
    const s = site.exec(frase)
    return s !== null && [foraDoAr, falha, tentativa, erroHttp].some((padrao) => {
      const f = padrao.exec(frase)
      if (!f) return false
      const [antes, depois] = f.index < s.index ? [f, s] : [s, f]
      return !outroAssunto.test(frase.slice(antes.index + antes[0].length, depois.index))
    })
  })
}

// Não aparecer site no nosso mapa não prova que ele não existe. Troca o trecho pelo que é certo: nós não achamos.
// Começa em "vi que" ou no início da frase, e nunca leva junto o que a pessoa oferece.
const afirmaSemSite = new RegExp(
  String.raw`(?:\b(?:vi|notei|percebi|reparei) que [^.!?;,:\n—]*?|(?<=^|[.!?;,:\n—]\s*|\be )(?!\s)(?:(?!\b(?:faço|fazemos|trabalho|trabalhamos|sou|somos|crio|criamos|ofereço|oferecemos|vendo|vendemos)\b)[^.!?;,:\n—])*?)`
  + String.raw`\bn[ãa]o (?:tem|têm|possui|possuem) (?:um |nenhum )?site(?![\p{L}\p{N}])(?:(?! e )[^.!?;,:\n—])*`, 'giu')

export function semAfirmarQueNaoTemSite(mensagem: string) {
  return mensagem.replace(afirmaSemSite, (_trecho, inicio: number) => {
    const comecaFrase = /(?:^|[.!?\n])\s*$/.test(mensagem.slice(0, inicio))
    return `${comecaFrase ? 'Não' : 'não'} achei o site de vocês`
  })
}

const combinaIncerto = { nivel: 'incerto', motivo: 'Não achei prova suficiente de que combina com a oferta.', prova: '' } as const

function conferirIa<T extends Partial<ResultadoIa>>(ia: T, mensagem: string): T {
  const resumo = alegaFalhaDoSite(ia.resumo)
  const atividade = [ia.motivo_ativa, ia.prova_ativa].some(alegaFalhaDoSite)
  if (!resumo && !atividade && ![ia.mensagem, ia.combina?.motivo, ia.combina?.prova].some(alegaFalhaDoSite)) return ia
  return {
    ...ia, mensagem, combina: combinaIncerto,
    ...(resumo ? { resumo: '' } : {}),
    ...(atividade ? { parece_ativa: 'incerto', motivo_ativa: '', prova_ativa: '' } : {}),
  }
}

export function notaDoLead(lead: Lead, site: AnaliseSite | null, confianca: Confianca, agora: Date, oferta?: string) {
  const anterior = lead.ia as Partial<ResultadoIa> | null
  const ia = lerConclusoesIa(anterior && texto(lead.site).trim() && !siteRespondeu(site) && !problemaDoSite(site)
    ? conferirIa(anterior, '') : anterior)
  const iaFalhou = (lead.ia as { analise_falhou?: boolean } | null)?.analise_falhou === true
  return calcularNota({
    telefone: texto(lead.telefone),
    whatsapp: texto(lead.whatsapp),
    instagram: texto(lead.instagram),
    email: texto(lead.email),
    site: siteRespondeu(site) ? site : null,
    siteCadastrado: texto(lead.site),
    oferta,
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
  const abre = siteRespondeu(site)
  const problema = problemaDoSite(site)
  return [
    `O tipo de negócio desta empresa é ${texto(lead.nicho) || 'desconhecido'}.`,
    ...(!texto(lead.site).trim() ? ['Não tem site cadastrado.'] : abre ? ['O site cadastrado está no ar.'] : problema ? [problema] : []),
    ...(abre && !site?.temWhatsapp ? ['O site não tem botão de WhatsApp.'] : []),
    ...(abre && !site?.temFormulario ? ['O site não tem formulário de contato.'] : []),
    texto(lead.instagram).trim() ? 'Tem Instagram cadastrado.' : 'Não tem Instagram cadastrado.',
  ]
}

export async function analisarLead(lead: Lead, perfil: Perfil, deps: DepsAnalise): Promise<{ valores: Lead; avisoIa?: string }> {
  const site = texto(lead.site).trim()
  const editados = Array.isArray(lead.editados) ? (lead.editados as string[]) : []
  const falta = (campo: string) => !texto(lead[campo]).trim() && !editados.includes(campo)
  const precisaBuscar = (falta('telefone') && !texto(lead.whatsapp).trim()) || falta('site') || falta('instagram')
  const agora = deps.agora()
  const [analiseNova, busca] = await Promise.all([
    site ? deps.analisarSite(site) : null,
    precisaBuscar
      ? deps.buscar({ nome: texto(lead.nome), nicho: texto(lead.nicho), cidade: texto(lead.cidade), editados }, agora).catch(() => buscaVazia)
      : buscaVazia,
  ])
  const siteVerificado = siteRespondeu(analiseNova) ? analiseNova : null
  const problema = problemaDoSite(analiseNova)
  const siteIncerto = Boolean(site && !siteVerificado && !problema)

  // Se a pessoa corrigiu ou apagou o WhatsApp, vale o que ela deixou.
  const editouWhatsapp = editados.includes('whatsapp')
  const whatsappAnterior = texto(lead.whatsapp)
  const veioDoSite = !editouWhatsapp && Boolean(whatsappAnterior) && whatsappAnterior === (lead.site_analise as AnaliseSite | null)?.whatsappSite
  // Se o site não respondeu agora, continua valendo o WhatsApp achado nele antes.
  const naoRespondeu = Boolean(site) && !siteVerificado && veioDoSite
  const doSite = editouWhatsapp ? null : naoRespondeu ? whatsappAnterior : siteVerificado?.whatsappSite ?? null
  const analise = analiseNova && naoRespondeu ? { ...analiseNova, whatsappSite: whatsappAnterior } : analiseNova
  const whatsapp = veioDoSite ? doSite : whatsappAnterior || doSite

  const confianca = avaliarConfianca(
    {
      telefoneMapa: texto(lead.telefone) || null,
      telefonesSite: siteVerificado?.telefonesSite ?? [],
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
    lead: dadosPublicos, fatos: fatosDoLead(lead, analise), siteIncerto,
    textoSite: siteVerificado?.textoLimpo ?? '', textoBusca: busca.textoParaIa.slice(0, 5_000),
  }, perfil)
  const mensagem = mensagemPadrao({ nome: texto(lead.nome), site, perfil })
  const iaAnterior = lead.ia && typeof lead.ia === 'object' ? lead.ia : null
  const resultado = resposta.ok ? resposta.ia : iaAnterior && { ...iaAnterior as Partial<ResultadoIa>, analise_falhou: true }
  const conferida = siteIncerto && resultado ? conferirIa(resultado, mensagem) : resultado
  // Mensagem que finge ser da mesma cidade perde esse trecho. Se não der para tirar, vale a padrão.
  const daRegiao = conferirRegiao(texto(conferida?.mensagem), texto(lead.cidade), perfil.cidade) ?? mensagem
  const ia = resposta.ok && conferida ? { ...conferida, mensagem: site ? daRegiao : semAfirmarQueNaoTemSite(daRegiao) } : conferida
  const nota = notaDoLead({ ...lead, whatsapp, ia }, analise, confianca, agora, perfil.oferta)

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

  if (resposta.ok) return { valores: { ...base, mensagem: ia?.mensagem ?? mensagem } }

  // A pessoa pode ter escrito essa mensagem: uma falha da IA não pode apagá-la.
  const mensagemAnterior = texto(lead.mensagem).trim()
  const iaAnteriorCorrigida = siteIncerto && mensagemAnterior === texto((iaAnterior as Partial<ResultadoIa> | null)?.mensagem).trim()
    && alegaFalhaDoSite(mensagemAnterior)
  if (mensagemAnterior && !iaAnteriorCorrigida && !ehPadraoAntiga(mensagemAnterior)) return { valores: base, avisoIa: `${AVISO_IA[resposta.motivo]} Mantive a mensagem que já estava.` }

  return { valores: { ...base, mensagem }, avisoIa: `${AVISO_IA[resposta.motivo]} Usei a mensagem padrão.` }
}
