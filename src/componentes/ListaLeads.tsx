// Lista de leads: clica na linha para abrir os detalhes, a mensagem e o botão de análise.
import { useState } from 'react'
import { Link } from 'react-router'
import { api, ErroApi } from '../lib/api'
import { linkInstagram, linkSite, linkTelefone, NOMES_CONTATO, NOME_CLASSIFICACAO, NOME_ETAPA, type Classificacao, type Confianca, type Lead } from '../lib/leads'
import { EditarLead } from './EditarLead'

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
            aria-expanded={aberto === l.id}
            className="flex min-w-0 flex-1 items-center gap-2 px-4 py-3 text-left hover:bg-stone-50 sm:gap-4"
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

const SELOS_CONFIANCA = {
  alta: { texto: 'alta', cor: 'bg-green-100 text-green-800' },
  media: { texto: 'média', cor: 'bg-amber-100 text-amber-800' },
  baixa: { texto: 'baixa', cor: 'bg-stone-200 text-stone-700' },
}

const ATIVIDADE = { sim: 'Sim', nao: 'Não', incerto: 'Não sei' }

function Campo({ nome, valor, href, confianca }: {
  nome: string
  valor: string | null
  href?: string
  confianca?: Confianca | null
}) {
  if (!valor) return null
  const selo = confianca && SELOS_CONFIANCA[confianca.nivel]
  const externo = href?.startsWith('https://') || href?.startsWith('http://')
  return (
    <div className="flex min-w-0 gap-2">
      <dt className="shrink-0 text-stone-500">{nome}:</dt>
      <dd className="min-w-0">
        {href ? (
          <a href={href} target={externo ? '_blank' : undefined} rel={externo ? 'noreferrer' : undefined} className="underline">
            {valor}
          </a>
        ) : (
          valor
        )}
        {selo && (
          <span className={`ml-2 inline-block rounded px-1.5 py-0.5 text-xs ${selo.cor}`}>Confiança {selo.texto}</span>
        )}
        {confianca?.motivo && <p className="mt-1 text-xs text-stone-600">{confianca.motivo}</p>}
      </dd>
    </div>
  )
}

function Detalhes({ lead, aoAtualizar }: { lead: Lead; aoAtualizar: (lead: Lead) => void }) {
  const [analisando, setAnalisando] = useState(false)
  const [aviso, setAviso] = useState('')
  const [erro, setErro] = useState<ErroApi | null>(null)
  const [copiada, setCopiada] = useState(false)
  const [erroCopia, setErroCopia] = useState(false)
  const [editando, setEditando] = useState(false)

  async function analisar() {
    if (lead.mensagem.trim() && lead.mensagem !== lead.ia?.mensagem
      && !window.confirm('A análise vai trocar a mensagem atual. Continuar?')) return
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
    setErroCopia(false)
    try {
      await navigator.clipboard.writeText(lead.mensagem)
      setCopiada(true)
      setTimeout(() => setCopiada(false), 2000)
    } catch {
      setCopiada(false)
      setErroCopia(true)
    }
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
  const textoWhatsApp = lead.mensagem ? `?text=${encodeURIComponent(lead.mensagem)}` : ''
  const ia = lead.ia

  return (
    <div className="min-w-0 space-y-4 border-t border-stone-100 bg-stone-50 px-4 py-4 text-sm [overflow-wrap:anywhere]">
      <label className="flex flex-wrap items-center gap-2">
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
      <dl className="grid grid-cols-1 gap-x-6 gap-y-1 sm:grid-cols-2">
        <Campo nome={NOMES_CONTATO.telefone} valor={lead.telefone} href={linkTelefone(lead.telefone)} confianca={lead.confianca?.telefone} />
        <Campo nome={NOMES_CONTATO.whatsapp} valor={lead.whatsapp} confianca={lead.confianca?.whatsapp} />
        <Campo nome={NOMES_CONTATO.site} valor={lead.site} href={linkSite(lead.site)} confianca={lead.confianca?.site} />
        <Campo nome={NOMES_CONTATO.instagram} valor={lead.instagram} href={linkInstagram(lead.instagram)} confianca={lead.confianca?.instagram} />
        <Campo nome={NOMES_CONTATO.endereco} valor={lead.endereco} confianca={lead.confianca?.endereco} />
      </dl>

      <div>
        <p className="font-medium">Análise da IA</p>
        {ia ? (
          <div className="mt-1 space-y-1 text-stone-700">
            {ia.resumo && <p className="whitespace-pre-line">{ia.resumo}</p>}
            <p>Parece ativa: {ATIVIDADE[ia.parece_ativa] ?? ATIVIDADE.incerto}</p>
            {ia.motivo_ativa && <p className="whitespace-pre-line">{ia.motivo_ativa}</p>}
          </div>
        ) : (
          <p className="mt-1 text-stone-600">Ainda não analisado. Clique em Analisar com IA.</p>
        )}
      </div>

      {(lead.motivos.length > 0 || ia?.explicacao_nota) && (
        <div>
          <p className="font-medium">Por que essa nota</p>
          {ia?.explicacao_nota && <p className="mt-1 whitespace-pre-line text-stone-700">{ia.explicacao_nota}</p>}
          {lead.motivos.length > 0 && (
            <ul className="mt-1 list-disc pl-5 text-stone-700">
              {lead.motivos.map((m) => <li key={m}>{m}</li>)}
            </ul>
          )}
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
          disabled={analisando || editando}
          className="rounded-md bg-stone-900 px-3 py-1.5 text-white hover:bg-stone-700 disabled:opacity-50"
        >
          {analisando ? 'Analisando…' : 'Analisar com IA'}
        </button>
        {!editando && (
          <button type="button" onClick={() => setEditando(true)} disabled={analisando} className="rounded-md border border-stone-300 bg-white px-3 py-1.5 hover:bg-stone-100 disabled:opacity-50">
            Corrigir dados
          </button>
        )}
        {lead.mensagem && (
          <button onClick={copiar} className="rounded-md border border-stone-300 bg-white px-3 py-1.5 hover:bg-stone-100">
            {copiada ? 'Copiada' : 'Copiar mensagem'}
          </button>
        )}
        {numero && (
          <a
            href={`https://wa.me/${numero}${textoWhatsApp}`}
            target="_blank"
            rel="noreferrer"
            className="rounded-md border border-stone-300 bg-white px-3 py-1.5 hover:bg-stone-100"
          >
            Abrir no WhatsApp
          </a>
        )}
      </div>
      {editando && <EditarLead lead={lead} aoAtualizar={aoAtualizar} aoFechar={() => setEditando(false)} />}
      {erroCopia && <p role="alert" className="text-red-700">Não consegui copiar a mensagem.</p>}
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
