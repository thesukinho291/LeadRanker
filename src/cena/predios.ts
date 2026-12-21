import * as T from 'three'
import {grupo, azul, creme, ferro, verde, vidro, type Kit} from './formas'
import {placa} from './texturas'

export function predios({raiz, b, fio}:Kit){
  const notas:T.Group[]=[], pinos:T.Group[]=[]
  const lojas=['Oficina do Beto','Padaria Aurora','Salão Lumi']
  for(const [i, nome] of lojas.entries()){
    const s=i-1, a=s*Math.PI/4, w=s?5:4, H=s?3.85:4.25
    const g=grupo(raiz, nome, s*(2+2.5*Math.SQRT1_2), 0, -Math.abs(s)*2.5*Math.SQRT1_2, a)
    const cor=[0xdedbd0, 0xadc196, 0xe6bba8][i]
    const fundo=s?2.8:1
    b(g, cor, 0, H/2, -fundo-.08, w, H, .16)
    for(const j of [-1, 1]){
      b(g, cor, j*(w/2-.18), H/2, -fundo/2, .36, H, fundo)
      b(g, s?azul:verde, j*(w/2-.18), .23, .018, .36, .46, .04)
      b(g, creme, j*(w/2-.18), 2.82, .022, .39, .09, .08)
    }
    b(g, cor, 0, H-.56, -fundo/2, w, 1.12, fundo+.04)
    b(g, creme, 0, H, .01, w, .12, .22,'borda')
    b(g, creme, 0, H-1.12, .04, w, .07, .14)
    placa(g, 0, H-.56, .06, w-.44, .92,['#eae5d8','#fff0cd','#edc9bb'][i],['#183560','#185337','#65352b'][i], nome,['M E C Â N I C A   G E R A L','P Ã E S   •   C A F É   •   D O C E S','C A B E L O   &   E S T É T I C A'][i])
    if(s){
      const telhado=grupo(g,'Barro', 0, H-.06, -.1)
      telhado.rotation.x=.18
      b(telhado, 0x98472f, 0, 0, -1.44, 5, .08, 2.9)
      for(let k=0;k<25;k++)for(let j=0;j<8;j++)
      b(telhado,[0xbf6443, 0xd27b51, 0xc67148][(k*7+j*j)%3], k*.2-2.4, .045, -.18-j*.36, .212, .39, .17,'telha').rotation.x=Math.PI/2
    }else{
      b(g, cor, 0, H-.28, -1.45, 4, .48, 1.1)
      b(g, 0xbbb5a5, 0, H, -1.48, 4, .08, 2.9)
      b(g, azul, .45, H+.53, -1.9, 1.46, 1, 1.46,'rolo')
      for(const y of [.24, .53, .83, 1.04])b(g, azul, .45, H+y, -1.9, 1.53, .065, 1.53,'rolo')
      fio(g, ferro, .035,[-1, H, -1],[-1, 6, -1])
      for(let j=0;j<5;j++)b(g, ferro, -1, 5.9, -1+j*.14, .8-j*.09, .025, .025)
      b(g, ferro, -1, 5.9, -.72, .03, .03, .65)
    }
    if(!i){
      b(g, 0x484440, 0, 1.35, -2.69, 4.3, 2.7, .06, "bloco", "oficina")
      for(let j=0;j<8;j++)b(g, 0x989995, 0, 2.7-j*.065, -.04, 4.3, .057, .12,'borda')
      for(const j of [-1, 1]){
        b(g, azul, j*1.23, 1.08, -1.32, .23, 2.16, .25)
        b(g, ferro, j*.95, .3, -1.32, .76, .12, .18)
      }
      for(let j=0;j<4;j++)b(g, ferro, -1.77, .13+j*.26, -.49, .73, .25, .73,'rolo')
      b(g, 0xa33327, .2, .47, -2.33, 1.7, .94, .62,'borda')
      for(let j=0;j<5;j++)b(g, creme, .2, .18+j*.16, -2, .98, .028, .04)
    }else{
      b(g, vidro, 0, 1.35, -.88, w-.7, 2.7, .08, "bloco", s?"salao":"padaria")
      for(let j=0;j<=4;j++)b(g, ferro,(w-.72)*(j/4-.5), 1.36, -.025, .055, 2.72, .08)
      b(g, ferro, 0, 2.36, -.025, w-.7, .065, .08)
      if(!s){
        for(let j=0;j<16;j++){
          const x=-1.875+j*.25, c=j%2?creme:verde
          b(g, c, x, 2.85, .47, .25, .05, 1.15).rotation.x=.42
          b(g, c, x, 2.54, .99, .25, .21, .045,'borda')
        }
        b(g, 0x955633, .4, .37, -.32, 2.38, .74, .58,'borda')
        for(let j=0;j<3;j++){
          b(g, 0xbf8852, .4, .78+j*.42, -.32, 2.38, .05, .55)
          for(let k=0;k<9;k++){
            const x=-.63+k*.255, y=.89+j*.42
            b(g, j===1?0xe49b41:0xf2bc65, x, y, -.29, .23, .17, .42,'bola')
            b(g, 0xffdb93, x, y+.066, -.24, .127, .026, .23,'bola')
          }
        }
        placa(g, -1.23, 1.22, .03, .65, .27,'#164332','#ffffff','ABERTO')
      }else{
        for(const x of [-1, 1]){
          b(g, 0xdcc6a8, x, 1.52, -.78, 1.13, 1.65, .06,'borda')
          b(g, 0x94a8a7, x, 1.52, -.73, 1, 1.5, .05,'borda')
          b(g, ferro, x, .31, -.29, .12, .62, .12,'rolo')
          b(g, 0x804332, x, .62, -.29, .75, .2, .58,'borda')
          b(g, 0x804332, x, .91, -.09, .75, .6, .14,'borda')
        }
      }
    }
    const suporte=grupo(g,'Braço de ferro', s?s*1.72:-1.81, s?H-1.18:2.36, .045)
    const alcance=s?.69:1.13
    b(suporte, ferro, 0, 0, alcance/2, .055, .06, alcance)
    b(suporte, ferro, 0, 0, 0, .14, .25, .08)
    fio(suporte, ferro, .037,[0, -.1, 0],[0, 0, .39])
    const gancho=grupo(suporte,'Travessa', 0, 0, alcance, -a*.78)
    b(gancho, ferro, 0, 0, 0, .85, .05, .055)
    const nota=grupo(gancho,'Correntes e nota')
    notas.push(nota)
    for(const x of [-.31, .31]){
      for(let k=0;k<5;k++){
        const elo=new T.Mesh(new T.TorusGeometry(.024, .007, 5, 8), new T.MeshStandardMaterial({color:ferro, metalness:.6}))
        elo.position.set(x, -.027-k*.037, 0)
        elo.rotation.y=k%2*1.57
        nota.add(elo)
      }
    }
    placa(nota, 0, -.525, 0, .91, .71,'#f2c230','#201e17',['61','92','78'][i])
    const pin=grupo(g,'Localização', 0, H+1.37, 0)
    pinos.push(pin)
    const m=new T.Mesh(new T.SphereGeometry(.28, 16, 10), new T.MeshStandardMaterial({color:azul}))
    pin.add(m)
    const ponta=new T.Mesh(new T.ConeGeometry(.22, .48, 16), m.material)
    ponta.rotation.z=Math.PI
    ponta.position.y=-.29
    pin.add(ponta)
  }
  return {notas, pinos}
}
