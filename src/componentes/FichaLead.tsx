import { useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { flushSync } from 'react-dom'
import { Link } from 'react-router'
import { api, ErroApi } from '../lib/api'
import {
  linkInstagram, linkSite, linkTelefone, motivosDasPartes, sugestoesDisponiveis,
  NOMES_CONTATO, NOME_CLASSIFICACAO, NOME_ETAPA, PARTES_NOTA,
  type Confianca, type Lead, type ParteNota, type Sugestao,
} from '../lib/leads'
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
  const [salvandoSugestao, setSalvandoSugestao] = useState<Sugestao | null>(null)
  const [erroSugestao, setErroSugestao] = useState('')
  const [avisoSugestao, setAvisoSugestao] = useState('')
  const pedidoSugestao = useRef<Sugestao | null>(null)
  const contatos = useRef<HTMLHeadingElement>(null)
  const corrigir = useRef<HTMLButtonElement>(null)

  useLayoutEffect(() => () => { alterado.current = false }, [alterado])
  useLayoutEffect(() => () => { pedidoSugestao.current = null }, [lead.id])

  async function usarSugestao(sugestao: Sugestao, botao: HTMLButtonElement) {
    if (pedidoSugestao.current || analisando || editando || mudandoEtapa) return
    pedidoSugestao.current = sugestao
    setSalvandoSugestao(sugestao)
    setErroSugestao('')
    setAvisoSugestao('')
    try {
      const r = await api<{ lead: Lead }>('PATCH', `/leads/${lead.id}`, { [sugestao.campo]: sugestao.valor })
      aoAtualizar(r.lead)
      if (pedidoSugestao.current !== sugestao) return
      if (document.activeElement === botao || document.activeElement === document.body) contatos.current?.focus()
      setAvisoSugestao(`${NOMES_CONTATO[sugestao.campo]} atualizado.`)
    } catch (e) {
      if (pedidoSugestao.current === sugestao) {
        setErroSugestao(e instanceof ErroApi ? e.message : 'Não consegui salvar o dado. Tente de novo.')
      }
    } finally {
      if (pedidoSugestao.current === sugestao) {
        pedidoSugestao.current = null
        setSalvandoSugestao(null)
      }
    }
  }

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
  const partes = motivosDasPartes(lead)
  const sugestoes = sugestoesDisponiveis(lead)
  const bloqueiaSugestao = Boolean(salvandoSugestao || analisando || editando || mudandoEtapa)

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
          {partes?.pontos.provisoria && <span className="text-xs">Nota provisória</span>}
        </div>
      </header>
      {partes?.pontos.provisoria && (
        <p className="text-stone-600">
          {ia?.analise_falhou ? 'A última análise da IA falhou.' : ia
            ? 'Ainda faltam informações para completar a avaliação.' : 'A avaliação ainda precisa de uma análise da IA.'}
        </p>
      )}
      {lead.rede && <p className="text-amber-800">Parece ser rede ou franquia{lead.motivo_rede ? `: ${lead.motivo_rede}` : ''}.</p>}
      {lead.duplicado_de && <p className="text-amber-800">Pode ser repetido: outro lead tem o mesmo telefone.</p>}

      <section className="mensagem-lead">
        <Parte className="font-semibold">Mensagem pronta</Parte>
        <p className="mt-2 whitespace-pre-line leading-relaxed">{lead.mensagem || 'Sem mensagem ainda.'}</p>
        {!ia && <p className="mt-2 text-stone-600">A IA avalia o negócio e prepara uma mensagem para o primeiro contato.</p>}
        <div className="mt-3 flex flex-wrap gap-2">
          {!ia && (
            <button onClick={analisar} disabled={analisando || editando || Boolean(salvandoSugestao)} className={editando ? 'botao' : 'botao-principal'}>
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
        <select value={lead.etapa} disabled={mudandoEtapa || Boolean(salvandoSugestao)} onChange={(e) => mudarEtapa(e.target.value)} className="campo">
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
      {partes ? (
        <section>
          <Parte className="font-semibold">Por que essa nota</Parte>
          <ul className="mt-2 space-y-3">
            {(Object.keys(PARTES_NOTA) as ParteNota[]).map((campo) => {
              const { titulo, maximo } = PARTES_NOTA[campo]
              const pontos = partes.pontos[campo]
              const prova = campo === 'combina' ? ia?.combina?.prova : campo === 'funcionando' ? ia?.prova_ativa : undefined
              return (
                <li key={campo}>
                  <p className="flex flex-wrap justify-between gap-x-2 font-semibold">
                    <span>{titulo}</span> <span>{pontos} de {maximo}</span>
                  </p>
                  <div aria-hidden="true" className="my-1 h-1 overflow-hidden rounded-full bg-borda">
                    <div className="h-full rounded-full bg-current" style={{ width: `${100 * pontos / maximo}%` }} />
                  </div>
                  <p className="text-stone-700">{partes[campo].join(' ')}</p>
                  {prova && <p className="mt-1 text-stone-700"><q>{prova}</q></p>}
                </li>
              )
            })}
          </ul>
        </section>
      ) : (lead.motivos.length > 0 || ia?.explicacao_nota) && (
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
        <Parte ref={contatos} tabIndex={-1} className="mb-2 font-semibold">Contatos</Parte>
        <dl>
        <Campo nome={NOMES_CONTATO.telefone} valor={lead.telefone} href={linkTelefone(lead.telefone)} confianca={lead.confianca?.telefone} />
        <Campo nome={NOMES_CONTATO.whatsapp} valor={lead.whatsapp} confianca={lead.confianca?.whatsapp} />
        <Campo nome={NOMES_CONTATO.site} valor={lead.site} href={linkSite(lead.site)} confianca={lead.confianca?.site} />
        <Campo nome={NOMES_CONTATO.instagram} valor={lead.instagram} href={linkInstagram(lead.instagram)} confianca={lead.confianca?.instagram} />
        <Campo nome={NOMES_CONTATO.endereco} valor={lead.endereco} confianca={lead.confianca?.endereco} />
        </dl>
        {!lead.telefone && !lead.whatsapp && !lead.site && !lead.instagram && !lead.endereco &&
          <p className="text-stone-600">Sem contatos disponíveis.</p>}
        {sugestoes.length > 0 && (
          <div className="cartao mt-3 border border-borda">
            <p className="font-semibold">Achei na internet, confirme antes</p>
            <ul className="mt-2 space-y-2">
              {sugestoes.map((sugestao) => (
                <li key={JSON.stringify([sugestao.campo, sugestao.valor, sugestao.link])} className="border-t border-borda pt-2">
                  <p><strong>{NOMES_CONTATO[sugestao.campo]}:</strong> {sugestao.valor}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <a href={sugestao.link} target="_blank" rel="noreferrer" className="alvo-link underline">
                      Ver de onde veio<span className="sr-only"> ({NOMES_CONTATO[sugestao.campo]}, nova aba)</span>
                    </a>
                    <button type="button" className="botao" aria-disabled={bloqueiaSugestao}
                      onClick={(e) => usarSugestao(sugestao, e.currentTarget)}>
                      {salvandoSugestao === sugestao ? 'Salvando…' : 'Usar este dado'}
                      <span className="sr-only"> ({NOMES_CONTATO[sugestao.campo]} {sugestao.valor})</span>
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
        {erroSugestao && <p role="alert" className="mt-2 text-red-700">{erroSugestao}</p>}
        <p role="status" className={avisoSugestao || salvandoSugestao ? 'mt-2' : 'sr-only'}>
          {salvandoSugestao ? 'Salvando o dado…' : avisoSugestao}
        </p>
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
          <button onClick={analisar} disabled={analisando || editando || Boolean(salvandoSugestao)} className="botao">
            {analisando ? 'Analisando…' : 'Analisar de novo com IA'}
          </button>
        )}
        {!editando && <button ref={corrigir} onClick={() => setEditando(true)} disabled={analisando || Boolean(salvandoSugestao)} className="botao">Corrigir dados</button>}
      </div>
      {editando && <EditarLead lead={lead} aoAtualizar={aoAtualizar} aoFechar={() => {
        alterado.current = false
        flushSync(() => setEditando(false))
        corrigir.current?.focus()
      }} alterado={alterado} />}
    </div>
  )
}
