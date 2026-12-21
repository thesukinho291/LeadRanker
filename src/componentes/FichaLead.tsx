import { useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { flushSync } from 'react-dom'
import { Link } from 'react-router'
import { api, ErroApi } from '../lib/api'
import { linkInstagram, linkSite, linkTelefone, NOMES_CONTATO, NOME_CLASSIFICACAO, NOME_ETAPA, type Confianca, type Lead } from '../lib/leads'
import { EditarLead } from './EditarLead'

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
    <div className="grid grid-cols-[5.5rem_1fr] gap-2 border-t border-borda py-2 sm:grid-cols-[7rem_1fr]">
      <dt className="shrink-0 text-stone-500">{nome}</dt>
      <dd className="min-w-0">
        {href ? (
          <a href={href} target={externo ? '_blank' : undefined} rel={externo ? 'noreferrer' : undefined} className="alvo-link underline">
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

export function FichaLead({ lead, aoAtualizar, tituloPrincipal, alterado }: {
  lead: Lead
  aoAtualizar: (lead: Lead) => void
  tituloPrincipal: boolean
  alterado: RefObject<boolean>
}) {
  const [analisando, setAnalisando] = useState(false)
  const [aviso, setAviso] = useState('')
  const [erro, setErro] = useState<ErroApi | null>(null)
  const [copiada, setCopiada] = useState(false)
  const [erroCopia, setErroCopia] = useState(false)
  const [editando, setEditando] = useState(false)
  const [mudandoEtapa, setMudandoEtapa] = useState(false)
  const corrigir = useRef<HTMLButtonElement>(null)

  useLayoutEffect(() => () => { alterado.current = false }, [alterado])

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
    setMudandoEtapa(true)
    try {
      aoAtualizar((await api<{ lead: Lead }>('PATCH', `/leads/${lead.id}`, { etapa })).lead)
    } catch (e) {
      setErro(e instanceof ErroApi ? e : new ErroApi(0, 'rede', 'Não consegui falar com a API.'))
    } finally {
      setMudandoEtapa(false)
    }
  }

  const numero = (lead.whatsapp || lead.telefone || '').replace(/\D/g, '')
  const textoWhatsApp = lead.mensagem ? `?text=${encodeURIComponent(lead.mensagem)}` : ''
  const ia = lead.ia

  const Titulo = tituloPrincipal ? 'h1' : 'h2'
  const Parte = tituloPrincipal ? 'h2' : 'h3'

  return (
    <div className="space-y-5 text-sm [overflow-wrap:anywhere]">
      <header className="letreiro">
        <div>
          <Titulo className="titulo-tela">{lead.nome}</Titulo>
          <p className="mt-2 text-xs font-semibold tracking-widest uppercase">
            {[lead.nicho, lead.cidade].filter(Boolean).join(' · ')}
          </p>
        </div>
        <div className="grid justify-items-center gap-1 font-semibold">
          <span className="plaquinha plaquinha-grande" data-classificacao={lead.classificacao}><span className="sr-only">Nota </span>{lead.nota}</span>
          <span>{NOME_CLASSIFICACAO[lead.classificacao]}</span>
        </div>
      </header>
      {lead.rede && <p className="text-amber-800">Parece ser rede ou franquia{lead.motivo_rede ? `: ${lead.motivo_rede}` : ''}.</p>}
      {lead.duplicado_de && <p className="text-amber-800">Pode ser repetido: outro lead tem o mesmo telefone.</p>}

      <section className="mensagem-lead">
        <Parte className="font-semibold">Mensagem pronta</Parte>
        <p className="mt-2 whitespace-pre-line leading-relaxed">{lead.mensagem || 'Sem mensagem ainda.'}</p>
        {!ia && <p className="mt-2 text-stone-600">A IA avalia o negócio e prepara uma mensagem para o primeiro contato.</p>}
        <div className="mt-3 flex flex-wrap gap-2">
          {!ia && (
            <button onClick={analisar} disabled={analisando || editando} className={editando ? 'botao' : 'botao-principal'}>
              {analisando ? 'Analisando…' : 'Analisar com IA'}
            </button>
          )}
          {numero && (
            <a href={`https://wa.me/${numero}${textoWhatsApp}`} target="_blank" rel="noreferrer"
              className={ia && !editando ? 'botao-principal' : 'botao'}>Abrir no WhatsApp</a>
          )}
          {lead.mensagem && <button onClick={copiar} className="botao">Copiar mensagem</button>}
        </div>
        {copiada && <p role="status" className="mt-2 text-green-800">Mensagem copiada.</p>}
        {erroCopia && <p role="alert" className="mt-2 text-red-700">Não consegui copiar a mensagem.</p>}
        {analisando && <p role="status" className="mt-2 text-stone-600">Olhando o site e escrevendo a mensagem. Pode levar até 1 minuto.</p>}
      </section>
      {aviso && <p role="status" className="text-amber-800">{aviso}</p>}
      {erro && (
        <p role="alert" className="text-red-700">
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
      <div className="flex flex-wrap items-center gap-3">
      <label className="flex flex-wrap items-center gap-2">
        Etapa
        <select value={lead.etapa} disabled={mudandoEtapa} onChange={(e) => mudarEtapa(e.target.value)} className="campo">
          {Object.entries(NOME_ETAPA).map(([v, n]) => (
            <option key={v} value={v}>
              {n}
            </option>
          ))}
        </select>
      </label>
        {lead.ultimo_contato_em && (
          <span className="text-xs text-stone-500">último contato {new Date(lead.ultimo_contato_em).toLocaleDateString('pt-BR')}</span>
        )}
      </div>
      {(lead.motivos.length > 0 || ia?.explicacao_nota) && (
        <div>
          <Parte className="font-semibold">Por que essa nota</Parte>
          {ia?.explicacao_nota && <p className="mt-1 whitespace-pre-line text-stone-700">{ia.explicacao_nota}</p>}
          {lead.motivos.length > 0 && (
            <ul className="mt-1 list-disc pl-5 text-stone-700">
              {lead.motivos.map((m) => <li key={m}>{m}</li>)}
            </ul>
          )}
        </div>
      )}

      <section>
        <Parte className="mb-2 font-semibold">Contatos</Parte>
        <dl>
        <Campo nome={NOMES_CONTATO.telefone} valor={lead.telefone} href={linkTelefone(lead.telefone)} confianca={lead.confianca?.telefone} />
        <Campo nome={NOMES_CONTATO.whatsapp} valor={lead.whatsapp} confianca={lead.confianca?.whatsapp} />
        <Campo nome={NOMES_CONTATO.site} valor={lead.site} href={linkSite(lead.site)} confianca={lead.confianca?.site} />
        <Campo nome={NOMES_CONTATO.instagram} valor={lead.instagram} href={linkInstagram(lead.instagram)} confianca={lead.confianca?.instagram} />
        <Campo nome={NOMES_CONTATO.endereco} valor={lead.endereco} confianca={lead.confianca?.endereco} />
        </dl>
        {!lead.telefone && !lead.whatsapp && !lead.site && !lead.instagram && !lead.endereco &&
          <p className="text-stone-600">Sem contatos disponíveis.</p>}
      </section>
      <div>
        <Parte className="font-semibold">Análise da IA</Parte>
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

      <div className="flex flex-wrap gap-2 border-t border-borda pt-4">
        {ia && (
          <button onClick={analisar} disabled={analisando || editando} className="botao">
            {analisando ? 'Analisando…' : 'Analisar de novo com IA'}
          </button>
        )}
        {!editando && <button ref={corrigir} onClick={() => setEditando(true)} disabled={analisando} className="botao">Corrigir dados</button>}
      </div>
      {editando && <EditarLead lead={lead} aoAtualizar={aoAtualizar} aoFechar={() => {
        alterado.current = false
        flushSync(() => setEditando(false))
        corrigir.current?.focus()
      }} alterado={alterado} />}
    </div>
  )
}
