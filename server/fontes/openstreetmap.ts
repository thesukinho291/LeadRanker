// Busca empresas no OpenStreetMap: Nominatim acha a cidade, Overpass acha as empresas.
// Regras do Nominatim: no máximo 1 pedido por segundo e um User-Agent que identifique o app.
import { filtrosPorNicho, nichoAceitaSupermercado, pareceSupermercado } from './filtros.js'
import { detectarRede } from './rede.js'
import { normalizarTexto } from './texto.js'
import type { EmpresaBruta, FonteDeEmpresas } from './tipos.js'
import { normalizarTelefone } from '../qualidade/telefone.js'

export class CidadeNaoEncontrada extends Error {}
export class MapaIndisponivel extends Error {}

export type Bbox = [sul: number, oeste: number, norte: number, leste: number]

export type CacheMapa = {
  lerGeocode(cidade: string): Promise<Bbox | null>
  gravarGeocode(cidade: string, bbox: Bbox): Promise<void>
  lerBusca(chave: string): Promise<{ empresas: EmpresaBruta[]; criadoEm: number } | null>
  gravarBusca(chave: string, empresas: EmpresaBruta[]): Promise<void>
}

type Deps = {
  fetch: typeof fetch
  cache: CacheMapa
  esperar?: (ms: number) => Promise<void>
  agora?: () => number
}

export const USER_AGENT = 'LeadRanker/2.0 (+https://github.com/thesukinho291/LeadRanker)'
const NOMINATIM = 'https://nominatim.openstreetmap.org/search'
const PHOTON = 'https://photon.komoot.io/api/'
// O Overpass tem vários servidores públicos. Se um falhar, o próximo começa na hora. Se um só estiver
// lento, o próximo começa junto depois de uma folga, e vale o primeiro que responder.
// Uma rodada leva no máximo 32 s (4 de folga e 28 do segundo); com a segunda, 45 s, que cabem nos 60 s da função na Vercel.
const FOLGA_MS = 4_000
const LIMITE_NOVA_RODADA_MS = 8_000
const PAUSA_NOVA_RODADA_MS = 5_000
const SERVIDORES_OVERPASS = [
  { url: 'https://overpass-api.de/api/interpreter', tempoMs: 28_000 },
  { url: 'https://maps.mail.ru/osm/tools/overpass/api/interpreter', tempoMs: 28_000 },
  { url: 'https://overpass.kumi.systems/api/interpreter', tempoMs: 12_000 },
]
const VALIDADE_CACHE_MS = 7 * 24 * 3600 * 1000
const INTERVALO_NOMINATIM_MS = 1000

export function chaveBusca(cidade: string, nicho: string) {
  // A v3 guarda todos os resultados, com e-mail e na ordem dos contatos.
  return `v3|${normalizarTexto(cidade)}|${normalizarTexto(nicho)}`
}

// Só o nome da cidade: tira ", SP", " - SP" ou "/SP" do fim. O hífen sem espaço fica (Embu-Guaçu).
function soACidade(texto: string) {
  return normalizarTexto(texto.split(/,| - |\//)[0])
}

// A área da cidade é um retângulo e pega pedaços das cidades vizinhas.
// Endereço sem cidade fica; endereço de outra cidade sai.
function mesmaCidade(cidadeDoEndereco: string | undefined, cidadeBuscada: string) {
  if (!cidadeDoEndereco?.trim()) return true
  return soACidade(cidadeDoEndereco) === soACidade(cidadeBuscada)
}

type ElementoOsm = {
  type: 'node' | 'way' | 'relation'
  id: number
  lat?: number
  lon?: number
  center?: { lat: number; lon: number }
  timestamp?: string
  version?: number
  tags?: Record<string, string>
}

function montarEndereco(t: Record<string, string>) {
  const partes: string[] = []
  const rua = t['addr:street']
  if (rua) partes.push(t['addr:housenumber'] ? `${rua}, ${t['addr:housenumber']}` : rua)
  const bairro = t['addr:suburb'] || t['addr:neighbourhood']
  if (bairro) partes.push(bairro)
  if (t['addr:city']) partes.push(t['addr:city'])
  return partes.join(' - ') || 'Endereço não informado'
}

const CAMPOS_UTEIS = ['name', 'phone', 'contact:phone', 'website', 'contact:website', 'addr:street', 'addr:housenumber', 'opening_hours']

function lerEmail(valor: string) {
  const email = valor.split(/[;,]/, 1)[0].trim().toLowerCase()
  // Só letras, números e . _ + -: o resto é raro e quebraria o link de e-mail da ficha.
  return email.length <= 254 && /^[a-z0-9_+-]+(?:\.[a-z0-9_+-]+)*@(?:[a-z0-9]+(?:-+[a-z0-9]+)*\.)+[a-z]{2,}$/.test(email) ? email : ''
}

const CAMINHOS_INSTAGRAM = new Set(['p', 'reel', 'reels', 'tv', 'stories', 'explore', 'accounts', 'direct', 'about', 'legal', 'developer', 'challenge', 'embed'])

function perfilInstagram(site: string) {
  const perfil = /^(?:https?:\/\/)?(?:www\.)?instagram\.com\/([\w.]{1,30})\/?(?:[?#].*)?$/i.exec(site)
  return perfil !== null && !/^\.|\.\.|\.$/.test(perfil[1]) && !CAMINHOS_INSTAGRAM.has(perfil[1].toLowerCase())
}

function prioridadeContato(empresa: EmpresaBruta) {
  if (normalizarTelefone(empresa.telefoneBruto)) return 0
  if (empresa.instagram || empresa.email) return 1
  if (empresa.site) return 2
  return 3
}

export class FonteOpenStreetMap implements FonteDeEmpresas {
  private ultimoNominatim = -Infinity
  private readonly esperar: (ms: number) => Promise<void>
  private readonly agora: () => number

  constructor(private readonly deps: Deps) {
    this.esperar = deps.esperar ?? ((ms) => new Promise((r) => setTimeout(r, ms)))
    this.agora = deps.agora ?? Date.now
  }

  async buscar(cidade: string, nicho: string): Promise<EmpresaBruta[]> {
    const chave = chaveBusca(cidade, nicho)
    const guardada = await this.deps.cache.lerBusca(chave)
    if (guardada && Date.now() - guardada.criadoEm < VALIDADE_CACHE_MS) return guardada.empresas

    const bbox = await this.caixaDaCidade(cidade)
    const elementos = await this.consultarOverpass(nicho, bbox)
    const aceitaMercado = nichoAceitaSupermercado(nicho)
    const daCidade = elementos.filter((e) => mesmaCidade(e.tags?.['addr:city'], cidade))
    const doNicho = aceitaMercado ? daCidade : daCidade.filter((e) => !pareceSupermercado(e.tags ?? {}))
    const empresas = this.montarEmpresas(doNicho)
      .sort((a, b) => prioridadeContato(a) - prioridadeContato(b) || Number(a.rede) - Number(b.rede))
    await this.deps.cache.gravarBusca(chave, empresas)
    return empresas
  }

  private async caixaDaCidade(cidade: string): Promise<Bbox> {
    const chave = normalizarTexto(cidade)
    const guardada = await this.deps.cache.lerGeocode(chave)
    if (guardada) return guardada

    const espera = INTERVALO_NOMINATIM_MS - (this.agora() - this.ultimoNominatim)
    if (espera > 0) await this.esperar(espera)
    this.ultimoNominatim = this.agora()

    let bbox: Bbox
    try {
      bbox = await this.cidadeNoNominatim(cidade)
    } catch (erro) {
      if (!(erro instanceof MapaIndisponivel)) throw erro
      // O Nominatim às vezes recusa pedidos que vêm de servidores na nuvem. O Photon usa os mesmos dados.
      console.warn('Nominatim indisponível, usando o Photon:', erro.message)
      bbox = await this.cidadeNoPhoton(cidade)
    }
    await this.deps.cache.gravarGeocode(chave, bbox)
    return bbox
  }

  private async cidadeNoNominatim(cidade: string): Promise<Bbox> {
    const url = `${NOMINATIM}?${new URLSearchParams({ q: `${cidade}, Brasil`, format: 'json', limit: '1' })}`
    let resultados: Array<{ boundingbox: string[] }>
    try {
      const r = await this.deps.fetch(url, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(10_000) })
      if (!r.ok) throw new MapaIndisponivel(`Nominatim ${r.status}`)
      resultados = await r.json()
    } catch (erro) {
      if (erro instanceof MapaIndisponivel) throw erro
      throw new MapaIndisponivel(String(erro))
    }
    if (!resultados.length) throw new CidadeNaoEncontrada(cidade)
    const [sul, norte, oeste, leste] = resultados[0].boundingbox.map(Number)
    return [sul, oeste, norte, leste]
  }

  private async cidadeNoPhoton(cidade: string): Promise<Bbox> {
    const url = `${PHOTON}?${new URLSearchParams({ q: cidade, limit: '10', osm_tag: 'place' })}`
    type Photon = { features?: Array<{ properties?: { countrycode?: string; extent?: number[] } }> }
    let dados: Photon
    try {
      const r = await this.deps.fetch(url, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(10_000) })
      if (!r.ok) throw new MapaIndisponivel(`Photon ${r.status}`)
      dados = await r.json()
    } catch (erro) {
      if (erro instanceof MapaIndisponivel) throw erro
      throw new MapaIndisponivel(String(erro))
    }
    const achada = dados.features?.find((f) => f.properties?.countrycode === 'BR' && f.properties.extent?.length === 4)
    if (!achada) throw new CidadeNaoEncontrada(cidade)
    // extent do Photon: [oeste, norte, leste, sul]
    const [oeste, norte, leste, sul] = achada.properties!.extent!
    return [sul, oeste, norte, leste]
  }

  private async consultarOverpass(nicho: string, [s, o, n, l]: Bbox): Promise<ElementoOsm[]> {
    const area = `(${s},${o},${n},${l})`
    const blocos = filtrosPorNicho(nicho).flatMap((f) => [`node${f}${area};`, `way${f}${area};`, `relation${f}${area};`])
    const consulta = `[out:json][timeout:25];\n(\n  ${blocos.join(' ')}\n);\nout meta center 500;`
    const inicio = this.agora()
    try {
      return await this.rodadaOverpass(consulta)
    } catch (erro) {
      // Todos recusaram depressa (estão cheios): vale uma segunda rodada, que ainda cabe no tempo da função.
      if (this.agora() - inicio > LIMITE_NOVA_RODADA_MS) throw erro
      await this.esperar(PAUSA_NOVA_RODADA_MS)
      return this.rodadaOverpass(consulta)
    }
  }

  private rodadaOverpass(consulta: string): Promise<ElementoOsm[]> {
    const motivos: string[] = []
    const cancelar = new AbortController()
    return new Promise((responder, falhar) => {
      let proximo = 0
      let emAndamento = 0
      let relogio: ReturnType<typeof setTimeout> | undefined
      const chamarProximo = () => {
        clearTimeout(relogio)
        const servidor = SERVIDORES_OVERPASS[proximo++]
        emAndamento++
        if (proximo < SERVIDORES_OVERPASS.length) relogio = setTimeout(chamarProximo, FOLGA_MS)
        this.consultarServidor(servidor, consulta, cancelar.signal).then(
          (elementos) => {
            if (cancelar.signal.aborted) return
            clearTimeout(relogio)
            cancelar.abort()
            responder(elementos)
          },
          (erro: unknown) => {
            if (cancelar.signal.aborted) return
            emAndamento--
            motivos.push(erro instanceof Error ? erro.message : String(erro))
            if (proximo < SERVIDORES_OVERPASS.length) return chamarProximo()
            if (emAndamento) return
            // Fica no log da Vercel, para saber depois por que a busca falhou.
            console.warn('Overpass indisponível:', motivos.join('; '))
            falhar(new MapaIndisponivel(motivos.join('; ')))
          },
        )
      }
      chamarProximo()
    })
  }

  private async consultarServidor(servidor: { url: string; tempoMs: number }, consulta: string, cancelado: AbortSignal): Promise<ElementoOsm[]> {
    const nome = new URL(servidor.url).host
    let dados: { elements?: ElementoOsm[]; remark?: string }
    let status = 200
    try {
      const r = await this.deps.fetch(servidor.url, {
        method: 'POST',
        headers: { 'User-Agent': USER_AGENT, 'Content-Type': 'application/x-www-form-urlencoded' },
        body: `data=${encodeURIComponent(consulta)}`,
        signal: AbortSignal.any([AbortSignal.timeout(servidor.tempoMs), cancelado]),
      })
      status = r.status
      // Servidor com defeito às vezes responde 200 com uma página de erro em HTML, ou com um JSON
      // que avisa "runtime error". Nos dois casos o resultado não serve: vai para o próximo.
      dados = r.ok ? ((await r.json()) as typeof dados) : {}
    } catch (erro) {
      throw new Error(`${nome}: ${erro instanceof Error ? erro.name : String(erro)}`)
    }
    if (status < 200 || status > 299) throw new Error(`${nome} respondeu ${status}`)
    if (dados.remark?.includes('runtime error')) throw new Error(`${nome}: ${dados.remark.slice(0, 80)}`)
    return dados.elements ?? []
  }

  private montarEmpresas(elementos: ElementoOsm[]): EmpresaBruta[] {
    const comNome = elementos.filter((e) => e.tags?.name?.trim())
    const nomes = new Map<string, number>()
    for (const e of comNome) {
      const n = normalizarTexto(e.tags!.name)
      nomes.set(n, (nomes.get(n) ?? 0) + 1)
    }

    const vistos = new Set<string>()
    const empresas: EmpresaBruta[] = []
    for (const e of comNome) {
      const t = e.tags!
      const chave = normalizarTexto(`${t.name}-${t['addr:street'] ?? ''}-${t.phone ?? ''}`)
      if (vistos.has(chave)) continue
      vistos.add(chave)
      const { rede, motivo } = detectarRede(t, nomes)
      const site = (t.website || t['contact:website'] || '').trim()
      const instagram = (t['contact:instagram'] || t.instagram || t['social_media:instagram'] || '').trim()
      const siteEhInstagram = perfilInstagram(site)
      empresas.push({
        osmType: e.type,
        osmId: e.id,
        nome: t.name.trim(),
        telefoneBruto: t.phone || t['contact:phone'] || t.mobile || t['contact:mobile'] || '',
        site: siteEhInstagram ? '' : site,
        instagram: instagram || (siteEhInstagram ? site : ''),
        email: lerEmail(t.email ?? '') || lerEmail(t['contact:email'] ?? ''),
        endereco: montarEndereco(t),
        lat: e.lat ?? e.center?.lat ?? 0,
        lon: e.lon ?? e.center?.lon ?? 0,
        editadoEm: e.timestamp ?? null,
        versao: e.version ?? null,
        camposPreenchidosOsm: CAMPOS_UTEIS.filter((c) => t[c]).length,
        rede,
        motivoRede: motivo,
      })
    }
    return empresas
  }
}
