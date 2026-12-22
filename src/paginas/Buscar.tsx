// Tela Buscar: fala em cima e o palco da rua de ponta a ponta embaixo.
import { useCallback, useEffect, useId, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Rua } from '../componentes/Rua'
import { SetasDaRua } from '../componentes/SetasDaRua'
import { api, ErroApi } from '../lib/api'
import {
  camposVazios,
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
import { lerBuscaDaUrl } from '../lib/polos'
import type { CenaDaRua } from '../rua/contrato'
import '../estilos/buscar.css'

type Perfil = {
  nome: string
  empresa: string
  oferta: string
  cidade: string
  exemplosTexto: string
}

type PedidoBusca = {
  ramo: string
  cidade: string
  quantidade: Quantidade
  novas?: boolean
}

type Fase =
  | { tipo: 'pronta' }
  | { tipo: 'procurando'; ramo: string; cidade: string; devagar: boolean }
  | {
      tipo: 'achou'
      leads: Lead[]
      atual: string
      andou: boolean
      ramo: string
      cidade: string
      quantidade: Quantidade
      restantes: number
      aviso?: string
    }
  | { tipo: 'nada'; ramo: string; cidade: string; novas?: boolean }
  | { tipo: 'falhou'; mensagem: string; pedido?: PedidoBusca }

type CampoFoco = 'oferta' | 'nome' | 'nicho' | 'cidade'
const ORDEM_FOCO: CampoFoco[] = ['oferta', 'nome', 'nicho', 'cidade']

const DURACAO_MINIMA_PROCURANDO = 1200
const AVISO_DEMORA_MS = 20_000
const ERRO_REDE = 'Não consegui falar com o LeadRanker. Confira sua internet e tente de novo.'
const comoErroApi = (erro: unknown) => (erro instanceof ErroApi ? erro : new ErroApi(0, 'rede', ERRO_REDE))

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

const contarEmpresas = (quantas: number, cidade: string) =>
  `Achei ${quantas === 1 ? '1 empresa' : `${quantas} empresas`} em ${cidade}.`

/** Rótulo, campo e uma linha embaixo: o erro, se houver, ou a dica. */
function Campo({ id, rotulo, dica, erro, largo, children }: {
  id: string
  rotulo: string
  dica?: string
  erro?: string
  largo?: boolean
  children: ReactNode
}) {
  return (
    <div className={largo ? 'buscar-campo buscar-campo-largo' : 'buscar-campo'}>
      <label htmlFor={id} className="buscar-rotulo">{rotulo}</label>
      {children}
      {erro ? (
        <p id={`${id}-nota`} role="alert" className="buscar-erro">{erro}</p>
      ) : dica ? (
        <p id={`${id}-nota`} className="buscar-dica">{dica}</p>
      ) : null}
    </div>
  )
}

export function Buscar({ anonimo = false, nomeDoLogin = '' }: { anonimo?: boolean; nomeDoLogin?: string }) {
  const idBase = useId()
  const [params, setParams] = useSearchParams()
  const [iniciais] = useState(() => {
    const daUrl = lerBuscaDaUrl(params)
    const texto = lerTextoGuardado()
    const base = valoresIniciais(texto, anonimo)
    if (daUrl) {
      return {
        ...base,
        ramo: daUrl.ramo,
        cidade: daUrl.cidade,
        exemplo: false,
        tinhaGuardada: true,
        veioDaUrl: true,
      }
    }
    return { ...base, tinhaGuardada: lerUltimaBusca(texto) !== null, veioDaUrl: false }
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

  const campos = {
    oferta: useRef<HTMLInputElement>(null),
    nome: useRef<HTMLInputElement>(null),
    nicho: useRef<HTMLInputElement>(null),
    cidade: useRef<HTMLInputElement>(null),
  }
  const camposRef = useRef(campos)
  const botaoBuscar = useRef<HTMLButtonElement>(null)
  const titulo = useRef<HTMLHeadingElement>(null)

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

  // Veio de um polo: os campos já estão prontos, então o foco vai direto ao botão de buscar.
  // A URL é limpa para o botão voltar não trazer o polo por cima de uma busca feita depois.
  useEffect(() => {
    if (!iniciais.veioDaUrl) return
    setParams({}, { replace: true })
    botaoBuscar.current?.focus({ preventScroll: true })
  }, [iniciais.veioDaUrl, setParams])

  // Campo com erro: o foco vai para ele. Corrigir o erro não mexe no foco.
  useEffect(() => {
    const alvo = focarCampo.current
    focarCampo.current = null
    if (alvo) camposRef.current[alvo].current?.focus()
  }, [erros])

  // A busca trava os campos e o foco se perde: quando ela termina, ele vai para onde a pessoa continua.
  // Cada falha é um objeto novo: falhar duas vezes seguidas também devolve o foco.
  const momento = fase.tipo === 'falhou' ? fase : fase.tipo
  useEffect(() => {
    if (fase.tipo === 'achou') {
      titulo.current?.focus()
    } else if (fase.tipo === 'falhou') {
      botaoBuscar.current?.focus()
    } else if (fase.tipo === 'nada') {
      // No celular o teclado subiria na frente da explicação.
      if (!window.matchMedia('(pointer: fine)').matches) return titulo.current?.focus()
      camposRef.current.nicho.current?.focus()
      camposRef.current.nicho.current?.select()
    }
  }, [momento])

  const pedeOferta = perfil !== null && !perfil.oferta.trim()
  const pedeNome = perfil !== null && !perfil.nome.trim() && !nomeDoLogin.trim()
  const ofertaDoPerfil = perfil?.oferta.trim().replace(/\.+$/, '') ?? ''
  const travado = fase.tipo === 'procurando' || salvandoPerfil

  function mostrarErros(novos: Record<string, string>) {
    focarCampo.current = ORDEM_FOCO.find((campo) => novos[campo]) ?? null
    setErros(novos)
  }

  function limparErro(campo: string) {
    setErros((atuais) => {
      if (!atuais[campo]) return atuais
      const { [campo]: _, ...resto } = atuais
      return resto
    })
  }

  /** Garante nome e oferta no perfil antes de buscar. Devolve se pode seguir. */
  async function completarPerfil(): Promise<boolean> {
    setSalvandoPerfil(true)
    try {
      const atual = perfil ?? (await api<{ perfil: Perfil }>('GET', '/perfil')).perfil
      if (!vivo.current) return false
      setPerfil(atual)

      const nomeFinal = atual.nome.trim() || nomeDoLogin.trim() || nome.trim()
      const ofertaFinal = atual.oferta.trim() || oferta.trim()
      const vazios = camposVazios({ oferta: ofertaFinal, nome: nomeFinal })
      if (Object.keys(vazios).length > 0) {
        mostrarErros(vazios)
        return false
      }
      if (atual.nome.trim() && atual.oferta.trim()) return true

      const salvo = await api<{ perfil: Perfil }>('PUT', '/perfil', { ...atual, nome: nomeFinal, oferta: ofertaFinal })
      if (!vivo.current) return false
      setPerfil(salvo.perfil)
      return true
    } catch (e) {
      if (!vivo.current) return false
      const erro = comoErroApi(e)
      if (erro.campos?.oferta || erro.campos?.nome) {
        setFase({ tipo: 'pronta' })
        mostrarErros(erro.campos)
      } else {
        setFase({ tipo: 'falhou', mensagem: erro.message })
      }
      return false
    } finally {
      if (vivo.current) setSalvandoPerfil(false)
    }
  }

  async function procurar(pedido?: PedidoBusca) {
    const cidadeLimpa = (pedido?.cidade ?? cidade).trim()
    const ramoLimpo = (pedido?.ramo ?? ramo).trim()
    const quantidadeBusca = pedido?.quantidade ?? quantidade
    const novas = Boolean(pedido?.novas)
    const inicio = Date.now()

    setFase({ tipo: 'procurando', ramo: ramoLimpo, cidade: cidadeLimpa, devagar: false })
    const timerDevagar = agendar(() => {
      setFase((atual) => (atual.tipo === 'procurando' ? { ...atual, devagar: true } : atual))
    }, AVISO_DEMORA_MS)

    const corpo = novas
      ? { cidade: cidadeLimpa, nicho: ramoLimpo, quantidade: quantidadeBusca, novas: true }
      : { cidade: cidadeLimpa, nicho: ramoLimpo, quantidade: quantidadeBusca }

    let resposta: { leads: Lead[]; aviso?: string; restantes?: number } | ErroApi
    try {
      resposta = await api<{ leads: Lead[]; aviso?: string; restantes?: number }>('POST', '/buscas', corpo)
    } catch (e) {
      resposta = comoErroApi(e)
    }
    cancelarTimer(timerDevagar)
    // Fica guardada mesmo se a pessoa já foi para outra tela: as empresas entraram na conta dela.
    if (!(resposta instanceof ErroApi)) {
      gravarTextoGuardado(guardarUltimaBusca({ ramo: ramoLimpo, cidade: cidadeLimpa, quantidade: quantidadeBusca }))
    }
    if (!vivo.current) return
    // Resposta rápida demais: segura um instante para a rua não piscar.
    const restante = DURACAO_MINIMA_PROCURANDO - (Date.now() - inicio)
    if (restante > 0) await esperar(restante)
    if (!vivo.current) return

    if (resposta instanceof ErroApi) {
      const errosDosCampos = resposta.codigo === 'cidade_nao_encontrada' ? { cidade: resposta.message } : resposta.campos
      if (errosDosCampos && (errosDosCampos.cidade || errosDosCampos.nicho || errosDosCampos.quantidade)) {
        setFase({ tipo: 'pronta' })
        mostrarErros(errosDosCampos)
      } else {
        setFase({ tipo: 'falhou', mensagem: resposta.message, pedido })
      }
      return
    }

    setExemplo(false)
    const ordenados = ordenarPorNota(resposta.leads)
    const primeira = escolherPrimeira(ordenados)
    if (!primeira) {
      setFase({ tipo: 'nada', ramo: ramoLimpo, cidade: cidadeLimpa, novas })
      return
    }
    setTotalEmpresas((atual) => Math.max(atual ?? 0, ordenados.length))
    setFase({
      tipo: 'achou',
      leads: ordenados,
      atual: primeira.id,
      andou: false,
      ramo: ramoLimpo,
      cidade: cidadeLimpa,
      quantidade: quantidadeBusca,
      restantes: resposta.restantes ?? 0,
      aviso: resposta.aviso,
    })
  }

  async function aoSubmeter(evento: FormEvent) {
    evento.preventDefault()
    if (enviando.current) return
    const vazios = camposVazios({
      oferta: pedeOferta ? oferta : undefined,
      nome: pedeNome ? nome : undefined,
      nicho: ramo,
      cidade,
    })
    if (Object.keys(vazios).length > 0) return mostrarErros(vazios)

    enviando.current = true
    setErros({})
    try {
      // Falhou ao trazer outras e a pessoa não mudou nada: tentar de novo repete o mesmo pedido.
      const falhado = fase.tipo === 'falhou' ? fase.pedido : undefined
      const mesmo = falhado && falhado.ramo === ramo.trim() && falhado.cidade === cidade.trim() && falhado.quantidade === quantidade
      if (await completarPerfil()) await procurar(mesmo ? falhado : undefined)
    } finally {
      enviando.current = false
    }
  }

  function escolherSugestao(sugestao: string) {
    setRamo(sugestao)
    setExemplo(false)
    limparErro('nicho')
    if (!cidade.trim()) campos.cidade.current?.focus()
  }

  function buscarDeNovo() {
    focarCampo.current = 'nicho'
    setErros({})
    setFase({ tipo: 'pronta' })
  }

  async function trazerOutras() {
    if (enviando.current || fase.tipo !== 'achou') return
    enviando.current = true
    setErros({})
    try {
      await procurar({ ramo: fase.ramo, cidade: fase.cidade, quantidade: fase.quantidade, novas: true })
    } finally {
      enviando.current = false
    }
  }

  const escolherLoja = useCallback((id: string) => {
    setFase((atual) => {
      if (atual.tipo !== 'achou' || atual.atual === id) return atual
      if (!atual.leads.some((lead) => lead.id === id)) return atual
      return { ...atual, atual: id, andou: true }
    })
  }, [])

  const cena = useMemo<CenaDaRua>(() => {
    if (fase.tipo === 'procurando') return { tipo: 'procurando', ramo: fase.ramo, cidade: fase.cidade }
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

  const indice = fase.tipo === 'achou' ? Math.max(0, fase.leads.findIndex((lead) => lead.id === fase.atual)) : 0
  const empresa = fase.tipo === 'achou' ? fase.leads[indice] : undefined
  const ramoComparavel = ramo.trim().toLocaleLowerCase('pt-BR')

  /** O que o leitor de tela fala quando a busca muda de fase. */
  const anuncio =
    fase.tipo === 'procurando'
      ? fase.devagar ? 'Está demorando mais que o normal. Continuo tentando.' : `Procurando em ${fase.cidade}.`
      : fase.tipo === 'achou' && empresa
        ? fase.andou
          ? `${empresa.nome}, nota ${empresa.nota}. ${indice + 1} de ${fase.leads.length}.`
          : contarEmpresas(fase.leads.length, fase.cidade)
        : fase.tipo === 'nada'
          ? fase.novas
            ? `Você já tem todas. O mapa não mostra outras empresas de ${fase.ramo} em ${fase.cidade}. Tente outro ramo ou uma cidade vizinha.`
            : `Não achei nada em ${fase.cidade}.`
          : fase.tipo === 'falhou'
            ? `A busca não terminou. ${fase.mensagem}`
            : ''

  const ligar = (campo: string, temDica = false) => ({
    id: `${idBase}-${campo}`,
    'aria-invalid': Boolean(erros[campo]) || undefined,
    'aria-describedby': erros[campo] || temDica ? `${idBase}-${campo}-nota` : undefined,
    disabled: travado,
    className: 'campo',
  })

  return (
    <div className="buscar">
      <p role="status" className="sr-only">{anuncio}</p>

      <section className={fase.tipo === 'achou' ? 'buscar-fala buscar-fala-achou' : 'buscar-fala'}>
        {fase.tipo === 'achou' && empresa ? (
          <>
            <div className="buscar-topo-achou">
              <p className="buscar-apoio">{contarEmpresas(fase.leads.length, fase.cidade)}</p>
              <div className="buscar-topo-acoes">
                {fase.restantes > 0 && (
                  <button type="button" onClick={trazerOutras} className="botao">
                    Trazer outras
                  </button>
                )}
                <button type="button" onClick={buscarDeNovo} className="botao">
                  Buscar de novo
                </button>
              </div>
            </div>

            {fase.aviso && <p className="buscar-aviso">{fase.aviso}</p>}

            <div key={empresa.id} className="buscar-legenda">
              <h1 ref={titulo} tabIndex={-1} className="buscar-titulo">{empresa.nome}</h1>
              <div className="buscar-nota">
                <span className="plaquinha" data-classificacao={empresa.classificacao} aria-hidden="true">
                  {empresa.nota}
                </span>
                <p className="buscar-motivo">
                  <strong className="buscar-conselho">
                    Nota {empresa.nota}. {NOME_CLASSIFICACAO[empresa.classificacao]}, {CONSELHO[empresa.classificacao]}.
                  </strong>{' '}
                  {motivoCurto(empresa)}
                </p>
              </div>
            </div>

            <div className="buscar-acoes">
              <Link
                to={`/leads?lead=${encodeURIComponent(empresa.id)}`}
                state={empresa.mensagem.trim() ? undefined : { escrever: true }}
                className="botao-principal"
              >
                {empresa.mensagem.trim() ? 'Ver a mensagem' : 'Escrever a mensagem'}
              </Link>
              <Link to="/leads" className="botao">Ver todas</Link>
              <span className="buscar-posicao">{indice + 1} de {fase.leads.length}</span>
            </div>
          </>
        ) : (
          <>
            <h1 ref={titulo} tabIndex={-1} className="buscar-titulo">
              {fase.tipo === 'procurando'
                ? `Procurando em ${fase.cidade}…`
                : fase.tipo === 'nada'
                  ? fase.novas ? 'Você já tem todas.' : `Não achei nada em ${fase.cidade}.`
                  : fase.tipo === 'falhou'
                    ? 'A busca não terminou.'
                    : 'Com quem você quer falar?'}
            </h1>

            <div className="buscar-contexto">
              {fase.tipo === 'procurando' ? (
                <p>
                  {fase.devagar
                    ? 'Está demorando mais que o normal. Continuo tentando.'
                    : 'O mapa costuma responder em 5 a 30 segundos.'}
                </p>
              ) : fase.tipo === 'nada' ? (
                <p>
                  {fase.novas ? (
                    <>
                      O mapa não mostra outras empresas de <strong>{fase.ramo}</strong> em {fase.cidade}. Tente outro ramo ou uma cidade vizinha.
                    </>
                  ) : (
                    <>
                      No mapa, <strong>{fase.ramo}</strong> pode ter outro nome. Tente uma palavra parecida ou uma cidade vizinha.
                    </>
                  )}
                </p>
              ) : fase.tipo === 'falhou' ? (
                <p>{fase.mensagem} O que você digitou continua aqui.</p>
              ) : (
                <>
                  {totalEmpresas === 0 && (
                    <p>Eu procuro no mapa, dou uma nota para cada empresa e escrevo a mensagem. Você só manda.</p>
                  )}
                  {ofertaDoPerfil && (
                    <p>
                      Você vende: <strong>{ofertaDoPerfil}</strong>.{' '}
                      <Link to="/perfil" className="alvo-link underline">Mudar</Link>
                    </p>
                  )}
                  {exemplo && <p>Exemplo já preenchido. É só buscar.</p>}
                </>
              )}
            </div>

            <form onSubmit={aoSubmeter} className="buscar-form" noValidate>
              {(pedeOferta || pedeNome) && (
                <div className="buscar-perfil">
                  {pedeOferta && (
                    <Campo
                      id={`${idBase}-oferta`}
                      rotulo="O que você vende?"
                      dica="Uso isso na nota e na mensagem."
                      erro={erros.oferta}
                    >
                      <input
                        ref={campos.oferta}
                        {...ligar('oferta', true)}
                        value={oferta}
                        maxLength={120}
                        onChange={(e) => {
                          setOferta(e.target.value)
                          limparErro('oferta')
                        }}
                      />
                    </Campo>
                  )}
                  {pedeNome && (
                    <Campo id={`${idBase}-nome`} rotulo="Seu nome" erro={erros.nome}>
                      <input
                        ref={campos.nome}
                        {...ligar('nome')}
                        value={nome}
                        autoComplete="given-name"
                        onChange={(e) => {
                          setNome(e.target.value)
                          limparErro('nome')
                        }}
                      />
                    </Campo>
                  )}
                </div>
              )}

              <div className="buscar-grade">
                <Campo id={`${idBase}-nicho`} rotulo="Que tipo de empresa?" erro={erros.nicho} largo>
                  <input
                    ref={campos.nicho}
                    {...ligar('nicho')}
                    value={ramo}
                    maxLength={60}
                    onChange={(e) => {
                      setRamo(e.target.value)
                      setExemplo(false)
                      limparErro('nicho')
                    }}
                  />
                </Campo>

                <Campo id={`${idBase}-cidade`} rotulo="Em qual cidade?" erro={erros.cidade}>
                  <input
                    ref={campos.cidade}
                    {...ligar('cidade')}
                    value={cidade}
                    onChange={(e) => {
                      editouCidade.current = true
                      setCidade(e.target.value)
                      setExemplo(false)
                      limparErro('cidade')
                    }}
                  />
                </Campo>

                <Campo id={`${idBase}-quantidade`} rotulo="Quantas?" erro={erros.quantidade}>
                  <select
                    {...ligar('quantidade')}
                    value={quantidade}
                    onChange={(e) => {
                      setQuantidade(Number(e.target.value) as Quantidade)
                      limparErro('quantidade')
                    }}
                  >
                    {QUANTIDADES.map((opcao) => (
                      <option key={opcao} value={opcao}>{opcao}</option>
                    ))}
                  </select>
                </Campo>

                <button ref={botaoBuscar} type="submit" disabled={travado} className="botao-principal buscar-enviar">
                  {fase.tipo === 'falhou' ? 'Tentar de novo' : 'Buscar empresas'}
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

            {fase.tipo === 'pronta' && (
              <p className="buscar-apoio">
                Não sabe a cidade?{' '}
                <Link to="/polos" className="alvo-link underline text-[var(--cor-aba)]">
                  Ver os polos da semana
                </Link>
              </p>
            )}
          </>
        )}
      </section>

      <div className="buscar-palco">
        <Rua cena={cena} enquadramento="palco" aoEscolher={fase.tipo === 'achou' ? escolherLoja : undefined} />
        {fase.tipo === 'achou' && fase.leads.length > 1 && (
          <SetasDaRua anterior={fase.leads[indice - 1]} proxima={fase.leads[indice + 1]} aoIr={escolherLoja} />
        )}
      </div>
    </div>
  )
}
