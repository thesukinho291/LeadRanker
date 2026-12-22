import '../estilos/ficha.css'
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { flushSync } from 'react-dom'
import { Link } from 'react-router'
import { api, ErroApi } from '../lib/api'
import {
  CONSELHO, linkEmail, linkInstagram, linkSite, linkTelefone, motivoCurto, motivosDasPartes,
  NOME_CLASSIFICACAO, NOME_CONFIANCA, NOME_ETAPA, NOMES_CONTATO, PARTES_NOTA,
  ramoECidade, sugestoesDisponiveis,
  type Confianca, type Etapa, type Lead, type ParteNota, type Sugestao,
} from '../lib/leads'
import { esperarRascunho } from '../lib/rascunhos'
import { useConfirmacao } from './Confirmacao'
import { EditarLead } from './EditarLead'
import { Mensagem } from './Mensagem'

const ATIVIDADE = { sim: 'Sim', nao: 'Não', incerto: 'Não sei' }

type PropsFicha = {
  lead: Lead
  proxima?: Lead
  /** Com campos, só eles mudam: duas respostas fora de ordem não desfazem uma à outra. */
  aoAtualizar: (lead: Lead, campos?: (keyof Lead)[]) => void
  aoIr: (id: string) => void
  aoExcluir: (lead: Lead) => void
  aoNaoSalvar: (lead: Lead) => void
  tituloPrincipal: boolean
  alterado: RefObject<boolean>
  escrever: boolean
}

type ResultadoCrm =
  | { tipo: 'enviada' }
  | { tipo: 'ja_enviada' }
  | { tipo: 'erro'; texto: string }

function CampoContato({ nome, valor, href, confianca }: {
  nome: string
  valor: string | null
  href?: string
  confianca?: Confianca | null
}) {
  if (!valor) return null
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
        {confianca && (
          <span className="selo-confianca" data-nivel={confianca.nivel}>
            {NOME_CONFIANCA[confianca.nivel]}
          </span>
        )}
        {confianca?.motivo && <p className="mt-1 text-xs text-stone-600">{confianca.motivo}</p>}
      </dd>
    </div>
  )
}

export function FichaLead(props: PropsFicha) {
  return <MioloFicha key={props.lead.id} {...props} />
}

function MioloFicha({ lead, proxima, aoAtualizar, aoIr, aoExcluir, aoNaoSalvar, tituloPrincipal, alterado, escrever }: PropsFicha) {
  const idFicha = useId()
  const { confirmar, janela } = useConfirmacao()

  const [escrevendo, setEscrevendo] = useState(false)
  const [versaoAnalise, setVersaoAnalise] = useState(0)
  const [avisoIa, setAvisoIa] = useState('')
  const [erroAnalise, setErroAnalise] = useState<ErroApi | null>(null)

  const [perguntarMandou, setPerguntarMandou] = useState(false)
  const [salvandoMandou, setSalvandoMandou] = useState(false)
  const [etapaPendente, setEtapaPendente] = useState<Etapa | null>(null)
  const [erroEtapa, setErroEtapa] = useState('')

  const [editando, setEditando] = useState(false)
  const [salvandoSugestao, setSalvandoSugestao] = useState<Sugestao | null>(null)
  const [erroSugestao, setErroSugestao] = useState('')
  const [avisoSugestao, setAvisoSugestao] = useState('')

  const [enviandoCrm, setEnviandoCrm] = useState(false)
  const [resultadoCrm, setResultadoCrm] = useState<ResultadoCrm | null>(null)

  const vivo = useRef(true)
  const autoEscreveu = useRef(false)
  const versaoEtapa = useRef(0)
  const pedidoSugestao = useRef<Sugestao | null>(null)
  const textoMensagem = useRef(lead.mensagem)
  const sujos = useRef({ mensagem: false, edicao: false })

  const topoFicha = useRef<HTMLDivElement>(null)
  const contatos = useRef<HTMLHeadingElement>(null)
  const corrigir = useRef<HTMLButtonElement>(null)

  useLayoutEffect(() => {
    vivo.current = true
    return () => {
      vivo.current = false
      pedidoSugestao.current = null
      sujos.current = { mensagem: false, edicao: false }
      alterado.current = false
    }
  }, [alterado])

  const marcarSujoMensagem = useCallback((sujo: boolean) => {
    sujos.current.mensagem = sujo
    alterado.current = sujo || sujos.current.edicao
  }, [alterado])

  const refEdicao = useMemo<RefObject<boolean>>(() => ({
    get current() {
      return sujos.current.edicao
    },
    set current(sujo: boolean) {
      sujos.current.edicao = sujo
      alterado.current = sujos.current.mensagem || sujo
    },
  }), [alterado])

  const escreverMensagem = useCallback(async () => {
    setEscrevendo(true)
    setAvisoIa('')
    setErroAnalise(null)
    try {
      // Um texto ainda a caminho chegaria ao servidor depois da mensagem nova, por cima dela.
      await esperarRascunho(lead.id)
      const r = await api<{ lead: Lead; avisoIa?: string }>('POST', `/leads/${lead.id}/analisar`)
      aoAtualizar(r.lead)
      if (!vivo.current) return
      sujos.current.mensagem = false
      alterado.current = sujos.current.edicao
      setVersaoAnalise((v) => v + 1)
      if (r.avisoIa) setAvisoIa(r.avisoIa)
    } catch (e) {
      if (!vivo.current) return
      setErroAnalise(e instanceof ErroApi ? e : new ErroApi(0, 'rede', 'Não consegui falar com a API.'))
    } finally {
      if (vivo.current) setEscrevendo(false)
    }
  }, [lead.id, aoAtualizar, alterado])

  useEffect(() => {
    if (!escrever || lead.mensagem.trim() || autoEscreveu.current) return
    autoEscreveu.current = true
    void escreverMensagem()
  }, [escrever, lead.mensagem, escreverMensagem])

  const etapaVisivel = etapaPendente ?? lead.etapa

  async function mudarEtapa(novaEtapa: Etapa) {
    if (novaEtapa === etapaVisivel) return
    const versao = ++versaoEtapa.current
    setEtapaPendente(novaEtapa)
    setErroEtapa('')
    try {
      const r = await api<{ lead: Lead }>('PATCH', `/leads/${lead.id}`, { etapa: novaEtapa })
      if (versao !== versaoEtapa.current) return
      aoAtualizar(r.lead, ['etapa', 'ultimo_contato_em'])
      if (vivo.current) setEtapaPendente(null)
    } catch (e) {
      if (!vivo.current || versao !== versaoEtapa.current) return
      setEtapaPendente(null)
      setErroEtapa(e instanceof ErroApi ? e.message : 'Não consegui salvar a situação.')
    }
  }

  async function confirmarEnvioWhatsApp() {
    if (salvandoMandou) return
    const versao = ++versaoEtapa.current
    setSalvandoMandou(true)
    setErroEtapa('')
    try {
      const r = await api<{ lead: Lead }>('PATCH', `/leads/${lead.id}`, { etapa: 'contatado' })
      if (versao !== versaoEtapa.current) return
      aoAtualizar(r.lead, ['etapa', 'ultimo_contato_em'])
      if (!vivo.current) return
      setEtapaPendente(null)
      setPerguntarMandou(false)
      if (proxima) aoIr(proxima.id)
    } catch (e) {
      if (vivo.current && versao === versaoEtapa.current) {
        setErroEtapa(e instanceof ErroApi ? e.message : 'Não consegui salvar a situação.')
      }
    } finally {
      if (vivo.current) setSalvandoMandou(false)
    }
  }

  async function usarSugestao(sugestao: Sugestao, botao: HTMLButtonElement) {
    if (pedidoSugestao.current || escrevendo || editando) return
    pedidoSugestao.current = sugestao
    setSalvandoSugestao(sugestao)
    setErroSugestao('')
    setAvisoSugestao('')
    try {
      const r = await api<{ lead: Lead }>('PATCH', `/leads/${lead.id}`, { [sugestao.campo]: sugestao.valor })
      aoAtualizar(r.lead)
      if (!vivo.current || pedidoSugestao.current !== sugestao) return
      if (document.activeElement === botao || document.activeElement === document.body) contatos.current?.focus()
      setAvisoSugestao(`${NOMES_CONTATO[sugestao.campo]} atualizado.`)
    } catch (e) {
      if (vivo.current && pedidoSugestao.current === sugestao) {
        setErroSugestao(e instanceof ErroApi ? e.message : 'Não consegui salvar o dado. Tente de novo.')
      }
    } finally {
      if (vivo.current && pedidoSugestao.current === sugestao) {
        pedidoSugestao.current = null
        setSalvandoSugestao(null)
      }
    }
  }

  async function enviarAoCrm(forcar = false) {
    if (enviandoCrm) return
    setEnviandoCrm(true)
    setResultadoCrm(null)
    type Resposta = { criados: Array<{ status: string }>; ignorados: Array<{ motivo: string }> }
    try {
      const r = await api<Resposta>('POST', '/leads/enviar', { lead_ids: [lead.id], forcar })
      if (!vivo.current) return
      if (r.ignorados.some((i) => i.motivo === 'ja_enviado')) {
        setResultadoCrm({ tipo: 'ja_enviada' })
      } else if (r.criados.some((c) => c.status === 'enviado')) {
        setResultadoCrm({ tipo: 'enviada' })
      } else {
        setResultadoCrm({ tipo: 'erro', texto: 'Não consegui entregar ao CRM.' })
      }
    } catch (e) {
      if (!vivo.current) return
      if (e instanceof ErroApi && e.codigo === 'ja_enviado') {
        setResultadoCrm({ tipo: 'ja_enviada' })
      } else {
        setResultadoCrm({ tipo: 'erro', texto: e instanceof ErroApi ? e.message : 'Não consegui falar com a API.' })
      }
    } finally {
      if (vivo.current) setEnviandoCrm(false)
    }
  }

  async function pedirOutraMensagem() {
    if (escrevendo || editando) return
    const atual = textoMensagem.current
    const foiEditada = Boolean(atual.trim()) && atual !== (lead.ia?.mensagem ?? '')
    if (foiEditada) {
      const aceitou = await confirmar({
        titulo: 'Trocar a mensagem?',
        texto: 'O texto atual será substituído.',
        acao: 'Escrever outra',
        manter: 'Manter',
      })
      if (!aceitou || !vivo.current) return
    }
    topoFicha.current?.scrollIntoView?.({ block: 'nearest' })
    void escreverMensagem()
  }

  const Titulo = tituloPrincipal ? 'h1' : 'h2'
  const Parte = tituloPrincipal ? 'h2' : 'h3'

  const letrasNome = lead.nome.trim().length
  const porteNome = letrasNome <= 14 ? 'curto' : letrasNome <= 28 ? 'medio' : 'longo'

  const ia = lead.ia
  const partes = motivosDasPartes(lead)
  const sugestoes = sugestoesDisponiveis(lead)
  const bloqueiaSugestao = Boolean(salvandoSugestao || escrevendo || editando)

  const ramo = ramoECidade(lead)
  const email = lead.email?.trim() || ''
  const motivo = motivoCurto(lead)
  const complemento = [ramo && `${ramo.replace(/\.$/, '')}.`, motivo].filter(Boolean).join(' ')
  const temAvisos = Boolean(partes?.pontos.provisoria || lead.rede || lead.duplicado_de)
  const temMotivosNota = Boolean(partes || lead.motivos.length > 0 || ia?.explicacao_nota)

  return (
    <div ref={topoFicha} className="ficha-miolo">
      <header>
        <Titulo className="titulo-tela" data-nome={porteNome}>{lead.nome}</Titulo>
        <div className="ficha-resumo">
          <span className="plaquinha" data-classificacao={lead.classificacao}>
            <span className="sr-only">Nota </span>{lead.nota}
          </span>
          <p className="min-w-0 pt-0.5">
            <strong>{NOME_CLASSIFICACAO[lead.classificacao]}, {CONSELHO[lead.classificacao]}.</strong>
            {complemento ? ` ${complemento}` : ''}
          </p>
        </div>
        {temAvisos && (
          <div className="ficha-avisos">
            {partes?.pontos.provisoria && (
              <p className="text-stone-600">
                {ia ? 'Nota provisória: não consegui confirmar todos os dados.' : 'Nota só com dados do mapa. Muda quando eu ler o site.'}
              </p>
            )}
            {lead.rede && (
              <p className="text-amber-800">Parece ser rede ou franquia{lead.motivo_rede ? `: ${lead.motivo_rede}` : ''}.</p>
            )}
            {lead.duplicado_de && (
              <p className="text-amber-800">Pode ser repetida: outra empresa tem o mesmo telefone.</p>
            )}
          </div>
        )}
      </header>

      <Mensagem
        lead={lead}
        escrevendo={escrevendo}
        versaoAnalise={versaoAnalise}
        erroAnalise={erroAnalise}
        avisoIa={avisoIa}
        textoRef={textoMensagem}
        aoEscrever={escreverMensagem}
        aoAtualizar={aoAtualizar}
        aoAbrirWhatsApp={() => {
          if (etapaVisivel === 'novo') setPerguntarMandou(true)
        }}
        aoMudarSujo={marcarSujoMensagem}
        aoNaoSalvar={aoNaoSalvar}
      />

      {perguntarMandou && etapaVisivel === 'novo' && (
        <div className="faixa-mandou">
          <p className="font-semibold">Mandou a mensagem?</p>
          {proxima && (
            <p className="mt-0.5 text-sm text-stone-600">
              Próxima: {proxima.nome}, nota {proxima.nota}.
            </p>
          )}
          <div className="mt-2.5 flex flex-wrap gap-2">
            <button type="button" onClick={confirmarEnvioWhatsApp} disabled={salvandoMandou} className="botao-principal">
              {proxima ? 'Mandei, ver a próxima' : 'Mandei'}
            </button>
            <button type="button" onClick={() => setPerguntarMandou(false)} disabled={salvandoMandou} className="botao">
              Ainda não
            </button>
          </div>
        </div>
      )}

      <section className="ficha-secao">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <Parte id={`${idFicha}-situacao`} className="titulo-parte">Situação</Parte>
          {lead.ultimo_contato_em && (
            <span className="text-xs text-stone-500">
              Último contato em {new Date(lead.ultimo_contato_em).toLocaleDateString('pt-BR')}
            </span>
          )}
        </div>
        <div role="radiogroup" aria-labelledby={`${idFicha}-situacao`} className="etapas-grupo">
          {(Object.entries(NOME_ETAPA) as Array<[Etapa, string]>).map(([valor, rotulo]) => (
            <label key={valor} className="opcao-etapa">
              <input
                type="radio"
                name={`${idFicha}-etapa`}
                value={valor}
                checked={etapaVisivel === valor}
                onChange={() => mudarEtapa(valor)}
                className="sr-only"
              />
              {rotulo}
            </label>
          ))}
        </div>
        {erroEtapa && <p role="alert" className="mt-2 text-sm text-red-700">{erroEtapa}</p>}
      </section>

      <div className="ficha-dupla" data-editando={editando || undefined}>
        {temMotivosNota && (
          <section className="ficha-secao">
            <Parte className="titulo-parte">Por que {lead.nota}</Parte>
            {partes ? (
              <ul className="mt-3 space-y-3">
                {(Object.keys(PARTES_NOTA) as ParteNota[]).map((campo) => {
                  const { titulo, maximo } = PARTES_NOTA[campo]
                  const pontos = partes.pontos[campo]
                  const prova = campo === 'combina' ? ia?.combina?.prova : campo === 'funcionando' ? ia?.prova_ativa : undefined
                  return (
                    <li key={campo}>
                      <p className="flex flex-wrap justify-between gap-x-2 text-sm font-semibold">
                        <span>{titulo}</span>
                        <span className="tabular-nums">{pontos} de {maximo}</span>
                      </p>
                      <div aria-hidden="true" className="barra-nota">
                        <div className="barra-nota-valor" style={{ width: `${(100 * pontos) / maximo}%` }} />
                      </div>
                      <p className="text-sm text-stone-700">{partes[campo].join(' ')}</p>
                      {prova && <p className="mt-1 text-sm text-stone-700"><q>{prova}</q></p>}
                    </li>
                  )
                })}
              </ul>
            ) : (
              <>
                {ia?.explicacao_nota && <p className="mt-2 whitespace-pre-line text-sm text-stone-700">{ia.explicacao_nota}</p>}
                {lead.motivos.length > 0 && (
                  <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-stone-700">
                    {lead.motivos.map((m) => <li key={m}>{m}</li>)}
                  </ul>
                )}
              </>
            )}
          </section>
        )}

        <section className="ficha-secao">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Parte ref={contatos} tabIndex={-1} className="titulo-parte">Contatos</Parte>
            {!editando && (
              <button
                ref={corrigir}
                type="button"
                onClick={() => setEditando(true)}
                disabled={escrevendo || Boolean(salvandoSugestao)}
                className="botao"
              >
                Corrigir dados
              </button>
            )}
          </div>

          {editando ? (
            <EditarLead
              lead={lead}
              aoAtualizar={aoAtualizar}
              aoFechar={() => {
                refEdicao.current = false
                flushSync(() => setEditando(false))
                corrigir.current?.focus()
              }}
              alterado={refEdicao}
            />
          ) : (
            <>
              <dl className="mt-2 text-sm">
                <CampoContato nome={NOMES_CONTATO.telefone} valor={lead.telefone} href={linkTelefone(lead.telefone)} confianca={lead.confianca?.telefone} />
                <CampoContato nome={NOMES_CONTATO.whatsapp} valor={lead.whatsapp} confianca={lead.confianca?.whatsapp} />
                <CampoContato nome={NOMES_CONTATO.site} valor={lead.site} href={linkSite(lead.site)} confianca={lead.confianca?.site} />
                <CampoContato nome={NOMES_CONTATO.instagram} valor={lead.instagram} href={linkInstagram(lead.instagram)} confianca={lead.confianca?.instagram} />
                <CampoContato nome={NOMES_CONTATO.email} valor={email} href={linkEmail(email)} confianca={lead.confianca?.email} />
                <CampoContato nome={NOMES_CONTATO.endereco} valor={lead.endereco} confianca={lead.confianca?.endereco} />
              </dl>
              {!lead.telefone && !lead.whatsapp && !lead.site && !lead.instagram && !email && !lead.endereco && (
                <p className="mt-2 text-sm text-stone-600">Sem contatos disponíveis.</p>
              )}

              {sugestoes.length > 0 && (
                <div className="mt-3 border-t border-borda pt-3 text-sm">
                  <p className="font-semibold">Achei na internet, confirme antes</p>
                  <ul className="mt-2 space-y-2.5">
                    {sugestoes.map((sugestao) => (
                      <li key={JSON.stringify([sugestao.campo, sugestao.valor, sugestao.link])} className="border-t border-borda pt-2">
                        <p><strong>{NOMES_CONTATO[sugestao.campo]}:</strong> {sugestao.valor}</p>
                        <div className="mt-1 flex flex-wrap items-center gap-2">
                          <a href={sugestao.link} target="_blank" rel="noreferrer" className="alvo-link underline">
                            Ver de onde veio<span className="sr-only"> ({NOMES_CONTATO[sugestao.campo]}, nova aba)</span>
                          </a>
                          <button
                            type="button"
                            className="botao"
                            aria-disabled={bloqueiaSugestao}
                            onClick={(e) => usarSugestao(sugestao, e.currentTarget)}
                          >
                            {salvandoSugestao === sugestao ? 'Salvando…' : 'Usar este dado'}
                            <span className="sr-only"> ({NOMES_CONTATO[sugestao.campo]} {sugestao.valor})</span>
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {erroSugestao && <p role="alert" className="mt-2 text-sm text-red-700">{erroSugestao}</p>}
              <p role="status" className={avisoSugestao || salvandoSugestao ? 'mt-2 text-sm' : 'sr-only'}>
                {salvandoSugestao ? 'Salvando o dado…' : avisoSugestao}
              </p>
            </>
          )}
        </section>
      </div>

      {ia && (
        <section className="ficha-secao">
          <Parte className="titulo-parte">O que a IA viu</Parte>
          <div className="mt-2 space-y-1.5 text-sm text-stone-700">
            {ia.resumo && <p className="whitespace-pre-line">{ia.resumo}</p>}
            <p>Parece ativa: {ATIVIDADE[ia.parece_ativa] ?? ATIVIDADE.incerto}</p>
            {ia.motivo_ativa && <p className="whitespace-pre-line">{ia.motivo_ativa}</p>}
          </div>
        </section>
      )}

      <footer className="ficha-secao">
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => enviarAoCrm(false)} disabled={enviandoCrm} className="botao">
            {enviandoCrm ? 'Enviando…' : 'Enviar ao CRM'}
          </button>
          {(ia || lead.mensagem.trim()) && (
            <button type="button" onClick={pedirOutraMensagem} disabled={escrevendo || editando} className="botao">
              Escrever outra mensagem
            </button>
          )}
          <button type="button" onClick={() => aoExcluir(lead)} className="botao-perigo">
            Excluir empresa
          </button>
        </div>

        {resultadoCrm?.tipo === 'enviada' && (
          <p role="status" className="mt-3 text-sm text-green-800">Enviada ao CRM.</p>
        )}
        {resultadoCrm?.tipo === 'ja_enviada' && (
          <div role="status" className="mt-3 flex flex-wrap items-center gap-2 text-sm text-stone-700">
            <span>Já tinha sido enviada.</span>
            <button type="button" onClick={() => enviarAoCrm(true)} disabled={enviandoCrm} className="botao">
              Enviar de novo
            </button>
          </div>
        )}
        {resultadoCrm?.tipo === 'erro' && (
          <p role="alert" className="mt-3 text-sm text-red-700">
            {resultadoCrm.texto}{' '}
            <Link to="/integracao" className="alvo-link font-semibold underline">
              Ver o motivo em CRM
            </Link>
          </p>
        )}
      </footer>

      {janela}
    </div>
  )
}
