import * as T from 'three'
export function camera(c:T.PerspectiveCamera,p:number){
 const i=Math.min(3,Math.floor(p*4)),t=p*4-i,u=t*t*(3-2*t)
 const valor=(...a:number[])=>T.MathUtils.lerp(a[i],a[i+1],u)
 const aberto=valor(1,0,0,0,1),largo=c.aspect>1.15
 const dist=valor(24,15,10,7.4,24)*Math.max(1,(largo?1.6:1.16)/c.aspect)
 const alvo=new T.Vector3(0,valor(1.8,2.4,2.45,2.37,1.8),-aberto*1.15)
 c.position.setFromSphericalCoords(dist,Math.PI/2-valor(.49,-.03,0,.035,.55),valor(.38,-.24,0,.07,-.33)).add(alvo)
 c.lookAt(alvo);c.setViewOffset(1000*c.aspect,1000,largo?-161*c.aspect:0,largo?0:-85,1000*c.aspect,1000)
}


