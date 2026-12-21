// Tela Buscar: fala em cima e o palco da rua de ponta a ponta embaixo.
import { useCallback, useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { Rua } from '../componentes/Rua'
import { api, ErroApi } from '../lib/api'
import {
  CHAVE_ULTIMA_BUSCA,
  escolherPrimeira,
  guardarUltimaBusca,
  lerUltimaBusca,
  ordenarPorNota,
  QUANTIDADES,
  SUGESTOES,
  valoresIniciais,
  type Quantidade,
} from '../lib/busca'
import { CONSELHO, lojaDaRua, motivoCurto, NOME_CLASSIFICACAO, type Lead } from '../lib/leads'
import type { CenaDaRua } from '../rua/contrato'
import '../estilos/buscar.css'

type Perfil = {
  nome: string
  empresa: string
  oferta: string
  cidade: string
  exemplosTexto: string
}

type Fase =
  | { tipo: 'pronta' }
  | { tipo: 'procurando'; cidade: string; devagar: boolean }
  | { tipo: 'achou'; leads: Lead[]; atual: string; cidade: string; aviso?: string }
  | { tipo: 'nada'; cidade: string }
  | { tipo: 'falhou'; mensagem: string }

type CampoFoco = 'oferta' | 'nome' | 'ramo' | 'cidade'

const DURACAO_MINIMA_PROCURANDO = 1200
const AVISO_DEMORA_MS = 20_000
const ERRO_REDE = 'Não consegui falar com o LeadRanker. Confira sua internet e tente de novo.'

function lerTextoGuardado(): string | null {
  try {
    return localStorage.getItem(CHAVE_ULTIMA_BUSCA)
  } catch {
    return null
  }
}

function gravarTextoGuardado(texto: string) {
  try {
    localStorage.setItem(CHAVE_ULTIMA_BUSCA, texto)
  } catch {
    // Sem acesso ao localStorage: a busca segue funcionando na sessão atual.
  }
}

export function Buscar({ anonimo = false, nomeDoLogin = '' }: { anonimo?: boolean; nomeDoLogin?: string }) {
  const idBase = useId()
  const [iniciais] = useState(() => {
    const texto = lerTextoGuardado()
    return { ...valoresIniciais(texto, anonimo), tinhaGuardada: lerUltimaBusca(texto) !== null }
  })

  const [ramo, setRamo] = useState(iniciais.ramo)
  const [cidade, setCidade] = useState(iniciais.cidade)
  const [quantidade, setQuantidade] = useState<Quantidade>(iniciais.quantidade)
  const [exemplo, setExemplo] = useState(iniciais.exemplo)
  const [oferta, setOferta] = useState('')
  const [nome, setNome] = useState('')
  const [perfil, setPerfil] = useState<Perfil | null>(null)
  const [totalEmpresas, setTotalEmpresas] = useState<number | null>(null)
  const [erros, setErros] = useState<Record<string, string>>({})
  const [salvandoPerfil, setSalvandoPerfil] = useState(false)
  const [fase, setFase] = useState<Fase>({ tipo: 'pronta' })

  const vivo = useRef(true)
  const enviando = useRef(false)
  const editouCidade = useRef(false)
  const timers = useRef<Set<ReturnType<typeof setTimeout>>>(new Set())
  const focarCampo = useRef<CampoFoco | null>(null)

  const campoOferta = useRef<HTMLInputElement>(null)
  const campoNome = useRef<HTMLInputElement>(null)
  const campoRamo = useRef<HTMLInputElement>(null)
  const campoCidade = useRef<HTMLInputElement>(null)
  const tituloAchou = useRef<HTMLHeadingElement>(null)

  function agendar(acao: () => void, ms: number) {
    const id = setTimeout(() => {
      timers.current.delete(id)
      acao()
    }, ms)
    timers.current.add(id)
    return id
  }

  function cancelarTimer(id: ReturnType<typeof setTimeout>) {
    clearTimeout(id)
    timers.current.delete(id)
  }

  function esperar(ms: number) {
    return new Promise<void>((resolver) => {
      agendar(resolver, ms)
    })
  }

  useEffect(() => {
    vivo.current = true
    const conjuntoTimers = timers.current

    api<{ perfil: Perfil }>('GET', '/perfil')
      .then((r) => {
        if (!vivo.current) return
        setPerfil(r.perfil)
        if (!iniciais.tinhaGuardada && !anonimo && !editouCidade.current && r.perfil.cidade.trim()) {
          setCidade(r.perfil.cidade.trim())
        }
      })
      .catch(() => {})

    api<{ total: number }>('GET', '/leads/resumo')
      .then((r) => {
        if (vivo.current) setTotalEmpresas(r.total)
      })
      .catch(() => {})

    return () => {
      vivo.current = false
      for (const id of conjuntoTimers) clearTimeout(id)
      conjuntoTimers.clear()
    }
  }, [anonimo, iniciais.tinhaGuardada])

  useEffect(() => {
    if (fase.tipo === 'achou') {
      tituloAchou.current?.focus()
      return
    }
    if (fase.tipo !== 'pronta' || !focarCampo.current) return
    const alvo = focarCampo.current
    focarCampo.current = null
    const campos: Record<CampoFoco, HTMLInputElement | null> = {
      oferta: campoOferta.current,
      nome: campoNome.current,
      ramo: campoRamo.current,
      cidade: campoCidade.current,
    }
    campos[alvo]?.focus()
  }, [fase.tipo, erros])

  const pedeOferta = perfil !== null && !perfil.oferta.trim()
  const pedeNome = perfil !== null && !perfil.nome.trim() && !nomeDoLogin.trim()
  const ofertaDoPerfil = perfil?.oferta.trim().replace(/\.+$/, '') ?? ''
  const travado = fase.tipo === 'procurando' || salvandoPerfil

  async function executarBusca() {
    if (enviando.current) return
    enviando.current = true
    setErros({})

    try {
      let perfilAtual = perfil
      if (!perfilAtual) {
        setSalvandoPerfil(true)
        try {
          const r = await api<{ perfil: Perfil }>('GET', '/perfil')
          if (!vivo.current) return
          perfilAtual = r.perfil
          setPerfil(r.perfil)
        } catch (err) {
          if (!vivo.current) return
          const erro = err instanceof ErroApi ? err : new ErroApi(0, 'rede', ERRO_REDE)
          setFase({ tipo: 'falhou', mensagem: erro.message })
          return
        } finally {
          if (vivo.current) setSalvandoPerfil(false)
        }
      }

      const faltaOferta = !perfilAtual.oferta.trim()
      const faltaNome = !perfilAtual.nome.trim()

      if (faltaOferta || faltaNome) {
        setSalvandoPerfil(true)
        try {
          const salvo = await api<{ perfil: Perfil }>('PUT', '/perfil', {
            nome: faltaNome ? (nomeDoLogin.trim() || nome.trim()) : perfilAtual.nome,
            empresa: perfilAtual.empresa,
            oferta: faltaOferta ? oferta.trim() : perfilAtual.oferta,
            cidade: perfilAtual.cidade.trim() || cidade.trim(),
            exemplosTexto: perfilAtual.exemplosTexto,
          })
          if (!vivo.current) return
          setPerfil(salvo.perfil)
        } catch (err) {
          if (!vivo.current) return
          const erro = err instanceof ErroApi ? err : new ErroApi(0, 'rede', ERRO_REDE)
          if (erro.campos && (erro.campos.oferta || erro.campos.nome)) {
            focarCampo.current = erro.campos.oferta ? 'oferta' : 'nome'
            setErros(erro.campos)
            setFase({ tipo: 'pronta' })
          } else {
            setFase({ tipo: 'falhou', mensagem: erro.message })
          }
          return
        } finally {
          if (vivo.current) setSalvandoPerfil(false)
        }
      }

      const cidadeLimpa = cidade.trim()
      const ramoLimpo = ramo.trim()
      const inicio = Date.now()

      setFase({ tipo: 'procurando', cidade: cidadeLimpa, devagar: false })
      const timerDevagar = agendar(() => {
        if (vivo.current) {
          setFase((atual) => (atual.tipo === 'procurando' ? { ...atual, devagar: true } : atual))
        }
      }, AVISO_DEMORA_MS)

      try {
        const resposta = await api<{ leads: Lead[]; aviso?: string }>('POST', '/buscas', {
          cidade: cidadeLimpa,
          nicho: ramoLimpo,
          quantidade,
        })
        cancelarTimer(timerDevagar)

        const restante = DURACAO_MINIMA_PROCURANDO - (Date.now() - inicio)
        if (restante > 0 && vivo.current) await esperar(restante)
        if (!vivo.current) return

        gravarTextoGuardado(guardarUltimaBusca({ ramo: ramoLimpo, cidade: cidadeLimpa, quantidade }))
        setExemplo(false)

        if (resposta.leads.length === 0) {
          setFase({ tipo: 'nada', cidade: cidadeLimpa })
          return
        }

        const ordenados = ordenarPorNota(resposta.leads)
        const primeira = escolherPrimeira(ordenados)!
        setTotalEmpresas((atual) => Math.max(atual ?? 0, ordenados.length))
        setFase({
          tipo: 'achou',
          leads: ordenados,
          atual: primeira.id,
          cidade: cidadeLimpa,
          aviso: resposta.aviso,
        })
      } catch (err) {
        cancelarTimer(timerDevagar)

        const restante = DURACAO_MINIMA_PROCURANDO - (Date.now() - inicio)
        if (restante > 0 && vivo.current) await esperar(restante)
        if (!vivo.current) return

        const erro = err instanceof ErroApi ? err : new ErroApi(0, 'rede', ERRO_REDE)
        if (erro.codigo === 'cidade_nao_encontrada') {
          focarCampo.current = 'cidade'
          setErros({ cidade: erro.message })
          setFase({ tipo: 'pronta' })
          return
        }
        if (erro.campos && (erro.campos.cidade || erro.campos.nicho || erro.campos.quantidade)) {
          focarCampo.current = erro.campos.nicho ? 'ramo' : erro.campos.cidade ? 'cidade' : null
          setErros(erro.campos)
          setFase({ tipo: 'pronta' })
          return
        }
        setFase({ tipo: 'falhou', mensagem: erro.message })
      }
    } finally {
      enviando.current = false
    }
  }

  function aoSubmeter(evento: FormEvent) {
    evento.preventDefault()
    void executarBusca()
  }

  function escolherSugestao(sugestao: string) {
    setRamo(sugestao)
    setExemplo(false)
    if (erros.nicho) setErros(({ nicho: _nicho, ...resto }) => resto)
    if (!cidade.trim()) campoCidade.current?.focus()
  }

  function buscarDeNovo() {
    focarCampo.current = 'ramo'
    setErros({})
    setFase({ tipo: 'pronta' })
  }

  const escolherLoja = useCallback((id: string) => {
    setFase((atual) => {
      if (atual.tipo !== 'achou' || atual.atual === id) return atual
      if (!atual.leads.some((lead) => lead.id === id)) return atual
      return { ...atual, atual: id }
    })
  }, [])

  const cena = useMemo<CenaDaRua>(() => {
    if (fase.tipo === 'procurando') return { tipo: 'procurando', ramo, cidade }
    if (fase.tipo === 'achou') {
      return {
        tipo: 'lojas',
        lojas: fase.leads.map(lojaDaRua),
        atual: fase.atual,
        cidade: fase.cidade,
      }
    }
    return { tipo: 'digitando', ramo, cidade }
  }, [fase, ramo, cidade])

  const mostraFormulario = fase.tipo === 'pronta' || fase.tipo === 'procurando'
  const ramoComparavel = ramo.trim().toLocaleLowerCase('pt-BR')

  return (
    <div className="buscar">
      <section className="buscar-fala">
        {mostraFormulario && (
          <>
            {fase.tipo === 'pronta' ? (
              <>
                <h1 className="buscar-titulo">Com quem você quer falar?</h1>
                {totalEmpresas === 0 && (
                  <p className="buscar-apoio">
                    Eu procuro no mapa, dou uma nota para cada empresa e escrevo a mensagem. Você só manda.
                  </p>
                )}
                {(ofertaDoPerfil || exemplo) && (
                  <div className="buscar-contexto">
                    {ofertaDoPerfil && (
                      <p>
                        Você vende: <strong>{ofertaDoPerfil}</strong>.{' '}
                        <Link to="/perfil" className="alvo-link underline">Mudar</Link>
                      </p>
                    )}
                    {exemplo && <p role="status">Exemplo já preenchido. É só buscar.</p>}
                  </div>
                )}
              </>
            ) : (
              <>
                <h1 className="buscar-titulo">
                  {fase.cidade ? `Procurando em ${fase.cidade}…` : 'Procurando no mapa…'}
                </h1>
                <p role="status" className="buscar-apoio">
                  {fase.devagar
                    ? 'Está demorando mais que o normal. Continuo tentando.'
                    : 'O mapa costuma responder em 5 a 30 segundos.'}
                </p>
              </>
            )}

            <form onSubmit={aoSubmeter} className="buscar-form" noValidate>
              {(pedeOferta || pedeNome) && (
                <div className="buscar-perfil">
                  {pedeOferta && (
                    <label className="buscar-campo">
                      <span className="buscar-rotulo">O que você vende?</span>
                      <input
                        ref={campoOferta}
                        value={oferta}
                        disabled={travado}
                        onChange={(e) => {
                          setOferta(e.target.value)
                          if (erros.oferta) setErros(({ oferta: _o, ...resto }) => resto)
                        }}
                        aria-invalid={Boolean(erros.oferta) || undefined}
                        aria-describedby={`${idBase}-oferta`}
                        className="campo"
                      />
                      {erros.oferta ? (
                        <span id={`${idBase}-oferta`} role="alert" className="buscar-erro">{erros.oferta}</span>
                      ) : (
                        <span id={`${idBase}-oferta`} className="buscar-dica">Uso isso na nota e na mensagem.</span>
                      )}
                    </label>
                  )}

                  {pedeNome && (
                    <label className="buscar-campo">
                      <span className="buscar-rotulo">Seu nome</span>
                      <input
                        ref={campoNome}
                        value={nome}
                        disabled={travado}
                        onChange={(e) => {
                          setNome(e.target.value)
                          if (erros.nome) setErros(({ nome: _n, ...resto }) => resto)
                        }}
                        aria-invalid={Boolean(erros.nome) || undefined}
                        aria-describedby={erros.nome ? `${idBase}-nome` : undefined}
                        className="campo"
                      />
                      {erros.nome && (
                        <span id={`${idBase}-nome`} role="alert" className="buscar-erro">{erros.nome}</span>
                      )}
                    </label>
                  )}
                </div>
              )}

              <div className="buscar-grade">
                <label className="buscar-campo buscar-campo-largo">
                  <span className="buscar-rotulo">Que tipo de empresa?</span>
                  <input
                    ref={campoRamo}
                    value={ramo}
                    disabled={travado}
                    onChange={(e) => {
                      setRamo(e.target.value)
                      setExemplo(false)
                      if (erros.nicho) setErros(({ nicho: _nicho, ...resto }) => resto)
                    }}
                    aria-invalid={Boolean(erros.nicho) || undefined}
                    aria-describedby={erros.nicho ? `${idBase}-nicho` : undefined}
                    className="campo"
                  />
                  {erros.nicho && (
                    <span id={`${idBase}-nicho`} role="alert" className="buscar-erro">{erros.nicho}</span>
                  )}
                </label>

                <label className="buscar-campo">
                  <span className="buscar-rotulo">Em qual cidade?</span>
                  <input
                    ref={campoCidade}
                    value={cidade}
                    disabled={travado}
                    onChange={(e) => {
                      editouCidade.current = true
                      setCidade(e.target.value)
                      setExemplo(false)
                      if (erros.cidade) setErros(({ cidade: _cidade, ...resto }) => resto)
                    }}
                    aria-invalid={Boolean(erros.cidade) || undefined}
                    aria-describedby={erros.cidade ? `${idBase}-cidade` : undefined}
                    className="campo"
                  />
                  {erros.cidade && (
                    <span id={`${idBase}-cidade`} role="alert" className="buscar-erro">{erros.cidade}</span>
                  )}
                </label>

                <label className="buscar-campo">
                  <span className="buscar-rotulo">Quantas?</span>
                  <select
                    value={quantidade}
                    disabled={travado}
                    onChange={(e) => setQuantidade(Number(e.target.value) as Quantidade)}
                    aria-invalid={Boolean(erros.quantidade) || undefined}
                    aria-describedby={erros.quantidade ? `${idBase}-quantidade` : undefined}
                    className="campo"
                  >
                    {QUANTIDADES.map((opcao) => (
                      <option key={opcao} value={opcao}>{opcao}</option>
                    ))}
                  </select>
                  {erros.quantidade && (
                    <span id={`${idBase}-quantidade`} role="alert" className="buscar-erro">{erros.quantidade}</span>
                  )}
                </label>

                <button type="submit" disabled={travado} className="botao-principal buscar-enviar">
                  Buscar empresas
                </button>
              </div>
            </form>

            <div className="buscar-sugestoes" role="group" aria-label="Sugestões de ramo">
              {SUGESTOES.map((sugestao) => (
                <button
                  key={sugestao}
                  type="button"
                  disabled={travado}
                  aria-pressed={ramoComparavel === sugestao.toLocaleLowerCase('pt-BR')}
                  onClick={() => escolherSugestao(sugestao)}
                  className="buscar-sugestao"
                >
                  {sugestao}
                </button>
              ))}
            </div>
          </>
        )}

        {fase.tipo === 'achou' && (() => {
          const indice = Math.max(0, fase.leads.findIndex((lead) => lead.id === fase.atual))
          const empresa = fase.leads[indice]
          const motivo = motivoCurto(empresa)
          const temMensagem = Boolean(empresa.mensagem.trim())
          const anterior = fase.leads[indice - 1]
          const proxima = fase.leads[indice + 1]

          return (
            <>
              <div className="buscar-topo-achou">
                <p role="status" className="buscar-apoio">
                  {fase.leads.length === 1
                    ? `Achei 1 empresa em ${fase.cidade}.`
                    : `Achei ${fase.leads.length} empresas em ${fase.cidade}.`}
                </p>
                <button type="button" onClick={buscarDeNovo} className="botao">
                  Buscar de novo
                </button>
              </div>

              {fase.aviso && (
                <p role="status" className="buscar-aviso">{fase.aviso}</p>
              )}

              <div key={empresa.id} className="buscar-legenda">
                <h1 ref={tituloAchou} tabIndex={-1} className="buscar-titulo">
                  {empresa.nome}
                </h1>
                <div className="buscar-nota">
                  <span className="plaquinha" data-classificacao={empresa.classificacao} aria-hidden="true">
                    {empresa.nota}
                  </span>
                  <p className="buscar-motivo">
                    <strong className="buscar-conselho">
                      Nota {empresa.nota}. {NOME_CLASSIFICACAO[empresa.classificacao]}, {CONSELHO[empresa.classificacao]}.
                    </strong>
                    {motivo ? ` ${motivo}` : ''}
                  </p>
                </div>
              </div>

              <div className="buscar-acoes">
                <Link
                  to={`/leads?lead=${encodeURIComponent(empresa.id)}`}
                  state={temMensagem ? undefined : { escrever: true }}
                  className="botao-principal"
                >
                  {temMensagem ? 'Ver a mensagem' : 'Escrever a mensagem'}
                </Link>
                <Link to="/leads" className="botao">
                  Ver todas
                </Link>

                <div className="buscar-paginacao">
                  <button
                    type="button"
                    className="botao buscar-seta"
                    aria-label="Empresa anterior"
                    disabled={!anterior}
                    onClick={() => anterior && escolherLoja(anterior.id)}
                  >
                    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="m14.5 6.5-5.5 5.5 5.5 5.5" />
                    </svg>
                  </button>
                  <span className="buscar-posicao" aria-live="polite">
                    {indice + 1} de {fase.leads.length}
                  </span>
                  <button
                    type="button"
                    className="botao buscar-seta"
                    aria-label="Próxima empresa"
                    disabled={!proxima}
                    onClick={() => proxima && escolherLoja(proxima.id)}
                  >
                    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="m9.5 6.5 5.5 5.5-5.5 5.5" />
                    </svg>
                  </button>
                </div>
              </div>
            </>
          )
        })()}

        {fase.tipo === 'nada' && (
          <>
            <div role="status" className="grid gap-2">
              <h1 className="buscar-titulo">
                Não achei nenhuma empresa desse tipo em {fase.cidade}.
              </h1>
              <p className="buscar-apoio">
                No mapa ela pode ter outro nome. Tente uma palavra parecida ou uma cidade vizinha.
              </p>
            </div>
            <div className="buscar-acoes">
              <button type="button" onClick={buscarDeNovo} className="botao-principal">
                Buscar de novo
              </button>
            </div>
          </>
        )}

        {fase.tipo === 'falhou' && (
          <>
            <div role="alert" className="grid gap-2">
              <h1 className="buscar-titulo">{fase.mensagem}</h1>
              <p className="buscar-apoio">O que você digitou continua aqui.</p>
            </div>
            <div className="buscar-acoes">
              <button type="button" onClick={() => void executarBusca()} className="botao-principal">
                Tentar de novo
              </button>
              <button type="button" onClick={buscarDeNovo} className="botao">
                Buscar de novo
              </button>
            </div>
          </>
        )}
      </section>

      <div className="buscar-palco">
        <Rua
          cena={cena}
          enquadramento="palco"
          aoEscolher={fase.tipo === 'achou' ? escolherLoja : undefined}
        />
      </div>
    </div>
  )
}
