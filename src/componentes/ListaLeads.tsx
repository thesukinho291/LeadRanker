import { NOME_ETAPA, ramoECidade, type Lead } from '../lib/leads'

export function ListaLeads({
  leads,
  atual,
  esmaecida,
  balancando,
  aoFimBalanco,
  aoAbrir,
  selecionados,
  aoMarcar,
  marcacaoBloqueada,
}: {
  leads: Lead[]
  atual?: string
  esmaecida?: boolean
  balancando?: string | null
  aoFimBalanco?: () => void
  aoAbrir: (id: string, teclado: boolean) => void
  selecionados?: Set<string>
  aoMarcar?: (id: string) => void
  marcacaoBloqueada?: boolean
}) {
  return (
    <ul className="lista-empresas" data-esmaecida={esmaecida || undefined}>
      {leads.map((lead) => {
        const ramo = ramoECidade(lead)
        return (
          <li key={lead.id} className={lead.id === atual ? 'linha-empresa linha-atual' : 'linha-empresa'}>
            {aoMarcar && (
              <label className="marcar-empresa">
                <input
                  type="checkbox"
                  aria-label={`Marcar ${lead.nome}`}
                  checked={selecionados?.has(lead.id) ?? false}
                  disabled={marcacaoBloqueada}
                  onChange={() => aoMarcar(lead.id)}
                />
              </label>
            )}
            <button
              type="button"
              data-lead={lead.id}
              aria-current={lead.id === atual ? 'true' : undefined}
              onClick={(evento) => aoAbrir(lead.id, evento.detail === 0)}
              className="botao-empresa"
            >
              <span
                className="plaquinha plaquinha-pendurada"
                data-classificacao={lead.classificacao}
                data-balanca={balancando === lead.id || undefined}
                onAnimationEnd={balancando === lead.id ? aoFimBalanco : undefined}
              >
                <span className="sr-only">Nota </span>
                {lead.nota}
              </span>
              <span className="texto-empresa">
                <span className="nome-empresa">{lead.nome}</span>
                {ramo && <span className="ramo-empresa">{ramo}</span>}
              </span>
              {lead.etapa !== 'novo' && <span className="etapa-empresa">{NOME_ETAPA[lead.etapa]}</span>}
            </button>
          </li>
        )
      })}
    </ul>
  )
}
