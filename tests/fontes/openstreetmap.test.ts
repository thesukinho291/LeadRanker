import { afterEach, describe, expect, it, vi } from 'vitest'
import { FonteOpenStreetMap, CidadeNaoEncontrada, MapaIndisponivel, type CacheMapa } from '../../server/fontes/openstreetmap'
import { filtrosPorNicho, pareceSupermercado } from '../../server/fontes/filtros'
import { detectarRede } from '../../server/fontes/rede'
import type { EmpresaBruta } from '../../server/fontes/tipos'

const nominatimSorocaba = [{ boundingbox: ['-23.6', '-23.4', '-47.6', '-47.3'] }]

function elemento(id: number, tags: Record<string, string>, extra: object = {}) {
  return { type: 'node', id, lat: -23.5, lon: -47.45, timestamp: '2021-03-04T10:00:00Z', version: 7, tags, ...extra }
}

const overpass = {
  elements: [
    elemento(1, { name: 'Padaria Real', phone: '(15) 3232-1010', 'addr:street': 'Rua A', 'addr:housenumber': '1' }),
    elemento(2, { name: 'Padaria Real', 'addr:street': 'Rua B' }),
    elemento(3, { name: 'Padaria Real', 'addr:street': 'Rua C' }),
    elemento(4, { name: 'Pão da Vila', website: 'http://paodavila.com.br', 'contact:instagram': '@paodavila' }),
    elemento(5, { name: 'Subway Centro' }),
    elemento(6, { amenity: 'cafe' }),
  ],
}

function cacheVazio(): CacheMapa & { buscas: Map<string, { empresas: EmpresaBruta[]; criadoEm: number }> } {
  const geocode = new Map<string, [number, number, number, number]>()
  const buscas = new Map<string, { empresas: EmpresaBruta[]; criadoEm: number }>()
  return {
    buscas,
    lerGeocode: async (c) => geocode.get(c) ?? null,
    gravarGeocode: async (c, b) => void geocode.set(c, b),
    lerBusca: async (k) => buscas.get(k) ?? null,
    gravarBusca: async (k, e) => void buscas.set(k, { empresas: e, criadoEm: Date.now() }),
  }
}

function montar(respostas: { nominatim?: unknown; overpass?: Response }, cache = cacheVazio()) {
  const chamadas: { url: string; corpo?: string }[] = []
  const esperas: number[] = []
  const f = (async (url: string, init?: RequestInit) => {
    chamadas.push({ url: String(url), corpo: init?.body ? String(init.body) : undefined })
    if (String(url).includes('nominatim')) return Response.json(respostas.nominatim ?? nominatimSorocaba)
    return respostas.overpass ?? Response.json(overpass)
  }) as typeof fetch
  const fonte = new FonteOpenStreetMap({ fetch: f, cache, esperar: async (ms) => void esperas.push(ms), agora: () => 0 })
  return { fonte, chamadas, esperas, cache }
}

afterEach(() => { vi.useRealTimers() })

describe('filtrosPorNicho', () => {
  it('padaria busca só padarias, não supermercado, conveniência nem açougue', () => {
    const f = filtrosPorNicho('Padaria')
    expect(f).toEqual(['["shop"~"^(bakery|pastry)$"]', '["amenity"="cafe"]["name"~"padaria|panificadora|panificação",i]'])
    expect(f.join(' ')).not.toMatch(/supermarket|convenience|butcher/)
  })
  it('supermercado busca mercados, açougue busca açougues', () => {
    expect(filtrosPorNicho('Supermercado')).toEqual(['["shop"~"^(supermarket|convenience|greengrocer)$"]'])
    expect(filtrosPorNicho('Açougue')).toEqual(['["shop"="butcher"]'])
  })
  it('cada nicho de comida fica no seu tipo', () => {
    expect(filtrosPorNicho('Restaurante')).toEqual(['["amenity"="restaurant"]'])
    expect(filtrosPorNicho('Lanchonete')).toEqual(['["amenity"="fast_food"]'])
    expect(filtrosPorNicho('Pizzaria')).toEqual([
      '["amenity"~"^(restaurant|fast_food)$"]["cuisine"~"pizza"]',
      '["amenity"~"^(restaurant|fast_food)$"]["name"~"pizz",i]',
    ])
    expect(filtrosPorNicho('Cafeteria')).toEqual(['["amenity"="cafe"]'])
  })
  it('barbearia não vira bar, e dentista busca só dentista', () => {
    expect(filtrosPorNicho('Barbearia')).toEqual(['["shop"="hairdresser"]'])
    expect(filtrosPorNicho('Dentista')).toEqual(['["amenity"="dentist"]', '["healthcare"="dentist"]'])
  })
  it('veterinário não traz pet shop', () => {
    expect(filtrosPorNicho('Veterinária')).toEqual(['["amenity"="veterinary"]'])
    expect(filtrosPorNicho('Pet shop')).toEqual(['["shop"="pet"]'])
  })
  it('plural também funciona', () => {
    expect(filtrosPorNicho('Padarias')).toEqual(filtrosPorNicho('Padaria'))
  })
  it('nicho desconhecido busca pelo nome', () => {
    expect(filtrosPorNicho('Marmoraria')).toEqual(['["name"~"Marmoraria",i]'])
  })
  it.each([
    ['Oficina', '["shop"~"^(car_repair|tyres)$"]'],
    ['Mecânica', '["shop"~"^(car_repair|tyres)$"]'],
    ['Mecânicos', '["shop"~"^(car_repair|tyres)$"]'],
    ['Borracharia', '["shop"="tyres"]'],
    ['Floricultura', '["shop"="florist"]'],
    ['Papelaria', '["shop"="stationery"]'],
    ['Loja de roupa', '["shop"~"^(clothes|boutique)$"]'],
    ['Comércio de moda', '["shop"~"^(clothes|boutique)$"]'],
    ['Boutiques', '["shop"~"^(clothes|boutique)$"]'],
    ['Óticas', '["shop"="optician"]'],
    ['Imobiliária', '["office"="estate_agent"]'],
    ['Advogados', '["office"="lawyer"]'],
    ['Advocacia', '["office"="lawyer"]'],
    ['Contabilidade', '["office"="accountant"]'],
    ['Contadores', '["office"="accountant"]'],
    ['Loja', '["shop"]'],
    ['Comércio', '["shop"]'],
  ])('mapeia %s para %s', (nicho, filtro) => {
    expect(filtrosPorNicho(nicho)).toEqual([filtro])
  })
})

describe('pareceSupermercado', () => {
  it('reconhece supermercado pelas etiquetas ou pelo nome', () => {
    expect(pareceSupermercado({ name: 'Padaria do Assaí', shop: 'bakery' })).toBe(true)
    expect(pareceSupermercado({ name: 'Minuto Pão de Açúcar', shop: 'bakery' })).toBe(true)
    expect(pareceSupermercado({ name: 'Assaí Atacadista', shop: 'bakery' })).toBe(true)
    expect(pareceSupermercado({ name: 'Loja X', shop: 'supermarket' })).toBe(true)
    expect(pareceSupermercado({ name: 'Atacadão', shop: 'wholesale' })).toBe(true)
    expect(pareceSupermercado({ name: 'Padaria Real', shop: 'bakery' })).toBe(false)
    expect(pareceSupermercado({ name: 'Pão da Vila', shop: 'bakery' })).toBe(false)
  })
})

describe('FonteOpenStreetMap', () => {
  it('pede metadados ao Overpass (out meta center)', async () => {
    const { fonte, chamadas } = montar({})
    await fonte.buscar('Sorocaba', 'Padaria')
    const consulta = decodeURIComponent(chamadas.find((c) => c.url.includes('overpass'))!.corpo!)
    expect(consulta).toContain('out meta center 500;')
    expect(consulta).toContain('node["shop"~"^(bakery|pastry)$"](')
  })

  it('busca de padaria descarta supermercado; busca de supermercado não', async () => {
    const comMercados = {
      elements: [
        elemento(1, { name: 'Padaria Real', shop: 'bakery' }),
        elemento(2, { name: 'Assaí Atacadista', shop: 'bakery' }),
        elemento(3, { name: 'Minuto Pão de Açúcar', shop: 'supermarket' }),
      ],
    }
    const padaria = await montar({ overpass: Response.json(comMercados) }).fonte.buscar('Sorocaba', 'Padaria')
    expect(padaria.map((e) => e.nome)).toEqual(['Padaria Real'])
    const mercado = await montar({ overpass: Response.json(comMercados) }).fonte.buscar('Sorocaba', 'Supermercado')
    expect(mercado).toHaveLength(3)
  })

  it('descarta empresa cujo endereço é de outra cidade (a área da cidade é um retângulo)', async () => {
    const vizinhas = {
      elements: [
        elemento(1, { name: 'Padaria Centro', 'addr:city': 'Votorantim' }),
        elemento(2, { name: 'Padaria Campolim', 'addr:city': 'Sorocaba', 'addr:suburb': 'Parque Campolim' }),
        elemento(3, { name: 'Padaria Sem Cidade' }),
        elemento(4, { name: 'Padaria Com Estado', 'addr:city': 'VOTORANTIM - SP' }),
      ],
    }
    const r = await montar({ overpass: Response.json(vizinhas) }).fonte.buscar('Votorantim, SP', 'Padaria')
    expect(r.map((e) => e.nome)).toEqual(['Padaria Centro', 'Padaria Sem Cidade', 'Padaria Com Estado'])
  })

  it('cidade com hífen no nome continua funcionando', async () => {
    const r = await montar({ overpass: Response.json({ elements: [elemento(1, { name: 'Padaria Embu', 'addr:city': 'Embu-Guaçu' })] }) })
      .fonte.buscar('Embu-Guaçu', 'Padaria')
    expect(r).toHaveLength(1)
  })

  it('resultado guardado com o filtro antigo não é usado (chave do cache mudou)', async () => {
    const { fonte, cache } = montar({})
    await fonte.buscar('Sorocaba', 'Padaria')
    expect([...cache.buscas.keys()]).toEqual(['v3|sorocaba|padaria'])
  })

  it('cidade que o Nominatim não acha lança CidadeNaoEncontrada', async () => {
    const { fonte } = montar({ nominatim: [] })
    await expect(fonte.buscar('Sorocabaa', 'Padaria')).rejects.toBeInstanceOf(CidadeNaoEncontrada)
  })

  it('Overpass ocupado lança MapaIndisponivel', async () => {
    const { fonte } = montar({ overpass: new Response('busy', { status: 429 }) })
    await expect(fonte.buscar('Sorocaba', 'Padaria')).rejects.toBeInstanceOf(MapaIndisponivel)
  })

  const photonVotorantim = {
    features: [
      { properties: { countrycode: 'BR', name: 'Votorantim', extent: [-47.5183865, -23.518959, -47.2971319, -23.6500129] } },
    ],
  }

  function fetchComNominatimRecusando(photon: () => Response) {
    const chamadas: { url: string; corpo?: string }[] = []
    const f = (async (url: string, init?: RequestInit) => {
      chamadas.push({ url: String(url), corpo: init?.body ? String(init.body) : undefined })
      if (String(url).includes('nominatim')) return new Response('blocked', { status: 403 })
      if (String(url).includes('photon')) return photon()
      return Response.json(overpass)
    }) as typeof fetch
    return { f, chamadas }
  }

  it('Nominatim recusando: acha a cidade pelo Photon e busca na área dela', async () => {
    const { f, chamadas } = fetchComNominatimRecusando(() => Response.json(photonVotorantim))
    const fonte = new FonteOpenStreetMap({ fetch: f, cache: cacheVazio(), esperar: async () => {}, agora: () => 0 })
    const empresas = await fonte.buscar('Votorantim', 'Padaria')
    expect(empresas.length).toBeGreaterThan(0)
    const consulta = decodeURIComponent(chamadas.find((c) => c.url.includes('overpass'))!.corpo!)
    expect(consulta).toContain('(-23.6500129,-47.5183865,-23.518959,-47.2971319)')
  })

  it('Nominatim recusando e Photon sem cidade no Brasil: CidadeNaoEncontrada', async () => {
    const { f } = fetchComNominatimRecusando(() => Response.json({ features: [{ properties: { countrycode: 'PT', extent: [1, 2, 3, 4] } }] }))
    const fonte = new FonteOpenStreetMap({ fetch: f, cache: cacheVazio(), esperar: async () => {}, agora: () => 0 })
    await expect(fonte.buscar('Lisboa', 'Padaria')).rejects.toBeInstanceOf(CidadeNaoEncontrada)
  })

  it('Nominatim e Photon fora do ar: MapaIndisponivel', async () => {
    const { f } = fetchComNominatimRecusando(() => new Response('down', { status: 502 }))
    const fonte = new FonteOpenStreetMap({ fetch: f, cache: cacheVazio(), esperar: async () => {}, agora: () => 0 })
    await expect(fonte.buscar('Votorantim', 'Padaria')).rejects.toBeInstanceOf(MapaIndisponivel)
  })

  it('servidor principal do Overpass fora do ar: tenta o próximo e devolve as empresas', async () => {
    const urls: string[] = []
    const f = (async (url: string) => {
      urls.push(String(url))
      if (String(url).includes('nominatim')) return Response.json(nominatimSorocaba)
      if (String(url).includes('overpass-api.de')) return new Response('busy', { status: 504 })
      return Response.json(overpass)
    }) as typeof fetch
    const fonte = new FonteOpenStreetMap({ fetch: f, cache: cacheVazio(), esperar: async () => {}, agora: () => 0 })
    const empresas = await fonte.buscar('Sorocaba', 'Padaria')
    expect(empresas.length).toBeGreaterThan(0)
    expect(urls.filter((u) => !u.includes('nominatim'))).toHaveLength(2)
  })

  it('servidor que responde 200 mas com erro por dentro (HTML ou "runtime error") conta como falha', async () => {
    const urls: string[] = []
    let n = 0
    const f = (async (url: string) => {
      if (String(url).includes('nominatim')) return Response.json(nominatimSorocaba)
      urls.push(String(url))
      n++
      if (n === 1) return new Response('<html>runtime error: open64</html>', { status: 200 })
      if (n === 2) return Response.json({ elements: [], remark: 'runtime error: Query timed out' })
      return Response.json(overpass)
    }) as typeof fetch
    const fonte = new FonteOpenStreetMap({ fetch: f, cache: cacheVazio(), esperar: async () => {}, agora: () => 0 })
    const empresas = await fonte.buscar('Sorocaba', 'Padaria')
    expect(empresas.length).toBeGreaterThan(0)
    expect(urls).toHaveLength(3)
  })

  it('servidor que não responde é abandonado (cada tentativa tem tempo limite)', async () => {
    const sinais: Array<AbortSignal | null | undefined> = []
    const f = (async (url: string, init?: RequestInit) => {
      if (String(url).includes('nominatim')) return Response.json(nominatimSorocaba)
      sinais.push(init?.signal)
      return Response.json(overpass)
    }) as typeof fetch
    const fonte = new FonteOpenStreetMap({ fetch: f, cache: cacheVazio(), esperar: async () => {}, agora: () => 0 })
    await fonte.buscar('Sorocaba', 'Padaria')
    expect(sinais[0]).toBeInstanceOf(AbortSignal)
  })

  it('servidor principal lento: em 4 segundos o próximo começa junto, e vale quem responder primeiro', async () => {
    vi.useFakeTimers()
    const chamadas: { host: string; sinal?: AbortSignal | null }[] = []
    const f = ((url: string, init?: RequestInit) => {
      if (String(url).includes('nominatim')) return Promise.resolve(Response.json(nominatimSorocaba))
      const host = new URL(String(url)).host
      chamadas.push({ host, sinal: init?.signal })
      if (host !== 'overpass-api.de') return Promise.resolve(Response.json(overpass))
      return new Promise((_, falhar) => init!.signal!.addEventListener('abort', () => falhar(new Error('cancelado'))))
    }) as typeof fetch
    const fonte = new FonteOpenStreetMap({ fetch: f, cache: cacheVazio(), esperar: async () => {}, agora: () => 0 })
    const busca = fonte.buscar('Sorocaba', 'Padaria')
    await vi.advanceTimersByTimeAsync(3_900)
    expect(chamadas).toHaveLength(1)
    await vi.advanceTimersByTimeAsync(200)
    expect((await busca).length).toBeGreaterThan(0)
    expect(chamadas).toHaveLength(2)
    // O pedido que sobrou é cancelado, para não ocupar um servidor público à toa.
    expect(chamadas[0].sinal?.aborted).toBe(true)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('servidor principal lento ainda pode ganhar quando o segundo recusa', async () => {
    vi.useFakeTimers()
    const f = ((url: string) => {
      if (String(url).includes('nominatim')) return Promise.resolve(Response.json(nominatimSorocaba))
      if (!String(url).includes('overpass-api.de')) return Promise.resolve(new Response('busy', { status: 504 }))
      return new Promise((responder) => setTimeout(() => responder(Response.json(overpass)), 15_000))
    }) as typeof fetch
    const fonte = new FonteOpenStreetMap({ fetch: f, cache: cacheVazio(), esperar: async () => {}, agora: () => 0 })
    const busca = fonte.buscar('Sorocaba', 'Padaria')
    await vi.advanceTimersByTimeAsync(15_100)
    expect((await busca).length).toBeGreaterThan(0)
  })

  it('todos ocupados na hora: espera 5 segundos e tenta mais uma vez', async () => {
    const esperas: number[] = []
    let n = 0
    const f = (async (url: string) => {
      if (String(url).includes('nominatim')) return Response.json(nominatimSorocaba)
      return ++n <= 3 ? new Response('busy', { status: 504 }) : Response.json(overpass)
    }) as typeof fetch
    const fonte = new FonteOpenStreetMap({ fetch: f, cache: cacheVazio(), esperar: async (ms) => void esperas.push(ms), agora: () => 0 })
    expect((await fonte.buscar('Sorocaba', 'Padaria')).length).toBeGreaterThan(0)
    expect(esperas).toContain(5_000)
    expect(n).toBe(4)
  })

  it('primeira rodada demorada não ganha outra, para caber no tempo da função', async () => {
    let relogio = 0, n = 0
    const f = (async (url: string) => {
      if (String(url).includes('nominatim')) return Response.json(nominatimSorocaba)
      n++
      relogio += 6_000
      return new Response('busy', { status: 504 })
    }) as typeof fetch
    const fonte = new FonteOpenStreetMap({ fetch: f, cache: cacheVazio(), esperar: async () => {}, agora: () => relogio })
    await expect(fonte.buscar('Sorocaba', 'Padaria')).rejects.toBeInstanceOf(MapaIndisponivel)
    expect(n).toBe(3)
  })

  it('todos os servidores do Overpass falhando: MapaIndisponivel com o motivo de cada um', async () => {
    const { fonte, chamadas } = montar({ overpass: new Response('busy', { status: 429 }) })
    const erro = await fonte.buscar('Sorocaba', 'Padaria').catch((e) => e)
    expect(erro).toBeInstanceOf(MapaIndisponivel)
    expect(String(erro.message)).toContain('429')
    // Duas rodadas, e para: não fica insistindo em servidor público.
    expect(chamadas.filter((c) => !c.url.includes('nominatim')).length).toBe(6)
  })

  it('mesmo nome 3 vezes na busca vira rede', async () => {
    const { fonte } = montar({})
    const r = await fonte.buscar('Sorocaba', 'Padaria')
    const reais = r.filter((e) => e.nome === 'Padaria Real')
    expect(reais).toHaveLength(3)
    expect(reais.every((e) => e.rede && e.motivoRede === 'nome aparece 3 vezes nesta busca')).toBe(true)
  })

  it('franquia conhecida vira rede, e clínica de nome parecido não', async () => {
    const nomes = ['Sorridents', 'Odonto Company', 'Orthopride Centro', 'SorriClinic Odontologia', 'Odonto Manchester']
    const { fonte } = montar({ overpass: Response.json({ elements: nomes.map((name, i) => elemento(i + 1, { name })) }) })
    const r = await fonte.buscar('Sorocaba', 'Dentista')
    expect(r.filter((e) => e.rede).map((e) => e.nome).sort()).toEqual(['Odonto Company', 'Orthopride Centro', 'Sorridents'])
  })

  it('sobrenome, rua ou palavra comum igual a uma marca não vira rede', () => {
    const rede = (name: string) => detectarRede({ name }, new Map()).rede
    const locais = ['Dr. Renner Silva', 'Clínica Habib', 'Padaria Extraordinária', 'Atacadão das Tintas', 'Clínica Riachuelo', 'Sacolão Pague Menos', 'Padaria Pão de Açúcar']
    const marcas = ["Habib's", 'Lojas Renner Centro', "McDonald's", 'Assaí Atacadista', 'Extra', 'Mercado Extra Campolim', 'Atacadão', "Sam's Club", 'Farmácias Pague Menos', 'Minuto Pão de Açúcar', 'Smart Fit']
    expect(locais.filter(rede)).toEqual([])
    expect(marcas.filter((nome) => !rede(nome))).toEqual([])
  })

  it('marca conhecida vira rede', async () => {
    const { fonte } = montar({})
    const r = await fonte.buscar('Sorocaba', 'Padaria')
    expect(r.find((e) => e.nome === 'Subway Centro')).toMatchObject({ rede: true, motivoRede: "nome contém 'subway'" })
  })

  it('guarda data e versão da última edição e ignora elemento sem nome', async () => {
    const { fonte } = montar({})
    const r = await fonte.buscar('Sorocaba', 'Padaria')
    expect(r).toHaveLength(5)
    expect(r[0]).toMatchObject({ osmType: 'node', osmId: 1, editadoEm: '2021-03-04T10:00:00Z', versao: 7, telefoneBruto: '(15) 3232-1010', endereco: 'Rua A, 1', camposPreenchidosOsm: 4 })
    expect(r.find((e) => e.nome === 'Pão da Vila')).toMatchObject({ site: 'http://paodavila.com.br', instagram: '@paodavila' })
  })

  it('devolve todas as empresas encontradas', async () => {
    const { fonte } = montar({})
    expect(await fonte.buscar('Sorocaba', 'Padaria')).toHaveLength(5)
  })

  it('ordena os contatos e guarda a mesma ordem no cache', async () => {
    const elements = [
      elemento(1, { name: 'Sem contato', phone: '3232-1010' }),
      elemento(2, { name: 'Site', website: 'https://exemplo.test' }),
      elemento(3, { name: 'Rede Subway', phone: '(15) 3232-1010' }),
      elemento(4, { name: 'Perfil', website: 'www.instagram.com/perfil/' }),
      elemento(5, { name: 'E-mail', 'contact:email': ' VENDAS@EXEMPLO.TEST ; outro@exemplo.test' }),
      elemento(6, { name: 'Celular', 'contact:mobile': '(15) 99999-1010' }),
      elemento(7, { name: 'Publicação', website: 'https://instagram.com/p/abc', email: 'invalido; valido@exemplo.test' }),
    ]
    const { fonte, cache } = montar({ overpass: Response.json({ elements }) })
    const empresas = await fonte.buscar('Sorocaba', 'Padaria')
    expect(empresas.map((e) => e.osmId)).toEqual([6, 3, 4, 5, 2, 7, 1])
    expect(empresas[2]).toMatchObject({ site: '', instagram: 'www.instagram.com/perfil/' })
    expect(empresas[3].email).toBe('vendas@exemplo.test')
    expect(empresas[5]).toMatchObject({ instagram: '', email: '' })
    expect(cache.buscas.get('v3|sorocaba|padaria')?.empresas).toEqual(empresas)
  })

  it('usa o contact:email quando o email não serve, e não aceita endereço que quebra o link', async () => {
    const elements = [
      elemento(1, { name: 'Dois campos', email: 'invalido', 'contact:email': 'vendas@exemplo.test' }),
      elemento(2, { name: 'Com assunto', email: 'a?subject=x@exemplo.test' }),
      elemento(3, { name: 'Só pontos', website: 'https://instagram.com/..' }),
    ]
    const empresas = await montar({ overpass: Response.json({ elements }) }).fonte.buscar('Sorocaba', 'Padaria')
    const porId = (id: number) => empresas.find((e) => e.osmId === id)
    expect(porId(1)?.email).toBe('vendas@exemplo.test')
    expect(porId(2)?.email).toBe('')
    expect(porId(3)).toMatchObject({ site: 'https://instagram.com/..', instagram: '' })
  })

  it('espera 1 segundo entre dois pedidos ao Nominatim', async () => {
    const { fonte, esperas } = montar({})
    await fonte.buscar('Sorocaba', 'Padaria')
    await fonte.buscar('Votorantim', 'Padaria')
    expect(esperas).toEqual([1000])
  })

  it('usa o cache de menos de 7 dias e não chama o Overpass', async () => {
    const { fonte, chamadas } = montar({})
    await fonte.buscar('Sorocaba', 'Padaria')
    const antes = chamadas.length
    await fonte.buscar('sorocaba', 'padaria')
    expect(chamadas.length).toBe(antes)
  })
})
