import { useEffect, useLayoutEffect, useRef, useSyncExternalStore, type ReactNode } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router'
import { escolherLead, type Lead } from '../lib/leads'
import { FichaLead } from './FichaLead'
import { ListaLeads } from './ListaLeads'

const consulta = () => window.matchMedia('(min-width: 1024px)')
function observarLargura(avisar: () => void) {
  const media = consulta()
  media.addEventListener('change', avisar)
  return () => media.removeEventListener('change', avisar)
}

export function MesaLeads({ leads, aoAtualizar, cabecalho, barra, rodape, selecionados, aoMarcar, marcacaoBloqueada }: {
  leads: Lead[]
  aoAtualizar: (lead: Lead) => void
  cabecalho: (confirmar: () => boolean) => ReactNode
  barra?: (confirmar: () => boolean) => ReactNode
  rodape?: (confirmar: () => boolean) => ReactNode
  selecionados?: Set<string>
  aoMarcar?: (id: string) => void
  marcacaoBloqueada?: boolean
}) {
  const computador = useSyncExternalStore(observarLargura, () => consulta().matches)
  const [params, setParams] = useSearchParams()
  const local = useLocation()
  const navegar = useNavigate()
  const lead = escolherLead(leads, params.get('lead'), computador)
  const fichaMovel = Boolean(lead && !computador)
  const alterado = useRef(false)
  const retorno = useRef<{ id: string; y: number } | null>(null)
  const lista = useRef<HTMLDivElement>(null)
  const ficha = useRef<HTMLElement>(null)
  const focarFicha = useRef(false)

  function confirmar() {
    return !alterado.current || window.confirm('Descartar as alterações ainda não salvas?')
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
      if (!alterado.current) return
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

  // Pelo teclado, abrir leva o foco para a ficha: senão seria preciso passar pela lista inteira.
  function abrir(id: string, teclado: boolean) {
    if (id === lead?.id) {
      if (teclado) ficha.current?.focus({ preventScroll: true })
      return
    }
    if (!confirmar()) return
    focarFicha.current = teclado
    if (!computador) retorno.current = { id, y: window.scrollY }
    const novos = new URLSearchParams(params)
    novos.set('lead', id)
    setParams(novos, { replace: computador, state: { veioDaLista: !computador } })
  }

  function voltar() {
    if (local.state?.veioDaLista) {
      navegar(-1)
    } else if (confirmar()) {
      const novos = new URLSearchParams(params)
      novos.delete('lead')
      setParams(novos, { replace: true })
    }
  }

  function focarLista() {
    lista.current?.querySelector<HTMLElement>('.linha-atual [data-lead]')?.focus()
  }

  return (
    <>
      <div hidden={fichaMovel}>{cabecalho(confirmar)}</div>
      <div className={lead ? 'mesa-leads' : undefined}>
        <div ref={lista} hidden={fichaMovel} className="min-w-0">
          {barra?.(confirmar)}
          {leads.length > 0 && <ListaLeads leads={leads} atual={lead?.id} aoAbrir={abrir}
            selecionados={selecionados} aoMarcar={aoMarcar} marcacaoBloqueada={marcacaoBloqueada} />}
          {rodape?.(confirmar)}
        </div>
        {lead && (
          <section ref={ficha} tabIndex={-1} aria-label={lead.nome} className="ficha-lead">
            {fichaMovel && <button type="button" className="vidro botao-voltar" onClick={voltar}>Voltar para a lista</button>}
            {!fichaMovel && <button type="button" className="botao sr-only focus:not-sr-only focus:mb-3" onClick={focarLista}>Voltar para a lista</button>}
            <FichaLead key={lead.id} lead={lead} aoAtualizar={aoAtualizar} tituloPrincipal={fichaMovel} alterado={alterado} />
          </section>
        )}
      </div>
    </>
  )
}
