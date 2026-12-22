import * as T from 'three'

// Calçada portuguesa pintada: a onda é uma curva de verdade. Feita de pedra em pedra,
// ela virava uma escadinha, que parecia serrilhado em qualquer resolução.
// Um ladrilho vai de 0 a 1 nos dois sentidos e se repete sem emenda.
export function calcada(colunas:number,linhas:number){
  const tela=document.createElement('canvas')
  const w=tela.width=1024,h=tela.height=512
  const ctx=tela.getContext('2d')!
  let n=71
  const sorte=()=> (n=n*16807%2147483647)/2147483647
  const lado=w/colunas,alto=h/linhas
  function pedras(tons:string[],junta:string){
    for(let j=0;j<linhas;j++){
      for(let i=-1;i<colunas;i++){
        // A última pedra da linha é a mesma que começa antes da borda.
        ctx.fillStyle=tons[((i+colunas)%colunas*7+j*5)%tons.length]
        ctx.fillRect((i+j%2/2)*lado,j*alto,lado+1,alto+1)
      }
    }
    ctx.fillStyle=junta
    for(let j=0;j<linhas;j++){
      ctx.fillRect(0,j*alto-1,w,2)
      for(let i=0;i<=colunas;i++) ctx.fillRect((i+j%2/2)*lado-1,j*alto,2,alto)
    }
  }
  pedras(['#dcd5c3','#d3cbb7','#c9c0aa','#d8d1be','#cfc7b2'],'rgba(110,103,88,.42)')
  ctx.save()
  ctx.beginPath()
  // Escuro onde cos(2πv + 1.7·sen(2πu)) passa de .42: uma faixa por ladrilho, com as vizinhas nas bordas.
  const meia=Math.acos(.42),y=(u:number,borda:number)=>(borda-1.7*Math.sin(u*2*Math.PI))/(2*Math.PI)*h
  for(let k=-1;k<=2;k++){
    for(let i=0;i<=96;i++) ctx.lineTo(i/96*w,y(i/96,2*Math.PI*k-meia))
    for(let i=96;i>=0;i--) ctx.lineTo(i/96*w,y(i/96,2*Math.PI*k+meia))
    ctx.closePath()
  }
  ctx.clip()
  pedras(['#45423c','#3b3934','#4c4942','#403e39'],'rgba(140,132,116,.3)')
  ctx.restore()
  for(let i=0;i<900;i++){
    ctx.fillStyle=i%2?'rgba(255,255,255,.07)':'rgba(40,34,22,.07)'
    ctx.fillRect(sorte()*w,sorte()*h,2+sorte()*7,2+sorte()*4)
  }
  const mapa=new T.CanvasTexture(tela)
  mapa.colorSpace=T.SRGBColorSpace
  mapa.wrapS=mapa.wrapT=T.RepeatWrapping
  mapa.anisotropy=16
  return mapa
}
