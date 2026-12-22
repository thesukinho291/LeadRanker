// Transforma o arquivo baixado do Overture (baixar.mjs) em:
//   server/polos/cidades.ts      números das cidades de 50 a 800 mil habitantes, para o ranking
//   <saida>/v1/<uf>/<cidade>.json.gz   as empresas de cada cidade, para a busca
// Uso, na pasta scripts/polos: npm i && node baixar.mjs && npx tsx gerar.ts <saida>
import { DuckDBInstance } from '@duckdb/node-api'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { RAMOS } from '../../server/polos/ramos.ts'
import { normalizarTelefone } from '../../server/qualidade/telefone.ts'

const VERSAO = '2026-12-16'
const [saida, arquivo = 'brasil.parquet'] = process.argv.slice(2)
if (!saida) throw new Error('Diga a pasta de saída.')
const IBGE = 'https://servicodados.ibge.gov.br/api/v3/agregados/'
const slug = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const chave = (s: string) => slug(s).replaceAll('-', '')

type Serie = { localidade: { id: string; nome: string }; serie: Record<string, string> }
async function ibge(caminho: string): Promise<Serie[]> {
  const r = await fetch(IBGE + caminho)
  if (!r.ok) throw new Error(`IBGE respondeu ${r.status}`)
  return ((await r.json()) as Array<{ resultados: Array<{ series: Serie[] }> }>)[0].resultados[0].series
}
const [unidades, populacao] = await Promise.all([
  ibge('9509/periodos/2022|2024/variaveis/706?localidades=N6[all]'),
  ibge('6579/periodos/-1/variaveis/9324?localidades=N6[all]'),
])
type Cidade = { nome: string; uf: string; pop: number; cresc: number; porMil: number; com: number[]; semSite: number[]; empresas: unknown[][] }
const cidades = new Map<string, Cidade>()
const pops = new Map(populacao.map((s) => [s.localidade.id, Number(Object.values(s.serie)[0])]))
for (const s of unidades) {
  const [, nome, uf] = /^(.*) - ([A-Z]{2})$/.exec(s.localidade.nome)!
  const pop = pops.get(s.localidade.id) ?? 0
  const antes = Number(s.serie['2022']), depois = Number(s.serie['2024'])
  cidades.set(`${uf}/${chave(nome)}`, {
    nome, uf, pop, cresc: Math.round((1000 * (depois - antes)) / antes) / 10, porMil: Math.round((1000 * depois) / pop),
    com: RAMOS.map(() => 0), semSite: RAMOS.map(() => 0), empresas: [],
  })
}

const ramoDoTipo = new Map<string, number>()
RAMOS.forEach((r, i) => r.tipos.forEach((t) => {
  if (ramoDoTipo.has(t)) throw new Error(`Tipo repetido: ${t}`)
  ramoDoTipo.set(t, i)
}))
const con = await (await DuckDBInstance.create()).connect()
const tipos = [...ramoDoTipo.keys()].map((t) => `'${t}'`).join(',')
const fluxo = await con.stream(`select id, nome, cidade, uf, rua, tax, cat, conf, tels, site, insta, email, lat, lon from '${arquivo}' where marca is null and nome is not null and uf is not null and cidade is not null and (tax in (${tipos}) or cat in (${tipos}))`)
let fora = 0
for (;;) {
  const pedaco = await fluxo.fetchChunk()
  if (!pedaco || pedaco.rowCount === 0) break
  for (const l of pedaco.getRows() as unknown[][]) {
    const [id, nome, cidade, uf, rua, tax, cat, conf, tels, site, insta, email, lat, lon] = l as [string, string, string, string, string | null, string, string, number, { items: string[] } | null, string | null, string | null, string | null, number, number]
    const c = cidades.get(`${uf}/${chave(cidade)}`)
    const ramo = ramoDoTipo.get(tax) ?? ramoDoTipo.get(cat)
    if (!c || ramo === undefined) { fora++; continue }
    c.empresas.push([id, nome, ramoDoTipo.has(tax) ? tax : cat, Math.round(conf * 100), tels?.items ?? [], site ?? '', insta ?? '', email ?? '', rua ?? '', lat, lon])
  }
}

// Alguns telefones vêm sem o 55 ("+64 3411-4904" é de Goiás). Só conserta quando o DDD é o da cidade:
// o resto é número de fora do Brasil, 0800 ou incompleto, e sai.
for (const c of cidades.values()) {
  const vezes = new Map<string, number>()
  for (const e of c.empresas) for (const t of e[4] as string[]) {
    const ddd = t.startsWith('+55') && normalizarTelefone(t)?.slice(3, 5)
    if (ddd) vezes.set(ddd, (vezes.get(ddd) ?? 0) + 1)
  }
  const ddd = [...vezes].sort((a, b) => b[1] - a[1])[0]?.[0]
  for (const e of c.empresas) {
    const tels = (e[4] as string[]).filter((t) => t.startsWith('+55') || (ddd && t.startsWith(`+${ddd}`))).map(normalizarTelefone).filter((t) => t !== null)
    e[4] = [...new Set(tels)]
    const ramo = ramoDoTipo.get(e[2] as string)!
    if (Number(e[3]) >= 70 && tels.length) { c.com[ramo]++; if (!e[5]) c.semSite[ramo]++ }
  }
}

rmSync(`${saida}/v1`, { recursive: true, force: true })
let bytes = 0, arquivos = 0, total = 0, maior = 0
for (const c of cidades.values()) {
  if (!c.empresas.length) continue
  mkdirSync(`${saida}/v1/${c.uf.toLowerCase()}`, { recursive: true })
  c.empresas.sort((a, b) => Number(b[3]) - Number(a[3]))
  const z = gzipSync(JSON.stringify({ versao: VERSAO, cidade: c.nome, uf: c.uf, empresas: c.empresas }), { level: 9 })
  writeFileSync(`${saida}/v1/${c.uf.toLowerCase()}/${slug(c.nome)}.json.gz`, z)
  bytes += z.length; arquivos++; total += c.empresas.length; maior = Math.max(maior, z.length)
}
const linha = (c: Cidade) => [c.nome, c.uf, c.pop, c.cresc, c.porMil, c.com, c.semSite]
const polos = [...cidades.values()].filter((c) => c.pop >= 50_000 && c.pop <= 800_000 && c.empresas.length)
writeFileSync(new URL('../../server/polos/cidades.ts', import.meta.url), `// Gerado por scripts/polos/gerar.ts. Não edite à mão.
// Empresas: Overture Maps Foundation, overturemaps.org, versão ${VERSAO}. Crescimento e população: IBGE.
// Cada linha: nome, UF, habitantes, crescimento de 2022 a 2024 em %, empresas por mil habitantes,
// empresas com telefone em cada ramo e, dessas, quantas não têm site no cadastro (na ordem de RAMOS).
export type LinhaCidade = [nome: string, uf: string, pop: number, cresc: number, porMil: number, com: number[], semSite: number[]]
export const CIDADES: LinhaCidade[] = [
${polos.map((c) => JSON.stringify(linha(c)) + ',').join('\n')}
]
`)
const nomes = [...cidades.values()].filter((c) => c.empresas.length).sort((a, b) => b.pop - a.pop).map((c) => [slug(c.nome), c.uf])
writeFileSync(new URL('../../server/polos/municipios.ts', import.meta.url), `// Gerado por scripts/polos/gerar.ts. Não edite à mão.
// Cidades que têm arquivo de empresas, da mais para a menos populosa: nome sem acento e as UFs onde existe.
export const MUNICIPIOS: Record<string, string> = ${JSON.stringify(nomes.reduce<Record<string, string>>((m, [s, uf]) => ({ ...m, [s]: m[s] ? `${m[s]},${uf}` : uf }), {}), null, 0)}
`)
console.log({ arquivos, empresas: total, foraDaLista: fora, MB: Math.round(bytes / 1e6), maiorMB: Math.round(maior / 1e4) / 100, polos: polos.length })
