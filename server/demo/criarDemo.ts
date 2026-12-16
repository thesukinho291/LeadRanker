// Monta a conta de quem entrou na demonstração. Se a conta já tem perfil, não faz nada:
// pode ser chamado a cada vez que a tela abre.
import { daConta, type TabelaDaConta } from '../db/daConta.js'
import { dadosDaDemo, type DadosDemo } from './dados.js'

export type { DadosDemo }

export type BancoDemo = {
  temPerfil: (ownerId: string) => Promise<boolean>
  gravar: (ownerId: string, dados: DadosDemo) => Promise<void>
}

export const bancoDemoPadrao: BancoDemo = {
  temPerfil: async (ownerId) => {
    const { data, error } = await daConta(ownerId).select('perfis', 'owner_id')
    if (error) throw error
    return (data ?? []).length > 0
  },
  gravar: async (ownerId, d) => {
    const conta = daConta(ownerId)
    const inserir = async (tabela: TabelaDaConta, linhas: Record<string, unknown>[]) => {
      const { error } = await conta.insert(tabela, linhas)
      if (error) throw error
    }
    await inserir('integracoes', [d.integracao])
    await inserir('leads', d.leads)
    await inserir('envios', d.envios)
    await inserir('envio_tentativas', d.tentativas)
    // O perfil vai por último: é ele que marca a demonstração como pronta.
    await inserir('perfis', [d.perfil])
  },
}

export async function criarDemo(ownerId: string, origem: string, banco: BancoDemo = bancoDemoPadrao): Promise<void> {
  if (await banco.temPerfil(ownerId)) return
  await banco.gravar(ownerId, dadosDaDemo(ownerId, origem, new Date()))
}
