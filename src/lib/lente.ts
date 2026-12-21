// Vidro líquido: a borda da peça entorta o que passa por trás, como uma lente.
// Só o Chrome e o Edge desenham isso. Nos outros fica o vidro borrado do estilo.css.
import { useCallback } from 'react'

const SVG = 'http://www.w3.org/2000/svg'
const BORDA = 24
const FORCA = 88
let proxima = 0

type Marcas = { userAgentData?: { brands?: Array<{ brand: string }> } }

export function temLente(navegador: Marcas): boolean {
  return navegador.userAgentData?.brands?.some(({ brand }) => brand === 'Chromium') ?? false
}

// Quanto e para onde cada ponto se desloca (de -1 a 1). No miolo é zero: o texto fica reto.
export function desvio(x: number, y: number, largura: number, altura: number, raio: number, borda = BORDA): [number, number] {
  const r = Math.min(raio, largura / 2, altura / 2)
  const px = x - largura / 2
  const py = y - altura / 2
  const qx = Math.abs(px) - (largura / 2 - r)
  const qy = Math.abs(py) - (altura / 2 - r)
  const canto = Math.hypot(Math.max(qx, 0), Math.max(qy, 0))
  const dentro = r - canto - Math.min(Math.max(qx, qy), 0)
  if (dentro < 0 || dentro >= borda) return [0, 0]
  const forca = (1 - dentro / borda) ** 2
  let nx = qx > qy ? 1 : 0
  let ny = 1 - nx
  if (qx > 0 && qy > 0) {
    nx = qx / canto
    ny = qy / canto
  }
  return [-Math.sign(px) * nx * forca, -Math.sign(py) * ny * forca]
}

// O filtro lê o desvio como cor: vermelho é o lado, verde é a altura e 128 é parado.
function mapa(largura: number, altura: number, raio: number): string {
  const tela = document.createElement('canvas')
  tela.width = largura
  tela.height = altura
  const pincel = tela.getContext('2d')!
  const imagem = pincel.createImageData(largura, altura)
  for (let y = 0, i = 0; y < altura; y++) {
    for (let x = 0; x < largura; x++, i += 4) {
      const [dx, dy] = desvio(x + 0.5, y + 0.5, largura, altura, raio)
      imagem.data[i] = 128 + dx * 127
      imagem.data[i + 1] = 128 + dy * 127
      imagem.data[i + 2] = 128
      imagem.data[i + 3] = 255
    }
  }
  pincel.putImageData(imagem, 0, 0)
  return tela.toDataURL()
}

function ligar(peca: HTMLElement) {
  if (!temLente(navigator as Marcas)) return
  const id = `lente-${++proxima}`
  const svg = document.createElementNS(SVG, 'svg')
  svg.setAttribute('aria-hidden', 'true')
  svg.setAttribute('style', 'position:absolute;width:0;height:0')
  svg.innerHTML = `<filter id="${id}" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
    <feImage x="0" y="0" preserveAspectRatio="none" result="mapa"/>
    <feDisplacementMap in="SourceGraphic" in2="mapa" scale="${FORCA}" xChannelSelector="R" yChannelSelector="G"/>
  </filter>`
  document.body.append(svg)
  const imagem = svg.querySelector('feImage')!
  let medida = ''
  let espera = 0

  function medir() {
    const largura = peca.offsetWidth
    const altura = peca.offsetHeight
    if (!largura || !altura || medida === `${largura}x${altura}`) return
    medida = `${largura}x${altura}`
    imagem.setAttribute('width', String(largura))
    imagem.setAttribute('height', String(altura))
    imagem.setAttribute('href', mapa(largura, altura, parseFloat(getComputedStyle(peca).borderTopLeftRadius) || 0))
    peca.style.setProperty('--lente', `url(#${id})`)
    peca.dataset.lente = ''
  }

  // Só refaz o mapa quando o tamanho para de mudar.
  const observador = new ResizeObserver(() => {
    clearTimeout(espera)
    espera = window.setTimeout(medir, 120)
  })
  observador.observe(peca)
  medir()
  return () => {
    clearTimeout(espera)
    observador.disconnect()
    svg.remove()
  }
}

export function useLente() {
  return useCallback((peca: HTMLElement | null) => (peca ? ligar(peca) : undefined), [])
}
