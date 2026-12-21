// Topo da ficha: mostra a rua na frente da empresa atual e os botões para andar pelas vizinhas.
import { useMemo } from 'react'
import { lojaDaRua, type Lead } from '../lib/leads'
import type { CenaDaRua } from '../rua/contrato'
import { Rua } from './Rua'
import { SetasDaRua } from './SetasDaRua'

export function Fachada({ leads, atual, movel, aoIr, aoVoltar }: {
  leads: Lead[]
  atual: Lead
  movel: boolean
  aoIr: (id: string) => void
  aoVoltar: () => void
}) {
  const lojas = useMemo(() => leads.map(lojaDaRua), [leads])
  const cena = useMemo<CenaDaRua>(
    () => ({ tipo: 'lojas', lojas, atual: atual.id, cidade: atual.cidade }),
    [lojas, atual.id, atual.cidade],
  )
  const indice = leads.findIndex((lead) => lead.id === atual.id)

  return (
    <div className="fachada">
      <Rua cena={cena} enquadramento="ficha" aoEscolher={aoIr} />
      {movel && (
        <button type="button" className="botao-rua botao-rua-voltar" aria-label="Voltar para a lista" onClick={aoVoltar}>
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M19 12H5" />
            <path d="m12 19-7-7 7-7" />
          </svg>
        </button>
      )}
      {leads.length > 1 && <SetasDaRua anterior={leads[indice - 1]} proxima={leads[indice + 1]} aoIr={aoIr} />}
      <span className="fachada-legenda">Fachada ilustrativa</span>
    </div>
  )
}
