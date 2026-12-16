import { describe, expect, it } from 'vitest'
import { Hono } from 'hono'
import { criarRotasInterno, type DepsInterno } from '../../server/rotas/interno'
import type { Ambiente } from '../../server/tipos'

const agora = new Date('2026-12-16T15:00:00Z')

function montar(segredos: { interno?: string; cron?: string } = { interno: 'interno-123', cron: 'cron-456' }) {
  const entregues: string[] = []
  const apagados: string[] = []
  const limites: number[] = []
  let cachesAntesDe: Date | null = null
  const deps: DepsInterno = {
    segredoInterno: () => segredos.interno,
    segredoCron: () => segredos.cron,
    pegarVencidos: async (limite) => {
      limites.push(limite)
      return [{ id: 'e1' }, { id: 'e2' }]
    },
    entregar: async (id) => {
      entregues.push(id)
      return { status: 'enviado', statusHttp: 200, erroCodigo: null }
    },
    listarUsuarios: async () => [
      { id: 'anonimo-velho', is_anonymous: true, created_at: '2026-12-15T10:00:00Z' },
      { id: 'anonimo-novo', is_anonymous: true, created_at: '2026-12-16T10:00:00Z' },
      { id: 'dono', is_anonymous: false, created_at: '2026-01-01T00:00:00Z' },
    ],
    apagarUsuario: async (id) => {
      apagados.push(id)
    },
    limparCaches: async (antesDe) => {
      cachesAntesDe = antesDe
    },
    agora: () => agora,
  }
  const app = new Hono<Ambiente>()
  app.route('/interno', criarRotasInterno(deps))
  return { app, entregues, apagados, limites, caches: () => cachesAntesDe }
}

const comSegredo = (s: string, metodo = 'POST') => ({ method: metodo, headers: { Authorization: `Bearer ${s}` } })

describe('POST /interno/processar-envios', () => {
  it('sem o segredo: 401', async () => {
    const { app, entregues } = montar()
    expect((await app.request('/interno/processar-envios', { method: 'POST' })).status).toBe(401)
    expect((await app.request('/interno/processar-envios', comSegredo('errado'))).status).toBe(401)
    expect(entregues).toEqual([])
  })

  it('com o segredo: pega até 20 envios vencidos e tenta cada um', async () => {
    const { app, entregues, limites } = montar()
    const r = await app.request('/interno/processar-envios', comSegredo('interno-123'))
    expect(r.status).toBe(200)
    expect(await r.json()).toEqual({ processados: 2 })
    expect(limites).toEqual([20])
    expect(entregues).toEqual(['e1', 'e2'])
  })

  it('servidor sem INTERNO_SECRET configurado não aceita ninguém', async () => {
    const r = await montar({ cron: 'x' }).app.request('/interno/processar-envios', comSegredo('undefined'))
    expect(r.status).toBe(401)
  })
})

describe('GET /interno/limpar-demo', () => {
  it('sem o CRON_SECRET: 401', async () => {
    expect((await montar().app.request('/interno/limpar-demo', comSegredo('interno-123', 'GET'))).status).toBe(401)
  })

  it('apaga só os visitantes da demonstração com mais de 24 h e os caches com mais de 30 dias', async () => {
    const { app, apagados, caches } = montar()
    const r = await app.request('/interno/limpar-demo', comSegredo('cron-456', 'GET'))
    expect(r.status).toBe(200)
    expect(await r.json()).toEqual({ apagados: 1 })
    expect(apagados).toEqual(['anonimo-velho'])
    expect(caches()).toEqual(new Date('2026-11-16T15:00:00Z'))
  })
})
