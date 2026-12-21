import { describe, expect, it } from 'vitest'
import { enderecoBloqueado } from '../../server/rede/enderecoBloqueado'
import { buscarSeguro, UrlRecusada, TempoEsgotado } from '../../server/rede/buscarSeguro'

const publico = async () => ['93.184.216.34']
const opcoes = { timeoutMs: 1000, maxBytes: 1024 * 1024, maxRedirects: 3 }

describe('enderecoBloqueado', () => {
  it.each(['127.0.0.1', '10.0.0.5', '192.168.0.1', '172.16.3.4', '169.254.169.254', '100.64.0.1', '0.0.0.0', '::1', '::ffff:127.0.0.1', 'fd00::1', 'fe80::1',
    // O mesmo 127.0.0.1 escrito de outros jeitos, túneis que escondem um IPv4 e faixas reservadas.
    '::ffff:7f00:1', '0:0:0:0:0:ffff:7f00:1', '64:ff9b::7f00:1', '2002:7f00:1::', '2001::1', '100::1', '2001:db8::1', 'fe80::1%eth0', '::', 'fec0::1', 'ff02::1', '192.0.2.1', '198.51.100.1', '203.0.113.1', '192.0.0.1', '198.18.0.1', '224.0.0.1', '255.255.255.255', '::ffff:0:127.0.0.1', 'texto'])(
    'bloqueia %s',
    (ip) => expect(enderecoBloqueado(ip)).toBe(true),
  )
  it.each(['8.8.8.8', '93.184.216.34', '2606:4700::1111', '::ffff:8.8.8.8', '2001:4860:4860::8888'])('libera %s', (ip) => expect(enderecoBloqueado(ip)).toBe(false))
})

describe('buscarSeguro', () => {
  it('recusa esquema que não é http ou https', async () => {
    await expect(buscarSeguro('file:///etc/passwd', opcoes, { resolver: publico, fetch: fetch })).rejects.toBeInstanceOf(UrlRecusada)
  })

  it('recusa host que resolve para endereço interno', async () => {
    const resolver = async () => ['10.1.2.3']
    await expect(buscarSeguro('https://interno.exemplo', opcoes, { resolver, fetch: fetch })).rejects.toBeInstanceOf(UrlRecusada)
  })

  it('recusa 127.0.0.1 escondido dentro de um IPv6 na URL', async () => {
    await expect(buscarSeguro('http://[::ffff:127.0.0.1]/', opcoes, { resolver: publico, fetch: async () => new Response('segredo') })).rejects.toBeInstanceOf(UrlRecusada)
  })

  it('recusa redirecionamento para endereço interno', async () => {
    const f = (async (url: string) => {
      if (url.startsWith('https://site.com.br')) return new Response(null, { status: 302, headers: { location: 'http://192.168.0.1/admin' } })
      return new Response('segredo')
    }) as typeof fetch
    await expect(buscarSeguro('https://site.com.br', opcoes, { resolver: publico, fetch: f })).rejects.toBeInstanceOf(UrlRecusada)
  })

  it('exige https quando pedido', async () => {
    await expect(buscarSeguro('http://site.com.br', { ...opcoes, exigirHttps: true }, { resolver: publico, fetch: fetch })).rejects.toBeInstanceOf(UrlRecusada)
  })

  it('corta resposta maior que o limite', async () => {
    const grande = 'a'.repeat(5 * 1024 * 1024)
    const f = (async () => new Response(grande, { headers: { 'content-type': 'text/html' } })) as typeof fetch
    const r = await buscarSeguro('https://site.com.br', opcoes, { resolver: publico, fetch: f })
    expect(r.truncado).toBe(true)
    expect(r.corpo.length).toBeLessThanOrEqual(1024 * 1024)
  })

  it('lança TempoEsgotado quando passa do tempo', async () => {
    const f = ((_u: string, init?: RequestInit) =>
      new Promise((_, rej) => init?.signal?.addEventListener('abort', () => rej(new DOMException('abort', 'AbortError'))))) as typeof fetch
    await expect(buscarSeguro('https://site.com.br', { ...opcoes, timeoutMs: 20 }, { resolver: publico, fetch: f })).rejects.toBeInstanceOf(TempoEsgotado)
  })
})
