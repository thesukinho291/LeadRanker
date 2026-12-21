import type {CenaDaRua} from './contrato'
import {indice,passo,projeto} from './projeto'

export function mapa(c:CenaDaRua){
  const centros:number[]=[], larguras:number[]=[]
  let x=0
  if(c.tipo==='lojas'){
    for(const loja of c.lojas){
      const w=5+(Math.round(projeto(loja.id).altura*10)%8)*.2
      larguras.push(w)
      centros.push(x+w/2)
      x+=w
    }
  }
  const centro=(i:number)=>centros[i]===undefined?i*passo:centros[i]-centros[0]
  const largura=(i:number)=>larguras[i]??passo
  const ultimo=Math.max(0,centros.length-1)
  function perto(pos:number){
    if(c.tipo!=='lojas') return Math.round(pos/passo)
    let i=0
    while(i<ultimo && pos>centro(i)+largura(i)/2) i++
    return i
  }
  return {centro,largura,perto,ultimo,alvo:centro(indice(c))}
}

export function movimento(){
  let x=0,v=0,inicio=0,velocidade=0,tempo=1,duracao=1,alvo=0
  let procurando=false,arrastando=false
  function ir(destino:number,chegada=false){
    procurando=arrastando=false
    alvo=destino
    const distancia=alvo-x
    if(Math.abs(distancia)>3*6.4 && !chegada){
      x=alvo-Math.sign(distancia)*2*passo
      v=0
    }
    inicio=x
    velocidade=v
    tempo=0
    duracao=chegada?.94:Math.min(.93,.48+Math.abs(alvo-x)*.029)
    if(Math.abs(x-alvo)<.001 && Math.abs(v)<.001) tempo=duracao
  }
  function andar(dt:number){
    if(arrastando) return false
    if(procurando){
      v+=(2.95-v)*(1-Math.exp(-dt*2.6))
      x+=v*dt
      return true
    }
    if(tempo>=duracao) return false
    tempo=Math.min(duracao,tempo+dt)
    const t=tempo/duracao
    // Mola amortecida, com velocidade contínua ao mudar de alvo.
    const d=inicio-alvo,k=6
    const a=velocidade*duracao+k*d
    const e=Math.exp(-k*t)
    const resto=(d+a*t)*e
    const corte=t*t*(3-2*t)
    x=alvo+resto*(1-corte)
    v=((a-k*(d+a*t))*e*(1-corte)-resto*6*t*(1-t))/duracao
    return t<1
  }
  return {
    get x(){return x},get v(){return v},get alvo(){return alvo},andar,ir,
    buscar(){procurando=true;arrastando=false},
    parar(pos:number){x=alvo=pos;v=0;tempo=duracao;procurando=arrastando=false},
    puxar(pos:number){x=pos;v=0;arrastando=true},
    deslocar(dx:number){x+=dx},
  }
}
