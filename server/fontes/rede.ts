// Tenta identificar redes grandes, que quase nunca contratam por conta própria.
// Regras da versão desktop, mais uma: o mesmo nome 3 vezes na mesma busca.
import { normalizarTexto } from './texto.js'

const MARCAS = [
  'drogasil', 'droga raia', 'raia drogasil', 'farmacia pague menos', 'farmacias pague menos', 'drogaria pague menos',
  'drogaria sao paulo', 'drogaria araujo', 'carrefour', 'assai', 'mcdonald', 'burger king', 'subway',
  'minuto pao de acucar', 'supermercado pao de acucar', 'mercado extra', 'mini extra', 'minimercado extra', 'extra hiper', 'extra supermercado',
  'sams club', "sam's club", 'walmart', 'lojas americanas', 'casas bahia', 'cacaushow', 'cacau show', 'o boticario',
  'lojas renner', 'lojas riachuelo', 'magazine luiza',
  // Franquias: a comunicação e o site vêm da matriz.
  'sorridents', 'odontocompany', 'odonto company', 'orthopride', 'oral unic',
  'cobasi', 'petland', 'smart fit', 'smartfit', 'bluefit',
]
// Também são sobrenome, rua ou palavra comum ("Dr. Renner", "Clínica Riachuelo"): só vale o nome inteiro.
const NOMES_INTEIROS = ['extra', 'atacadao', 'renner', 'riachuelo', 'habibs', "habib's", 'pague menos', 'pao de acucar']

const acharMarca = (nome: string) =>
  MARCAS.find((m) => new RegExp(`(^|[^a-z0-9])${m}('?s)?($|[^a-z0-9])`).test(nome)) ?? NOMES_INTEIROS.find((m) => m === nome)

// Em marca conhecida quem decide é a matriz. Já nome repetido ou filial marcada no mapa pode ser
// rede de um dono só, da própria cidade.
export function matrizDecide(motivo: string) {
  return /^((nome|marca|operador) contém|possui marca)/.test(motivo)
}

export function detectarRede(tags: Record<string, string>, nomesNaBusca: Map<string, number>): { rede: boolean; motivo: string } {
  const campos: Array<[string, string]> = [
    ['nome', normalizarTexto(tags.name ?? '')],
    ['marca', normalizarTexto(tags.brand ?? '')],
    ['operador', normalizarTexto(tags.operator ?? '')],
  ]
  for (const [campo, valor] of campos) {
    const marca = acharMarca(valor)
    if (marca) return { rede: true, motivo: `${campo} contém '${marca}'` }
  }
  if (tags['brand:wikidata'] || tags['brand:wikipedia']) return { rede: true, motivo: 'possui marca cadastrada no OSM' }
  if (['yes', 'sim'].includes(normalizarTexto(tags.branch ?? ''))) return { rede: true, motivo: 'tag branch indica filial' }
  const vezes = nomesNaBusca.get(normalizarTexto(tags.name ?? '')) ?? 0
  if (vezes >= 3) return { rede: true, motivo: `nome aparece ${vezes} vezes nesta busca` }
  return { rede: false, motivo: '' }
}
