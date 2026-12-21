// Tenta identificar redes grandes, que quase nunca contratam por conta própria.
// Regras da versão desktop, mais uma: o mesmo nome 3 vezes na mesma busca.
import { normalizarTexto } from './texto.js'

const MARCAS = [
  'drogasil', 'droga raia', 'raia drogasil', 'pague menos', 'drogaria sao paulo', 'drogaria araujo',
  'carrefour', 'extra', 'assai', 'atacadao', 'mcdonald', 'burger king', 'subway', 'habib',
  'pao de acucar', 'sams club', 'walmart', 'lojas americanas', 'casas bahia',
  'cacaushow', 'cacau show', 'o boticario', 'renner', 'riachuelo', 'magazine luiza',
  // Franquias: a comunicação e o site vêm da matriz.
  'sorridents', 'odontocompany', 'odonto company', 'orthopride', 'oral unic',
  'cobasi', 'petland', 'smart fit', 'smartfit', 'bluefit',
]

export function detectarRede(tags: Record<string, string>, nomesNaBusca: Map<string, number>): { rede: boolean; motivo: string } {
  const campos: Array<[string, string]> = [
    ['nome', normalizarTexto(tags.name ?? '')],
    ['marca', normalizarTexto(tags.brand ?? '')],
    ['operador', normalizarTexto(tags.operator ?? '')],
  ]
  for (const [campo, valor] of campos) {
    const marca = MARCAS.find((m) => valor.includes(m))
    if (marca) return { rede: true, motivo: `${campo} contém '${marca}'` }
  }
  if (tags['brand:wikidata'] || tags['brand:wikipedia']) return { rede: true, motivo: 'possui marca cadastrada no OSM' }
  if (['yes', 'sim'].includes(normalizarTexto(tags.branch ?? ''))) return { rede: true, motivo: 'tag branch indica filial' }
  const vezes = nomesNaBusca.get(normalizarTexto(tags.name ?? '')) ?? 0
  if (vezes >= 3) return { rede: true, motivo: `nome aparece ${vezes} vezes nesta busca` }
  return { rede: false, motivo: '' }
}
