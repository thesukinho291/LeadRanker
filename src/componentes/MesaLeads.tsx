import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type ReactNode,
} from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router'
import { escolherLead, proximaParaFalar, type Lead } from '../lib/leads'
import { esquecerRascunho, lerRascunho, temRascunho } from '../lib/rascunhos'
import { Fachada } from './Fachada'
import { FichaLead } from './FichaLead'
import { ListaLeads } from './ListaLeads'

const consulta = () => window.matchMedia('(min-width: 1024px)')
function observarLargura(avisar: () => void) {
  const media = consulta()
  media.addEventListener('change', avisar)
  return () => media.removeEventListener('change', avisar)
}

type EstadoRota = { veioDaLista?: boolean; escrever?: boolean | string } | null

export type AcoesMesa = {
  confirmar: () => boolean
  pedirExclusao: (ids: string[]) => Promise<void>
  limparLeadUrl: () => void
}

export function MesaLeads({
  leads,
  aguardandoLeadUrl,
  esmaecida,
  balancando,
  aoBalancar,
  aoAtualizar,
  aoExcluir,
  aoNaoSalvar,
  cabecalho,
  corpoLista,
  rodape,
  selecionados,
  aoMarcar,
  marcacaoBloqueada,
}: {
  leads: Lead[]
  aguardandoLeadUrl?: boolean
  esmaecida?: boolean
  balancando?: string | null
  aoBalancar: (id: string | null) => void
  aoAtualizar: (lead: Lead, campos?: (keyof Lead)[]) => void
  aoExcluir: (ids: string[]) => Promise<string[] | undefined>
  aoNaoSalvar: (lead: Lead) => void
  cabecalho: (acoes: AcoesMesa) => ReactNode
  corpoLista?: ReactNode
  rodape?: (confirmar: () => boolean) => ReactNode
  selecionados?: Set<string>
  aoMarcar?: (id: string) => void
  marcacaoBloqueada?: boolean
}) {
  const computador = useSyncExternalStore(observarLargura, () => consulta().matches)
  const [params, setParams] = useSearchParams()
  const local = useLocation()
  const navegar = useNavigate()
  const estadoRota = (local.state as EstadoRota) ?? null
  const leadParam = params.get('lead')

  // Se ?lead=ID ainda está sendo buscado fora da página, espera antes de abrir a primeira da lista.
  const lead = aguardandoLeadUrl
    ? leads.find((item) => item.id === leadParam)
    : escolherLead(leads, leadParam, computador)
  const fichaMovel = Boolean(lead && !computador)

  const alterado = useRef(false)
  const retorno = useRef<{ id: string; y: number } | null>(null)
  const lista = useRef<HTMLDivElement>(null)
  const ficha = useRef<HTMLElement>(null)
  const focarFicha = useRef(false)
  const aberta = useRef<string | undefined>(undefined)

  const [idEscrever, setIdEscrever] = useState<string | null>(null)
  const [troca, setTroca] = useState<{ id: string; direcao: number } | null>(null)

  const pedidoEscrever = Boolean(estadoRota?.escrever) && Boolean(lead) && (
    typeof estadoRota?.escrever === 'string'
      ? estadoRota.escrever === lead?.id
      : !leadParam || lead?.id === leadParam
  )
  if (pedidoEscrever && lead && idEscrever !== lead.id) {
    setIdEscrever(lead.id)
  }

  useEffect(() => {
    if (!estadoRota?.escrever || !idEscrever) return
    const proximoEstado = estadoRota.veioDaLista ? { veioDaLista: true } : null
    navegar({ pathname: local.pathname, search: local.search }, { replace: true, state: proximoEstado })
  }, [estadoRota, idEscrever, local.pathname, local.search, navegar])

  useLayoutEffect(() => {
    aberta.current = lead?.id
  }, [lead?.id])

  const aceitaDescartar = () => !alterado.current || window.confirm('Descartar as alterações ainda não salvas?')

  /** Antes de sair da empresa aberta. Se a pessoa descartar, o texto que não salvou não volta depois. */
  function confirmar() {
    if (!aceitaDescartar()) return false
    if (aberta.current && lerRascunho(aberta.current)?.falhou) esquecerRascunho(aberta.current)
    return true
  }

  useEffect(() => {
    const indice = window.history.state?.idx
    let restaurando = false
    function aoVoltar(evento: PopStateEvent) {
      // BrowserRouter recebe o evento depois desta fase. Se cancelar, restaura a entrada atual.
      if (restaurando) {
        restaurando = false
        evento.stopImmediatePropagation()
        return
      }
      const destino = evento.state?.idx
      if (!Number.isInteger(indice) || !Number.isInteger(destino) || indice === destino || confirmar()) return
      evento.stopImmediatePropagation()
      restaurando = true
      window.history.go(indice - destino)
    }
    function aoSair(evento: BeforeUnloadEvent) {
      // Fechar a página corta o salvamento no meio, então aqui o que está a caminho também conta.
      if (!alterado.current && !temRascunho()) return
      evento.preventDefault()
      evento.returnValue = ''
    }
    // Menu, links e Sair trocam de tela sem avisar o navegador: a pergunta tem de vir antes do clique.
    function aoClicar(evento: MouseEvent) {
      const alvo = evento.target instanceof Element && evento.target.closest('a[href]:not([target]), [data-sair]')
      if (!alvo || evento.ctrlKey || evento.metaKey || evento.shiftKey) return
      if (/^(tel|mailto):/.test(alvo.getAttribute('href') ?? '') || confirmar()) return
      evento.preventDefault()
      evento.stopPropagation()
    }
    window.addEventListener('popstate', aoVoltar, true)
    document.addEventListener('click', aoClicar, true)
    window.addEventListener('beforeunload', aoSair)
    return () => {
      window.removeEventListener('popstate', aoVoltar, true)
      document.removeEventListener('click', aoClicar, true)
      window.removeEventListener('beforeunload', aoSair)
    }
  }, [local.key])

  useLayoutEffect(() => {
    if (fichaMovel) {
      ficha.current?.focus({ preventScroll: true })
      window.scrollTo(0, 0)
    } else if (retorno.current) {
      const { id, y } = retorno.current
      lista.current?.querySelector<HTMLElement>(`[data-lead="${CSS.escape(id)}"]`)?.focus({ preventScroll: true })
      window.scrollTo(0, y)
      retorno.current = null
    }
    if (computador && ficha.current) {
      ficha.current.scrollTop = 0
      if (focarFicha.current) ficha.current.focus({ preventScroll: true })
    }
    focarFicha.current = false
  }, [computador, fichaMovel, lead?.id])

  function abrir(id: string, teclado: boolean) {
    if (id === lead?.id) {
      aoBalancar(id)
      if (teclado) ficha.current?.focus({ preventScroll: true })
      return
    }
    if (!confirmar()) return
    alterado.current = false
    if (lead) {
      const antes = leads.findIndex((item) => item.id === lead.id)
      const depois = leads.findIndex((item) => item.id === id)
      setTroca({ id, direcao: depois >= antes ? 1 : -1 })
    }
    aoBalancar(id)
    setIdEscrever(null)
    focarFicha.current = teclado

    const novos = new URLSearchParams(params)
    novos.set('lead', id)

    if (!computador) {
      if (!fichaMovel) {
        retorno.current = { id, y: window.scrollY }
        setParams(novos, { replace: false, state: { veioDaLista: true } })
      } else {
        if (retorno.current) retorno.current = { id, y: retorno.current.y }
        setParams(novos, { replace: true, state: estadoRota?.veioDaLista ? { veioDaLista: true } : null })
      }
      return
    }

    setParams(novos, { replace: true })
  }

  function voltar() {
    if (!confirmar()) return
    alterado.current = false
    if (estadoRota?.veioDaLista) {
      navegar(-1)
    } else {
      const novos = new URLSearchParams(params)
      novos.delete('lead')
      setParams(novos, { replace: true })
    }
  }

  function limparLeadUrl() {
    setTroca(null)
    setIdEscrever(null)
    if (!params.has('lead')) return
    const novos = new URLSearchParams(params)
    novos.delete('lead')
    setParams(novos, { replace: true })
  }

  async function pedirExclusao(ids: string[]) {
    // Ainda pode desistir na janela de excluir: só esquece o texto depois.
    if (ids.length === 0 || !aceitaDescartar()) return
    const listaAntes = leads
    const abertoAntes = lead
    const excluidos = await aoExcluir(ids)
    if (!excluidos || excluidos.length === 0) return

    const removidos = new Set(excluidos)
    for (const id of excluidos) esquecerRascunho(id)
    if (!abertoAntes || !removidos.has(abertoAntes.id)) return
    alterado.current = false

    const indice = listaAntes.findIndex((item) => item.id === abertoAntes.id)
    const vizinha =
      listaAntes.slice(indice + 1).find((item) => !removidos.has(item.id)) ??
      [...listaAntes.slice(0, Math.max(0, indice))].reverse().find((item) => !removidos.has(item.id))

    if (computador) {
      focarFicha.current = true
      const novos = new URLSearchParams(params)
      if (vizinha) novos.set('lead', vizinha.id)
      else novos.delete('lead')
      setParams(novos, { replace: true })
      return
    }

    if (retorno.current && removidos.has(retorno.current.id)) {
      retorno.current = vizinha ? { id: vizinha.id, y: retorno.current.y } : null
    }
    if (estadoRota?.veioDaLista) {
      navegar(-1)
    } else {
      const novos = new URLSearchParams(params)
      novos.delete('lead')
      setParams(novos, { replace: true })
    }
  }

  function focarLista() {
    lista.current?.querySelector<HTMLElement>('.linha-atual [data-lead]')?.focus()
  }

  return (
    <div className="mesa-leads">
      <div ref={lista} hidden={fichaMovel} className="min-w-0">
        {cabecalho({ confirmar, pedirExclusao, limparLeadUrl })}
        {corpoLista}
        {leads.length > 0 && (
          <ListaLeads
            leads={leads}
            atual={lead?.id}
            esmaecida={esmaecida}
            balancando={balancando}
            aoFimBalanco={() => aoBalancar(null)}
            aoAbrir={abrir}
            selecionados={selecionados}
            aoMarcar={aoMarcar}
            marcacaoBloqueada={marcacaoBloqueada}
          />
        )}
        {rodape?.(confirmar)}
      </div>
      {lead && (
        <section
          ref={ficha}
          tabIndex={-1}
          aria-label={lead.nome}
          data-flutua={!fichaMovel || undefined}
          className={fichaMovel ? 'ficha-lead ficha-movel' : 'ficha-lead'}
        >
          {!fichaMovel && (
            <button type="button" className="botao sr-only focus:not-sr-only focus:mb-3" onClick={focarLista}>
              Voltar para a lista
            </button>
          )}
          <Fachada leads={leads} atual={lead} movel={fichaMovel} aoIr={(id) => abrir(id, false)} aoVoltar={voltar} />
          <div
            key={lead.id}
            className="ficha-troca"
            data-trocou={troca?.id === lead.id || undefined}
            style={troca?.id === lead.id ? ({ '--troca-de': `${troca.direcao * 14}px` } as CSSProperties) : undefined}
          >
            <FichaLead
              key={lead.id}
              lead={lead}
              proxima={proximaParaFalar(leads, lead.id)}
              aoAtualizar={aoAtualizar}
              aoIr={(id) => abrir(id, true)}
              aoNaoSalvar={(alvo) => {
                // Se a pessoa já voltou para ela, a própria ficha mostra "Não salvou".
                if (alvo.id !== aberta.current) aoNaoSalvar(alvo)
              }}
              aoExcluir={(alvo) => {
                void pedirExclusao([alvo.id])
              }}
              tituloPrincipal={fichaMovel}
              alterado={alterado}
              escrever={idEscrever === lead.id}
            />
          </div>
        </section>
      )}
    </div>
  )
}
