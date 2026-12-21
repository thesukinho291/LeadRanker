import {grupo,ferro,creme,verde,type Kit} from './formas'
import {placa} from './texturas'
export function detalhes({raiz,b,fio}:Kit){
 const poste=grupo(raiz,'Rede elétrica',4.87,0,-.89)
 b(poste,0x99968e,0,3.35,0,.21,6.7,.21,'rolo')
 b(poste,ferro,0,6.37,0,1.54,.1,.1)
 b(poste,0x818789,.36,5.42,0,.53,.92,.53,'rolo')
 for(const y of [5,5.8])b(poste,ferro,.36,y,0,.57,.05,.57,'rolo')
 for(const x of [-.63,0,.63]){
 b(poste,ferro,x,6.51,0,.11,.23,.11,'rolo')
 const ponto=(t:number)=>[x+2*t,6.62-2*t*(1-t),-5*t]
 for(let j=0;j<10;j++)fio(poste,ferro,.024,ponto(j/10),ponto((j+1)/10))}
 placa(poste,0,2.38,.13,1.31,.36,'#1f4fa3','#ffffff','Rua das Flores')
 b(poste,verde,-.38,.86,0,.5,.68,.5,'rolo')
 b(poste,ferro,-.38,1.21,0,.54,.06,.54,'rolo')
 const arv=grupo(raiz,'Canteiro e árvore',-5.38,0,-1.55)
 b(arv,creme,0,.085,0,1.05,.17,1.05,'borda')
 b(arv,0x67513c,0,.175,0,.91,.03,.91)
 fio(arv,0x71523b,.23,[0,0,0],[.11,2.68,0])
 for(let j=0;j<9;j++){
 const x=Math.cos(j*4)*.74,z=Math.sin(j*4)*.69,y=3+j%3*.42
 fio(arv,0x725239,.09,[.08,1.68,0],[x,y,z])
 for(let k=0;k<15;k++)b(arv,[0x576b31,0x788641,0x455c32][k%3],x+.47*Math.sin(k*7),y+.43*Math.cos(k*5),z+.5*Math.cos(k*2),.78,.69,.81,'bola')}
 const ar=grupo(raiz,'Condensadora',4.85,2.88,-4.52,.785)
 b(ar,creme,0,0,0,.43,.57,.89,'borda')
 b(ar,ferro,.22,0,0,.45,.025,.45,'rolo').rotation.z=1.57
 for(let j=-4;j<=4;j++)b(ar,creme,.24,j*.05,0,.02,.019,.47)
}

