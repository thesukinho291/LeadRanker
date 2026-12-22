import type * as T from 'three'

// Quantos pontos a cena desenha para cada pixel da tela. Com 2, cada pixel é a média
// de quatro pontos: letras, fios e telhas deixam de serrilhar.
const pior=.9
const orcamento=9 // ms que um quadro pode ocupar da placa de vídeo
const teto=3840*2160

export function criarNitidez(leve:boolean){
  let base=1,melhor=2,nivel=0,escala=0
  let quadros=0,lentos=0,calmos=0,fracos=0,espera=5
  return {
    pontos(largura:number,altura:number,dpr:number){
      melhor=Math.min(2,2*dpr,Math.sqrt(teto/(largura*altura)))
      base=Math.min(leve?1.5:2,dpr,melhor)
      if(dpr!==escala) nivel=Math.max(nivel,base)
      escala=dpr
      return Math.min(nivel,melhor)
    },
    // Com o custo real de um quadro, vai ao mais nítido que cabe com folga. Diz se mudou.
    mediu(custo:number){
      const atual=Math.min(nivel,melhor)
      let novo=Math.max(base,atual*Math.sqrt(orcamento/custo))
      if(novo>melhor*.88) novo=melhor
      if(novo===atual || novo<melhor && Math.abs(novo/atual-1)<.1) return false
      nivel=novo
      return true
    },
    // Conta os quadros seguidos. Uma travada sozinha não diz nada sobre a placa:
    // só baixa quando a maioria está lenta, e volta a medir quando a calma retorna.
    passou(ms:number){
      lentos+=Number(ms>(nivel>base?24:34))
      if(++quadros<12) return
      const devagar=lentos>=8
      quadros=lentos=0
      if(!devagar){
        fracos=0
        if(nivel>=melhor || ++calmos<espera) return
        calmos=0
        espera*=2
        return 'medir' as const
      }
      calmos=0
      if(nivel>pior){
        nivel=Math.max(nivel>base?base:pior,Math.min(nivel,melhor)*.7)
        return 'mudou' as const
      }
      if(++fracos===3) return 'desistir' as const
    },
  }
}

// Só volta quando a placa terminou o desenho. O primeiro ainda inclui preparar a placa.
export function custoDoQuadro(r:T.WebGLRenderer,cena:T.Scene,camera:T.Camera){
  const gl=r.getContext(),cor=new Uint8Array(4)
  let inicio=0
  for(let i=0;i<2;i++){
    inicio=performance.now()
    r.render(cena,camera)
    gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,cor)
  }
  return performance.now()-inicio
}
