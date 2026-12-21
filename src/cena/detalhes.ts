import {grupo, ferro, creme, verde, type Kit} from './formas'
import {placa} from './texturas'

export function detalhes({raiz, b, fio}:Kit){
  const poste=grupo(raiz,'Rede elétrica', 6.88, 0, -3.21)
  b(poste, 0x99968e, 0, 3.35, 0, .21, 6.7, .21,'rolo')
  b(poste, ferro, 0, 6.37, 0, 1.54, .1, .1)
  b(poste, 0x818789, .36, 5.42, 0, .53, .92, .53,'rolo')
  for(const y of [5, 5.8])b(poste, ferro, .36, y, 0, .57, .05, .57,'rolo')
  const segundo=grupo(raiz,'Poste de apoio', 6.88, -.175, -8.35)
  b(segundo, 0x99968e, 0, 3.42, 0, .19, 6.84, .19,'rolo')
  b(segundo, ferro, 0, 6.545, 0, 1.54, .1, .1)
  for(const x of [-.63, 0, .63]){
    b(poste, ferro, x, 6.51, 0, .11, .23, .11,'rolo')
    b(segundo, ferro, x, 6.685, 0, .11, .23, .11,'rolo')
    const ponto=(t:number)=>[x, 6.61-2*t*(1-t), -5.14*t]
    for(let j=0;j<10;j++)fio(poste, 0x282929, .024, ponto(j/10), ponto((j+1)/10))
  }
  fio(poste, ferro, .075, [0, 4.3, 0], [0, 4.65, 1.36])
  b(poste, ferro, 0, 4.62, 1.42, .46, .13, .7, 'borda')
  b(poste, creme, 0, 4.54, 1.42, .38, .14, .59, 'bola', 'lampada')
  placa(poste, 0, 2.38, .13, 1.31, .36,'#1f4fa3','#ffffff','Rua das Flores')
  b(poste, verde, -.38, .86, 0, .5, .68, .5,'rolo')
  b(poste, ferro, -.38, 1.21, 0, .54, .06, .54,'rolo')
  const arv=grupo(raiz,'Canteiro e árvore', -6.84, 0, -5.26)
  b(arv, creme, 0, .085, 0, 1.05, .17, 1.05,'borda')
  b(arv, 0x67513c, 0, .175, 0, .91, .03, .91)
  let seed=452
  function sorte(){
    seed=seed*16807%2147483647
    return seed/2147483647
  }
  const tronco=[[0, 0, 0],[.09, .92, .05],[.02, 1.54, .09],[.17, 2.22, 0]]
  for(let i=0;i<3;i++)fio(arv, 0x674732, .27-i*.045, tronco[i], tronco[i+1])
  const tons=[0x35512c, 0x536f35, 0x738e40, 0x93a84e]
  for(let j=0;j<18;j++){
    const a=j*2.4
    const r=.35+sorte()*.69
    const x=Math.cos(a)*r, z=Math.sin(a)*r, y=4.33-r+sorte()*.58
    const junta=[x*.53, 2.59+sorte()*.44, z*.53]
    fio(arv, 0x71523b, .087, tronco[2+j%2], junta)
    fio(arv, 0x71523b, .05, junta,[x, y, z])
    for(let k=0;k<300;k++){
      const u=sorte()*6.28, v=sorte()*2-1
      const raio=.69*Math.cbrt(sorte())
      const largura=raio*Math.sqrt(1-v*v)
      const cor=tons[Math.floor(sorte()*2.6+(v+1)*.65)]
      const folha=b(arv, cor, x+largura*Math.cos(u), y+v*raio*.83, z+largura*Math.sin(u), .16, .16, .22,'folha')
      folha.rotation.set(sorte()*2-1, u, sorte()*2-1)
    }
  }
  const ar=grupo(raiz,'Condensadora', 4.85, 2.88, -4.52, .785)
  b(ar, creme, 0, 0, 0, .43, .57, .89,'borda')
  b(ar, ferro, .22, 0, 0, .45, .025, .45,'rolo').rotation.z=1.57
  for(let j=-4;j<=4;j++)b(ar, creme, .24, j*.05, 0, .02, .019, .47)
}
