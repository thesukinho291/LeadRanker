import type { ReactNode } from 'react'
import { NavLink } from 'react-router'
import { supabase } from '../lib/supabase'

const telas = [
  { para: '/buscar', nome: 'Buscar' },
  { para: '/leads', nome: 'Leads' },
  { para: '/integracao', nome: 'Integração' },
  { para: '/crm-teste', nome: 'CRM de teste' },
  { para: '/api', nome: 'API' },
  { para: '/perfil', nome: 'Meu perfil' },
]

export function Layout({ anonimo, email, children }: { anonimo: boolean; email: string; children: ReactNode }) {
  return (
    <div className="min-h-screen">
      {anonimo && (
        <div className="bg-amber-100 px-4 py-2 text-center text-sm text-amber-900">
          Você está na demonstração. Os dados são de exemplo e somem em 24 h.
        </div>
      )}
      <div className="sm:flex">
        {/* No celular o menu fica em cima, numa linha que rola para o lado; no computador, na lateral. */}
        <nav className="border-b border-stone-200 bg-white p-4 sm:flex sm:min-h-screen sm:w-52 sm:shrink-0 sm:flex-col sm:border-r sm:border-b-0">
          <span className="px-2 text-base font-semibold">LeadRanker</span>
          <ul className="mt-3 flex gap-1 overflow-x-auto sm:mt-6 sm:block sm:space-y-1">
            {telas.map((t) => (
              <li key={t.para}>
                <NavLink
                  to={t.para}
                  className={({ isActive }) =>
                    `block rounded-md px-2 py-1.5 text-sm whitespace-nowrap ${isActive ? 'bg-stone-900 text-white' : 'text-stone-700 hover:bg-stone-100'}`
                  }
                >
                  {t.nome}
                </NavLink>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex items-center justify-between gap-3 px-2 text-xs text-stone-500 sm:mt-auto sm:block">
            <p className="truncate">{anonimo ? 'Visitante' : email}</p>
            <button onClick={() => supabase.auth.signOut()} className="shrink-0 underline hover:text-stone-800 sm:mt-1">
              Sair
            </button>
          </div>
        </nav>
        <main className="min-w-0 flex-1 p-4 sm:p-8">{children}</main>
      </div>
    </div>
  )
}
