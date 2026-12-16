// Rotas que só máquinas chamam, protegidas por segredo:
//   POST /api/interno/processar-envios  o agendador do Supabase, a cada minuto (INTERNO_SECRET)
//   GET  /api/interno/limpar-demo       o cron diário da Vercel (CRON_SECRET)
import { timingSafeEqual } from 'node:crypto'
import { Hono, type Context } from 'hono'
import { clienteServico } from '../db/servico.js'
import { responderErro } from '../http/erro.js'
import type { Ambiente } from '../tipos.js'
import { entregar, type ResultadoEntrega } from '../webhook/entregar.js'

export type DepsInterno = {
  segredoInterno: () => string | undefined
  segredoCron: () => string | undefined
  pegarVencidos: (limite: number) => Promise<Array<{ id: string }>>
  entregar: (envioId: string) => Promise<ResultadoEntrega>
  listarUsuarios: () => Promise<Array<{ id: string; is_anonymous: boolean; created_at: string }>>
  apagarUsuario: (id: string) => Promise<void>
  limparCaches: (antesDe: Date) => Promise<void>
  agora: () => Date
}

const depsPadrao: DepsInterno = {
  segredoInterno: () => process.env.INTERNO_SECRET,
  segredoCron: () => process.env.CRON_SECRET,
  pegarVencidos: async (limite) => {
    const { data, error } = await clienteServico().rpc('pegar_envios_vencidos', { limite })
    if (error) throw error
    return data as Array<{ id: string }>
  },
  entregar: (id) => entregar(id),
  listarUsuarios: async () => {
    const todos: Array<{ id: string; is_anonymous: boolean; created_at: string }> = []
    for (let page = 1; ; page++) {
      const { data, error } = await clienteServico().auth.admin.listUsers({ page, perPage: 1000 })
      if (error) throw error
      todos.push(...data.users.map((u) => ({ id: u.id, is_anonymous: Boolean(u.is_anonymous), created_at: u.created_at })))
      if (data.users.length < 1000) return todos
    }
  },
  apagarUsuario: async (id) => {
    const { error } = await clienteServico().auth.admin.deleteUser(id)
    if (error) throw error
  },
  limparCaches: async (antesDe) => {
    const s = clienteServico()
    await s.from('cache_busca').delete().lt('criado_em', antesDe.toISOString())
    await s.from('cache_geocode').delete().lt('criado_em', antesDe.toISOString())
  },
  agora: () => new Date(),
}

function autorizado(c: Context, segredo: string | undefined) {
  if (!segredo) return false
  const esperado = Buffer.from(`Bearer ${segredo}`)
  const veio = Buffer.from(c.req.header('Authorization') ?? '')
  return esperado.length === veio.length && timingSafeEqual(esperado, veio)
}

const DIA = 24 * 3600 * 1000

export function criarRotasInterno(deps: DepsInterno = depsPadrao) {
  const rotas = new Hono<Ambiente>()

  rotas.post('/processar-envios', async (c) => {
    if (!autorizado(c, deps.segredoInterno())) return responderErro(c, 401, 'nao_autorizado', 'Só o agendador pode chamar esta rota.')
    const vencidos = await deps.pegarVencidos(20)
    await Promise.allSettled(vencidos.map((e) => deps.entregar(e.id)))
    return c.json({ processados: vencidos.length })
  })

  rotas.get('/limpar-demo', async (c) => {
    if (!autorizado(c, deps.segredoCron())) return responderErro(c, 401, 'nao_autorizado', 'Só o cron pode chamar esta rota.')
    const agora = deps.agora().getTime()
    const velhos = (await deps.listarUsuarios()).filter((u) => u.is_anonymous && new Date(u.created_at).getTime() < agora - DIA)
    // Os dados do visitante saem junto (on delete cascade nas tabelas).
    for (const u of velhos) await deps.apagarUsuario(u.id)
    // Cache com até 30 dias fica: ele serve de reserva quando o mapa está fora do ar.
    await deps.limparCaches(new Date(agora - 30 * DIA))
    return c.json({ apagados: velhos.length })
  })

  return rotas
}

export const rotasInterno = criarRotasInterno()
