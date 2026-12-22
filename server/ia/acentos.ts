const sinaisFortes = new Set([
  'ola', 'nao', 'voce', 'voces', 'faco', 'servico', 'servicos', 'otimo', 'otima',
  'tambem', 'ja', 'apos', 'so', 'alem', 'facil', 'dificil', 'duvida', 'duvidas',
  'promocao', 'promocoes', 'solucao', 'solucoes', 'orcamento', 'orcamentos',
  'informacao', 'informacoes', 'atencao', 'disponivel', 'disponiveis', 'horario', 'horarios',
])

// Essas formas também existem sem acento. Uma palavra isolada pode estar correta.
const sinaisAmbiguos = new Set([
  'pagina', 'paginas', 'catalogo', 'catalogos', 'secretaria', 'secretarias',
  'publico', 'publica', 'anuncio', 'anuncios', 'negocio', 'negocios',
  'pratica', 'pratico', 'sabia', 'critica', 'critico', 'numero', 'numeros', 'ate',
])

// "nomes" são palavras que podem vir sem acento de propósito, como o nome da empresa no cadastro.
export function perdeuAcentos(texto: string, nomes = ''): boolean {
  const deNomes = new Set(nomes.normalize('NFC').toLowerCase().match(/\p{L}+/gu))
  const palavras = texto.normalize('NFC').toLowerCase()
    .replace(/(?:https?:\/\/|www\.)\S+|[\w.+-]+@[\w.-]+\.[a-z]+|[@#][\p{L}\p{N}_.-]+/gu, ' ')
    .replace(/(?:[\p{L}\p{N}-]+\.)+(?:com|br|net|org|info|io|site)\b(?:\/\S*)?/gu, ' ')
    .match(/\p{L}+/gu) ?? []
  const ambiguos = new Set<string>()
  for (const palavra of palavras) {
    if (deNomes.has(palavra)) continue
    if (sinaisFortes.has(palavra)) return true
    if (sinaisAmbiguos.has(palavra)) ambiguos.add(palavra)
    if (ambiguos.size >= 2) return true
  }
  return false
}
