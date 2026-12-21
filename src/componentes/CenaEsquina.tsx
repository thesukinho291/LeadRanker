import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useTema } from '../lib/tema'

const descricoes = [
  'Esquina com comércios marcados no mapa',
  'Lojas da esquina com notas',
  'Detalhe de uma fachada da esquina',
  'Letreiro de um comércio da esquina',
  'Vista ampla da esquina comercial',
]

export function ImagemEsquina({ indice }: { indice: number }) {
  const noite = useTema() === 'escuro'
  return (
    <img
      className="apresentacao-imagem"
      src={`/esquina/${noite ? 'noite-' : ''}${indice + 1}.webp`}
      alt={descricoes[indice]}
      width={1200}
      height={1000}
      fetchPriority={indice === 0 ? 'high' : undefined}
      loading={indice === 0 ? 'eager' : 'lazy'}
    />
  )
}

export function CenaEsquina({ children }: { children: (imagens: boolean) => ReactNode }) {
  const trecho = useRef<HTMLDivElement>(null)
  const suporte = useRef<HTMLDivElement>(null)
  const tela = useRef<HTMLCanvasElement>(null)
  const noite = useTema() === 'escuro'
  const noiteAgora = useRef(noite)
  const mudarNoite = useRef<(valor: boolean) => void>(undefined)
  const [modo, setModo] = useState<'aguardando' | 'cena' | 'imagens'>('aguardando')

  useEffect(() => {
    noiteAgora.current = noite
    mudarNoite.current?.(noite)
  }, [noite])

  useEffect(() => {
    const area = trecho.current!
    const quadro = suporte.current!
    const canvas = tela.current!
    const permiteCena = matchMedia('(width >= 768px) and (prefers-reduced-motion: no-preference)')
    let limpar = () => {}
    let placaCaiu = false

    function escolherModo() {
      limpar()
      limpar = () => {}
      if (!permiteCena.matches || placaCaiu) {
        setModo('imagens')
        return
      }

      setModo('aguardando')
      let ativo = true
      let quadroPendente = requestAnimationFrame(() => {
        // O segundo quadro deixa a página pintar antes de carregar a cena.
        quadroPendente = requestAnimationFrame(carregar)
      })
      let destruirCena = () => {}

      function liberar() {
        ativo = false
        cancelAnimationFrame(quadroPendente)
        destruirCena()
      }
      limpar = liberar

      function usarImagens() {
        liberar()
        setModo('imagens')
      }

      async function carregar() {
        try {
          const teste = document.createElement('canvas').getContext('webgl2')
          if (!teste) {
            usarImagens()
            return
          }
          teste.getExtension('WEBGL_lose_context')?.loseContext()
          const { criarCena } = await import('../cena/criarCena')
          if (!ativo) return
          const cena = criarCena(canvas, { noite: noiteAgora.current })
          mudarNoite.current = cena.noite
          function atualizar() {
            const distancia = area.offsetHeight - quadro.clientHeight
            if (distancia <= 0) return
            const progresso = -area.getBoundingClientRect().top / distancia
            cena.progresso(Math.min(1, Math.max(0, progresso)))
          }

          // Se a placa de vídeo derrubou a cena, ficamos nas imagens até recarregar a página.
          function aoPerderPlaca() {
            placaCaiu = true
            usarImagens()
          }
          destruirCena = () => {
            window.removeEventListener('scroll', atualizar)
            window.removeEventListener('resize', atualizar)
            canvas.removeEventListener('webglcontextlost', aoPerderPlaca)
            mudarNoite.current = undefined
            cena.destruir()
            destruirCena = () => {}
          }
          window.addEventListener('scroll', atualizar, { passive: true })
          window.addEventListener('resize', atualizar)
          canvas.addEventListener('webglcontextlost', aoPerderPlaca)
          atualizar()
          quadroPendente = requestAnimationFrame(() => setModo('cena'))
        } catch {
          if (ativo) usarImagens()
        }
      }
    }

    permiteCena.addEventListener('change', escolherModo)
    escolherModo()
    return () => {
      permiteCena.removeEventListener('change', escolherModo)
      limpar()
    }
  }, [])

  return (
    <div className="apresentacao-trecho" data-modo={modo} ref={trecho}>
      <div className="apresentacao-canvas" ref={suporte} aria-hidden="true">
        <canvas ref={tela} aria-hidden="true" />
      </div>
      <div className="apresentacao-blocos">{children(modo === 'imagens')}</div>
    </div>
  )
}
