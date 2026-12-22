import { describe, expect, it, vi } from 'vitest'
import { Hono } from 'hono'
import { criarAutenticar } from '../../server/auth/autenticar'
import { bancoDemoPadrao, criarDemo, type BancoDemo, type DadosDemo } from '../../server/demo/criarDemo'
import { dadosDaDemo } from '../../server/demo/dados'
import { criarRotasDemo } from '../../server/rotas/demo'
import { esquemaResultadoIa } from '../../server/ia/validar'
import type { Ambiente } from '../../server/tipos'

const agora = new Date('2026-12-16T15:00:00Z')
const { daConta } = vi.hoisted(() => ({ daConta: vi.fn() }))
vi.mock('../../server/db/daConta', () => ({ daConta }))

describe('dadosDaDemo', () => {
  const d = dadosDaDemo('dono-1', 'https://leadranker.exemplo', agora)

  it('tem 15 leads e nenhum telefone real', () => {
    expect(d.leads).toHaveLength(15)
    for (const l of d.leads) expect(String(l.telefone)).toMatch(/^\+5515900000/)
  })

  it('tem os 4 envios com os status esperados, cada um apontando para um lead da demo', () => {
    expect(d.envios.map((e) => e.status).sort()).toEqual(['enviado', 'enviado', 'erro_aguardando', 'erro_definitivo'])
    const ids = new Set(d.leads.map((l) => l.id))
    for (const e of d.envios) expect(ids.has(e.lead_id)).toBe(true)
  })

  it('a integração aponta para o CRM de teste da própria conta', () => {
    expect(d.integracao.webhook_url).toBe('https://leadranker.exemplo/api/crm-teste/dono-1/webhook')
    expect(String(d.integracao.segredo)).toMatch(/^[0-9a-f]{64}$/)
  })

  it('todo lead tem a análise da IA e a confiança dos dados que mostra', () => {
    for (const l of d.leads) {
      expect(esquemaResultadoIa.safeParse(l.ia).success).toBe(true)
      expect((l.ia as { mensagem: string }).mensagem).toBe(l.mensagem)
      const c = l.confianca as Record<string, { motivo: string } | null>
      expect(c.telefone?.motivo).toBeTruthy()
      expect(Boolean(c.site)).toBe(Boolean(l.site))
      expect(Boolean(c.instagram)).toBe(Boolean(l.instagram))
    }
  })

  it('tem nota calculada nas quatro classificações', () => {
    expect(new Set(d.leads.map((l) => l.classificacao))).toEqual(new Set(['quente', 'bom', 'medio', 'frio']))
    expect(d.leads.every((l) => Boolean(l.nota_partes))).toBe(true)
  })

  it('o perfil é o da Bia', () => {
    expect(d.perfil).toMatchObject({ nome: 'Bia', empresa: 'Bia Sites', oferta: 'sites para comércio local', cidade: 'Sorocaba' })
  })
})

describe('criarDemo', () => {
  it('chamado duas vezes grava os dados uma vez só', async () => {
    const gravados: DadosDemo[] = []
    const banco: BancoDemo = {
      temPerfil: async () => gravados.length > 0,
      gravar: async (_dono, dados) => { gravados.push(dados) },
    }
    await criarDemo('dono-1', 'https://x', banco)
    await criarDemo('dono-1', 'https://x', banco)
    expect(gravados).toHaveLength(1)
  })
})

describe('banco da demonstração', () => {
  it('três pedidos no mesmo instante montam uma conta só, mesmo depois de um que parou no meio', async () => {
    type Linha = Record<string, unknown>
    const tabelas: Record<string, Linha[]> = { integracoes: [], leads: [], envios: [], envio_tentativas: [], perfis: [] }
    let esbarrou = false
    daConta.mockImplementation((owner_id: string) => ({
      upsert: (t: string, linhas: Linha[], chave: string) => ({
        select: async () => {
          if (t === 'leads' && !esbarrou) {
            esbarrou = true
            return { data: null, error: { code: '23505' } }
          }
          const novas = linhas.map((l): Linha => ({ ...l, owner_id })).filter((l) => !tabelas[t].some((g) => g[chave] === l[chave]))
          tabelas[t].push(...novas)
          return { data: novas, error: null }
        },
      }),
      insert: async (t: string, linhas: Linha[]) => { tabelas[t].push(...linhas); return { error: null } },
    }))
    const banco: BancoDemo = { ...bancoDemoPadrao, temPerfil: async () => false }
    const primeira = dadosDaDemo('dono-1', 'https://x', agora)
    tabelas.leads.push({ ...primeira.leads[0], owner_id: 'dono-1' })
    await Promise.all([1, 2, 3].map(() => criarDemo('dono-1', 'https://x', banco)))
    expect(Object.values(tabelas).map((linhas) => linhas.length)).toEqual([1, 15, 4, 4, 1])
    const ids = new Set(tabelas.leads.map((l) => l.id))
    for (const e of tabelas.envios) expect(ids.has(e.lead_id)).toBe(true)
    expect(dadosDaDemo('dono-2', 'https://x', agora).leads[0].id).not.toBe(primeira.leads[0].id)
  })
})

describe('POST /demo/iniciar', () => {
  const autenticar = criarAutenticar({
    obterUsuario: async (t) => (t === 'anonimo' ? { id: 'a1', anonimo: true } : t === 'dono' ? { id: 'u1', anonimo: false } : null),
    validarChave: async () => null,
  })

  function montar() {
    const criados: string[] = []
    const app = new Hono<Ambiente>()
    app.route('/demo', criarRotasDemo({ autenticar, criar: async (dono) => { criados.push(dono) } }))
    return { app, criados }
  }

  it('visitante da demonstração: cria os dados e responde 201', async () => {
    const { app, criados } = montar()
    const r = await app.request('/demo/iniciar', { method: 'POST', headers: { Authorization: 'Bearer anonimo' } })
    expect(r.status).toBe(201)
    expect(criados).toEqual(['a1'])
  })

  it('conta de verdade: responde 403 e não cria nada', async () => {
    const { app, criados } = montar()
    const r = await app.request('/demo/iniciar', { method: 'POST', headers: { Authorization: 'Bearer dono' } })
    expect(r.status).toBe(403)
    expect((await r.json()).erro.codigo).toBe('so_demonstracao')
    expect(criados).toEqual([])
  })
})
