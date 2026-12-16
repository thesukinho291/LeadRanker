// Marca um lead como possível duplicado de outro da mesma conta.
// Não apaga nada: só avisa na tela.
export type ParaDuplicado = { id?: string; telefone: string | null; site: string; nome: string; lat: number; lon: number }

const DISTANCIA_MAXIMA_M = 100

export function normalizarNome(nome: string) {
  return nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()
}

export function dominio(site: string) {
  if (!site) return ''
  return site.toLowerCase().replace(/^[a-z]+:\/\//, '').replace(/^www\./, '').split(/[/?#]/)[0]
}

function distanciaMetros(a: ParaDuplicado, b: ParaDuplicado) {
  const r = 6371000
  const rad = (g: number) => (g * Math.PI) / 180
  const dLat = rad(b.lat - a.lat)
  const dLon = rad(b.lon - a.lon)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2
  return 2 * r * Math.asin(Math.sqrt(h))
}

export function acharDuplicado(novo: ParaDuplicado, existentes: Array<ParaDuplicado & { id: string }>): string | null {
  for (const e of existentes) {
    if (novo.id && novo.id === e.id) continue
    if (novo.telefone && novo.telefone === e.telefone) return e.id
    if (dominio(novo.site) && dominio(novo.site) === dominio(e.site)) return e.id
    if (normalizarNome(novo.nome) === normalizarNome(e.nome) && distanciaMetros(novo, e) < DISTANCIA_MAXIMA_M) return e.id
  }
  return null
}
