import { NOME_CLASSIFICACAO, NOME_ETAPA, type Lead } from '../lib/leads'

export function ListaLeads({ leads, atual, aoAbrir, selecionados, aoMarcar, marcacaoBloqueada }: {
  leads: Lead[]
  atual?: string
  aoAbrir: (id: string, teclado: boolean) => void
  selecionados?: Set<string>
  aoMarcar?: (id: string) => void
  marcacaoBloqueada?: boolean
}) {
  return (
    <ul className="lista-leads">
      {leads.map((lead) => (
        <li key={lead.id} className={lead.id === atual ? 'linha-lead linha-atual' : 'linha-lead'}>
          {aoMarcar && (
            <label className="grid size-11 shrink-0 cursor-pointer place-items-center">
              <input type="checkbox" aria-label={`Marcar ${lead.nome}`} checked={selecionados?.has(lead.id) ?? false}
                onChange={() => aoMarcar(lead.id)} disabled={marcacaoBloqueada} className="size-4 accent-placa" />
            </label>
          )}
          <button type="button" data-lead={lead.id} onClick={(e) => aoAbrir(lead.id, e.detail === 0)}
            aria-current={lead.id === atual ? 'true' : undefined}
            className="flex min-h-14 min-w-0 flex-1 items-center gap-3 px-2 py-2 text-left">
            <span className="plaquinha" data-classificacao={lead.classificacao}><span className="sr-only">Nota </span>{lead.nota}</span>
            <span className="min-w-0 flex-1">
              <span className="block break-words text-sm font-semibold">{lead.nome}</span>
              <span className="block break-words text-xs text-stone-600">
                {[NOME_CLASSIFICACAO[lead.classificacao], lead.nicho, lead.cidade].filter(Boolean).join(' · ')}
              </span>
            </span>
            {lead.etapa !== 'novo' && <span className="text-xs text-stone-600">{NOME_ETAPA[lead.etapa]}</span>}
          </button>
        </li>
      ))}
    </ul>
  )
}
