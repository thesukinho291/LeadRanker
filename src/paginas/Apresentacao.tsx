import { useEffect, useRef, useState, type ReactNode } from 'react'
import { BotaoTema } from '../componentes/BotaoTema'
import { CenaEsquina, ImagemEsquina } from '../componentes/CenaEsquina'
import { useEntrar } from '../lib/entrar'
import { useLente } from '../lib/lente'
import '../apresentacao.css'

const blocos = [
  [
    'Escolha a cidade e o ramo. A lista vem do mapa.',
    'O LeadRanker procura empresas em mapas abertos e mostra com quem vale a pena falar primeiro.',
  ],
  [
    'Cada empresa ganha uma nota, com o motivo ao lado.',
    'Tem telefone? O site funciona? É uma grande rede? A conta fica à vista.',
  ],
  [
    'A IA dá um palpite. Errou? Você corrige ali mesmo.',
    'Mudou um dado, a nota é refeita na hora.',
  ],
  [
    'Você lê a mensagem antes de ela sair no WhatsApp.',
    'A IA escreve o rascunho. Quem envia é você.',
  ],
  [
    'Um clique e o lead entra no seu CRM.',
    'Se o CRM estiver fora do ar, o LeadRanker tenta de novo sozinho.',
  ],
]

function Painel({ children }: { children: ReactNode }) {
  const painel = useRef<HTMLDivElement>(null)
  const [visivel, setVisivel] = useState(false)
  const lente = useLente()

  useEffect(() => {
    const elemento = painel.current
    if (!elemento || !('IntersectionObserver' in window)) {
      setVisivel(true)
      return
    }
    const observador = new IntersectionObserver(([entrada]) => {
      if (!entrada.isIntersecting) return
      setVisivel(true)
      observador.disconnect()
    }, { threshold: 0.2 })
    observador.observe(elemento)
    return () => observador.disconnect()
  }, [])

  return <div className="apresentacao-painel" data-visivel={visivel} ref={painel}><div ref={lente} className="vidro apresentacao-cartao">{children}</div></div>
}

export default function Apresentacao() {
  const { erro, carregando, entrarComGoogle, verDemonstracao } = useEntrar()
  const demonstracao = (
    <button type="button" className="apresentacao-principal" disabled={carregando} onClick={verDemonstracao}>
      {carregando ? 'Abrindo…' : 'Ver demonstração'}
    </button>
  )
  const acoes = (
    <div className="apresentacao-acoes">
      {demonstracao}
      <button type="button" className="apresentacao-secundario" onClick={entrarComGoogle}>Entrar com Google</button>
    </div>
  )

  return (
    <div className="apresentacao" id="inicio">
      <header className="apresentacao-topo">
        <nav ref={useLente()} className="vidro apresentacao-menu" aria-label="Navegação principal">
          <a className="apresentacao-marca" href="#inicio">LeadRanker</a>
          <div className="apresentacao-acoes">
            <BotaoTema />
            <button type="button" className="apresentacao-entrar" onClick={entrarComGoogle}>Entrar</button>
            {demonstracao}
          </div>
        </nav>
        {erro && <p className="apresentacao-erro" role="alert">{erro}</p>}
      </header>

      <main>
        <CenaEsquina>
          {(imagens) => blocos.map(([titulo, apoio], indice) => (
            <section className="apresentacao-bloco" key={titulo}>
              <div className="apresentacao-texto">
                {indice === 0 ? <h1>{titulo}</h1> : <h2>{titulo}</h2>}
                <p className="apresentacao-apoio">{apoio}</p>
                {indice === 0 && (
                  <>
                    {acoes}
                    <p className="apresentacao-nota">A demonstração usa dados de exemplo e some em 24 horas. O login com Google é só para o dono.</p>
                  </>
                )}
              </div>
              {imagens && <ImagemEsquina indice={indice} />}
              {indice === 3 && (
                <Painel>
                  <p className="apresentacao-legenda">Rascunho de exemplo</p>
                  <p><strong>Padaria Aurora</strong></p>
                  <p>Oi! Vi a padaria de vocês no mapa e reparei que o site não tem botão de WhatsApp. Posso mostrar como ficaria com um?</p>
                </Painel>
              )}
              {indice === 4 && (
                <Painel>
                  <ul className="apresentacao-leads">
                    <li><strong>92</strong><span>Padaria Aurora</span><small>Enviado ao CRM</small></li>
                    <li><strong>78</strong><span>Salão Lumi</span></li>
                    <li><strong>61</strong><span>Oficina do Beto</span></li>
                  </ul>
                </Painel>
              )}
            </section>
          ))}
        </CenaEsquina>

        <section className="apresentacao-fecho">
          <h2>Veja funcionando com dados de exemplo.</h2>
          {acoes}
        </section>
      </main>

      <footer className="apresentacao-rodape">
        LeadRanker · dados do mapa © <a href="https://overturemaps.org">Overture Maps Foundation</a> e <a href="https://www.openstreetmap.org/copyright">colaboradores do OpenStreetMap</a>
      </footer>
    </div>
  )
}
