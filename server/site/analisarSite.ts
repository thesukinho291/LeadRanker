// Análise rápida do site da empresa. Port de src/site_analyzer.py (tag v1-desktop),
// mais a extração de telefones e do texto que vai para a IA.
import { parse } from 'node-html-parser'
import { buscarSeguro, UrlRecusada, type Dependencias } from '../rede/buscarSeguro.js'
import { normalizarTelefone } from '../qualidade/telefone.js'

export type AnaliseSite = {
  siteBasico: boolean
  statusCode: number
  tempoResposta: number
  https: boolean
  titulo: string
  temFormulario: boolean
  temWhatsapp: boolean
  temInstagram: boolean
  telefonesSite: string[]
  whatsappSite: string | null
  textoLimpo: string
  motivos: string[]
}

const LIMITE_TEXTO = 4000
const TELEFONE_NO_TEXTO = /(?:\+?55[\s.-]?)?\(?0?\d{2}\)?[\s.-]?9?\d{4}[\s.-]?\d{4}/g

function vazia(url: string): AnaliseSite {
  return {
    siteBasico: false,
    statusCode: 0,
    tempoResposta: 0,
    https: url.startsWith('https://'),
    titulo: '',
    temFormulario: false,
    temWhatsapp: false,
    temInstagram: false,
    telefonesSite: [],
    whatsappSite: null,
    textoLimpo: '',
    motivos: [],
  }
}

function comEsquema(site: string) {
  return /^[a-z]+:\/\//i.test(site) ? site : `https://${site}`
}

function numeroDoWhatsapp(href: string) {
  const m = href.match(/wa\.me\/(\d+)/) ?? href.match(/whatsapp\.com\/send\/?\?phone=(\d+)/)
  return m ? normalizarTelefone(m[1]) : null
}

export async function analisarSite(site: string, deps?: Dependencias): Promise<AnaliseSite> {
  const url = comEsquema(site)
  const r = vazia(url)
  if (!r.https) r.motivos.push('Site não usa HTTPS.')

  let resposta
  try {
    resposta = await buscarSeguro(url, { timeoutMs: 8000, maxBytes: 1024 * 1024, maxRedirects: 3 }, deps)
  } catch (erro) {
    r.siteBasico = true
    r.motivos.push(erro instanceof UrlRecusada ? 'O endereço do site não é permitido.' : 'Site não respondeu durante a análise.')
    return r
  }

  r.statusCode = resposta.status
  r.tempoResposta = Math.round(resposta.duracaoMs / 10) / 100
  r.https = resposta.urlFinal.startsWith('https://')

  const tipo = resposta.cabecalhos.get('content-type') ?? ''
  if (tipo && !/html|xml|text\/plain/i.test(tipo)) {
    r.siteBasico = true
    r.motivos.push('O link do site abre um arquivo, não uma página.')
    return r
  }

  if (resposta.status >= 400) r.motivos.push(`Site retornou erro HTTP ${resposta.status}.`)
  if (r.tempoResposta > 3) r.motivos.push(`Site demorou ${r.tempoResposta}s para responder.`)

  const doc = parse(resposta.corpo)
  doc.querySelectorAll('script, style, noscript').forEach((n) => n.remove())
  const titulo = doc.querySelector('title')?.text.trim() ?? ''
  const texto = doc.text.replace(/\s+/g, ' ').trim()
  const links = doc.querySelectorAll('a').map((a) => a.getAttribute('href') ?? '')

  r.titulo = titulo.slice(0, 120)
  r.temFormulario = doc.querySelector('form') !== null
  r.whatsappSite = links.map(numeroDoWhatsapp).find((n) => n !== null) ?? null
  r.temWhatsapp = links.some((l) => /wa\.me|api\.whatsapp\.com/i.test(l))
  r.temInstagram = links.some((l) => /instagram\.com/i.test(l))
  r.textoLimpo = texto.slice(0, LIMITE_TEXTO)

  const candidatos = [...(texto.match(TELEFONE_NO_TEXTO) ?? []), ...links.filter((l) => l.startsWith('tel:')).map((l) => l.slice(4))]
  r.telefonesSite = [...new Set(candidatos.map(normalizarTelefone).filter((n): n is string => n !== null))]

  if (!titulo) r.motivos.push('Site não possui título claro.')
  if (texto.length < 500) r.motivos.push('Site tem pouco conteúdo textual.')
  if (!r.temFormulario && !r.temWhatsapp) r.motivos.push('Não encontrei formulário ou WhatsApp visível no site.')

  const fortes = [resposta.status >= 400, r.tempoResposta > 3, !r.https]
  const conteudo = [!titulo, texto.length < 500, !r.temFormulario && !r.temWhatsapp]
  r.siteBasico = fortes.some(Boolean) || conteudo.filter(Boolean).length >= 2
  r.motivos = r.motivos.slice(0, 6)
  return r
}
