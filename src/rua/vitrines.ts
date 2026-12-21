import {creme,ferro,azul,grupo,type Kit} from '../cena/formas'
import type {Familia} from './ramos'

const madeira=0xa85635, couro=0x9b3d30, menta=0x4da792, porcelana=0xf4ede0
const capas=[0xb83f38,0x437a96,0xe79252,0x498567,0x72465b]

export function vitrine({raiz,b,fio}:Kit,ramo:Familia,x:number){
  const g=grupo(raiz,'Vitrine '+ramo,x,0,-.54)
  function mesa(y=.7){
    b(g,madeira,0,y/2,0,3.14,y,.52,'borda')
    b(g,creme,0,y,0,3.25,.075,.59)
    for(let i=-6;i<=6;i++) b(g,0x813f2a,i*.22,y/2,.26,.02,y*.82,.016)
  }
  function prateleira(y:number){
    b(g,madeira,0,y,0,3.2,.07,.52)
  }
  function frasco(u:number,y:number,cor:number){
    b(g,cor,u,y+.17,0,.21,.34,.21,'rolo')
    b(g,porcelana,u,y+.35,0,.14,.07,.14,'rolo')
    b(g,creme,u,y+.16,.102,.13,.12,.018)
  }
  function vaso(u:number,y:number,flores=false){
    b(g,madeira,u,y+.18,0,.42,.36,.42,'rolo')
    b(g,0xd88560,u,y+.34,0,.48,.09,.48,'rolo')
    for(let j=-2;j<=2;j++){
      const v=y+.98-.12*Math.abs(j)
      fio(g,0x326d45,.028,[u,y+.32,0],[u+j*.15,v,0])
      b(g,j%2?0x578f41:0x30603e,u+j*.13,v-.11,j%2*.09,.19,.52,.13,'bola').rotation.z=-j*.45
      if(flores){
        b(g,j%2?0xd34c69:0xffb09a,u+j*.15,v+.09,.08,.27,.26,.21,'bola')
        b(g,creme,u+j*.15,v+.09,.19,.09,.09,.08,'bola')
      }
    }
  }
  function banco(u:number,y:number){
    b(g,ferro,u,y/2,0,.1,y,.1,'rolo')
    b(g,ferro,u,.045,0,.58,.09,.58,'rolo')
    b(g,couro,u,y,0,.78,.16,.65,'borda')
    b(g,couro,u,y+.34,-.27,.73,.66,.13,'borda')
  }
  switch(ramo){
    case 'pao':
      mesa(.67)
      for(let j=0;j<3;j++){
        const y=.76+j*.46
        prateleira(y)
        for(let i=-4;i<=4;i++){
          b(g,j%2?0xcf803a:0xeab762,i*.345,y+.15,0,.325,.23,.33,'bola')
          b(g,creme,i*.345,y+.226,.107,.13,.029,.036,'bola').rotation.z=.35
        }
      }
      break
    case 'beleza':
      for(const u of [-.81,.81]){
        b(g,creme,u,1.51,-.49,1.07,1.78,.11,'borda')
        b(g,0x89acb1,u,1.51,-.41,.95,1.65,.08,'borda')
        banco(u,.6)
        for(const s of [-1,1]) b(g,couro,u+s*.37,.78,0,.1,.33,.58,'borda')
      }
      break
    case 'comida':
      for(const s of [-1,1]) banco(s*1.04,.52)
      b(g,ferro,0,.46,0,.16,.92,.16,'rolo')
      b(g,madeira,0,.91,0,1.56,.11,.85,'rolo')
      b(g,porcelana,0,1,0,.76,.07,.61,'rolo')
      b(g,0xb8c2c0,0,1.06,0,.65,.45,.54,'bola')
      b(g,ferro,0,1.31,0,.098,.09,.09,'bola')
      for(const u of [-1,0,1]){
        b(g,ferro,u,2.43,0,.025,.72,.025)
        b(g,couro,u,2.07,0,.54,.32,.54,'bola')
        b(g,creme,u,1.97,0,.26,.23,.26,'bola')
      }
      break
    case 'treino':
      for(const s of [-1,1]){
        b(g,couro,s*.93,.86,0,.1,1.72,.13)
        b(g,ferro,s*.93,.08,0,.51,.16,.68)
      }
      for(const y of [.85,1.55]){
        b(g,porcelana,0,y,.13,.065,3,.065,'rolo').rotation.z=1.57
        for(const s of [-1,1]) for(let i=0;i<2;i++){
          const d=.62-i*.17
          b(g,ferro,s*(1.1+i*.17),y,.13,d,.15,d,'rolo').rotation.z=1.57
        }
      }
      b(g,couro,0,.42,.12,1.46,.2,.49,'borda')
      for(const u of [-.55,.55]) b(g,ferro,u,.2,.12,.11,.4,.42)
      break
    case 'pet':
      mesa(.48)
      for(const u of [-.73,.73]){
        const pelo=u<0?0xd39a61:0xf6e3cb
        b(g,pelo,u,1,0,.72,.94,.53,'bola')
        b(g,pelo,u,1.53,0,.86,.78,.62,'bola')
        for(const s of [-1,1]){
          b(g,madeira,u+s*.39,1.51,0,.28,.59,.29,'bola').rotation.z=s*.24
          b(g,ferro,u+s*.15,1.58,.29,.088,.1,.07,'bola')
          b(g,pelo,u+s*.21,.63,.19,.29,.21,.27,'bola')
        }
        b(g,creme,u,1.35,.27,.39,.26,.24,'bola')
        b(g,ferro,u,1.4,.4,.15,.11,.07,'bola')
        b(g,couro,u,1.16,0,.63,.11,.55,'rolo')
      }
      break
    case 'saude':
    case 'farmacia':
      mesa()
      for(const u of [-1.12,1.12]) for(const y of [.78,1.37]){
        b(g,porcelana,u,y,0,.81,.045,.39)
        for(let j=-1;j<=1;j++) frasco(u+.24*j,y,j===0?azul:menta)
      }
      for(const r of [0,1.57]) b(g,ramo==='saude'?menta:couro,0,1.63,0,.31,1.17,.15,'borda').rotation.z=r
      if(ramo==='saude') banco(-.44,.52)
      break
    case 'carro':
      for(let j=0;j<4;j++) b(g,ferro,-1.13,.165+j*.336,0,.83,.32,.83,'rolo')
      b(g,couro,.55,.55,0,1.65,1.1,.6,'borda')
      for(let j=0;j<5;j++) b(g,porcelana,.55,.18+j*.19,.31,1.34,.038,.04)
      for(const u of [.12,.98]){
        b(g,ferro,u,1.59,0,.89,.32,.89,'rolo').rotation.x=1.57
        b(g,0xb1b4bb,u,1.59,.17,.53,.04,.53,'rolo').rotation.x=1.57
        b(g,ferro,u,1.59,.2,.16,.06,.16,'rolo').rotation.x=1.57
      }
      break
    case 'roupa':
      b(g,ferro,0,2.24,0,3.2,.05,.05)
      for(let j=-1;j<=1;j++){
        const cor=capas[j+1]
        b(g,creme,j,2.07,0,.04,.34,.04)
        b(g,cor,j,1.36,0,.61,1.08,.19,'borda')
        for(const s of [-1,1]) b(g,cor,j+s*.36,1.65,0,.27,.47,.19,'borda').rotation.z=s*.56
        b(g,creme,j,1.9,.09,.28,.18,.07,'bola')
      }
      break
    case 'mercado':
    case 'papel':
      mesa(.48)
      for(let j=0;j<3;j++){
        const y=.57+j*.54
        prateleira(y)
        for(let i=-7;i<=7;i++){
          const cor=capas[(j+i+10)%5]
          if(ramo==='papel'){
            b(g,cor,i*.2,y+.23,0,.17,.4+(i%3)*.035,.29)
            b(g,creme,i*.2,y+.13,.15,.135,.035,.01)
          }else b(g,[0xb63e29,0x79a543,0xef8534][j],i*.2,y+.17,0,.215,.25,.22,'bola')
        }
      }
      break
    case 'flor':
      mesa(.46)
      for(let i=-1;i<=1;i++) vaso(i,.5,true)
      vaso(0,.02,true)
      break
    case 'geral':
      mesa(.58)
      vaso(-1.14,.63)
      for(const y of [.64,1.39]){
        prateleira(y)
        for(let i=0;i<3;i++){
          const u=i*.76-.42
          b(g,capas[i+(y>1?2:0)],u,y+.28,0,.6,.48,.44,'borda')
          b(g,creme,u,y+.49,0,.64,.08,.46)
          b(g,creme,u,y+.26,.23,.075,.47,.02)
          for(const s of [-1,1]) b(g,creme,u+s*.09,y+.58,0,.23,.1,.11,'bola').rotation.z=s*.46
        }
      }
  }
}
