import { describe, expect, it, vi } from 'vitest'
import { analisarSite } from '../../server/site/analisarSite'

const publico = async () => ['93.184.216.34']
const comResposta = (r: () => Response) => ({ resolver: publico, fetch: (async () => r()) as typeof fetch })

const htmlBom = `<!DOCTYPE html><html><head><title>Padaria Exemplo</title></head><body>
<p>${'Pães fresquinhos todo dia. '.repeat(30)}</p>
<p>Ligue (15) 3232-1010</p>
<a href="https://wa.me/5515998765432">WhatsApp</a>
<a href="https://instagram.com/padaria">Instagram</a>
<form><input name="nome"></form></body></html>`

describe('analisarSite', () => {
  it('acha whatsapp, telefone, formulário e instagram', async () => {
    const a = await analisarSite('https://padaria.com.br', comResposta(() => new Response(htmlBom, { headers: { 'content-type': 'text/html; charset=utf-8' } })))
    expect(a.whatsappSite).toBe('+5515998765432')
    expect(a.telefonesSite).toContain('+551532321010')
    expect(a.textoLimpo).toMatch(/^Padaria Exemplo/)
    expect(a).toMatchObject({ temFormulario: true, temWhatsapp: true, temInstagram: true, titulo: 'Padaria Exemplo', siteBasico: false, statusCode: 200, https: true })
  })

  it('link que abre PDF vira site básico com motivo claro', async () => {
    const a = await analisarSite('https://padaria.com.br/cardapio.pdf', comResposta(() => new Response('%PDF-1.4', { headers: { 'content-type': 'application/pdf' } })))
    expect(a.siteBasico).toBe(true)
    expect(a.motivos).toContain('O link do site abre um arquivo, não uma página.')
  })

  it('lê título em latin1 com acento certo', async () => {
    const bytes = new Uint8Array([...new TextEncoder().encode('<html><head><title>Padaria S'), 0xe3, ...new TextEncoder().encode('o Jos'), 0xe9, ...new TextEncoder().encode('</title></head></html>')])
    const a = await analisarSite('https://padaria.com.br', comResposta(() => new Response(bytes, { headers: { 'content-type': 'text/html; charset=ISO-8859-1' } })))
    expect(a.titulo).toBe('Padaria São José')
  })

  it('falha de conexão deixa o resultado incerto, sem inferir que falta HTTPS', async () => {
    const a = await analisarSite('http://padaria.com.br', { resolver: publico, fetch: async () => { throw new TypeError('fetch failed') } })
    expect(a).toMatchObject({ situacao: 'incerto', statusCode: 0, siteBasico: false, motivos: [] })
  })

  it.each([401, 403, 408, 429, 500, 503])('HTTP %i deixa o resultado incerto e ignora a página de erro', async (status) => {
    const a = await analisarSite('https://padaria.com.br', comResposta(() => new Response(htmlBom, { status })))
    expect(a).toMatchObject({ situacao: 'incerto', statusCode: status, textoLimpo: '', siteBasico: false, motivos: [] })
  })

  it.each([404, 410])('registra somente o HTTP %i como problema confirmado', async (status) => {
    const a = await analisarSite('http://padaria.com.br', comResposta(() => new Response('erro', { status })))
    expect(a).toMatchObject({ situacao: 'problema', statusCode: status, motivos: [`Site retornou erro HTTP ${status}.`] })
  })

  it.each([['ENOTFOUND', 'problema'], ['EAI_AGAIN', 'incerto']])('consulta o DNS duas vezes e trata a segunda resposta %s', async (codigo, situacao) => {
    const erro = (code: string) => Object.assign(new Error('DNS'), { code })
    const resolver = vi.fn<typeof publico>().mockRejectedValueOnce(erro('ENOTFOUND')).mockRejectedValueOnce(erro(codigo))
    const fetch = vi.fn<typeof globalThis.fetch>()
    const a = await analisarSite('https://padaria.com.br', { resolver, fetch })
    expect(resolver).toHaveBeenCalledTimes(2)
    expect(fetch).not.toHaveBeenCalled()
    expect(a.situacao).toBe(situacao)
  })

  it('tenta HTTPS após falhar no HTTP e se identifica como LeadRanker', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockRejectedValueOnce(new TypeError('fetch failed')).mockResolvedValueOnce(new Response(htmlBom))
    const a = await analisarSite('http://padaria.com.br', { resolver: publico, fetch })
    expect(fetch.mock.calls.map(([url]) => url)).toEqual(['http://padaria.com.br/', 'https://padaria.com.br/'])
    expect(new Headers(fetch.mock.calls[1][1]?.headers).get('user-agent')).toBe('LeadRanker')
    expect(a).toMatchObject({ situacao: 'respondeu', https: true, motivos: [] })
  })

  it('endereço interno não é analisado', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>()
    const a = await analisarSite('http://localhost:3000', { resolver: async () => ['127.0.0.1'], fetch })
    expect(a).toMatchObject({ situacao: 'incerto', motivos: [], statusCode: 0 })
    expect(fetch).not.toHaveBeenCalled()
  })

  it('conta o tempo de DNS no limite total de 8 segundos e não busca depois do prazo', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] })
    try {
      const resolver = vi.fn(() => new Promise<string[]>(resolve => setTimeout(() => resolve(['93.184.216.34']), 10_000)))
      const fetch = vi.fn<typeof globalThis.fetch>()
      const pendente = analisarSite('https://padaria.com.br', { resolver, fetch })
      await vi.advanceTimersByTimeAsync(8000)
      await expect(pendente).resolves.toMatchObject({ situacao: 'incerto', motivos: [] })
      await vi.runAllTimersAsync()
      expect(resolver).toHaveBeenCalledTimes(2)
      expect(fetch).not.toHaveBeenCalled()
    } finally {
      vi.useRealTimers()
    }
  })

  it('site sem https e com pouco texto é básico', async () => {
    const a = await analisarSite('http://padaria.com.br', comResposta(() => new Response('<html><body>oi</body></html>', { headers: { 'content-type': 'text/html' } })))
    expect(a.siteBasico).toBe(true)
    expect(a.motivos[0]).toBe('Site não usa HTTPS.')
  })
})
