import type { CSSProperties } from 'react'
import { Link, matchPath } from 'react-router'
import { useLente } from '../lib/lente'

const itens = [
  { para: '/buscar', nome: 'Buscar', icone: <><circle cx="10.5" cy="10.5" r="5.5" /><path d="m15 15 4 4" /></> },
  { para: '/leads', nome: 'Empresas', icone: <><path d="M4.5 10V19h15v-9" /><path d="M3.5 6.5 5 4h14l1.5 2.5a2.8 2.8 0 0 1-5.6.8 2.9 2.9 0 0 1-5.8 0 2.8 2.8 0 0 1-5.6-.8Z" /><path d="M10 19v-5h4v5" /></> },
  { para: '/perfil', nome: 'Conta', icone: <><circle cx="12" cy="8" r="3.25" /><path d="M5.5 19v-1a4 4 0 0 1 4-4h5a4 4 0 0 1 4 4v1" /></> },
]

export function Dock({ pathname, naConta, direcao }: { pathname: string; naConta: boolean; direcao: number }) {
  const naBusca = Boolean(matchPath('/buscar', pathname) || matchPath('/polos', pathname))
  const atual = itens.findIndex(({ para }) =>
    para === '/perfil' ? naConta : para === '/buscar' ? naBusca : matchPath(para, pathname),
  )

  return (
    <nav ref={useLente()} id="dock-app" className="dock" data-flutua data-direcao={direcao} aria-label="Navegação principal">
      <ul className="dock-itens" style={{ '--item': atual } as CSSProperties}>
        <li className="dock-marca" aria-hidden="true" hidden={atual < 0} />
        {itens.map(({ para, nome, icone }, indice) => (
          <li className="dock-item" key={para}>
            <Link to={para} aria-current={atual === indice ? (matchPath(para, pathname) ? 'page' : 'true') : undefined}>
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
                {icone}
              </svg>
              <span>{nome}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}
