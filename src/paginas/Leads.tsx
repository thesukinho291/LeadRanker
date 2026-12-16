// Tela Leads: tudo o que já foi buscado, da maior nota para a menor. Os filtros viram a query do GET /api/leads.
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { ListaLeads } from '../componentes/ListaLeads'
import { api } from '../lib/api'
import { NOME_CLASSIFICACAO, NOME_ETAPA, type Lead } from '../lib/leads'

const POR_PAGINA = 50
const filtro = 'rounded-md border border-stone-300 bg-white px-2 py-1.5 text-sm'

export function Leads() {
  const [classificacao, setClassificacao] = useState('')
  const [etapa, setEtapa] = useState('')
  const [notaMin, setNotaMin] = useState('')
  const [pagina, setPagina] = useState(1)
  const [dados, setDados] = useState<{ leads: Lead[]; total: number } | null>(null)
  const [erro, setErro] = useState('')

  useEffect(() => {
    let vivo = true
    const q = new URLSearchParams({ pagina: String(pagina) })
    if (classificacao) q.set('classificacao', classificacao)
    if (etapa) q.set('etapa', etapa)
    if (notaMin) q.set('nota_min', notaMin)
    setErro('')
    api<{ leads: Lead[]; total: number }>('GET', `/leads?${q}`)
      .then((r) => vivo && setDados(r))
      .catch((e: Error) => vivo && setErro(e.message))
    return () => {
      vivo = false
    }
  }, [classificacao, etapa, notaMin, pagina])

  function mudar(set: (v: string) => void) {
    return (e: { target: { value: string } }) => {
      set(e.target.value)
      setPagina(1)
    }
  }

  function atualizar(lead: Lead) {
    setDados((d) => d && { ...d, leads: d.leads.map((l) => (l.id === lead.id ? lead : l)) })
  }

  const paginas = dados ? Math.max(1, Math.ceil(dados.total / POR_PAGINA)) : 1

  return (
    <div className="max-w-3xl">
      <h1 className="text-lg font-semibold">Leads</h1>

      <div className="mt-4 flex flex-wrap gap-2">
        <select value={classificacao} onChange={mudar(setClassificacao)} className={filtro} aria-label="Classificação">
          <option value="">Todas as notas</option>
          {Object.entries(NOME_CLASSIFICACAO).map(([v, n]) => (
            <option key={v} value={v}>
              {n}
            </option>
          ))}
        </select>
        <select value={etapa} onChange={mudar(setEtapa)} className={filtro} aria-label="Etapa">
          <option value="">Todas as etapas</option>
          {Object.entries(NOME_ETAPA).map(([v, n]) => (
            <option key={v} value={v}>
              {n}
            </option>
          ))}
        </select>
        <select value={notaMin} onChange={mudar(setNotaMin)} className={filtro} aria-label="Nota mínima">
          <option value="">Qualquer nota</option>
          <option value="70">70 ou mais</option>
          <option value="50">50 ou mais</option>
          <option value="30">30 ou mais</option>
        </select>
      </div>

      {erro && <p className="mt-4 text-sm text-red-700">{erro}</p>}
      {dados && dados.total === 0 && (
        <p className="mt-6 text-sm text-stone-600">
          Nenhum lead por aqui.{' '}
          <Link to="/buscar" className="underline">
            Fazer uma busca
          </Link>
        </p>
      )}
      {dados && dados.total > 0 && (
        <div className="mt-4 space-y-3">
          <p className="text-sm text-stone-600">{dados.total === 1 ? '1 lead' : `${dados.total} leads`}</p>
          <ListaLeads leads={dados.leads} aoAtualizar={atualizar} />
          {paginas > 1 && (
            <div className="flex items-center gap-3 text-sm">
              <button disabled={pagina === 1} onClick={() => setPagina(pagina - 1)} className="underline disabled:opacity-40">
                Anterior
              </button>
              <span className="text-stone-500">
                Página {pagina} de {paginas}
              </span>
              <button disabled={pagina >= paginas} onClick={() => setPagina(pagina + 1)} className="underline disabled:opacity-40">
                Próxima
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
