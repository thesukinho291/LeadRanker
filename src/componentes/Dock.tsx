import { Link, matchPath } from 'react-router'
import { useLente } from '../lib/lente'

const itens = [
  { para: '/buscar', nome: 'Buscar', icone: <><circle cx="10.5" cy="10.5" r="5.5" /><path d="m15 15 4 4" /></> },
  { para: '/leads', nome: 'Leads', icone: <><rect x="5" y="4" width="14" height="16" rx="2" /><path d="M9 9h6m-6 3h6m-6 3h4" /></> },
  { para: '/integracao', nome: 'Integração', icone: <><circle cx="6" cy="12" r="2.5" /><circle cx="17.5" cy="6.5" r="2.5" /><circle cx="17.5" cy="17.5" r="2.5" /><path d="m8.3 10.9 6.9-3.3m-6.9 5.5 6.9 3.3" /></> },
  { para: '/perfil', nome: 'Perfil', icone: <><circle cx="12" cy="8" r="3.25" /><path d="M5.5 19v-1a4 4 0 0 1 4-4h5a4 4 0 0 1 4 4v1" /></> },
]

export function Dock({ pathname, naIntegracao }: { pathname: string; naIntegracao: boolean }) {
  const atual = itens.findIndex(({ para }) => para === '/integracao' ? naIntegracao : matchPath(para, pathname))

  return (
    <nav ref={useLente()} id="dock-app" className="dock" aria-label="Navegação principal">
      <ul className="dock-itens">
        <li
          className="dock-marca"
          aria-hidden="true"
          hidden={atual < 0}
          style={{ transform: `translateX(${atual * 100}%)` }}
        />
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
