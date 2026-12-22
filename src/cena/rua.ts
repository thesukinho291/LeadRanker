import * as T from 'three'
import {calcada} from './calcada'
import {grao, grupo, creme, ferro, vidro, type Kit} from './formas'

export function rua({raiz, b, fio}:Kit){
  function base(nome:string, pontos:number[][], y:number, h:number, c:number){
    const forma=new T.Shape(pontos.map(([x, z])=>new T.Vector2(x, -z)))
    const m=new T.Mesh(new T.ExtrudeGeometry(forma,{
      depth:h,
      bevelThickness:.035,
      bevelSize:.035,
      bevelSegments:2
    }), new T.MeshStandardMaterial({color:c}))
    m.name=nome
    m.rotation.x=-Math.PI/2
    m.position.y=y
    m.receiveShadow=true
    raiz.add(m)
  }
  tabuleiro(raiz)
  contato(raiz, 0, -1.5, -.454, 16, 16, .32, 0, 1.15)
  contato(raiz, 0, -.53, .004, 4.2, 1.3, .62)
  for(const lado of [-1, 1])contato(raiz, lado*3.77, -1.77, .004, 5, .65, .58, lado*Math.PI/4)
  base('Calçada',[[-7.5, -6],[7.5, -6],[7.5, -3],[2.5, 2],[-2.5, 2],[-7.5, -3]], -.18, .13, 0x5c6168)
  const mapa=calcada(14, 7)
  mapa.repeat.set(3/(2*Math.PI), 6/(2*Math.PI))
  const passeio=new T.Mesh(new T.ShapeGeometry(new T.Shape([[-2.36, 1.99],[2.36, 1.99],[7.44, -3.09],[7.44, -5.6],[0, 1.84],[-7.44, -5.6],[-7.44, -3.09]].map(([x, z])=>new T.Vector2(x, -z)))), new T.MeshStandardMaterial({roughness:.82, map:mapa}))
  passeio.name='Pedras'
  passeio.rotation.x=-Math.PI/2
  passeio.receiveShadow=true
  raiz.add(passeio)
  for(const s of [-1, 1]){
    const g=grupo(raiz,'Meio-fio', 2.5*s, 0, 2, s*Math.PI/4)
    for(let j=0;j<14;j++)b(g, 0xaea99e, s*(.25+j*.5), -.09, .04, .49, .18, .17,'borda')
    if(s>0)for(let j=0;j<6;j++)b(g, creme, .42+j*.63, -.17, 1.72, .32, .008, 2.45)
  }
  for(let j=0;j<10;j++)b(raiz, 0xbdb8ac, -2.25+j*.5, -.09, 2.04, .49, .18, .17,'borda')
  const carro=grupo(raiz,'Hatch', -5.46, -.175, 1.23, -Math.PI/4)
  contato(carro, 0, 0, .006, 3.5, 1.55, .76)
  const prata=0xc2c4c1
  const pintura=0x376799
  b(carro, pintura, 0, .57, 0, 3.71, .68, 1.62,'borda')
  b(carro, vidro, -.23, 1, 0, 2.41, .73, 1.48,'borda')
  b(carro, pintura, -.28, 1.37, 0, 2.03, .12, 1.42,'borda')
  for(const s of [-1, 1]){
    for(const j of [-1, 1]){
      b(carro, 0x151618, 1.19*j, .32, s*.802, .72, .04, .72,'rolo').rotation.x=1.57
      b(carro, ferro, 1.19*j, .31, s*.76, .62, .21, .62,'rolo').rotation.x=1.57
      b(carro, prata, 1.19*j, .31, s*.87, .36, .03, .36,'rolo').rotation.x=1.57
      fio(carro, pintura, .086,[-.25+j, 1.35, s*.68],[-.23+j*1.22, .85, s*.73])
    }
    b(carro, ferro, s*1.81, .36, 0, .19, .17, 1.66,'borda')
    b(carro, ferro, 0, .58, s*.815, 3.58, .06, .025)
    b(carro, ferro, -.08, .81, s*.816, .19, .035, .03)
    b(carro, 0xd18a30, -1.85, .78, s*.58, .07, .08, .24)
    b(carro, ferro, -.26, 1.09, s*.74, .1, .52, .036)
    b(carro, creme, 1.84, .68, s*.51, .06, .18, .38,'borda')
    b(carro, 0xb43522, -1.84, .67, s*.58, .065, .26, .24,'borda')
    b(carro, ferro, .72, 1, s*.84, .22, .12, .23,'borda')
  }
  b(carro, ferro, 1.86, .48, 0, .04, .17, .94)
  b(carro, creme, 1.89, .34, 0, .02, .12, .42)
  const moto=grupo(raiz,'Moto', 6.28, -.175, -.36, .785)
  for(const s of [-1, 1]){
    b(moto, ferro, s*.61, .29, 0, .58, .16, .58,'rolo').rotation.x=1.57
    b(moto, 0x888985, s*.61, .29, 0, .36, .17, .36,'rolo').rotation.x=1.57
    fio(moto, ferro, .09,[s*.61, .29, 0],[.25, .89, 0])
  }
  b(moto, ferro, -.29, .76, 0, .82, .16, .4,'borda')
  b(moto, 0x953425, .14, .75, 0, .54, .42, .43,'bola')
  b(moto, ferro, .25, 1, 0, .06, .06, .64)
  fio(moto, ferro, .04,[0, .52, 0],[0, 0, .27])
}
function tabuleiro(raiz:T.Group){
  for(const asfalto of [false, true]){
    const lado=asfalto?7.83:8
    const forma=new T.Shape()
    for(let i=0;i<4;i++){
      const ang=i*Math.PI/2
      forma.absarc(Math.sign(Math.cos(ang+.78))*(lado-.55), Math.sign(Math.sin(ang+.78))*(lado-.55), .55, ang, ang+Math.PI/2, false)
    }
    forma.closePath()
    const material=new T.MeshStandardMaterial({color:asfalto?0x505359:0xf4f5f6, roughness:asfalto?.94:.46})
    if(asfalto){
      material.bumpMap=grao()
      material.bumpScale=.022
    }
    const malha=new T.Mesh(new T.ExtrudeGeometry(forma,{
      depth:asfalto?.04:.16,
      bevelSize:.03,
      bevelThickness:.03,
      bevelSegments:3
    }), material)
    malha.name=asfalto?'Asfalto':'Laje'
    malha.rotation.x=-Math.PI/2
    malha.position.set(0, asfalto?-.245:-.425, -1.5)
    malha.castShadow=malha.receiveShadow=true
    raiz.add(malha)
  }
}
// Oclusão fixa com distância à borda, gravada nos vértices.
function contato(p:T.Group, x:number, z:number, y:number, w:number, d:number, forca:number, angulo=0, raio=.55){
  const g=new T.PlaneGeometry(w+2*raio, d+2*raio, 32, 32)
  const pos=g.attributes.position
  const cores=[]
  for(let i=0;i<pos.count;i++){
    const dx=Math.max(0, Math.abs(pos.getX(i))-w/2)
    const dz=Math.max(0, Math.abs(pos.getY(i))-d/2)
    cores.push(0, 0, 0, forca*Math.max(0, 1-Math.hypot(dx, dz)/raio)**2)
  }
  g.setAttribute('color', new T.Float32BufferAttribute(cores, 4))
  const sombra=new T.Mesh(g, new T.MeshBasicMaterial({transparent:true, vertexColors:true, depthWrite:false}))
  sombra.rotation.set(-Math.PI/2, angulo, 0,'YXZ')
  sombra.position.set(x, y, z)
  p.add(sombra)
}
