// Tela Polos da semana: cinco cidades para procurar novas empresas, com ramos prontos.
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { api } from '../lib/api'
import {
  formatarInteiro,
  formatarPorcentagem,
  linkBuscaPolo,
  textoConcorrencia,
  textoPeriodo,
  type RespostaPolos,
} from '../lib/polos'
import '../estilos/polos.css'

function EsqueletoPolos() {
  return (
    <>
      <p role="status" className="sr-only">Carregando polos da semana…</p>
      <div aria-hidden="true" className="polos-rota">
        {[0, 1, 2, 3, 4].map((item) => (
          <div key={item} className="polo-esqueleto">
            <div className="polo-esqueleto-topo">
              <span className="polo-esqueleto-barra" style={{ width: '42%' }} />
              <span className="polo-esqueleto-barra" style={{ width: '28%' }} />
            </div>
            <div className="polo-esqueleto-corpo">
              <span className="polo-esqueleto-barra" style={{ width: '58%' }} />
              <span className="polo-esqueleto-barra" style={{ width: '38%' }} />
              <div className="polo-esqueleto-botoes">
                <span className="polo-esqueleto-pilula" />
                <span className="polo-esqueleto-pilula" />
                <span className="polo-esqueleto-pilula" />
              </div>
            </div>
          </div>
        ))}
      </div>
    </>
  )
}

export function Polos({ anonimo = false }: { anonimo?: boolean }) {
  const [dados, setDados] = useState<RespostaPolos | null>(null)
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState('')
  const [recarga, setRecarga] = useState(0)

  useEffect(() => {
    let vivo = true
    setErro('')
    setCarregando(true)
    api<RespostaPolos>('GET', '/polos')
      .then((resposta) => {
        if (!vivo) return
        setDados(resposta)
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
  }, [recarga])

  function tentarDeNovo() {
    setErro('')
    setRecarga((n) => n + 1)
  }

  const periodo = textoPeriodo(dados?.semana)
  const ofertaLimpa = dados?.oferta.trim().replace(/\.+$/, '') ?? ''
  const personalizado = Boolean(dados?.personalizado && ofertaLimpa)
  const lista = dados?.polos.slice(0, 5) ?? []

  return (
    <div className="tela-polos">
      <header className="polos-cabecalho">
        <h1 className="titulo-tela">Onde procurar</h1>
        <p className="polos-apoio">
          {periodo ? `Polos da semana, ${periodo}.` : 'Polos da semana.'}
        </p>
        <div className="polos-oferta">
          {!carregando && !erro && dados && (
            personalizado ? (
              <p>
                Escolhidos para quem vende <strong>{ofertaLimpa}</strong>.{' '}
                <Link to="/perfil" className="alvo-link underline">Mudar</Link>
              </p>
            ) : anonimo ? (
              <p>Exemplo para quem vende <strong>{ofertaLimpa}</strong>.</p>
            ) : ofertaLimpa ? (
              <p>Não consegui escolher pelo que você vende agora. Estas são boas para qualquer negócio. Tente de novo mais tarde.</p>
            ) : (
              <p>
                Diga o que você vende e eu escolho melhor.{' '}
                <Link to="/perfil" className="alvo-link underline">Meus dados</Link>
              </p>
            )
          )}
        </div>
      </header>

      {carregando && <EsqueletoPolos />}

      {!carregando && erro && (
        <div role="alert" className="polos-estado">
          <p className="text-red-700">{erro}</p>
          <button type="button" className="botao" onClick={tentarDeNovo}>
            Tentar de novo
          </button>
        </div>
      )}

      {!carregando && !erro && dados && lista.length === 0 && (
        <div className="polos-estado">
          <p className="titulo-parte">Nenhum polo pronto nesta semana.</p>
          <p className="text-stone-600">
            Você já pode escolher a cidade e o ramo direto na busca.
          </p>
          <Link to="/buscar" className="botao-principal">Buscar empresas</Link>
        </div>
      )}

      {!carregando && !erro && lista.length > 0 && (
        <ol className="polos-rota">
          {lista.map((polo, indice) => {
            const cresceu = formatarPorcentagem(polo.cresceu)
            const concorrencia = textoConcorrencia(polo.concorrencia)
            const ramos = polo.ramos.slice(0, 3)
            const textoAlvos = dados?.personalizado || anonimo
              ? `${formatarInteiro(polo.alvos)} ${polo.alvos === 1 ? 'empresa' : 'empresas'} para ${anonimo ? 'quem vende isso' : 'o que você vende'}`
              : `${formatarInteiro(polo.alvos)} ${polo.alvos === 1 ? 'empresa' : 'empresas'} com telefone`

            return (
              <li key={polo.id} className="polo-placa">
                <div className="polo-topo">
                  <div className="polo-identidade">
                    <span
                      className="plaquinha polo-posicao"
                      data-ordem={indice === 0 ? 'primeiro' : 'comum'}
                      aria-hidden="true"
                    >
                      {indice + 1}
                    </span>
                    <div className="polo-cidade-grupo">
                      <h2 className="polo-cidade">{polo.nome}</h2>
                      {polo.uf.trim() && <span className="polo-uf">{polo.uf.trim()}</span>}
                    </div>
                  </div>
                  {polo.cresceu > 0 && cresceu && (
                    <p className="polo-cresceu">Cresceu {cresceu} em 2 anos</p>
                  )}
                </div>

                <div className="polo-corpo">
                  <div className="polo-sinais">
                    <p className="polo-dado">{textoAlvos}</p>
                    {polo.semSite !== null && polo.semSite > 0 && (
                      <p className="polo-dado-secundario">
                        {formatarInteiro(polo.semSite)} sem site no cadastro
                      </p>
                    )}
                    {concorrencia && polo.concorrencia && (
                      <span className="polo-concorrencia" data-nivel={polo.concorrencia}>
                        {concorrencia}
                      </span>
                    )}
                  </div>

                  {ramos.length > 0 && (
                    <div className="polo-ramos-bloco">
                      <p className="polo-comece">Comece por:</p>
                      <div className="polo-ramos">
                        {ramos.map((ramo) => (
                          <Link
                            key={ramo.chave}
                            to={linkBuscaPolo(ramo.nome, polo.nome, polo.uf)}
                            className="polo-ramo"
                          >
                            <span className="polo-ramo-nome">{ramo.nome}</span>
                            <span className="polo-ramo-qtd">{formatarInteiro(ramo.quantidade)}</span>
                            <svg
                              aria-hidden="true"
                              viewBox="0 0 16 16"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              className="polo-ramo-seta"
                            >
                              <path d="M6 3.5 10.5 8 6 12.5" />
                            </svg>
                          </Link>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </li>
            )
          })}
        </ol>
      )}

      <footer className="polos-fonte">
        <p>
          Dados:{' '}
          <a
            href="https://overturemaps.org"
            target="_blank"
            rel="noopener noreferrer"
            className="alvo-link underline"
          >
            Overture Maps Foundation
          </a>{' '}
          e IBGE.
        </p>
      </footer>
    </div>
  )
}
