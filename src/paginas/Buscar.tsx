// Tela Buscar: cidade + tipo de negócio. Chama POST /api/buscas e mostra o que voltou.
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { ListaLeads } from '../componentes/ListaLeads'
import { api, ErroApi } from '../lib/api'
import type { Lead } from '../lib/leads'

const entrada = 'mt-1 w-full rounded-md border border-stone-300 px-3 py-2 text-sm'

export function Buscar() {
  const [cidade, setCidade] = useState('')
  const [nicho, setNicho] = useState('')
  const [quantidade, setQuantidade] = useState('10')
  const [buscando, setBuscando] = useState(false)
  const [erro, setErro] = useState<ErroApi | null>(null)
  const [resultado, setResultado] = useState<{ leads: Lead[]; aviso?: string } | null>(null)

  async function buscar(e: FormEvent) {
    e.preventDefault()
    setBuscando(true)
    setErro(null)
    setResultado(null)
    try {
      setResultado(await api('POST', '/buscas', { cidade, nicho, quantidade: Number(quantidade) }))
    } catch (err) {
      setErro(err instanceof ErroApi ? err : new ErroApi(0, 'rede', 'Não consegui falar com a API.'))
    } finally {
      setBuscando(false)
    }
  }

  function atualizar(lead: Lead) {
    setResultado((r) => r && { ...r, leads: r.leads.map((l) => (l.id === lead.id ? lead : l)) })
  }

  return (
    <div className="max-w-3xl">
      <h1 className="text-lg font-semibold">Buscar</h1>
      <p className="mt-1 text-sm text-stone-600">Procuro empresas no mapa, dou uma nota para cada uma e guardo em Leads.</p>

      <form onSubmit={buscar} className="mt-6 grid gap-4 sm:grid-cols-[1fr_1fr_8rem_auto] sm:items-start">
        <label className="text-sm">
          Cidade
          <input value={cidade} onChange={(e) => setCidade(e.target.value)} placeholder="Sorocaba" className={entrada} />
          {erro?.campos?.cidade && <span className="mt-1 block text-xs text-red-700">{erro.campos.cidade}</span>}
        </label>
        <label className="text-sm">
          Tipo de negócio
          <input value={nicho} onChange={(e) => setNicho(e.target.value)} placeholder="padaria" className={entrada} />
          {erro?.campos?.nicho && <span className="mt-1 block text-xs text-red-700">{erro.campos.nicho}</span>}
        </label>
        <label className="text-sm">
          Quantos
          <input
            type="number"
            min={1}
            max={30}
            value={quantidade}
            onChange={(e) => setQuantidade(e.target.value)}
            className={entrada}
          />
          {erro?.campos?.quantidade && <span className="mt-1 block text-xs text-red-700">{erro.campos.quantidade}</span>}
        </label>
        <button
          disabled={buscando}
          className="rounded-md bg-stone-900 px-4 py-2 text-sm font-medium text-white hover:bg-stone-700 disabled:opacity-50 sm:mt-6"
        >
          {buscando ? 'Buscando…' : 'Buscar'}
        </button>
      </form>

      {buscando && <p className="mt-4 text-sm text-stone-500">Consultando o mapa. Pode levar uns 20 segundos.</p>}
      {erro && !erro.campos && <p className="mt-4 text-sm text-red-700">{erro.message}</p>}

      {resultado && (
        <div className="mt-6 space-y-3">
          {resultado.aviso && <p className="text-sm text-amber-800">{resultado.aviso}</p>}
          <p className="text-sm text-stone-600">
            {resultado.leads.length === 0
              ? 'Não achei nenhuma empresa com esse tipo de negócio nessa cidade.'
              : `Achei ${resultado.leads.length}. Elas já estão em `}
            {resultado.leads.length > 0 && (
              <Link to="/leads" className="underline">
                Leads
              </Link>
            )}
            {resultado.leads.length > 0 && '.'}
          </p>
          {resultado.leads.length > 0 && <ListaLeads leads={resultado.leads} aoAtualizar={atualizar} />}
        </div>
      )}
    </div>
  )
}
