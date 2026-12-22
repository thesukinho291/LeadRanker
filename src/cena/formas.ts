import * as T from 'three'
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
export const azul=0x1f4fa3, verde=0x1e7a46, ouro=0xf2c230, ferro=0x252729, creme=0xfff1d6, vidro=0x344749

export function grupo(p:T.Object3D, n:string, x=0, y=0, z=0, a=0){
  const g=new T.Group()
  g.name=n
  g.position.set(x, y, z)
  g.rotation.y=a
  p.add(g)
  return g
}

export function grao(){
  const dados=new Uint8Array(256*256)
  let seed=83
  for(let i=0;i<dados.length;i++){
    seed=seed*16807%2147483647
    dados[i]=seed%256
  }
  const mapa=new T.DataTexture(dados, 256, 256, T.RedFormat)
  mapa.wrapS=mapa.wrapT=T.RepeatWrapping
  mapa.generateMipmaps=true
  mapa.minFilter=T.LinearMipmapLinearFilter
  mapa.magFilter=T.LinearFilter
  mapa.needsUpdate=true
  return mapa
}

export function oficina(){
  const temporario=new T.MeshBasicMaterial()
  const raiz=new T.Group(), lotes=new Map<string, T.Mesh<T.BufferGeometry, T.Material>[]>()
  const folha=new T.BufferGeometry()
  folha.setAttribute('position', new T.Float32BufferAttribute([0, 0, -.5, -.42, 0, 0, 0, .16, 0, .42, 0, 0, 0, 0, .5], 3))
  folha.setIndex([0, 1, 2, 2, 1, 4, 0, 2, 3, 3, 2, 4])
  folha.computeVertexNormals()
  const formas={
    folha,
    bloco:new T.BoxGeometry(),
    borda:new RoundedBoxGeometry(1, 1, 1, 1, .1),
    rolo:new T.CylinderGeometry(.5, .5, 1, 12),
    roloGrande:new T.CylinderGeometry(.5, .5, 1, 36),
    bola:new T.SphereGeometry(.5, 10, 6),
    bolaGrande:new T.SphereGeometry(.5, 24, 16),
    telha:new T.CylinderGeometry(.44, .5, 1, 6, 1, true, Math.PI/2, Math.PI)
  }
  function b(p:T.Object3D, c:number, x:number, y:number, z:number, w:number, h:number, d:number, t:keyof typeof formas='bloco', lote=''){
    // Roda, caixa-d'água e alfinete de perto: com poucos lados, o contorno fica quinado.
    if(t==='rolo'&&w>.3)t='roloGrande'
    if(t==='bola'&&w>.5)t='bolaGrande'
    const m=new T.Mesh(formas[t], temporario)
    m.position.set(x, y, z)
    m.scale.set(w, h, d)
    p.add(m)
    const k=lote+t+(c===0x282929?"fio":"")+(c===vidro?'vidro':c===ferro?'metal':h>2&&t==='bloco'?'reboco':'')
    if(!lotes.has(k))lotes.set(k,[])
    m.userData.cor=c
    lotes.get(k)!.push(m)
    return m
  }
  function fio(p:T.Object3D, c:number, r:number, a:number[], b2:number[]){
    const v=new T.Vector3(...a), u=new T.Vector3(...b2), meio=v.clone().lerp(u, .5)
    const m=b(p, c, meio.x, meio.y, meio.z, r, v.distanceTo(u), r,'rolo')
    m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), u.sub(v).normalize())
    return m
  }
  function fechar(){
    temporario.dispose()
    raiz.updateMatrixWorld()
    for(const [nome, lista] of lotes){
      const m=new T.InstancedMesh(lista[0].geometry, new T.MeshStandardMaterial({roughness:nome.includes('vidro')?.13:nome.includes('metal')?.39:.82, metalness:nome.includes('metal')?.48:nome.includes('vidro')?.26:0, side:nome==='folha'?T.DoubleSide:T.FrontSide}), lista.length)
      if(nome.endsWith('reboco')) m.material.bumpMap=grao()
      m.material.bumpScale=.012
      m.name=nome
      m.receiveShadow=true
      m.castShadow=!nome.endsWith("fio")
      lista.forEach((o, i)=>{
        m.setMatrixAt(i, o.matrixWorld)
        m.setColorAt(i, new T.Color(o.userData.cor))
        o.removeFromParent()
      })
      raiz.add(m)
    }
  }
  return {
    raiz,
    b,
    fio,
    fechar
  }
}
export type Kit=ReturnType<typeof oficina>
