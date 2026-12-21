// Tela Buscar: cidade + tipo de negócio. Chama POST /api/buscas e mostra o que voltou.
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { MesaLeads } from '../componentes/MesaLeads'
import { api, ErroApi } from '../lib/api'
import type { Lead } from '../lib/leads'

const entrada = 'campo mt-1 w-full'

export function Buscar() {
  const [cidade, setCidade] = useState('')
  const [nicho, setNicho] = useState('')
  const [quantidade, setQuantidade] = useState('10')
  const [buscando, setBuscando] = useState(false)
  const [erro, setErro] = useState<ErroApi | null>(null)
  const [resultado, setResultado] = useState<{ leads: Lead[]; aviso?: string } | null>(null)

  async function buscar(e: FormEvent, confirmar: () => boolean) {
    e.preventDefault()
    if (buscando || !confirmar()) return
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
    <MesaLeads leads={resultado?.leads ?? []} aoAtualizar={atualizar} cabecalho={(confirmar) => <>
      <h1 className="titulo-tela">Buscar</h1>
      <p className="mt-1 text-sm text-stone-600">Procuro empresas no mapa, dou uma nota para cada uma e guardo em Leads.</p>

      <form onSubmit={(e) => buscar(e, confirmar)} className="mt-6 mb-6 grid gap-4 cartao lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_8rem_auto] lg:items-start">
        <label className="text-sm">
          Cidade
          <input value={cidade} onChange={(e) => setCidade(e.target.value)} placeholder="Sorocaba" className={entrada} />
          {erro?.campos?.cidade && <span role="alert" className="mt-1 block text-xs text-red-700">{erro.campos.cidade}</span>}
        </label>
        <label className="text-sm">
          Tipo de negócio
          <input value={nicho} onChange={(e) => setNicho(e.target.value)} placeholder="padaria" className={entrada} />
          {erro?.campos?.nicho && <span role="alert" className="mt-1 block text-xs text-red-700">{erro.campos.nicho}</span>}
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
          {erro?.campos?.quantidade && <span role="alert" className="mt-1 block text-xs text-red-700">{erro.campos.quantidade}</span>}
        </label>
        <button
          disabled={buscando}
          className="botao-principal lg:mt-6"
        >
          {buscando ? 'Buscando…' : 'Buscar'}
        </button>
      </form>

      {buscando && <p role="status" className="mt-4 text-sm text-stone-500">Consultando o mapa. Pode levar uns 20 segundos.</p>}
      {erro && !erro.campos && <p role="alert" className="mt-4 text-sm text-red-700">{erro.message}</p>}

      {resultado && (
        <div className="my-4 space-y-3">
          {resultado.aviso && <p role="status" className="text-sm text-amber-800">{resultado.aviso}</p>}
          <p role="status" className="text-sm text-stone-600">
            {resultado.leads.length === 0
              ? 'Não achei nenhuma empresa com esse tipo de negócio nessa cidade.'
              : `Achei ${resultado.leads.length}. Elas já estão em `}
            {resultado.leads.length > 0 && (
              <Link to="/leads" className="alvo-link underline">
                Leads
              </Link>
            )}
            {resultado.leads.length > 0 && '.'}
          </p>
        </div>
      )}
    </>} />
  )
}
