import * as T from 'three'
import {grupo,creme,ferro,vidro,type Kit} from './formas'
export function rua({raiz,b,fio}:Kit){
 function base(nome:string,pontos:number[][],y:number,h:number,c:number){
 const forma=new T.Shape(pontos.map(([x,z])=>new T.Vector2(x,-z)))
 const m=new T.Mesh(new T.ExtrudeGeometry(forma,{depth:h,bevelThickness:.035,bevelSize:.035,bevelSegments:2}),new T.MeshStandardMaterial({color:c}))
 m.name=nome;m.rotation.x=-Math.PI/2;m.position.y=y;m.receiveShadow=true;raiz.add(m)}
 base('Asfalto',[[-9,-6],[9,-6],[9,-1],[2,6],[-2,6],[-9,-1]],-.55,.34,0x16181b)
 base('Calçada',[[-7.5,-6],[7.5,-6],[7.5,-3],[2.5,2],[-2.5,2],[-7.5,-3]],-.18,.13,0x5c6168)
 for(let j=0;j<49;j++)for(let k=-46;k<=46;k++){
 const z=1.91-j*.16,x=k*.16
 if(Math.abs(x)+z>4.35||Math.abs(x)+z<1.84)continue
 b(raiz,Math.cos(6*z+1.8*Math.sin(x*3))>.42?0x41403b:(j+k)%3?0xd9d2bf:0xc8bfa9,x,-.015,z,.152,.03,.152)}
 for(const s of [-1,1]){
 const g=grupo(raiz,'Meio-fio',2.5*s,0,2,s*Math.PI/4)
 for(let j=0;j<14;j++)b(g,0xaea99e,s*(.25+j*.5),-.09,.04,.49,.18,.17,'borda')
 if(s>0)for(let j=0;j<6;j++)b(g,creme,.42+j*.63,-.17,1.72,.32,.008,2.45)}
 for(let j=0;j<10;j++)b(raiz,0xbdb8ac,-2.25+j*.5,-.09,2.04,.49,.18,.17,'borda')
 const carro=grupo(raiz,'Hatch',-4.55,-.175,1.99,-Math.PI/4)
 const prata=0xbabbb5
 b(carro,prata,0,.57,0,3.71,.68,1.62,'borda')
 b(carro,vidro,-.23,1,0,2.41,.73,1.48,'borda')
 b(carro,prata,-.28,1.37,0,2.03,.12,1.42,'borda')
 for(const s of [-1,1]){
 for(const j of [-1,1]){
 b(carro,ferro,1.19*j,.31,s*.76,.62,.21,.62,'rolo').rotation.x=1.57
 b(carro,prata,1.19*j,.31,s*.87,.36,.03,.36,'rolo').rotation.x=1.57
 fio(carro,prata,.086,[-.25+j,1.35,s*.68],[-.23+j*1.22,.85,s*.73])}
 b(carro,ferro,-.26,1.09,s*.74,.1,.52,.036)
 b(carro,creme,1.84,.68,s*.51,.06,.18,.38,'borda')
 b(carro,0xb43522,-1.84,.67,s*.58,.065,.26,.24,'borda')
 b(carro,ferro,.72,1,s*.84,.22,.12,.23,'borda')}
 b(carro,ferro,1.86,.48,0,.04,.17,.94)
 const moto=grupo(raiz,'Moto',5.84,-.175,-.26,.785)
 for(const s of [-1,1]){
 b(moto,ferro,s*.61,.29,0,.58,.16,.58,'rolo').rotation.x=1.57
 b(moto,0x888985,s*.61,.29,0,.36,.17,.36,'rolo').rotation.x=1.57
 fio(moto,ferro,.09,[s*.61,.29,0],[.25,.89,0])}
 b(moto,ferro,-.29,.76,0,.82,.16,.4,'borda')
 b(moto,0x953425,.14,.75,0,.54,.42,.43,'bola')
 b(moto,ferro,.25,1,0,.06,.06,.64)
 fio(moto,ferro,.04,[0,.52,0],[0,0,.27])
}
