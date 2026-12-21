import * as T from 'three'
import {creme,ferro,grao,oficina,verde,vidro} from '../cena/formas'
import {placa} from '../cena/texturas'

export function chao(){
  const {raiz:g,b,fechar}=oficina()
  g.name='Calçada portuguesa'
  // Um trecho de 45 m. O padrão se repete a cada 3 m.
  const pedras=new T.InstancedMesh(new T.PlaneGeometry(.147,.147).rotateX(-Math.PI/2),
    new T.MeshStandardMaterial({roughness:.89}),300*12)
  pedras.name='Pedras'
  pedras.receiveShadow=true
  const matriz=new T.Matrix4()
  for(let i=-150;i<150;i++){
    for(let j=0;j<12;j++){
      const onda=Math.cos(j*.72+1.65*Math.sin(i*Math.PI/10))
      const tinta=onda>.42?0x403e39:(i+j)%3?0xd9d2bf:0xc8bfa9
      const indice=(i+150)*12+j
      pedras.setMatrixAt(indice,matriz.makeTranslation((i+.5)*.15,0,(j+.5)*.15))
      pedras.setColorAt(indice,new T.Color(tinta))
    }
  }
  g.add(pedras)
  for(let i=-38;i<38;i++) b(g,0xbdb8ac,(i+.5)*.6,-.09,1.88,.593,.18,.18)
  b(g,0x676561,0,-.11,.88,45,.16,1.85)
  for(let i=-8;i<8;i++) b(g,creme,(i+.5)*3,-.175,4.18,1.39,.012,.115)
  fechar()
  const asfalto=new T.Mesh(new T.PlaneGeometry(60,34),new T.MeshStandardMaterial({
    color:0x4b515b,roughness:.95,bumpMap:grao(),bumpScale:.022,
  }))
  asfalto.name='Asfalto'
  asfalto.rotation.x=-Math.PI/2
  asfalto.position.set(0,-.185,15)
  asfalto.receiveShadow=true
  g.add(asfalto)
  return g
}

export function poste(cidade:string){
  const {raiz:g,b,fio,fechar}=oficina()
  g.name='Poste'
  b(g,0xaaa69b,0,2.96,0,.159,5.92,.159,'rolo')
  b(g,ferro,0,5.65,0,1.15,.08,.08)
  b(g,0x888983,.28,5.08,0,.41,.71,.41,'rolo')
  for(const y of [4.76,5.4]) b(g,ferro,.28,y,0,.44,.045,.44,'rolo')
  for(const s of [-1,1]){
    b(g,ferro,s*.48,5.74,0,.075,.19,.075,'rolo')
    function ponto(t:number){return [s*.48+2.6*t,5.8-.7*t*(1-t),-5*t]}
    for(let i=0;i<10;i++) fio(g,0x282929,.019,ponto(i/10),ponto((i+1)/10))
  }
  b(g,verde,-.28,.84,0,.41,.63,.41,'rolo')
  b(g,ferro,-.28,1.17,0,.45,.066,.45,'rolo')
  fechar()
  placa(g,0,2.03,.14,1.85,.44,'#1f4fa3','#ffffff',cidade.trim()||'Rua do Comércio')
  g.scale.y=.915
  return g
}

export function ponta(lado:number){
  const {raiz:g,b,fio,fechar}=oficina()
  g.name='Muro e árvore'
  b(g,0xc1c9b2,lado*12,1.16,-.32,24,2.32,.42)
  b(g,creme,lado*12,2.33,-.32,24,.11,.51)
  b(g,0x597c70,lado*12,.21,-.1,24,.42,.075)
  for(let i=0;i<12;i++) b(g,0xe0deca,lado*(.15+i*2),1.18,-.09,.23,2.42,.14)
  const x=lado*(lado<0?1.6:3.3)
  b(g,creme,x,.07,.81,.99,.14,.94,'borda')
  b(g,0x68523b,x,.15,.81,.83,.03,.78)
  fio(g,0x674732,.22,[x,0,.81],[x+.12,2.14,.81])
  let n=42
  const sorte=()=> (n=n*16807%2147483647)/2147483647
  for(let i=0;i<15;i++){
    const a=i*2.4,r=.32+sorte()*.64
    const u=x+Math.cos(a)*r,v=4.03-r+sorte()*.44,z=.81+Math.sin(a)*r
    fio(g,0x674732,.082,[x+.1,1.52+sorte()*.67,.81],[u,v,z])
    b(g,0x395b28,u,v,z,1.12,.87,1.1,'bola')
    for(let j=0;j<75;j++){
      const ang=sorte()*6.28,t=sorte()*2-1,d=.67*Math.sqrt(1-t*t)
      const tom=[0x35512c,0x536f35,0x738e40,0x93a84e][Math.floor(sorte()*2.5+(t+1)*.72)]
      b(g,tom,u+d*Math.cos(ang),v+t*.52,z+d*Math.sin(ang),.23,.24,.31,'folha').rotation.set(sorte()*2-1,ang,sorte()*2-1)
    }
  }
  fechar()
  return g
}

export function hatch(){
  const {raiz:g,b,fio,fechar}=oficina()
  const azul=0x376799
  g.name='Hatch azul'
  b(g,azul,0,.57,0,3.71,.68,1.62,'borda')
  b(g,vidro,-.23,1,0,2.41,.73,1.48,'borda')
  b(g,azul,-.28,1.37,0,2.03,.12,1.42,'borda')
  for(const s of [-1,1]){
    for(const j of [-1,1]) fio(g,azul,.086,[-.25+j,1.35,s*.68],[-.23+j*1.22,.85,s*.73])
    b(g,ferro,s*1.81,.36,0,.19,.17,1.66,'borda')
    b(g,ferro,0,.58,s*.815,3.58,.06,.025)
    b(g,ferro,-.08,.81,s*.816,.19,.035,.03)
    b(g,ferro,-.26,1.09,s*.74,.1,.52,.036)
    b(g,creme,1.84,.68,s*.61,.087,.18,.38,'borda')
    b(g,0xb43522,-1.84,.67,s*.7,.085,.26,.24,'borda')
    b(g,ferro,.72,1,s*.84,.22,.12,.23,'borda')
  }
  fechar()
  const rodas=[-1,1].map(s=>{
    const k=oficina()
    for(const lado of [-1,1]){
      k.b(k.raiz,0x151618,0,0,lado*.78,.7,.24,.7,'rolo').rotation.x=1.57
      k.b(k.raiz,0xc2c4c1,0,0,lado*.91,.39,.03,.39,'rolo').rotation.x=1.57
      for(let i=0;i<5;i++) k.b(k.raiz,ferro,.12*Math.cos(i*1.257),.12*Math.sin(i*1.257),lado*.93,.058,.058,.02,'bola')
    }
    k.fechar()
    k.raiz.name='Roda'
    k.raiz.position.set(s*1.19,.35,0)
    g.add(k.raiz)
    return k.raiz
  })
  g.position.set(0,-.18,2.98)
  return {g,rodas}
}
