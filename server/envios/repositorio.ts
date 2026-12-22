// Leitura e escrita de envios no banco, sempre pela conta do dono.
import { daConta } from '../db/daConta.js'
import { gravarNovos, idFixo } from '../db/semRepetir.js'
import type { StatusEnvio } from '../webhook/entregar.js'

export type EnvioResumo = {
  id: string
  lead_id: string
  lead_nome: string | null
  status: StatusEnvio
  tentativas: number
  ultimo_status_http: number | null
  ultimo_erro: string | null
  proxima_tentativa_em: string | null
  criado_em: string
  entregue_em: string | null
}
export type DetalheEnvio = EnvioResumo & { payload: unknown }
export type Tentativa = {
  numero: number
  iniciado_em: string
  duracao_ms: number | null
  status_http: number | null
  resposta_trecho: string | null
  erro_codigo: string | null
  payload: unknown
  cabecalhos: Record<string, string> | null
}

type EnvioCriado = { lead_id: string; id: string }

export type RepositorioEnvios = {
  leadsDaConta(ownerId: string, leadIds: string[]): Promise<string[]>
  existentes(ownerId: string, leadIds: string[]): Promise<EnvioCriado[]>
  criar(ownerId: string, leadIds: string[], forcar: boolean): Promise<{ novos: EnvioCriado[]; repetidos: EnvioCriado[] }>
  listar(ownerId: string, filtros: { status?: StatusEnvio; lead_id?: string }): Promise<EnvioResumo[]>
  pegar(ownerId: string, id: string): Promise<DetalheEnvio | null>
  tentativas(ownerId: string, envioId: string): Promise<Tentativa[]>
  liberarParaReenvio(ownerId: string, id: string): Promise<'ok' | 'ja_entregue' | 'em_andamento'>
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const COLUNAS = 'id, lead_id, status, tentativas, ultimo_status_http, ultimo_erro, proxima_tentativa_em, criado_em, entregue_em, leads(nome)'

type Linha = Record<string, unknown> & { leads?: { nome: string } | null }

function achatar({ leads, ...resto }: Linha) {
  return { ...resto, lead_nome: leads?.nome ?? null } as unknown as DetalheEnvio
}

// Depois disso, um envio 'pendente' foi interrompido (a função da Vercel dura no máximo 60 s).
// É o mesmo prazo da função pegar_envios_vencidos, na migração 0007.
const INTERROMPIDO_MS = 5 * 60 * 1000

export const repositorioEnvios: RepositorioEnvios = {
  async leadsDaConta(ownerId, ids) {
    const { data, error } = await daConta(ownerId).select('leads', 'id').in('id', ids)
    if (error) throw error
    return (data as unknown as Array<{ id: string }>).map((l) => l.id)
  },
  async existentes(ownerId, ids) {
    if (ids.length === 0) return []
    const { data, error } = await daConta(ownerId).select('envios', 'id, lead_id').in('lead_id', ids).order('criado_em', { ascending: false })
    if (error) throw error
    const vistos = new Map<string, string>()
    for (const e of data as unknown as EnvioCriado[]) if (!vistos.has(e.lead_id)) vistos.set(e.lead_id, e.id)
    return [...vistos].map(([lead_id, id]) => ({ lead_id, id }))
  },
  async criar(ownerId, ids, forcar) {
    const conta = daConta(ownerId)
    const linhas = ids.map((lead_id) => ({ lead_id, status: 'pendente' }))
    if (forcar) {
      const { data, error } = await conta.insert('envios', linhas).select('id, lead_id')
      if (error) throw error
      return { novos: data as EnvioCriado[], repetidos: [] }
    }

    const comId = linhas.map((l) => ({ ...l, id: idFixo('primeiro-envio', ownerId, l.lead_id) }))
    const novos = await gravarNovos<EnvioCriado>(conta, 'envios', comId, 'id', 'id, lead_id')
    const idsNovos = new Set(novos.map((e) => e.id))
    const repetidos = comId.filter((e) => !idsNovos.has(e.id)).map(({ id, lead_id }) => ({ id, lead_id }))
    return { novos, repetidos }
  },
  async listar(ownerId, f) {
    let q = daConta(ownerId).select('envios', COLUNAS)
    if (f.status) q = q.eq('status', f.status)
    if (f.lead_id) q = q.eq('lead_id', f.lead_id)
    const { data, error } = await q.order('criado_em', { ascending: false }).limit(100)
    if (error) throw error
    return (data as unknown as Linha[]).map(achatar)
  },
  async pegar(ownerId, id) {
    if (!UUID.test(id)) return null
    const { data, error } = await daConta(ownerId).select('envios', `${COLUNAS}, payload`).eq('id', id).maybeSingle()
    if (error) throw error
    return data ? achatar(data as unknown as Linha) : null
  },
  async tentativas(ownerId, envioId) {
    const { data, error } = await daConta(ownerId)
      .select('envio_tentativas', 'numero, iniciado_em, duracao_ms, status_http, resposta_trecho, erro_codigo, payload, cabecalhos')
      .eq('envio_id', envioId)
      .order('numero')
    if (error) throw error
    return data as unknown as Tentativa[]
  },
  async liberarParaReenvio(ownerId, id) {
    const agora = Date.now()
    const { data, error } = await daConta(ownerId)
      .update('envios', { status: 'pendente', proxima_tentativa_em: null, reservado_em: new Date(agora).toISOString() })
      .eq('id', id)
      .neq('status', 'enviado')
      .or(`status.neq.pendente,reservado_em.lt.${new Date(agora - INTERROMPIDO_MS).toISOString()}`)
      .select('id')
    if (error) throw error
    if ((data ?? []).length > 0) return 'ok'
    const { data: atual, error: e2 } = await daConta(ownerId).select('envios', 'status').eq('id', id).maybeSingle()
    if (e2) throw e2
    return (atual as { status: string } | null)?.status === 'enviado' ? 'ja_entregue' : 'em_andamento'
  },
}
