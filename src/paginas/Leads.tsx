// Tela Empresas: lista com abas por etapa, filtro de nota, seleção em lote e ficha ao lado.
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useConfirmacao } from '../componentes/Confirmacao'
import { MesaLeads, type AcoesMesa } from '../componentes/MesaLeads'
import '../estilos/empresas.css'
import { api, ErroApi } from '../lib/api'
import type { Etapa, Lead } from '../lib/leads'

const POR_PAGINA = 50

type FiltroNota = '' | '70' | '50' | '30' | 'frio'
type AbaEtapa = Etapa | ''
type ResumoLeads = { total: number; por_etapa: Record<Etapa, number> }

type ResultadoAcao = {
  texto: string
  erro?: boolean
  verMotivoCrm?: boolean
  /** Empresa cuja mensagem não salvou: o aviso some quando ela salvar. */
  naoSalvou?: string
  reenviarIds?: string[]
}

const ABAS: ReadonlyArray<{ valor: AbaEtapa; nome: string; conta: (r: ResumoLeads) => number }> = [
  { valor: 'novo', nome: 'Para falar', conta: (r) => r.por_etapa.novo },
  { valor: 'contatado', nome: 'Contatadas', conta: (r) => r.por_etapa.contatado },
  { valor: 'respondeu', nome: 'Responderam', conta: (r) => r.por_etapa.respondeu },
  { valor: 'fechou', nome: 'Fechadas', conta: (r) => r.por_etapa.fechou },
  { valor: 'perdido', nome: 'Perdidas', conta: (r) => r.por_etapa.perdido },
  { valor: '', nome: 'Todas', conta: (r) => r.total },
]

const VAZIO_ABA: Record<Etapa, string> = {
  novo: 'Você já falou com todas as empresas da lista.',
  contatado: 'Quando você mandar a primeira mensagem, a empresa aparece aqui.',
  respondeu: 'Quando uma empresa responder sua conversa, marque ela aqui.',
  fechou: 'Quando você fechar o primeiro negócio, ele fica guardado aqui.',
  perdido: 'Nenhuma empresa marcada como perdida.',
}

function EsqueletoLista() {
  return (
    <>
      <p role="status" className="sr-only">Carregando empresas…</p>
      <div aria-hidden="true" className="esqueleto-empresas">
        {[0, 1, 2, 3, 4, 5].map((item) => (
          <div key={item} className="esqueleto-linha">
            <span className="esqueleto-placa" />
            <span className="esqueleto-textos">
              <span className="esqueleto-barra" />
              <span className="esqueleto-barra-curta" />
            </span>
          </div>
        ))}
      </div>
    </>
  )
}

export function Leads() {
  const [params] = useSearchParams()
  const leadUrl = params.get('lead')
  const { confirmar: confirmarJanela, janela } = useConfirmacao()

  const [resumo, setResumo] = useState<ResumoLeads | null>(null)
  const [etapa, setEtapa] = useState<AbaEtapa | null>(null)
  const [filtroNota, setFiltroNota] = useState<FiltroNota>('')
  const [pagina, setPagina] = useState(1)
  const [dados, setDados] = useState<{ leads: Lead[]; total: number } | null>(null)
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState('')
  const [recarga, setRecarga] = useState(0)
  const [versaoLista, setVersaoLista] = useState(0)

  const [selecionando, setSelecionando] = useState(false)
  const [selecionados, setSelecionados] = useState<Set<string>>(new Set())
  const [enviando, setEnviando] = useState(false)
  const [excluindo, setExcluindo] = useState(false)
  const [resultado, setResultado] = useState<ResultadoAcao | null>(null)
  const [balancando, setBalancando] = useState<string | null>(null)
  const [buscandoAvulso, setBuscandoAvulso] = useState<string | null>(null)
  const avulsoTentado = useRef('')

  const ocupado = enviando || excluindo || carregando

  const recarregarResumo = useCallback(() => {
    api<ResumoLeads>('GET', '/leads/resumo')
      .then(setResumo)
      .catch(() => {})
  }, [])

  // Carrega o resumo primeiro para saber se abre em "Para falar" ou em "Todas".
  useEffect(() => {
    if (etapa !== null) return
    let vivo = true
    setErro('')
    setCarregando(true)
    api<ResumoLeads>('GET', '/leads/resumo')
      .then((r) => {
        if (!vivo) return
        setResumo(r)
        setEtapa(r.por_etapa.novo === 0 && r.total > 0 ? '' : 'novo')
      })
      .catch((e: Error) => {
        if (!vivo) return
        setErro(e.message)
        setCarregando(false)
      })
    return () => {
      vivo = false
    }
  }, [etapa, recarga])

  useEffect(() => {
    if (etapa === null) return
    let vivo = true
    const q = new URLSearchParams({ pagina: String(pagina) })
    if (etapa) q.set('etapa', etapa)
    if (filtroNota === 'frio') q.set('classificacao', 'frio')
    else if (filtroNota) q.set('nota_min', filtroNota)

    setErro('')
    setCarregando(true)
    api<{ leads: Lead[]; total: number }>('GET', `/leads?${q}`)
      .then((r) => {
        if (!vivo) return
        setDados(r)
        setVersaoLista((n) => n + 1)
      })
      .catch((e: Error) => {
        if (!vivo) return
        setDados(null)
        setErro(e.message)
      })
      .finally(() => {
        if (!vivo) return
        setCarregando(false)
      })
    return () => {
      vivo = false
    }
  }, [etapa, filtroNota, pagina, recarga])

  // Se ?lead=ID não veio na página atual, busca separado e põe no alto da lista.
  useEffect(() => {
    if (carregando || !dados || !leadUrl || dados.leads.some((l) => l.id === leadUrl)) {
      setBuscandoAvulso(null)
      return
    }
    const chave = `${versaoLista}:${leadUrl}`
    if (avulsoTentado.current === chave) return
    avulsoTentado.current = chave

    let vivo = true
    let terminou = false
    setBuscandoAvulso(leadUrl)
    api<{ lead?: Lead } & Partial<Lead>>('GET', `/leads/${encodeURIComponent(leadUrl)}`)
      .then((r) => {
        if (!vivo) return
        const avulso = r.lead ?? (typeof r.id === 'string' ? (r as Lead) : undefined)
        if (!avulso) return
        setDados((atual) =>
          atual && !atual.leads.some((l) => l.id === avulso.id)
            ? { ...atual, leads: [avulso, ...atual.leads] }
            : atual,
        )
      })
      .catch(() => {
        // Se der 404 ou falhar, segue com a lista carregada.
      })
      .finally(() => {
        terminou = true
        if (vivo) setBuscandoAvulso(null)
      })
    return () => {
      vivo = false
      // A lista mudou no meio do pedido: a próxima passada precisa pedir de novo.
      if (!terminou) avulsoTentado.current = ''
    }
  }, [carregando, dados, leadUrl, versaoLista])

  function limparSelecao() {
    setSelecionados(new Set())
    setSelecionando(false)
  }

  function trocarAba(nova: AbaEtapa, acoes: AcoesMesa) {
    if (ocupado || nova === etapa || !acoes.confirmar()) return
    acoes.limparLeadUrl()
    limparSelecao()
    setResultado(null)
    setPagina(1)
    setEtapa(nova)
  }

  function trocarFiltro(novo: FiltroNota, acoes: AcoesMesa) {
    if (ocupado || novo === filtroNota || !acoes.confirmar()) return
    acoes.limparLeadUrl()
    limparSelecao()
    setResultado(null)
    setPagina(1)
    setFiltroNota(novo)
  }

  function irParaPagina(nova: number, confirmar: () => boolean) {
    if (ocupado || !confirmar()) return
    limparSelecao()
    setResultado(null)
    setPagina(nova)
    window.scrollTo(0, 0)
  }

  function atualizar(lead: Lead, campos?: (keyof Lead)[]) {
    setResultado((atual) => (atual?.naoSalvou === lead.id ? null : atual))
    const anterior = dados?.leads.find((item) => item.id === lead.id)
    const novidade: Partial<Lead> = campos ? Object.fromEntries(campos.map((campo) => [campo, lead[campo]])) : lead
    setDados((atual) => atual && { ...atual, leads: atual.leads.map((item) => (item.id === lead.id ? { ...item, ...novidade } : item)) })
    if (anterior && novidade.etapa && anterior.etapa !== novidade.etapa) recarregarResumo()
    if (anterior && novidade.nota !== undefined && anterior.nota !== novidade.nota) setBalancando(lead.id)
  }

  function marcar(id: string) {
    if (!selecionados.has(id)) setBalancando(id)
    setSelecionados((atual) => {
      const novo = new Set(atual)
      if (novo.has(id)) novo.delete(id)
      else novo.add(id)
      return novo
    })
  }

  async function enviar(forcar = false, idsForcados?: string[]) {
    const ids = idsForcados ?? [...selecionados]
    if (ocupado || ids.length === 0 || ids.length > 10) return
    setEnviando(true)
    setResultado(null)
    type RespostaEnvio = { criados: Array<{ status: string }>; ignorados: Array<{ motivo: string }> }
    try {
      const r = await api<RespostaEnvio>('POST', '/leads/enviar', { lead_ids: ids, forcar })
      const ok = r.criados.filter((c) => c.status === 'enviado').length
      const comErro = r.criados.length - ok
      const ja = r.ignorados.filter((i) => i.motivo === 'ja_enviado').length
      const partes = [
        ok > 0 && (ok === 1 ? '1 empresa enviada ao CRM' : `${ok} empresas enviadas ao CRM`),
        comErro > 0 && (comErro === 1 ? '1 falhou no envio' : `${comErro} falharam no envio`),
        ja > 0 && (ja === 1 ? '1 já tinha sido enviada' : `${ja} já tinham sido enviadas`),
      ].filter(Boolean)

      setResultado({
        erro: comErro > 0,
        verMotivoCrm: comErro > 0,
        reenviarIds: !forcar && ja > 0 ? ids : undefined,
        texto: `${partes.join(', ') || 'Envio concluído'}.`,
      })
      limparSelecao()
      recarregarResumo()
    } catch (e) {
      if (e instanceof ErroApi && e.codigo === 'ja_enviado') {
        setResultado({
          erro: true,
          reenviarIds: ids,
          texto: ids.length === 1 ? 'Essa empresa já foi enviada ao CRM.' : 'Essas empresas já foram enviadas ao CRM.',
        })
      } else {
        const semRede = e instanceof ErroApi && e.status === 0
        setResultado({
          erro: true,
          verMotivoCrm: !semRede,
          texto: (e as Error).message,
        })
      }
    } finally {
      setEnviando(false)
    }
  }

  async function excluir(ids: string[]): Promise<string[] | undefined> {
    if (ocupado || ids.length === 0) return
    const listaAtual = dados?.leads ?? []
    const unica = ids.length === 1 ? listaAtual.find((item) => item.id === ids[0]) : undefined
    const titulo = ids.length === 1
      ? `Excluir ${unica?.nome ?? 'esta empresa'}?`
      : `Excluir ${ids.length} empresas?`

    const aceitou = await confirmarJanela({
      titulo,
      texto: 'O histórico de envios ao CRM some junto. Não dá para desfazer.',
      acao: 'Excluir',
      manter: 'Manter',
    })
    if (!aceitou) return

    setExcluindo(true)
    setResultado(null)
    try {
      const { excluidos } = await api<{ excluidos: string[] }>('POST', '/leads/excluir', { lead_ids: ids })
      const removidos = new Set(excluidos)
      limparSelecao()
      setDados((atual) =>
        atual && {
          leads: atual.leads.filter((item) => !removidos.has(item.id)),
          total: Math.max(0, atual.total - excluidos.length),
        },
      )
      setResultado({
        texto: excluidos.length === 1 ? 'Empresa excluída.' : `${excluidos.length} empresas excluídas.`,
      })
      if (pagina > 1 && excluidos.length >= listaAtual.length) setPagina((p) => p - 1)
      else setRecarga((n) => n + 1)
      recarregarResumo()
      return excluidos
    } catch (e) {
      setResultado({ erro: true, texto: (e as Error).message })
      return
    } finally {
      setExcluindo(false)
    }
  }

  function tentarDeNovo() {
    setErro('')
    setRecarga((n) => n + 1)
  }

  const listaAtual = dados?.leads ?? []
  const primeiraCarga = carregando && !dados && !erro
  const trocandoLista = carregando && Boolean(dados)
  const vazioGeral = !carregando && !erro && resumo?.total === 0 && listaAtual.length === 0 && !filtroNota
  const vazioFiltrado = !carregando && !erro && !vazioGeral && dados !== null && listaAtual.length === 0
  const contaDaAba = resumo && etapa !== null ? (etapa ? resumo.por_etapa[etapa] : resumo.total) : undefined
  const paginas = dados ? Math.max(1, Math.ceil(dados.total / POR_PAGINA)) : 1
  const aguardandoLeadUrl = Boolean(
    leadUrl && (carregando || buscandoAvulso === leadUrl) && !listaAtual.some((item) => item.id === leadUrl),
  )

  return (
    <>
      {janela}
      <MesaLeads
        leads={listaAtual}
        aguardandoLeadUrl={aguardandoLeadUrl}
        esmaecida={trocandoLista}
        balancando={balancando}
        aoBalancar={setBalancando}
        aoAtualizar={atualizar}
        aoExcluir={excluir}
        aoNaoSalvar={(lead) =>
          setResultado({
            erro: true,
            naoSalvou: lead.id,
            texto: `Não salvei a mensagem de ${lead.nome}. Abra a empresa e toque em Tentar de novo.`,
          })
        }
        selecionados={selecionados}
        aoMarcar={selecionando ? marcar : undefined}
        marcacaoBloqueada={ocupado}
        cabecalho={(acoes) => (
          <>
            {selecionando ? (
              <>
                <h1 className="sr-only">Empresas</h1>
                <div data-flutua className="barra-selecao">
                  <div className="barra-selecao-topo">
                    <p role="status" className="contagem-selecao">
                      {selecionados.size === 1 ? '1 marcada' : `${selecionados.size} marcadas`}
                    </p>
                    <button type="button" className="botao" disabled={ocupado} onClick={limparSelecao}>
                      Cancelar
                    </button>
                  </div>
                  <div className="barra-selecao-acoes">
                    <button
                      type="button"
                      className="botao-principal"
                      disabled={ocupado || selecionados.size === 0 || selecionados.size > 10}
                      onClick={() => enviar()}
                    >
                      {enviando ? 'Enviando…' : 'Enviar ao CRM'}
                    </button>
                    <button
                      type="button"
                      className="botao-perigo"
                      disabled={ocupado || selecionados.size === 0}
                      onClick={() => {
                        void acoes.pedirExclusao([...selecionados])
                      }}
                    >
                      {excluindo ? 'Excluindo…' : 'Excluir'}
                    </button>
                    <button
                      type="button"
                      className="botao"
                      disabled={ocupado || selecionados.size >= listaAtual.length}
                      onClick={() => setSelecionados(new Set(listaAtual.map((item) => item.id)))}
                    >
                      Marcar todas
                    </button>
                  </div>
                  {selecionados.size > 10 && (
                    <p role="alert" className="text-sm text-red-700">Para o CRM, no máximo 10 por vez.</p>
                  )}
                </div>
              </>
            ) : (
              <div className="cabecalho-topo">
                <h1 className="titulo-tela">Empresas</h1>
                {listaAtual.length > 0 && (
                  <button type="button" className="botao" disabled={ocupado} onClick={() => setSelecionando(true)}>
                    Selecionar
                  </button>
                )}
              </div>
            )}

            {!vazioGeral && (
              <>
                <div role="group" aria-label="Filtrar por etapa" className="abas abas-etapas">
                  {ABAS.map((aba) => (
                    <button
                      key={aba.valor || 'todas'}
                      type="button"
                      aria-pressed={(etapa ?? 'novo') === aba.valor}
                      disabled={ocupado}
                      onClick={() => trocarAba(aba.valor, acoes)}
                    >
                      <span>{aba.nome}</span>
                      {resumo && <span className="aba-conta">{aba.conta(resumo)}</span>}
                    </button>
                  ))}
                </div>
                <div className="filtro-nota">
                  <label htmlFor="filtro-nota-empresas">Nota</label>
                  <select
                    id="filtro-nota-empresas"
                    className="campo"
                    value={filtroNota}
                    disabled={ocupado}
                    onChange={(evento) => trocarFiltro(evento.target.value as FiltroNota, acoes)}
                  >
                    <option value="">Qualquer nota</option>
                    <option value="70">Só quentes (70 ou mais)</option>
                    <option value="50">Quentes e boas (50 ou mais)</option>
                    <option value="30">Sem as frias (30 ou mais)</option>
                    <option value="frio">Só as frias</option>
                  </select>
                </div>
              </>
            )}
          </>
        )}
        corpoLista={
          <>
            {trocandoLista && <p role="status" className="sr-only">Atualizando empresas…</p>}

            {resultado && (
              <div
                role={resultado.erro ? 'alert' : 'status'}
                className={`mb-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm ${resultado.erro ? 'text-red-700' : 'text-green-800'}`}
              >
                <span>{resultado.texto}</span>
                {resultado.verMotivoCrm && (
                  <Link to="/integracao" className="alvo-link underline">Ver o motivo em CRM</Link>
                )}
                {resultado.reenviarIds && (
                  <button
                    type="button"
                    className="botao"
                    disabled={ocupado}
                    onClick={() => enviar(true, resultado.reenviarIds)}
                  >
                    Enviar de novo
                  </button>
                )}
              </div>
            )}

            {primeiraCarga && <EsqueletoLista />}

            {erro && (
              <div role="alert" className="estado-lista space-y-3 text-sm">
                <p className="text-red-700">{erro}</p>
                <button type="button" className="botao" onClick={tentarDeNovo}>Tentar de novo</button>
              </div>
            )}

            {vazioGeral && (
              <div className="estado-lista space-y-3">
                <p className="titulo-parte">Sua rua ainda está vazia.</p>
                <p className="text-stone-600">
                  Diga o ramo e a cidade, e eu encho ela de empresas para você falar.
                </p>
                <div>
                  <Link to="/buscar" className="botao-principal">Buscar empresas</Link>
                </div>
              </div>
            )}

            {vazioFiltrado && (
              <div className="estado-lista space-y-3 text-sm">
                {filtroNota && (contaDaAba === undefined || contaDaAba > 0) ? (
                  <>
                    <p className="text-stone-700">Nenhuma empresa desta aba tem essa nota.</p>
                    <button
                      type="button"
                      className="botao"
                      disabled={ocupado}
                      onClick={() => setFiltroNota('')}
                    >
                      Mostrar qualquer nota
                    </button>
                  </>
                ) : (
                  <>
                    <p className="text-stone-700">{etapa ? VAZIO_ABA[etapa] : 'Nenhuma empresa encontrada.'}</p>
                    {etapa === 'novo' && (
                      <div>
                        <Link to="/buscar" className="botao">Buscar mais empresas</Link>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </>
        }
        rodape={(confirmar) =>
          paginas > 1 && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-sm">
              <button
                type="button"
                disabled={ocupado || pagina === 1}
                onClick={() => irParaPagina(pagina - 1, confirmar)}
                className="botao"
              >
                Anterior
              </button>
              <span className="text-stone-600">
                Página {pagina} de {paginas}
              </span>
              <button
                type="button"
                disabled={ocupado || pagina >= paginas}
                onClick={() => irParaPagina(pagina + 1, confirmar)}
                className="botao"
              >
                Próxima
              </button>
            </div>
          )
        }
      />
    </>
  )
}
