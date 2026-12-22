// Monta a conta de quem entrou na demonstração. Se a conta já tem perfil, não faz nada:
// pode ser chamado a cada vez que a tela abre.
import { daConta } from '../db/daConta.js'
import { gravarNovos } from '../db/semRepetir.js'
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
    // Os ids da demonstração são sempre os mesmos para cada dono. Se a tela pedir duas vezes ao mesmo
    // tempo, ou se um pedido parar no meio, o próximo só completa o que falta.
    await gravarNovos(conta, 'integracoes', [d.integracao], 'owner_id')
    await gravarNovos(conta, 'leads', d.leads, 'id')
    const novos = new Set((await gravarNovos<{ id: string }>(conta, 'envios', d.envios, 'id')).map((e) => e.id))
    const tentativas = d.tentativas.filter((t) => novos.has(String(t.envio_id)))
    if (tentativas.length > 0) {
      const { error } = await conta.insert('envio_tentativas', tentativas)
      if (error) throw error
    }
    // O perfil vai por último: é ele que marca a demonstração como pronta.
    await gravarNovos(conta, 'perfis', [d.perfil], 'owner_id')
  },
}

export async function criarDemo(ownerId: string, origem: string, banco: BancoDemo = bancoDemoPadrao): Promise<void> {
  if (await banco.temPerfil(ownerId)) return
  await banco.gravar(ownerId, dadosDaDemo(ownerId, origem, new Date()))
}
