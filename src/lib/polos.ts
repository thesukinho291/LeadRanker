// Tipos e regras puras da tela Polos da semana.

export type ConcorrenciaPolo = 'baixa' | 'media' | 'alta'

export type RamoPolo = {
  chave: string
  nome: string
  quantidade: number
}

export type Polo = {
  id: string
  nome: string
  uf: string
  cresceu: number
  alvos: number
  semSite: number | null
  concorrencia: ConcorrenciaPolo | null
  ramos: RamoPolo[]
}

export type SemanaPolos = {
  inicio: string
  fim: string
}

export type RespostaPolos = {
  semana: SemanaPolos
  oferta: string
  personalizado: boolean
  polos: Polo[]
}

export type BuscaDaUrl = {
  ramo: string
  cidade: string
}

export const LIMITE_RAMO_URL = 60
export const LIMITE_CIDADE_URL = 80

const MESES = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
] as const

const TEXTO_CONCORRENCIA: Record<ConcorrenciaPolo, string> = {
  baixa: 'Pouca concorrência',
  media: 'Concorrência média',
  alta: 'Muita concorrência',
}

type DataPartes = { ano: number; mes: number; dia: number }

function lerDataIso(texto: string): DataPartes | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(texto.trim())
  if (!m) return null
  const ano = Number(m[1])
  const mes = Number(m[2])
  const dia = Number(m[3])
  if (mes < 1 || mes > 12 || dia < 1 || dia > 31) return null
  const checagem = new Date(Date.UTC(ano, mes - 1, dia))
  if (
    checagem.getUTCFullYear() !== ano ||
    checagem.getUTCMonth() !== mes - 1 ||
    checagem.getUTCDate() !== dia
  ) {
    return null
  }
  return { ano, mes, dia }
}

/** Formata o intervalo da semana em português curto, tratando troca de mês. */
export function textoPeriodo(semana: SemanaPolos | null | undefined): string {
  if (!semana) return ''
  const inicio = lerDataIso(semana.inicio)
  const fim = lerDataIso(semana.fim)
  if (!inicio || !fim) return ''

  const mesInicio = MESES[inicio.mes - 1]
  const mesFim = MESES[fim.mes - 1]

  if (inicio.ano === fim.ano && inicio.mes === fim.mes) {
    if (inicio.dia === fim.dia) return `em ${inicio.dia} de ${mesInicio}`
    return `de ${inicio.dia} a ${fim.dia} de ${mesInicio}`
  }

  return `de ${inicio.dia} de ${mesInicio} a ${fim.dia} de ${mesFim}`
}

/** Formata porcentagem com vírgula decimal (ex.: 27.5 -> "27,5%", 27 -> "27%"). */
export function formatarPorcentagem(valor: number): string {
  if (!Number.isFinite(valor)) return ''
  const arredondado = Math.round(valor * 10) / 10
  const normalizado = Object.is(arredondado, -0) ? 0 : arredondado
  const texto = Number.isInteger(normalizado)
    ? String(normalizado)
    : normalizado.toFixed(1).replace('.', ',')
  return `${texto}%`
}

/** Traduz o nível de concorrência para frase curta. */
export function textoConcorrencia(nivel: ConcorrenciaPolo | null | undefined): string {
  if (!nivel) return ''
  return TEXTO_CONCORRENCIA[nivel] ?? ''
}

/** Formata inteiros com ponto de milhar em português. */
export function formatarInteiro(valor: number): string {
  if (!Number.isFinite(valor)) return '0'
  return Math.round(valor).toLocaleString('pt-BR')
}

/** Monta o link para /buscar já com ramo e cidade codificados. */
export function linkBuscaPolo(ramo: string, nomeCidade: string, uf: string): string {
  const ramoLimpo = ramo.trim()
  const cidadeLimpa = nomeCidade.trim()
  const ufLimpa = uf.trim()
  const cidade = ufLimpa ? `${cidadeLimpa}, ${ufLimpa}` : cidadeLimpa
  return `/buscar?ramo=${encodeURIComponent(ramoLimpo)}&cidade=${encodeURIComponent(cidade)}`
}

/** Lê ramo e cidade da URL da tela Buscar, ignorando valores vazios ou longos demais. */
export function lerBuscaDaUrl(params: URLSearchParams): BuscaDaUrl | null {
  const ramo = params.get('ramo')?.trim() ?? ''
  const cidade = params.get('cidade')?.trim() ?? ''
  if (!ramo || !cidade) return null
  if (ramo.length > LIMITE_RAMO_URL || cidade.length > LIMITE_CIDADE_URL) return null
  return { ramo, cidade }
}
