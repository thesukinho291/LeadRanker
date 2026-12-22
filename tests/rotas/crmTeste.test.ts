import { describe, expect, it, vi } from 'vitest'
import { Hono } from 'hono'
import { criarAutenticar } from '../../server/auth/autenticar'
import { criarRotasCrmTeste, type DepsCrmTeste, type ModoCrm, type Recebido } from '../../server/rotas/crmTeste'
import type { Ambiente } from '../../server/tipos'
import { assinar } from '../../server/webhook/assinatura'

const CONTA = 'c0ffee00-0000-4000-8000-000000000001'
const OUTRA = 'c0ffee00-0000-4000-8000-000000000002'
const INEXISTENTE = 'c0ffee00-0000-4000-8000-000000000003'
const agora = new Date('2026-12-16T15:00:00Z')
const ts = Math.floor(agora.getTime() / 1000)

const autenticar = criarAutenticar({
  obterUsuario: async (t) => (t === 'jwt' ? { id: CONTA, anonimo: false } : null),
  validarChave: async () => null,
})

function montar(modoInicial: ModoCrm = 'aceitar', aleatorio = 0.9) {
  let modo = modoInicial
  let relogio = agora
  const registros: Array<Omit<Recebido, 'id'> & { conta: string }> = []
  const contarSemAssinatura = vi.fn(async (conta: string, desde: string) =>
    registros.filter((r) => r.conta === conta && !r.assinatura_ok && r.recebido_em >= desde).length,
  )
  const esperas: number[] = []
  const deps: DepsCrmTeste = {
    autenticar,
    banco: {
      segredoDaConta: async (conta) => ([CONTA, OUTRA].includes(conta.toLowerCase()) ? 'seg' : null),
      modo: async () => modo,
      salvarModo: async (_conta, m) => {
        modo = m
      },
      jaAceito: async (_conta, chave) =>
        registros.some((r) => r.idempotency_key === chave && (r.status_respondido ?? 0) >= 200 && (r.status_respondido ?? 0) < 300),
      contarSemAssinatura,
      registrar: async (conta, linha) => {
        registros.push({ ...linha, conta, recebido_em: relogio.toISOString() })
      },
      recebidos: async () => registros.map(({ conta: _conta, ...r }, i) => ({ ...r, id: i + 1 })),
    },
    esperar: async (ms) => {
      esperas.push(ms)
    },
    aleatorio: () => aleatorio,
    agora: () => relogio,
  }
  const app = new Hono<Ambiente>()
  app.route('/crm-teste', criarRotasCrmTeste(deps))
  return { app, registros, esperas, contarSemAssinatura, mudarModo: (m: ModoCrm) => (modo = m), mudarHora: (data: Date) => (relogio = data) }
}

type Envio = { chave?: string; segredo?: string; corpo?: string; conta?: string; evento?: string }

function webhook(app: Hono<Ambiente>, e: Envio = {}) {
  const corpo = e.corpo ?? JSON.stringify({ evento: e.evento ?? 'lead.enviado', lead: { nome: 'Padaria' } })
  return app.request(`/crm-teste/${e.conta ?? CONTA}/webhook`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-LeadRanker-Evento': e.evento ?? 'lead.enviado',
      'X-LeadRanker-Timestamp': String(ts),
      'X-LeadRanker-Assinatura': assinar(e.segredo ?? 'seg', ts, corpo),
      'Idempotency-Key': e.chave ?? 'envio-1',
    },
    body: corpo,
  })
}

describe('POST /crm-teste/:conta/webhook', () => {
  it('aceitar: 200 e registra o que chegou', async () => {
    const { app, registros } = montar('aceitar')
    const r = await webhook(app)
    expect(r.status).toBe(200)
    expect(await r.json()).toEqual({ recebido: true })
    expect(registros[0]).toMatchObject({ idempotency_key: 'envio-1', evento: 'lead.enviado', assinatura_ok: true, repetido: false, status_respondido: 200 })
  })

  it('erro_500: responde 500', async () => {
    expect((await webhook(montar('erro_500').app)).status).toBe(500)
  })

  it('recusar_422: responde 422 dizendo o motivo', async () => {
    const r = await webhook(montar('recusar_422').app)
    expect(r.status).toBe(422)
    expect(await r.json()).toEqual({ erro: 'telefone sem DDD' })
  })

  it('recusar_422 aceita o ping (não tem lead para recusar)', async () => {
    expect((await webhook(montar('recusar_422').app, { evento: 'ping' })).status).toBe(200)
  })

  it('lento: espera 12 segundos antes de responder', async () => {
    const { app, esperas } = montar('lento')
    const r = await webhook(app)
    expect(esperas).toEqual([12_000])
    expect(r.status).toBe(200)
  })

  it('instavel: metade das vezes 500', async () => {
    expect((await webhook(montar('instavel', 0.3).app)).status).toBe(500)
    expect((await webhook(montar('instavel', 0.7).app)).status).toBe(200)
  })

  it('assinatura_401: recusa a assinatura de propósito', async () => {
    expect((await webhook(montar('assinatura_401').app)).status).toBe(401)
  })

  it('assinatura feita com outro segredo: 401 e registra que não conferiu', async () => {
    const { app, registros } = montar('aceitar')
    const r = await webhook(app, { segredo: 'outro' })
    expect(r.status).toBe(401)
    expect(await r.json()).toEqual({ erro: 'assinatura inválida' })
    expect(registros[0]).toMatchObject({ assinatura_ok: false, status_respondido: 401 })
  })

  it('assinatura errada: não guarda o conteúdo de quem não provou ser o dono', async () => {
    const { app, registros } = montar('aceitar')
    await webhook(app, { segredo: 'outro', chave: 'x'.repeat(5000), evento: 'y'.repeat(5000) })
    expect(registros[0].payload).toBeNull()
    expect(registros[0].idempotency_key).toHaveLength(100)
    expect(registros[0].evento).toHaveLength(100)
  })

  it('conta que não existe: 404', async () => {
    expect((await webhook(montar().app, { conta: INEXISTENTE })).status).toBe(404)
    expect((await webhook(montar().app, { conta: 'nao-e-id' })).status).toBe(404)
  })

  it('limita a 20 registros sem assinatura na última hora por conta', async () => {
    const { app, registros, mudarHora } = montar()
    const semAssinatura = { segredo: 'outro' }
    expect((await webhook(app)).status).toBe(200)
    const respostas = await Promise.all(Array.from({ length: 21 }, (_, i) =>
      webhook(app, { ...semAssinatura, conta: i % 2 === 0 ? CONTA : CONTA.toUpperCase() }),
    ))
    expect(respostas.filter((r) => r.status === 401)).toHaveLength(20)
    expect(respostas.filter((r) => r.status === 429)).toHaveLength(1)
    expect(registros.filter((r) => !r.assinatura_ok)).toHaveLength(20)
    expect((await webhook(app)).status).toBe(200)
    expect((await webhook(app, { ...semAssinatura, conta: OUTRA })).status).toBe(401)
    mudarHora(new Date(agora.getTime() + 3_600_001))
    expect((await webhook(app, semAssinatura)).status).toBe(401)
  })

  it('se a contagem falhar, não grava sem assinatura e segue aceitando assinatura válida', async () => {
    const { app, registros, contarSemAssinatura } = montar()
    contarSemAssinatura.mockRejectedValueOnce(new Error('contagem indisponível'))
    app.onError((_erro, c) => c.body(null, 500))
    expect((await webhook(app, { segredo: 'outro' })).status).toBe(500)
    expect(registros).toHaveLength(0)
    expect((await webhook(app)).status).toBe(200)
    expect(contarSemAssinatura).toHaveBeenCalledTimes(1)
    expect((await webhook(app, { segredo: 'outro' })).status).toBe(401)
  })

  it('idempotência: a mesma chave depois de aceita volta como repetida e não é processada de novo', async () => {
    const { app, registros } = montar('aceitar')
    await webhook(app, { chave: 'envio-7' })
    const r = await webhook(app, { chave: 'envio-7' })
    expect(r.status).toBe(200)
    expect(await r.json()).toEqual({ recebido: true, repetido: true })
    expect(registros[1]).toMatchObject({ repetido: true, status_respondido: 200 })
  })

  it('idempotência: chave que antes levou 422 é processada normalmente', async () => {
    const { app, mudarModo } = montar('recusar_422')
    await webhook(app, { chave: 'envio-8' })
    mudarModo('aceitar')
    const r = await webhook(app, { chave: 'envio-8' })
    expect(await r.json()).toEqual({ recebido: true })
  })
})

describe('controle do CRM de teste', () => {
  const comLogin = (metodo = 'GET', corpo?: unknown) => ({
    method: metodo,
    headers: { Authorization: 'Bearer jwt', 'Content-Type': 'application/json' },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  })

  it('GET /modo mostra o modo atual', async () => {
    const r = await montar('lento').app.request('/crm-teste/modo', comLogin())
    expect(await r.json()).toEqual({ modo: 'lento' })
  })

  it('PUT /modo troca o modo', async () => {
    const { app } = montar()
    const r = await app.request('/crm-teste/modo', comLogin('PUT', { modo: 'erro_500' }))
    expect(r.status).toBe(200)
    expect(await r.json()).toEqual({ modo: 'erro_500' })
  })

  it('PUT /modo com modo que não existe dá 400', async () => {
    const r = await montar().app.request('/crm-teste/modo', comLogin('PUT', { modo: 'quebrado' }))
    expect(r.status).toBe(400)
    expect((await r.json()).erro.campos.modo).toBe('Use aceitar, erro_500, recusar_422, lento, instavel ou assinatura_401.')
  })

  it('GET /recebidos lista o que chegou', async () => {
    const { app } = montar()
    await webhook(app)
    const r = await app.request('/crm-teste/recebidos', comLogin())
    expect((await r.json()).recebidos).toHaveLength(1)
  })

  it('GET /recebidos sem login dá 401', async () => {
    expect((await montar().app.request('/crm-teste/recebidos')).status).toBe(401)
  })
})
