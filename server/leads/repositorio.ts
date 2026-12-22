// Leitura de leads no banco. As rotas falam com este repositório, e não com o Supabase direto,
// para que os testes possam trocar o banco por um falso.
import { daConta } from '../db/daConta.js'

export const POR_PAGINA = 50

export type FiltrosLeads = {
  etapa?: 'novo' | 'contatado' | 'respondeu' | 'fechou' | 'perdido'
  classificacao?: 'quente' | 'bom' | 'medio' | 'frio'
  nota_min?: number
  enviado?: 'sim' | 'nao'
  pagina: number
}

export type Lead = Record<string, unknown>

type Etapa = NonNullable<FiltrosLeads['etapa']>
type ResumoLeads = { total: number; por_etapa: Record<Etapa, number> }

export type RepositorioLeads = {
  contar(ownerId: string): Promise<ResumoLeads>
  listar(ownerId: string, filtros: FiltrosLeads): Promise<{ leads: Lead[]; total: number }>
  pegar(ownerId: string, id: string): Promise<Lead | null>
  atualizar(ownerId: string, id: string, valores: Lead): Promise<Lead | null>
  /** Devolve os ids que foram mesmo excluídos. */
  excluir(ownerId: string, ids: string[]): Promise<string[]>
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function semDono({ owner_id: _o, ...resto }: Lead): Lead {
  return resto
}

export const repositorioLeads: RepositorioLeads = {
  async contar(ownerId) {
    const conta = daConta(ownerId)
    const opcoes = { count: 'exact', head: true } as const

    async function contarPorEtapa(etapa?: Etapa) {
      const consulta = conta.select('leads', 'id', opcoes)
      const { count, error } = await (etapa ? consulta.eq('etapa', etapa) : consulta)
      if (error) throw error
      return count ?? 0
    }

    const [total, novo, contatado, respondeu, fechou, perdido] = await Promise.all([
      contarPorEtapa(),
      contarPorEtapa('novo'),
      contarPorEtapa('contatado'),
      contarPorEtapa('respondeu'),
      contarPorEtapa('fechou'),
      contarPorEtapa('perdido'),
    ])
    return { total, por_etapa: { novo, contatado, respondeu, fechou, perdido } }
  },

  async listar(ownerId, f) {
    const conta = daConta(ownerId)
    let idsEnviados: string[] = []
    if (f.enviado) {
      const { data, error } = await conta.select('envios', 'lead_id').eq('status', 'enviado')
      if (error) throw error
      idsEnviados = [...new Set((data as unknown as Array<{ lead_id: string }>).map((e) => e.lead_id))]
      if (f.enviado === 'sim' && idsEnviados.length === 0) return { leads: [], total: 0 }
    }

    function consultaFiltrada(colunas: string, head = false) {
      let consulta = conta.select('leads', colunas, { count: 'exact', head })
      if (f.etapa) consulta = consulta.eq('etapa', f.etapa)
      if (f.classificacao) consulta = consulta.eq('classificacao', f.classificacao)
      if (f.nota_min !== undefined) consulta = consulta.gte('nota', f.nota_min)
      if (f.enviado === 'sim') consulta = consulta.in('id', idsEnviados)
      if (f.enviado === 'nao' && idsEnviados.length > 0) consulta = consulta.not('id', 'in', `(${idsEnviados.join(',')})`)
      return consulta
    }

    const inicio = (f.pagina - 1) * POR_PAGINA
    const { data, count, error } = await consultaFiltrada('*')
      .order('nota', { ascending: false })
      .order('criado_em', { ascending: true })
      .range(inicio, inicio + POR_PAGINA - 1)
    if (error?.code === 'PGRST103') {
      const contagem = await consultaFiltrada('id', true)
      if (contagem.error) throw contagem.error
      return { leads: [], total: contagem.count ?? 0 }
    }
    if (error) throw error
    return { leads: (data as unknown as Lead[]).map(semDono), total: count ?? 0 }
  },

  async pegar(ownerId, id) {
    if (!UUID.test(id)) return null
    const { data, error } = await daConta(ownerId).select('leads').eq('id', id).maybeSingle()
    if (error) throw error
    return data ? semDono(data as unknown as Lead) : null
  },

  async atualizar(ownerId, id, valores) {
    if (!UUID.test(id)) return null
    const { data, error } = await daConta(ownerId).update('leads', valores).eq('id', id).select().maybeSingle()
    if (error) throw error
    return data ? semDono(data as unknown as Lead) : null
  },

  // O banco apaga junto os envios do lead ao CRM.
  async excluir(ownerId, ids) {
    const { data, error } = await daConta(ownerId).delete('leads').in('id', ids).select('id')
    if (error) throw error
    return (data as unknown as Array<{ id: string }>).map((l) => l.id)
  },
}
