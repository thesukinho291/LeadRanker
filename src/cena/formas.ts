import * as T from 'three'
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
export const cal=0xf4f5f6,azul=0x1f4fa3,verde=0x1e7a46,ouro=0xf2c230,ferro=0x252729,creme=0xfff1d6,vidro=0x344749
export function grupo(p:T.Object3D,n:string,x=0,y=0,z=0,a=0){
 const g=new T.Group();g.name=n;g.position.set(x,y,z);g.rotation.y=a;p.add(g);return g
}
export function oficina(){
 const raiz=new T.Group(),lotes=new Map<string,T.Mesh[]>()
 const formas={bloco:new T.BoxGeometry(),borda:new RoundedBoxGeometry(1,1,1,1,.1),rolo:new T.CylinderGeometry(.5,.5,1,12),bola:new T.SphereGeometry(.5,10,6),telha:new T.CylinderGeometry(.44,.5,1,6,1,true,Math.PI/2,Math.PI)}
 function b(p:T.Object3D,c:number,x:number,y:number,z:number,w:number,h:number,d:number,t:keyof typeof formas='bloco'){
 const m=new T.Mesh(formas[t],undefined);m.position.set(x,y,z);m.scale.set(w,h,d);p.add(m)
 const k=t+(c===vidro?'vidro':'');if(!lotes.has(k))lotes.set(k,[])
 m.userData.cor=c;lotes.get(k)!.push(m);return m}
 function fio(p:T.Object3D,c:number,r:number,a:number[],b2:number[]){
 const v=new T.Vector3(...a),u=new T.Vector3(...b2),meio=v.clone().lerp(u,.5)
 const m=b(p,c,meio.x,meio.y,meio.z,r,v.distanceTo(u),r,'rolo')
 m.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),u.sub(v).normalize());return m}
 function fechar(){
 raiz.updateMatrixWorld()
 for(const [nome,lista] of lotes){
 const m=new T.InstancedMesh(lista[0].geometry,new T.MeshStandardMaterial({roughness:nome.includes('vidro')?.19:.79}),lista.length)
 m.name=nome;m.castShadow=m.receiveShadow=true
 lista.forEach((o,i)=>{m.setMatrixAt(i,o.matrixWorld);m.setColorAt(i,new T.Color(o.userData.cor));o.removeFromParent()})
 raiz.add(m)}
 }
 return {raiz,b,fio,fechar}
}
export type Kit=ReturnType<typeof oficina>
