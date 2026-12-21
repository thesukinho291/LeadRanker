// Combinado entre as telas e a rua em 3D: as telas só conhecem estes tipos.
import type { Classificacao } from '../lib/leads'

export type LojaDaRua = {
  id: string
  /** Vai no letreiro. */
  nome: string
  /** Texto livre, ex.: "padaria", "funilaria". */
  ramo: string
  nota: number
  temperatura: Classificacao
}

export type CenaDaRua =
  /** Busca parada: a loja da frente vira o ramo digitado e a placa azul mostra a cidade. Podem vir vazios. */
  | { tipo: 'digitando'; ramo: string; cidade: string }
  /** Esperando o mapa: a câmera passeia por lojas ainda sem nome. */
  | { tipo: 'procurando'; ramo: string; cidade: string }
  /** Lojas de verdade, na ordem da lista. Mudar `atual` faz a câmera andar até ela. */
  | { tipo: 'lojas'; lojas: LojaDaRua[]; atual: string; cidade: string }

export type PropsRua = {
  cena: CenaDaRua
  /** palco: faixa larga da tela Buscar. ficha: topo da ficha de uma empresa. */
  enquadramento: 'palco' | 'ficha'
  /** Clique, toque ou arrasto até outra loja. */
  aoEscolher?: (id: string) => void
}
