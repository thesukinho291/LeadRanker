// Único jeito de as rotas acessarem o banco.
// Usa a chave de serviço (que ignora o RLS), então ESTE arquivo é quem garante
// que uma conta nunca lê nem altera dado de outra: todo comando leva owner_id.
import type { SupabaseClient } from '@supabase/supabase-js'
import { clienteServico } from './servico.js'

export type TabelaDaConta =
  | 'leads'
  | 'envios'
  | 'envio_tentativas'
  | 'integracoes'
  | 'api_chaves'
  | 'perfis'
  | 'crm_teste_config'
  | 'crm_teste_recebidos'

type Linha = Record<string, unknown>

function semDono(l: Linha): Linha {
  const { owner_id: _ignorado, ...resto } = l
  return resto
}

export function daConta(ownerId: string, cliente: SupabaseClient = clienteServico()) {
  const comDono = (linhas: Linha[]) => linhas.map((l) => ({ ...semDono(l), owner_id: ownerId }))
  return {
    select: (tabela: TabelaDaConta, colunas = '*', opcoes?: { count?: 'exact'; head?: boolean }) =>
      cliente.from(tabela).select(colunas, opcoes).eq('owner_id', ownerId),
    insert: (tabela: TabelaDaConta, linhas: Linha[]) => cliente.from(tabela).insert(comDono(linhas)),
    update: (tabela: TabelaDaConta, valores: Linha) => cliente.from(tabela).update(semDono(valores)).eq('owner_id', ownerId),
    delete: (tabela: TabelaDaConta) => cliente.from(tabela).delete().eq('owner_id', ownerId),
    upsert: (tabela: TabelaDaConta, linhas: Linha[], onConflict: string, opcoes?: { ignoreDuplicates: true }) =>
      cliente.from(tabela).upsert(comDono(linhas), { onConflict, ...opcoes }),
  }
}
