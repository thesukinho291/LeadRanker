// Lista de leads: clica na linha para abrir os detalhes, a mensagem e o botão de análise.
import { useState } from 'react'
import { Link } from 'react-router'
import { api, ErroApi } from '../lib/api'
import { NOME_CLASSIFICACAO, NOME_ETAPA, type Classificacao, type Lead } from '../lib/leads'

const COR: Record<Classificacao, string> = {
  quente: 'bg-red-100 text-red-800',
  bom: 'bg-green-100 text-green-800',
  medio: 'bg-amber-100 text-amber-800',
  frio: 'bg-stone-200 text-stone-700',
}

export function Selo({ classificacao }: { classificacao: Classificacao }) {
  return (
    <span className={`rounded px-2 py-0.5 text-xs font-medium ${COR[classificacao]}`}>{NOME_CLASSIFICACAO[classificacao]}</span>
  )
}

type PropsLista = {
  leads: Lead[]
  aoAtualizar: (lead: Lead) => void
  selecionados?: Set<string>
  aoMarcar?: (id: string) => void
}

export function ListaLeads({ leads, aoAtualizar, selecionados, aoMarcar }: PropsLista) {
  const [aberto, setAberto] = useState<string | null>(null)
  return (
    <ul className="divide-y divide-stone-200 rounded-lg border border-stone-200 bg-white">
      {leads.map((l) => (
        <li key={l.id}>
          <div className="flex items-center">
          {aoMarcar && (
            <input
              type="checkbox"
              aria-label={`Marcar ${l.nome}`}
              checked={selecionados?.has(l.id) ?? false}
              onChange={() => aoMarcar(l.id)}
              className="ml-4"
            />
          )}
          <button
            onClick={() => setAberto(aberto === l.id ? null : l.id)}
            className="flex w-full items-center gap-4 px-4 py-3 text-left hover:bg-stone-50"
          >
            <span className="w-8 text-right text-lg font-semibold tabular-nums">{l.nota}</span>
            <Selo classificacao={l.classificacao} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">{l.nome}</span>
              <span className="block truncate text-xs text-stone-500">
                {[l.nicho, l.cidade, l.endereco].filter(Boolean).join(' · ')}
              </span>
            </span>
            <span className="text-xs text-stone-500">{NOME_ETAPA[l.etapa]}</span>
          </button>
          </div>
          {aberto === l.id && <Detalhes lead={l} aoAtualizar={aoAtualizar} />}
        </li>
      ))}
    </ul>
  )
}

function Campo({ nome, valor, link }: { nome: string; valor: string | null; link?: boolean }) {
  if (!valor) return null
  return (
    <div className="flex gap-2">
      <dt className="text-stone-500">{nome}:</dt>
      <dd className="min-w-0 truncate">
        {link ? (
          <a href={valor.startsWith('http') ? valor : `https://${valor}`} target="_blank" rel="noreferrer" className="underline">
            {valor}
          </a>
        ) : (
          valor
        )}
      </dd>
    </div>
  )
}

function Detalhes({ lead, aoAtualizar }: { lead: Lead; aoAtualizar: (lead: Lead) => void }) {
  const [analisando, setAnalisando] = useState(false)
  const [aviso, setAviso] = useState('')
  const [erro, setErro] = useState<ErroApi | null>(null)
  const [copiada, setCopiada] = useState(false)

  async function analisar() {
    setAnalisando(true)
    setAviso('')
    setErro(null)
    try {
      const r = await api<{ lead: Lead; avisoIa?: string }>('POST', `/leads/${lead.id}/analisar`)
      aoAtualizar(r.lead)
      if (r.avisoIa) setAviso(r.avisoIa)
    } catch (e) {
      setErro(e instanceof ErroApi ? e : new ErroApi(0, 'rede', 'Não consegui falar com a API.'))
    } finally {
      setAnalisando(false)
    }
  }

  async function copiar() {
    await navigator.clipboard.writeText(lead.mensagem)
    setCopiada(true)
    setTimeout(() => setCopiada(false), 2000)
  }

  async function mudarEtapa(etapa: string) {
    setErro(null)
    try {
      aoAtualizar((await api<{ lead: Lead }>('PATCH', `/leads/${lead.id}`, { etapa })).lead)
    } catch (e) {
      setErro(e instanceof ErroApi ? e : new ErroApi(0, 'rede', 'Não consegui falar com a API.'))
    }
  }

  const numero = (lead.whatsapp || lead.telefone || '').replace(/\D/g, '')

  return (
    <div className="space-y-4 border-t border-stone-100 bg-stone-50 px-4 py-4 text-sm">
      <label className="flex items-center gap-2">
        Etapa
        <select value={lead.etapa} onChange={(e) => mudarEtapa(e.target.value)} className="rounded-md border border-stone-300 bg-white px-2 py-1">
          {Object.entries(NOME_ETAPA).map(([v, n]) => (
            <option key={v} value={v}>
              {n}
            </option>
          ))}
        </select>
        {lead.ultimo_contato_em && (
          <span className="text-xs text-stone-500">último contato {new Date(lead.ultimo_contato_em).toLocaleDateString('pt-BR')}</span>
        )}
      </label>
      <dl className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
        <Campo nome="Telefone" valor={lead.telefone} />
        <Campo nome="WhatsApp" valor={lead.whatsapp} />
        <Campo nome="Site" valor={lead.site} link />
        <Campo nome="Instagram" valor={lead.instagram} />
        <Campo nome="Endereço" valor={lead.endereco} />
      </dl>

      {lead.motivos.length > 0 && (
        <div>
          <p className="font-medium">Por que essa nota</p>
          <ul className="mt-1 list-disc pl-5 text-stone-700">
            {lead.motivos.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
        </div>
      )}
      {lead.rede && <p className="text-amber-800">Parece ser rede ou franquia{lead.motivo_rede ? `: ${lead.motivo_rede}` : ''}.</p>}
      {lead.duplicado_de && <p className="text-amber-800">Pode ser repetido: outro lead tem o mesmo telefone.</p>}

      <div>
        <p className="font-medium">Mensagem</p>
        <p className="mt-1 whitespace-pre-line rounded-md border border-stone-200 bg-white p-3 text-stone-800">
          {lead.mensagem || 'Sem mensagem ainda.'}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          onClick={analisar}
          disabled={analisando}
          className="rounded-md bg-stone-900 px-3 py-1.5 text-white hover:bg-stone-700 disabled:opacity-50"
        >
          {analisando ? 'Analisando…' : 'Analisar com IA'}
        </button>
        {lead.mensagem && (
          <button onClick={copiar} className="rounded-md border border-stone-300 bg-white px-3 py-1.5 hover:bg-stone-100">
            {copiada ? 'Copiada' : 'Copiar mensagem'}
          </button>
        )}
        {numero && lead.mensagem && (
          <a
            href={`https://wa.me/${numero}?text=${encodeURIComponent(lead.mensagem)}`}
            target="_blank"
            rel="noreferrer"
            className="rounded-md border border-stone-300 bg-white px-3 py-1.5 hover:bg-stone-100"
          >
            Abrir no WhatsApp
          </a>
        )}
      </div>
      {analisando && <p className="text-stone-500">Olhando o site e escrevendo a mensagem. Pode levar até 1 minuto.</p>}
      {aviso && <p className="text-amber-800">{aviso}</p>}
      {erro && (
        <p className="text-red-700">
          {erro.message}
          {erro.codigo === 'perfil_incompleto' && (
            <>
              {' '}
              <Link to="/perfil" className="underline">
                Ir para Meu perfil
              </Link>
            </>
          )}
        </p>
      )}
    </div>
  )
}
