import { afterEach, describe, expect, it, vi } from 'vitest'
import { buscarTavily } from '../../server/busca/tavily'

const empresa = { nome: 'Padaria Exemplo', nicho: 'padaria', cidade: 'Sorocaba' }
const oficial = {
  title: 'Padaria Exemplo', url: 'https://padaria.exemplo', content: 'Pães artesanais em Sorocaba. Ligue (15) 3232-1010.',
}
const vazio = { sugestoes: [], textoParaIa: '' }

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

function simularFetch(resposta: Response) {
  const enviar = vi.fn<typeof fetch>().mockResolvedValue(resposta)
  vi.stubGlobal('fetch', enviar)
  vi.stubEnv('TAVILY_API_KEY', 'chave-ficticia')
  return enviar
}

describe('buscarTavily', () => {
  it('faz uma única busca e devolve sugestões com a fonte e texto para a IA', async () => {
    const insta = { title: 'Padária Exemplo', url: 'https://www.instagram.com/padaria.exemplo/?hl=pt', content: 'Aberta de segunda a sábado em Sorocaba.' }
    const enviar = simularFetch(Response.json({ results: [oficial, insta] }))

    const resultado = await buscarTavily(empresa)

    expect(enviar).toHaveBeenCalledExactlyOnceWith('https://api.tavily.com/search', expect.objectContaining({
      method: 'POST', headers: { Authorization: 'Bearer chave-ficticia', 'Content-Type': 'application/json' },
      signal: expect.any(AbortSignal),
    }))
    const corpo = JSON.parse(String(enviar.mock.calls[0][1]?.body))
    expect(corpo).toMatchObject({ query: 'Padaria Exemplo padaria Sorocaba', search_depth: 'basic', max_results: 4 })
    expect(resultado.sugestoes).toEqual(expect.arrayContaining([
      { campo: 'telefone', valor: '+551532321010', link: oficial.url, titulo: oficial.title },
      { campo: 'site', valor: oficial.url, link: oficial.url, titulo: oficial.title },
      { campo: 'instagram', valor: 'https://www.instagram.com/padaria.exemplo/', link: insta.url, titulo: insta.title },
    ]))
    expect(resultado.textoParaIa).toContain(oficial.content)
  })

  it('franquia com muitas unidades: sugere no máximo três telefones', async () => {
    const unidades = [1, 2, 3, 4].map((n) => ({ title: `Padaria Exemplo unidade ${n}`, url: `https://padariaexemplo.com/${n}`, content: `Sorocaba. Ligue (15) 3232-10${n}0 ou (15) 3232-10${n}1.` }))
    simularFetch(Response.json({ results: unidades }))
    const { sugestoes } = await buscarTavily(empresa)
    expect(sugestoes.filter((s) => s.campo === 'telefone').map((s) => s.valor)).toEqual(['+551532321010', '+551532321011', '+551532321020'])
  })

  it('filtra fontes impróprias, nomes diferentes, URLs inseguras e telefones sem DDD', async () => {
    simularFetch(Response.json({ results: [
      { ...oficial, title: 'Outra padaria', content: 'Telefone (15) 3232-1010.' },
      { ...oficial, url: 'https://www.guiamais.com.br/padaria' },
      { ...oficial, url: 'https://www.mercadolivre.com.br/padaria' },
      { ...oficial, url: 'http://padaria.exemplo' },
      { ...oficial, url: 'https://www.facebook.com/padaria', content: 'Ligue 3232-1010.' },
      { ...oficial, url: 'https://www.instagram.com/p/foto/', content: 'Ligue 3232-1010.' },
    ] }))
    const resultado = await buscarTavily(empresa)
    expect(resultado.sugestoes).toEqual([])
    expect(resultado.textoParaIa).not.toContain('Outra padaria')
  })

  it('não sugere guia, empresa de outra cidade nem endereço estranho', async () => {
    const pagina = (url: string, content = 'Em Sorocaba.') => ({ title: 'Padaria Exemplo', url, content })
    simularFetch(Response.json({ results: [
      pagina('https://melhorguiabrasil.com.br/empresa/padaria-exemplo'),
      pagina('https://padariaexemplo.com.br', 'Em Campinas. (19) 3232-1010'),
      pagina('https://192.168.0.1/padariaexemplo'),
      pagina('https://padariaexemplo.localhost'),
      { ...pagina('https://jornal.com.br/x', 'Padaria Exemplo em Sorocaba e outra: (15) 3232-9999'), title: 'Melhores padarias' },
    ] }))
    expect((await buscarTavily(empresa)).sugestoes).toEqual([])
  })

  it('respeita campos corrigidos ou apagados', async () => {
    simularFetch(Response.json({ results: [oficial, { ...oficial, url: 'https://instagram.com/padaria.exemplo/' }] }))
    const resultado = await buscarTavily({ ...empresa, editados: ['site', 'telefone', 'instagram'] })
    expect(resultado.sugestoes).toEqual([])
    expect(resultado.textoParaIa).toContain(oficial.content)
  })

  it('sem chave, devolve vazio sem fazer busca', async () => {
    const enviar = simularFetch(Response.json({ results: [oficial] }))
    vi.stubEnv('TAVILY_API_KEY', undefined)
    expect(await buscarTavily(empresa)).toEqual(vazio)
    expect(enviar).not.toHaveBeenCalled()
  })

  it.each([
    () => new Response(null, { status: 429 }),
    () => new Response('json inválido'),
    () => Response.json({ results: [{ url: oficial.url }] }),
  ])('devolve vazio quando a resposta falha', async (resposta) => {
    simularFetch(resposta())
    expect(await buscarTavily(empresa)).toEqual(vazio)
  })

  it('devolve vazio quando a busca estoura o tempo', async () => {
    const tempo = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(AbortSignal.abort())
    const enviar = simularFetch(Response.json({ results: [oficial] }))
    enviar.mockRejectedValueOnce(new Error('tempo esgotado'))
    try {
      expect(await buscarTavily(empresa)).toEqual(vazio)
      expect(tempo).toHaveBeenCalledWith(8_000)
    } finally {
      tempo.mockRestore()
    }
  })
})
