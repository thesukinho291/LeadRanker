import { permiteCena } from '../cena/permiteCena'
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

  const [indice, setIndice] = useState(0)
  const [compacto, setCompacto] = useState(false)

  useEffect(() => {
    noiteAgora.current = noite
    mudarNoite.current?.(noite)
  }, [noite])

  useEffect(() => {
    const area = trecho.current!
    const quadro = suporte.current!
    const canvas = tela.current!
    const reduzir = matchMedia('(prefers-reduced-motion: reduce)')
    const pequeno = matchMedia('(width < 768px), (pointer: coarse) and (width <= 1366px)')
    const dispositivo = navigator as Navigator & { deviceMemory?: number, connection?: { saveData?: boolean } }
    function atualizarPosicao() {
      const y = -area.getBoundingClientRect().top
      if (!pequeno.matches) return Math.min(1, Math.max(0, y / Math.max(1, area.offsetHeight - quadro.clientHeight)))
      const blocos = area.lastElementChild!.children
      let progresso = 0
      for (let i = 0; i < blocos.length - 1; i++) {
        const bloco = blocos[i] as HTMLElement
        const fracao = (y - bloco.offsetTop) / Math.max(1, bloco.offsetHeight)
        progresso += Math.min(1, Math.max(0, (fracao - .18) / .78))
      }
      if (area.dataset.modo !== 'cena') setIndice(Math.round(progresso))
      return progresso / (blocos.length - 1)
    }
    let limpar = () => {}
    let placaCaiu = false

    function escolherModo() {
      limpar()
      limpar = () => {}
      const leve = pequeno.matches
      setCompacto(leve)
      const condicoes = {
        reduzir: reduzir.matches, economizar: dispositivo.connection?.saveData,
        memoria: dispositivo.deviceMemory, falhou: placaCaiu,
      }
      let mover = (_valor: number) => {}
      function atualizar() {
        mover(atualizarPosicao())
      }
      window.addEventListener('scroll', atualizar, { passive: true })
      window.addEventListener('resize', atualizar)
      atualizar()
      function removerEventos() {
        window.removeEventListener('scroll', atualizar)
        window.removeEventListener('resize', atualizar)
      }
      limpar = removerEventos
      if (!permiteCena({ ...condicoes, webgl: true })) {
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
      limpar = () => {
        liberar()
        removerEventos()
      }

      function usarImagens() {
        liberar()
        if (leve) setIndice(Math.round(atualizarPosicao() * 4))
        setModo('imagens')
      }

      async function carregar() {
        try {
          const teste = document.createElement('canvas').getContext('webgl2')
          if (!permiteCena({ ...condicoes, webgl: !!teste })) {
            usarImagens()
            return
          }
          teste?.getExtension('WEBGL_lose_context')?.loseContext()
          const { criarCena } = await import('../cena/criarCena')
          if (!ativo) return
          const cena = criarCena(canvas, {
            noite: noiteAgora.current, leve,
            pronto: () => { if (ativo) setModo('cena') },
            lento: aoPerderPlaca,
          })
          mudarNoite.current = cena.noite
          mover = cena.progresso

          // Se a placa de vídeo derrubou a cena, ficamos nas imagens até recarregar a página.
          function aoPerderPlaca() {
            placaCaiu = true
            usarImagens()
          }
          destruirCena = () => {
            mover = () => {}
            canvas.removeEventListener('webglcontextlost', aoPerderPlaca)
            mudarNoite.current = undefined
            cena.destruir()
            destruirCena = () => {}
          }
          canvas.addEventListener('webglcontextlost', aoPerderPlaca)
          atualizar()
        } catch {
          if (ativo) usarImagens()
        }
      }
    }

    pequeno.addEventListener('change', escolherModo)
    reduzir.addEventListener('change', escolherModo)
    escolherModo()
    return () => {
      pequeno.removeEventListener('change', escolherModo)
      reduzir.removeEventListener('change', escolherModo)
      limpar()
    }
  }, [])

  return (
    <div className="apresentacao-trecho" data-modo={modo} ref={trecho}>
      <div className="apresentacao-canvas" ref={suporte} aria-hidden="true">
        <ImagemEsquina indice={indice} />
        <canvas ref={tela} aria-hidden="true" />
      </div>
      <div className="apresentacao-blocos">{children(!compacto && modo === 'imagens')}</div>
    </div>
  )
}
