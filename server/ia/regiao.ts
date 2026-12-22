import { normalizarTexto } from '../fontes/texto.js'

const ufs = 'AC|AL|AP|AM|BA|CE|DF|ES|GO|MA|MT|MS|MG|PA|PB|PR|PE|PI|RJ|RN|RS|RO|RR|SC|SP|SE|TO'
const ufNoFim = new RegExp(`(?:\\s*\\((${ufs})\\)|(?:\\s*[,/–—-]\\s*|\\s+)(${ufs}))$`, 'i')
const trechoDaCidade = new RegExp(`^[^.!?;:\n,]+(?:,\\s*(?:${ufs})(?=$|[\\s.!?;:,]))?`, 'i')

function lerCidade(texto: string) {
  const cidade = normalizarTexto(texto).replace(/\s+/g, ' ')
  const sufixo = cidade.match(ufNoFim)
  const nome = sufixo ? cidade.slice(0, sufixo.index).trim() : cidade
  return { nome: nome === 'nao informado' ? '' : nome, uf: sufixo?.[1] ?? sufixo?.[2] }
}

type Cidade = ReturnType<typeof lerCidade>

function mesmaCidade(a: Cidade, b: Cidade) {
  return !!a.nome && a.nome === b.nome && (!a.uf || !b.uf || a.uf === b.uf)
}

const proximidade = new RegExp([
  /\baqui\s+(?:mesmo\s+)?(?:na|no|nas|nos|da|do|das|dos|em|de|pel[ao]s?)\b/,
  /\b(?:aqui|a[ií])\s+(?:(?:bem|por)\s+)?(?:pertinho|perto)\b/,
  /\b(?:por\s+aqui|daqui(?:\s+(?:de|do|da))?|vizinhos?|vizinhas?)\b/,
  /\b(?:sou|somos|moro|moramos|trabalho|trabalhamos|atendo|atendemos)\s+(?:da|na)\s+regi[aã]o\b/,
  /\b(?:mesma|nossa|nesta|nessa|desta|dessa)\s+regi[aã]o\b/,
].map((expressao) => expressao.source).join('|'), 'giu')
// "aqui da Pachbann" e "aqui no seu site" não dizem onde a pessoa está. "aqui no centro" diz.
const marcadorComNome = /^aqui (?:mesmo )?(?:na|no|nas|nos|da|do|das|dos)$/
const pareceLugar = /^(?:(?:mesm|noss|su|voss)[ao]s? )?(?:regiao|cidade|bairro|centro|rua|avenida|av|vila|jardim|jd|parque|zona|distrito|interior|capital|estado|municipio|praca|rodovia|proximidades|redondezas|vizinhanca|grande)\b/
const localSemNome = /^(?:aqui\s+(?:mesmo\s+)?(?:na|pela)\s+regi[aã]o|aqui\s+(?:(?:bem|por)\s+)?(?:perto|pertinho)|por\s+aqui)\b/iu
const introduzCidade = /^(?:d?aqui\s+(?:mesmo\s+)?(?:em|de|na|no|da|do))$/iu
// "Sou de Paracatu", "moramos em Paracatu": diz de onde a pessoa é, sem usar "aqui".
const deOndeE = /\b(?:sou|somos|moro|moramos|estou|estamos|fico|ficamos|trabalho|trabalhamos|atendo|atendemos)\s+(?:em|de|do|da|no|na)\s+/giu
const oferta = /(?:^|[.!?;,:\n])\s*(?:fa[cç]o|fazemos|crio|criamos|desenvolvo|desenvolvemos|ofere[cç]o|oferecemos|trabalho\s+com|trabalhamos\s+com)\s+([\p{L}\p{M}][\p{L}\p{M}\s-]*)$/iu
const fimDoTrecho = /^\s*(?:[,.!?;]|$)/u

export function conferirRegiao(mensagem: string, cidadeEmpresa: string, cidadeRemetente: string): string | null {
  const empresa = lerCidade(cidadeEmpresa)
  const remetente = lerCidade(cidadeRemetente)
  if (mesmaCidade(empresa, remetente)) return mensagem

  const nomesIguais = empresa.nome === remetente.nome
  const dizCidadeDaEmpresa = [...mensagem.matchAll(deOndeE)].some((achado) => {
    const depois = normalizarTexto(mensagem.slice(achado.index + achado[0].length)).replace(/\s+/g, ' ')
    // "Sorocaba do Sul" não é Sorocaba.
    return empresa.nome !== '' && depois.startsWith(empresa.nome) && !/^(?:[\p{L}\p{N}]| d[aeo]s? )/u.test(depois.slice(empresa.nome.length))
  })
  if (!nomesIguais && dizCidadeDaEmpresa) return null

  const cortes: Array<{ inicio: number; fim: number }> = []
  for (const achado of mensagem.matchAll(proximidade)) {
    const antes = mensagem.slice(0, achado.index).trimEnd()
    const depois = mensagem.slice(achado.index + achado[0].length)
    const marcador = normalizarTexto(achado[0]).replace(/\s+/g, ' ')
    // Referências ao canal ou à fonte não dizem onde o remetente está.
    if (/^aqui (?:no whatsapp|no mapa|na mensagem)\b/i.test(`${marcador}${depois}`)) continue
    const seguinte = normalizarTexto(depois).replace(/\s+/g, ' ').trim()
    const citaCidade = [empresa.nome, remetente.nome].some((nome) => nome && (seguinte + ' ').startsWith(nome))
    if (marcadorComNome.test(marcador) && !pareceLugar.test(seguinte) && !citaCidade) continue
    if (marcador === 'por aqui' && /\b(?:mandar|enviar|responder|mostrar|conversar)\b[^.!?;\n]*$/iu.test(antes)) continue

    let local = mensagem.slice(achado.index).match(localSemNome)?.[0]
    if (introduzCidade.test(marcador)) {
      const trecho = depois.match(trechoDaCidade)?.[0] ?? ''
      const citada = lerCidade(trecho)
      const antesDoComplemento = lerCidade(trecho.split(/\s+(?:para|com|desde|e)\s+/i)[0])
      if ([citada, antesDoComplemento].some((cidade) =>
        mesmaCidade(cidade, remetente) && (!nomesIguais || cidade.uf === remetente.uf),
      )) continue
      if (!/\bd[aeo]$/.test(marcador)
        && mesmaCidade(citada, empresa) && (!nomesIguais || citada.uf === empresa.uf)) {
        local = achado[0] + trecho.trimEnd()
      }
    }

    // Só retire um local no fim de uma frase que já diz o que a pessoa oferece.
    const objeto = antes.match(oferta)?.[1]
    if (!local || !objeto || /\b(?:s[oó]|apenas|exclusivamente|de|da|do|em|para|por|com|ou)\b/iu.test(objeto)) return null
    const fim = achado.index + local.length
    if (!fimDoTrecho.test(mensagem.slice(fim))) return null
    cortes.push({ inicio: antes.length, fim })
  }

  return cortes.reverse().reduce((texto, { inicio, fim }) => texto.slice(0, inicio) + texto.slice(fim), mensagem)
}
