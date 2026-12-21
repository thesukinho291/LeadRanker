// Topo da ficha: mostra a rua na frente da empresa atual e os botões para andar pelas vizinhas.
import { useMemo } from 'react'
import { lojaDaRua, type Lead } from '../lib/leads'
import type { CenaDaRua } from '../rua/contrato'
import { Rua } from './Rua'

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
  const anterior = indice > 0 ? leads[indice - 1] : undefined
  const proxima = indice >= 0 && indice < leads.length - 1 ? leads[indice + 1] : undefined

  return (
    <div className="fachada">
      <Rua cena={cena} enquadramento="ficha" aoEscolher={aoIr} />
      {movel && (
        <button type="button" className="botao-fachada botao-fachada-voltar" aria-label="Voltar para a lista" onClick={aoVoltar}>
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M19 12H5" />
            <path d="m12 19-7-7 7-7" />
          </svg>
        </button>
      )}
      {anterior && (
        <button type="button" className="botao-fachada botao-fachada-anterior" aria-label="Empresa anterior" onClick={() => aoIr(anterior.id)}>
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="m15 18-6-6 6-6" />
          </svg>
        </button>
      )}
      {proxima && (
        <button type="button" className="botao-fachada botao-fachada-proxima" aria-label="Próxima empresa" onClick={() => aoIr(proxima.id)}>
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="m9 18 6-6-6-6" />
          </svg>
        </button>
      )}
      <span className="fachada-legenda">Fachada ilustrativa</span>
    </div>
  )
}
