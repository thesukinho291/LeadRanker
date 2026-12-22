import { useState, type CSSProperties, type ReactNode } from 'react'
import { Link, matchPath, NavLink, useLocation } from 'react-router'
import { supabase } from '../lib/supabase'
import { BotaoTema } from './BotaoTema'
import { Dock } from './Dock'

const abas = [
  { para: '/perfil', nome: 'Meus dados' },
  { para: '/integracao', nome: 'CRM' },
  { para: '/crm-teste', nome: 'CRM de teste' },
  { para: '/chaves', nome: 'API' },
]

// A ordem das telas, da esquerda para a direita. Serve para a tela nova entrar pelo lado certo.
const ORDEM = ['/buscar', '/polos', '/leads', ...abas.map((aba) => aba.para)]

function useDirecao(pathname: string) {
  const lugar = ORDEM.indexOf(pathname)
  const [estado, setEstado] = useState({ lugar, direcao: 0 })
  if (estado.lugar !== lugar) setEstado({ lugar, direcao: estado.lugar < 0 ? 0 : Math.sign(lugar - estado.lugar) })
  return estado.direcao
}

export function Layout({ anonimo, email, children }: { anonimo: boolean; email: string; children: ReactNode }) {
  const { pathname } = useLocation()
  const naConta = abas.some(({ para }) => matchPath(para, pathname))
  const direcao = useDirecao(pathname)

  return (
    <div className="app">
      <header className="topo-app">
        <Link to="/" className="marca">LeadRanker</Link>
        {anonimo && <p className="topo-demo">Demonstração com dados de exemplo. Some em 24 horas.</p>}
        <div className="topo-acoes">
          <BotaoTema />
          {!anonimo && email && <span className="topo-email">{email}</span>}
          <button data-sair onClick={() => supabase.auth.signOut()} className="alvo-link px-2 underline">Sair</button>
        </div>
      </header>
      <Dock pathname={pathname} naConta={naConta} direcao={direcao} />
      <main
        className="conteudo-app"
        data-larga={pathname === '/buscar' || undefined}
        onFocus={({ target }) => {
          // Só para quem anda pelo teclado: num clique de mouse, rolar faria perder o clique.
          // Título e ficha (tabindex -1) recebem o foco pelo código e são maiores que o vão livre.
          if (!target.matches(':focus-visible') || target.tabIndex < 0) return
          const campo = target.getBoundingClientRect()
          const tampado = [...document.querySelectorAll('[data-flutua]')].some((peca) => {
            if (peca.contains(target)) return false
            const p = peca.getBoundingClientRect()
            return campo.bottom > p.top && campo.top < p.bottom && campo.right > p.left && campo.left < p.right
          })
          if (tampado) target.scrollIntoView({ block: 'center', inline: 'nearest' })
        }}
      >
        {naConta && (
          <nav aria-label="Conta" className="abas">
            {abas.map(({ para, nome }) => <NavLink key={para} to={para} end>{nome}</NavLink>)}
          </nav>
        )}
        <div key={pathname} className="tela" style={{ '--de': `${direcao * 28}px` } as CSSProperties}>
          {children}
        </div>
      </main>
    </div>
  )
}
