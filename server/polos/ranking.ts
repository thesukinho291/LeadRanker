import { normalizarTexto } from '../fontes/texto.js'
import type { Publico } from '../ia/publico.js'
import type { LinhaCidade } from './cidades.js'
import { RAMOS, type ChaveRamo } from './ramos.js'

export type Polo = {
  id: string
  nome: string
  uf: string
  cresceu: number
  alvos: number
  semSite: number | null
  concorrencia: 'baixa' | 'media' | 'alta' | null
  ramos: { chave: ChaveRamo; nome: string; quantidade: number }[]
}

function slug(nome: string) {
  return normalizarTexto(nome).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
}

function idCidade(nome: string, uf: string) {
  return `${slug(nome)}-${uf.toLowerCase()}`
}

// Empates recebem a média das posições que ocupam.
function posicoes(valores: number[]) {
  const ordenados = [...valores].sort((a, b) => a - b)
  const posicao = new Map<number, number>()
  for (let inicio = 0; inicio < ordenados.length;) {
    let fim = inicio + 1
    while (ordenados[fim] === ordenados[inicio]) fim++
    posicao.set(ordenados[inicio], ordenados.length === 1 ? 0.5 : (inicio + fim - 1) / (2 * (ordenados.length - 1)))
    inicio = fim
  }
  return (valor: number) => posicao.get(valor)!
}

export function montarRanking(cidades: readonly LinhaCidade[], publico: Publico): Polo[] {
  const ramosAlvo = RAMOS.map((ramo, indice) => ({ ramo, indice }))
    .filter(({ ramo }) => publico.alvos.includes(ramo.chave))
  const ramosConcorrentes = RAMOS.flatMap(({ chave }, indice) => publico.concorrentes.includes(chave) ? [indice] : [])
  const considerarConcorrencia = ramosConcorrentes.length > 0
  const elegiveis = cidades.flatMap(([nome, uf, pop, cresceu, porMil, com, semSite]) => {
    const ramos = ramosAlvo.map(({ ramo, indice }) => ({
      chave: ramo.chave, nome: ramo.nome, quantidade: com[indice] ?? 0,
    }))
    const alvos = ramos.reduce((total, ramo) => total + ramo.quantidade, 0)
    if (alvos < 100) return []
    const semSiteAlvo = ramosAlvo.reduce((total, { indice }) => total + (semSite[indice] ?? 0), 0)
    const concorrentes = ramosConcorrentes.reduce((total, indice) => total + (com[indice] ?? 0), 0)
    return [{
      polo: {
        id: idCidade(nome, uf), nome, uf, cresceu, alvos,
        semSite: publico.falta_site_ajuda ? semSiteAlvo : null,
        ramos: ramos.filter((ramo) => ramo.quantidade > 0).sort((a, b) => b.quantidade - a.quantidade).slice(0, 3),
      },
      porMil, concorrentesPorMil: 1000 * concorrentes / alvos,
      oportunidade: publico.falta_site_ajuda ? semSiteAlvo / alvos : 1000 * alvos / pop,
    }]
  })

  const crescimento = posicoes(elegiveis.map(({ polo }) => polo.cresceu))
  const densidade = posicoes(elegiveis.map(({ porMil }) => porMil))
  const oportunidade = posicoes(elegiveis.map((cidade) => cidade.oportunidade))
  const concorrencia = posicoes(elegiveis.map(({ concorrentesPorMil }) => concorrentesPorMil))
  const pesoExtra = considerarConcorrencia ? 0 : 12.5
  const pontuadas = elegiveis.map((cidade) => {
    const posicao = concorrencia(cidade.concorrentesPorMil)
    const faixa = posicao < 1 / 3 ? 'baixa' : posicao < 2 / 3 ? 'media' : 'alta'
    const polo: Polo = { ...cidade.polo, concorrencia: considerarConcorrencia ? faixa : null }
    const pontos = crescimento(polo.cresceu) * (35 + pesoExtra)
      + densidade(cidade.porMil) * (25 + pesoExtra)
      + oportunidade(cidade.oportunidade) * 15
      + (considerarConcorrencia ? (1 - posicao) * 25 : 0)
    return { polo, pontos }
  })
  // Cidade saturada só aparece se faltar cidade melhor.
  const saturada = ({ polo }: { polo: Polo }) => Number(polo.concorrencia === 'alta')
  return pontuadas.sort((a, b) => saturada(a) - saturada(b) || b.pontos - a.pontos || a.polo.id.localeCompare(b.polo.id)).map(({ polo }) => polo)
}

const DIA = 86_400_000
const FUSO = 'America/Sao_Paulo'
const dataLocal = new Intl.DateTimeFormat('en-CA', { timeZone: FUSO, year: 'numeric', month: '2-digit', day: '2-digit' })
const deslocamento = new Intl.DateTimeFormat('en', { timeZone: FUSO, timeZoneName: 'longOffset' })

export function semanaEm(agora: Date) {
  const partes = dataLocal.formatToParts(agora)
  const parte = (tipo: Intl.DateTimeFormatPartTypes) => Number(partes.find(({ type }) => type === tipo)?.value)
  const dia = new Date(Date.UTC(parte('year'), parte('month') - 1, parte('day')))
  const segunda = dia.getTime() - ((dia.getUTCDay() + 6) % 7) * DIA
  const data = (ms: number) => new Date(ms).toISOString().slice(0, 10)
  const inicio = data(segunda)
  const fuso = deslocamento.formatToParts(segunda + DIA / 2).find(({ type }) => type === 'timeZoneName')!.value
  const corte = new Date(`${inicio}T00:00:00${fuso.slice(3)}`).toISOString()
  return { inicio, fim: data(segunda + 6 * DIA), corte, numero: Math.floor(segunda / (7 * DIA)) }
}

function embaralhar(polos: Polo[], ownerId: string) {
  let semente = 2166136261
  for (const letra of ownerId) semente = Math.imul(semente ^ letra.charCodeAt(0), 16777619)
  for (let i = polos.length - 1; i > 0; i--) {
    semente = (Math.imul(semente, 1664525) + 1013904223) >>> 0
    const j = Math.floor((semente / 2 ** 32) * (i + 1))
    const polo = polos[i]
    polos[i] = polos[j]
    polos[j] = polo
  }
}

export function selecionarPolos(
  ranking: readonly Polo[], cidades: readonly LinhaCidade[], ownerId: string,
  semana: ReturnType<typeof semanaEm>, cidadesUsadas: readonly string[],
  municipios: Readonly<Record<string, string>> = {},
): Polo[] {
  const maisPopulosas = new Map<string, LinhaCidade>()
  for (const cidade of cidades) {
    const chave = slug(cidade[0])
    if (cidade[2] > (maisPopulosas.get(chave)?.[2] ?? 0)) maisPopulosas.set(chave, cidade)
  }
  const excluir = new Set<string>()
  for (const cidade of cidadesUsadas) {
    const partes = normalizarTexto(cidade).match(/^(.*?)\s*(?:,|\/|\s+-)\s*([a-z]{2})$/)
    const nome = partes?.[1] ?? cidade
    const chave = slug(nome)
    const uf = partes?.[2] ?? (Object.hasOwn(municipios, chave) ? municipios[chave].split(',')[0] : maisPopulosas.get(chave)?.[1])
    if (uf) excluir.add(idCidade(nome, uf))
  }

  const melhores = ranking.slice(0, 30)
  embaralhar(melhores, ownerId)
  const inicio = melhores.length ? ((semana.numero * 5) % melhores.length + melhores.length) % melhores.length : 0
  return [...melhores.slice(inicio), ...melhores.slice(0, inicio), ...ranking.slice(30)]
    .filter(({ id }) => !excluir.has(id)).slice(0, 5)
}
