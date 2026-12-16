import { describe, expect, it } from 'vitest'
import { analisarSite } from '../../server/site/analisarSite'

const publico = async () => ['93.184.216.34']
const comResposta = (r: () => Response) => ({ resolver: publico, fetch: (async () => r()) as typeof fetch })

const htmlBom = `<html><head><title>Padaria Exemplo</title></head><body>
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

  it('site que não responde vira básico', async () => {
    const a = await analisarSite('https://padaria.com.br', { resolver: publico, fetch: (async () => { throw new TypeError('fetch failed') }) as typeof fetch })
    expect(a.siteBasico).toBe(true)
    expect(a.motivos).toContain('Site não respondeu durante a análise.')
  })

  it('endereço interno não é analisado', async () => {
    const a = await analisarSite('http://localhost:3000', { resolver: async () => ['127.0.0.1'], fetch: fetch })
    expect(a.motivos).toContain('O endereço do site não é permitido.')
    expect(a.statusCode).toBe(0)
  })

  it('site sem https e com pouco texto é básico', async () => {
    const a = await analisarSite('http://padaria.com.br', comResposta(() => new Response('<html><body>oi</body></html>', { headers: { 'content-type': 'text/html' } })))
    expect(a.siteBasico).toBe(true)
    expect(a.motivos[0]).toBe('Site não usa HTTPS.')
  })
})
