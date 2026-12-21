import type { ReactNode } from 'react'
import { matchPath, NavLink, useLocation } from 'react-router'
import { supabase } from '../lib/supabase'
import { BotaoTema } from './BotaoTema'
import { Dock } from './Dock'
import { Vidro } from './Vidro'

const abas = [
  { para: '/integracao', nome: 'Conexão' },
  { para: '/crm-teste', nome: 'CRM de teste' },
  { para: '/api', nome: 'API' },
]

export function Layout({ anonimo, email, children }: { anonimo: boolean; email: string; children: ReactNode }) {
  const { pathname } = useLocation()
  const naIntegracao = abas.some(({ para }) => matchPath(para, pathname))

  return (
    <div className="min-h-screen">
      {anonimo && (
        <div className="bg-amber-100 px-4 py-2 text-center text-sm text-amber-900">
          Você está na demonstração. Os dados são de exemplo e somem em 24 h.
        </div>
      )}
      <header className="cabecalho-app">
        <Vidro className="flex items-center justify-between gap-4 py-1 pr-3 pl-5">
          <span className="marca">LeadRanker</span>
          <div className="flex min-w-0 items-center gap-3 text-sm">
            <BotaoTema />
            <span className="truncate">{anonimo || !email ? 'Visitante' : email}</span>
            <button data-sair onClick={() => supabase.auth.signOut()} className="alvo-link shrink-0 px-1 underline">
              Sair
            </button>
          </div>
        </Vidro>
      </header>
      <Dock pathname={pathname} naIntegracao={naIntegracao} />
      <main
        className="conteudo-app mx-auto max-w-[1240px] px-4 pt-4 sm:px-8 sm:pt-8"
        onFocus={({ target }) => {
          // Só para quem anda pelo teclado: num clique de mouse, rolar faria perder o clique.
          if (!target.matches(':focus-visible')) return
          const campo = target.getBoundingClientRect()
          const tampado = [...document.querySelectorAll('.dock, .cabecalho-app, .barra-lista, .botao-voltar')].some((peca) => {
            if (peca.contains(target)) return false
            const p = peca.getBoundingClientRect()
            return campo.bottom > p.top && campo.top < p.bottom && campo.right > p.left && campo.left < p.right
          })
          if (tampado) target.scrollIntoView({ block: 'center', inline: 'nearest' })
        }}
      >
        {naIntegracao && (
          <nav aria-label="Integração" className="abas-integracao">
            {abas.map(({ para, nome }) => <NavLink key={para} to={para} end>{nome}</NavLink>)}
          </nav>
        )}
        {children}
      </main>
    </div>
  )
}
