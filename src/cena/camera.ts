import * as T from 'three'

export function camera(c:T.PerspectiveCamera, p:number, compacto=false){
  const i=Math.min(3, Math.floor(p*4)), t=p*4-i, u=t*t*(3-2*t)
  const valor=(...a:number[])=>T.MathUtils.lerp(a[i], a[i+1], u)
  if(compacto){
    // Largura e altura livres no plano do assunto, em unidades da maquete.
    const largura=valor(21, 7.8, 5.2, 6.2, 18)
    const altura=valor(15, 6.2, 4, 4.9, 12)
    const distancia=Math.max(altura, largura/c.aspect)/(2*Math.tan(c.fov*Math.PI/360))
    const alvo=new T.Vector3(valor(0, 0, -.71, .1, 0), valor(1.5, 2.86, 1.94, 1.6, 1.8), valor(-1, .45, .85, .1, -1))
    c.position.setFromSphericalCoords(distancia, Math.PI/2-valor(.47, 0, 0, .032, .42), valor(.18, 0, 0, .04, -.12)).add(alvo)
    c.lookAt(alvo)
    c.clearViewOffset()
    return
  }
  const aberto=valor(1, 0, 0, 0, 1), largo=c.aspect>1.15
  const dist=valor(27, 19.5, 9.4, 6.8, 27)*Math.max(largo?1-.06*aberto:1,(largo?1.6:1.55)/c.aspect)
  const alvo=new T.Vector3(0, valor(1.65, 2.36, 2.27, 2.36, 1.65), -aberto*1.5)
  c.position.setFromSphericalCoords(dist, Math.PI/2-valor(.47, -.025, 0, .032, .5), valor(.18, 0, 0, .04, -.16)).add(alvo)
  c.lookAt(alvo)
  c.setViewOffset(1000*c.aspect, 1000, largo?-valor(207, 196, 190, 190, 154)*c.aspect:0, largo?0:-85, 1000*c.aspect, 1000)
}
