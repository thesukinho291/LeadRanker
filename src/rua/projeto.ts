import type { CenaDaRua, LojaDaRua } from './contrato'

const tintas = [
  ['#adc196','#21834c','#185337'], ['#edbfaa','#c35741','#702f24'],
  ['#aac6d9','#28579b','#193965'], ['#d6c3db','#805383','#502d51'],
  ['#96c6b9','#177b7e','#174b51'], ['#e0d9ca','#3f6390','#193856'],
  ['#dfaaa8','#a23850','#682332'], ['#c1c9dc','#525895','#32345e'],
]
export const placas = { quente:'#f7c52c', bom:'#f7c52c', medio:'#fffdf4', frio:'#b5bcc4' }
export const brilho = { quente:1, bom:.58, medio:.15, frio:0 }
export const passo = 5.7

export function projeto(id:string) {
  if(id==='fachada0') return {parede:tintas[0][0],lona:tintas[0][1],tinta:tintas[0][2],
    altura:4.65,topo:0,toldo:0,extra:3,invertida:false}
  let n = 2166136261
  for (const letra of id) n = Math.imul(n ^ letra.charCodeAt(0),16777619)
  n = Math.imul(n ^ n>>>16, 0x45d9f3b) >>> 0
  const [parede, lona, tinta] = tintas[n%8]
  return { parede,lona,tinta, altura:3.95+((n>>>5)%12)*.1,
    topo:(n>>>10)%3, toldo:id==='fachada-1'?2:id==='fachada1'?1:(n>>>13)%4,
    extra:id==='fachada-1'?5:(n>>>17)%6, invertida:!!(n&16) }
}

export function indice(c:CenaDaRua) {
  return c.tipo==='lojas'?Math.max(0,c.lojas.findIndex(l=>l.id===c.atual)):0
}

export function lojaEm(c:CenaDaRua,i:number):LojaDaRua|undefined {
  if(c.tipo==='lojas') return c.lojas[i]
  const ramo=i===0 && c.tipo==='digitando'?c.ramo.trim():''
  return {id:'fachada'+i,nome:ramo.charAt(0).toUpperCase()+ramo.slice(1),ramo,nota:-1,temperatura:'quente'}
}

export function linhas(nome:string) {
  const limpo=nome.trim().replace(/\s+/g,' ')
  if(limpo.length<=18) return [limpo]
  let corte=Math.min(22,Math.ceil(limpo.length/2))
  const espacos=[...limpo.matchAll(/ /g)].map(m=>m.index).filter(i=>i>=7 && i<=22)
  if(espacos.length) corte=espacos.sort((a,b)=>Math.abs(a-corte)-Math.abs(b-corte))[0]
  const resto=limpo.slice(corte).trim()
  return [limpo.slice(0,corte),resto.length>23?resto.slice(0,22)+'…':resto]
}

export function quadro(w:number,h:number,ficha:boolean) {
  const cabe=ficha?5.65:9
  const perto=ficha?Math.min(15,w/49):Math.min(24,w/h*9.4)
  // Faixa baixa: afasta a câmera e mostra mais lojas. Espreme a altura só até 20%, senão elas saem achatadas.
  const largura=Math.max(8.6,perto,Math.min(33,.8*cabe*w/h))
  const altura=largura*h/w
  return {largura,altura,escala:Math.min(1,altura/cabe),base:ficha?.94:.715}
}
