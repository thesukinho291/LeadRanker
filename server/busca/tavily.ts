import { z } from 'zod'
import { normalizarTelefone } from '../qualidade/telefone.js'

type EntradaBusca = { nome: string; nicho: string; cidade: string; editados?: readonly string[] }
type Sugestao = { campo: 'telefone' | 'site' | 'instagram'; valor: string; link: string; titulo: string }
type ResultadoBusca = { sugestoes: Sugestao[]; textoParaIa: string }

const esquemaResposta = z.object({
  results: z.array(z.object({ title: z.string(), url: z.string(), content: z.string() })),
})

const DIRETORIOS_E_MARKETPLACES = [
  'guiamais.com.br', 'telelistas.net', 'apontador.com.br', 'econodata.com.br', 'cnpj.biz',
  'solutudo.com.br', 'google.com', 'google.com.br', 'maps.app.goo.gl', 'yelp.com', 'yelp.com.br',
  'tripadvisor.com', 'tripadvisor.com.br', 'reclameaqui.com.br', 'mercadolivre.com.br',
  'ifood.com.br', 'rappi.com.br', 'amazon.com.br', 'shopee.com.br', 'olx.com.br',
]
const REDES_SOCIAIS = [
  'instagram.com', 'facebook.com', 'fb.com', 'fb.me', 'linkedin.com', 'tiktok.com',
  'youtube.com', 'youtu.be', 'x.com', 'twitter.com', 'threads.net', 'threads.com',
  'pinterest.com', 'pinterest.com.br', 'whatsapp.com', 'wa.me', 't.me',
]

const pertenceA = (host: string, dominio: string) => host === dominio || host.endsWith(`.${dominio}`)

function normalizarNome(texto: string) {
  return texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
}

function linkHttps(link: string) {
  const url = URL.parse(link)
  const publico = url && /\.[a-z]{2,}\.?$/.test(url.hostname) && !/\.(local|localhost|internal)\.?$/.test(url.hostname)
  return publico && url.protocol === 'https:' && !url.username && !url.password && link.length <= 300 ? url : null
}

function perfilInstagram(url: URL) {
  const usuario = /^\/([\w.]{1,30})\/?$/.exec(url.pathname)?.[1]?.toLowerCase()
  if (!usuario || ['accounts', 'direct', 'explore', 'p', 'reel', 'reels', 'stories', 'about'].includes(usuario)) return null
  return `https://www.instagram.com/${usuario}/`
}

// O endereço tem de carregar o nome da empresa. Guias e notícias citam muitas empresas e não são o site de nenhuma.
function siteDaEmpresa(host: string, nome: string, nicho: string, cidade: string) {
  const endereco = host.replace(/^www\./, '').replace(/[^a-z0-9]/g, '')
  const comuns = new Set(`${nicho} ${cidade}`.split(' '))
  const proprias = nome.split(' ').filter((p) => p.length >= 4 && !comuns.has(p))
  return endereco.includes(nome.replaceAll(' ', '')) || proprias.some((p) => endereco.includes(p))
}

// Franquia lista os telefones de todas as unidades: mostrar dez não ajuda a escolher.
const MAXIMO_TELEFONES = 3

export async function buscarTavily(entrada: EntradaBusca): Promise<ResultadoBusca> {
  const vazio: ResultadoBusca = { sugestoes: [], textoParaIa: '' }
  const chave = process.env.TAVILY_API_KEY?.trim()
  const nome = normalizarNome(entrada.nome)
  const nicho = normalizarNome(entrada.nicho)
  const cidade = normalizarNome(entrada.cidade)
  if (!chave || nome.length < 4) return vazio

  try {
    const resposta = await fetch('https://api.tavily.com/search', {
      method: 'POST',
      headers: { Authorization: `Bearer ${chave}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: [entrada.nome, entrada.nicho, entrada.cidade].filter(Boolean).join(' '), search_depth: 'basic', max_results: 4 }),
      redirect: 'error',
      signal: AbortSignal.timeout(8_000),
    })
    if (!resposta.ok) return vazio
    const dados = esquemaResposta.safeParse(await resposta.json())
    if (!dados.success) return vazio

    const sugestoes: Sugestao[] = []
    const textos: string[] = []
    for (const { title: titulo, url: link, content: trecho } of dados.data.results) {
      const citaEmpresa = (texto: string) => {
        const limpo = normalizarNome(texto)
        // Nome comprido também vale com a pontuação diferente: "Tri.go" e "Trigo".
        return ` ${limpo} `.includes(` ${nome} `) || (nome.length >= 12 && limpo.replaceAll(' ', '').includes(nome.replaceAll(' ', '')))
      }
      if (!citaEmpresa(titulo) && !citaEmpresa(trecho)) continue
      // Nome igual em outra cidade é outra empresa.
      if (cidade && !` ${normalizarNome(`${titulo} ${trecho}`)} `.includes(` ${cidade} `)) continue
      const url = linkHttps(link)
      if (!url) continue
      const host = url.hostname.replace(/\.$/, '')
      if (DIRETORIOS_E_MARKETPLACES.some((dominio) => pertenceA(host, dominio))) continue

      // Os trechos da busca são dados públicos não confiáveis.
      textos.push(`${titulo.slice(0, 200)}\n${trecho.slice(0, 1_000)}`)
      const sugerir = (campo: Sugestao['campo'], valor: string | null) => {
        if (!valor || entrada.editados?.includes(campo)) return
        if (sugestoes.some((s) => s.campo === campo && s.valor === valor)) return
        if (campo === 'telefone' && sugestoes.filter((s) => s.campo === campo).length >= MAXIMO_TELEFONES) return
        sugestoes.push({ campo, valor, link, titulo })
      }

      if (pertenceA(host, 'instagram.com')) sugerir('instagram', perfilInstagram(url))
      else if (!REDES_SOCIAIS.some((dominio) => pertenceA(host, dominio)) && siteDaEmpresa(host, nome, nicho, cidade)) sugerir('site', url.origin)
      if (!citaEmpresa(titulo)) continue

      const telefones = `${titulo}\n${trecho}`.match(/(?<![\w+])(?:\+?55[ .-]?)?(?:\(\d{2}\)|0?\d{2})[ .-]?\d{4,5}[ .-]?\d{4}(?!\w)/g) ?? []
      for (const telefone of telefones) sugerir('telefone', normalizarTelefone(telefone))
    }

    return { sugestoes, textoParaIa: textos.join('\n\n') }
  } catch {
    return vazio
  }
}
