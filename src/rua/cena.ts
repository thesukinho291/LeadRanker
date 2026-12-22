import * as T from 'three'
import {luz} from '../cena/luz'
import {criarNitidez,custoDoQuadro} from '../cena/nitidez'
import {chao,hatch,ponta,poste} from './bairro'
import type {LojaDaRua,PropsRua} from './contrato'
import {criarLoja,liberar} from './loja'
import {indice,lojaEm,passo,quadro} from './projeto'
import {mapa,movimento} from './movimento'

type Trecho=ReturnType<typeof criarLoja> & {
  chave:string,id:string,avaliacao:string,abertura:number,letreiro:number,balanco:number,giro:number
}
const antigo=-10000
const limitar=T.MathUtils.clamp
const dia=new T.Color(0xffe6c4),lua=new T.Color(0x94baff)
// A rua é vista meio de lado: dá para ver a fundura das lojas sem entortar os letreiros.
const olhar=.15

export function criarRua(canvas:HTMLCanvasElement,leve:boolean){
  const r=new T.WebGLRenderer({canvas,alpha:true,antialias:true})
  const mundo=new T.Scene(),camera=new T.PerspectiveCamera(28,1,.05,100)
  const estudo=luz(mundo,r)
  const {sol,ceu}=estudo
  estudo.piso.visible=false
  sol.target.position.set(0,1,0)
  mundo.add(sol.target)
  if(leve) sol.shadow.mapSize.set(1024,1024)
  r.shadowMap.enabled=true
  r.shadowMap.type=T.PCFShadowMap
  r.shadowMap.autoUpdate=false
  const rua=new T.Group(), piso=chao(),carro=hatch(),esquerda=ponta(-1),direita=ponta(1)
  let sinal=poste('')
  rua.add(piso,carro.g,esquerda,direita,sinal)
  mundo.add(rua)
  // Mantém o mesmo número de luzes ao reciclar as fachadas.
  const focos=Array.from({length:leve?1:3},()=>{
    const foco=new T.PointLight(0xffc084,0,3.75)
    foco.name='Reflexo da vitrine'
    rua.add(foco)
    return foco
  })
  const lojas=new Map<number,Trecho>()
  const mov=movimento()
  let props:PropsRua|undefined
  let partida:LojaDaRua|undefined
  let mapaRua:ReturnType<typeof mapa>
  let tempo=0,chegada=antigo,origem=0,saida=antigo,entrada=antigo
  let posicaoSaida=0,selecionada=antigo,cidade=''
  let noite=0,de=0,meta=0,troca=antigo
  let pedido=0,anterior=0,visivel=false,perdeu=false,lento=false,pronto=false
  let avisar=(ativo:boolean)=>{void ativo}
  const nitidez=criarNitidez(leve)
  let medida=false
  let largura=0,altura=0,mouse=0,inclinacao=0,guinada=0
  let dedo:{id:number,x:number,origem:number,moveu:boolean}|undefined
  let conferencia:ReturnType<typeof setTimeout>|undefined
  const raio=new T.Raycaster(),frente=new T.Plane(new T.Vector3(0,0,1),0),ponto=new T.Vector3()

  function pedir(){
    if(props && visivel && !document.hidden && !perdeu && !lento && !pedido)
      pedido=requestAnimationFrame(render)
  }
  function pausar(){
    cancelAnimationFrame(pedido)
    pedido=anterior=0
  }
  function redimensionar(){
    largura=canvas.clientWidth
    altura=canvas.clientHeight
    if(!largura || !altura) return pausar()
    r.setPixelRatio(nitidez.pontos(largura,altura,devicePixelRatio))
    r.setSize(largura,altura,false)
    camera.aspect=largura/altura
    camera.updateProjectionMatrix()
    r.shadowMap.needsUpdate=true
    // Trocar o tamanho apaga a tela: desenha na hora para não piscar em branco.
    if(pronto && props){
      enquadrar(quadro(largura,altura,props.enquadramento==='ficha'),0)
      r.render(mundo,camera)
    }
    pedir()
  }
  function afinar(){
    for(let i=0;i<3 && nitidez.mediu(custoDoQuadro(r,mundo,camera));i++) redimensionar()
  }

  function atualizar(nova:PropsRua,escuro:boolean){
    const antes=props?.cena,c=nova.cena
    if(antes===c && props?.enquadramento===nova.enquadramento && meta===Number(escuro)){
      props=nova
      return
    }
    const mudou=antes?.tipo!==c.tipo
    const buscou=antes?.tipo==='procurando' && c.tipo==='lojas'
    const destino=indice(c)
    const anteriorX=mapaRua?.alvo
    mapaRua=mapa(c)
    props=nova
    if(!antes){
      de=noite=meta=Number(escuro)
      troca=antigo
      saida=antigo
    }
    if(meta!==Number(escuro)){
      de=noite
      meta=Number(escuro)
      troca=tempo
    }
    if(cidade!==c.cidade){
      cidade=c.cidade
      liberar(sinal)
      sinal=poste(c.cidade)
      rua.add(sinal)
      r.shadowMap.needsUpdate=true
    }
    if(mudou){
      dedo=undefined
      partida=antes?.tipo==='digitando' && c.tipo==='procurando'?lojaEm(antes,0):undefined
      selecionada=antigo
      chegada=buscou?tempo:antigo
      origem=destino
      if(c.tipo==='procurando'){
        entrada=tempo
        mov.buscar()
      }else if(buscou){
        saida=tempo
        posicaoSaida=carro.g.position.x-mov.x
        const resto=mov.x-Math.ceil((mov.x+mov.v*.16)/passo)*passo
        mov.deslocar(mapaRua.alvo+resto-mov.x)
        mov.ir(mapaRua.alvo,true)
      }else{
        saida=antigo
        mov.parar(mapaRua.alvo)
      }
    }else if(c.tipo==='lojas' && antes?.tipo==='lojas' &&
      (antes.atual!==c.atual || anteriorX!==mapaRua.alvo)){
      const salto=Math.abs(mapaRua.perto(mov.x)-destino)
      if(salto>3) mov.parar(mapaRua.centro(destino-2*Math.sign(mapaRua.alvo-mov.x)))
      mov.ir(mapaRua.alvo)
      selecionada=tempo+240
      const loja=lojas.get(destino)
      if(loja) loja.balanco=selecionada
    }
    pedir()
  }

  // A sombra cobre só o trecho que aparece: menor, ela fica mais nítida.
  function sombrear(lado:number){
    const s=sol.shadow.camera
    if(s.right===lado) return
    s.left=-lado
    s.right=lado
    s.updateProjectionMatrix()
    r.shadowMap.needsUpdate=true
  }

  function reciclar(c:PropsRua['cena'],campo:number){
    const {perto,centro,largura:w,ultimo}=mapaRua
    const meio=perto(mov.x)
    const vizinhas=campo>26?4:3
    sombrear(campo>26?22:17)
    for(const [i,l] of lojas){
      if(Math.abs(i-meio)>vizinhas || !lojaEm(c,i)){
        liberar(l.g)
        lojas.delete(i)
      }
    }
    let anima=false
    for(const foco of focos) foco.intensity=0
    for(let i=meio-vizinhas;i<=meio+vizinhas;i++){
      const dados=i===0 && partida?partida:lojaEm(c,i)
      if(!dados) continue
      const chave=JSON.stringify([dados.id,dados.nome,dados.ramo,w(i)])
      const avaliacao=dados.nota+dados.temperatura
      let l=lojas.get(i)
      if(!l || l.chave!==chave){
        const mesma=l?.id===dados.id
        const digitar=mesma && c.tipo==='digitando' && !!dados.nome
        const aberta=digitar && l?.temNome
        if(l) liberar(l.g)
        const letreiro=digitar?tempo:chegada+80*Math.min(3,Math.abs(i-origem))
        const abertura=aberta && l?l.abertura:letreiro
        l={...criarLoja(dados,w(i)),chave,id:dados.id,avaliacao,abertura,letreiro,
          balanco:centro(i)===mapaRua.alvo?selecionada:antigo,giro:antigo}
        lojas.set(i,l)
        rua.add(l.g)
        r.shadowMap.needsUpdate=true
      }else if(l.avaliacao!==avaliacao){
        l.trocarNota(dados)
        l.avaliacao=avaliacao
        l.giro=l.balanco=tempo
      }
      l.g.position.x=centro(i)
      l.g.visible=Math.abs(centro(i)-mov.x)<campo*.62+w(i)*.56
      if(!l.g.visible) continue
      const ms=tempo-l.abertura,b=tempo-l.balanco
      const luz=l.animar(ms,b,tempo-l.giro,noite,rua.scale.y,tempo-l.letreiro)
      const foco=focos[i-meio+Math.floor(focos.length/2)]
      if(foco){
        const distancia=Math.abs(centro(i)-mov.x)/w(i)
        const limite=focos.length/2
        const peso=1-T.MathUtils.smoothstep(distancia,limite-.35,limite)
        foco.position.set(centro(i),2.04,.47)
        foco.intensity=luz*peso*(1.3+4.8*noite)
      }
      if((ms<(dados.nota<0?690:1280) && dados.nome) || b<700 || tempo-l.letreiro<510) anima=true
    }
    const a=centro(0)-w(0)/2,z=centro(ultimo)+w(ultimo)/2
    esquerda.visible=c.tipo==='lojas' && mov.x-a<campo*.68
    direita.visible=c.tipo==='lojas' && z-mov.x<campo*.68
    esquerda.position.x=a
    direita.position.x=z
    sinal.position.set(c.tipo==='lojas'?z+1.09:passo/2,0,.65)
    sinal.visible=Math.abs(sinal.position.x-mov.x)<campo*.68+1
    return anima
  }

  function iluminar(){
    const t=T.MathUtils.smoothstep(tempo-troca,0,600)
    noite=T.MathUtils.lerp(de,meta,t)
    sol.color.lerpColors(dia,lua,noite)
    sol.intensity=4.3-3.1*noite
    ceu.intensity=.47-.14*noite
    ceu.color.setRGB(1-.6*noite,1-.4*noite,1)
    mundo.environmentIntensity=.42-.3*noite
    r.toneMappingExposure=.84-.11*noite
    return t<1
  }

  function enquadrar(q:ReturnType<typeof quadro>,dt:number){
    const dist=q.altura/(2*Math.tan(camera.fov*Math.PI/360))
    const y=(q.base-.5)*q.altura
    rua.scale.y=q.escala
    const angulo=limitar(mov.v*.014,-.062,.062)
    const suavizar=1-Math.exp(-dt*12)
    inclinacao+=(mouse-inclinacao)*suavizar
    guinada+=(angulo-guinada)*suavizar
    const a=olhar+inclinacao-guinada
    posicionar(camera,mov.x,dist,y,a)
    return Math.abs(inclinacao-mouse)>.0001 || Math.abs(guinada-angulo)>.0001
  }

  function bairro(c:PropsRua['cena'],campo:number){
    const passoPiso=3*Math.round(mov.x/3)
    if(piso.position.x!==passoPiso){
      piso.position.x=passoPiso
      sol.position.x=passoPiso-13
      sol.target.position.x=passoPiso
      r.shadowMap.needsUpdate=true
    }
    const busca=c.tipo==='procurando'
    const t=busca?1-T.MathUtils.smoothstep(tempo-entrada,0,970):T.MathUtils.smoothstep(tempo-saida,0,880)
    if(carro.g.visible!==(t<1)) r.shadowMap.needsUpdate=true
    carro.g.visible=t<1
    if(carro.g.visible){
      const fora=campo*.75+3
      const x=mov.x+(busca?-campo*.112-t*fora:T.MathUtils.lerp(posicaoSaida,fora,t))
      const distancia=x-carro.g.position.x
      carro.g.position.x=x
      carro.rodas.forEach(roda=>roda.rotation.z-=distancia/.35)
      r.shadowMap.needsUpdate=true
    }
    return carro.g.visible
  }

  function render(agora:number){
    pedido=0
    if(!props || !largura || !altura) return
    const intervalo=anterior?agora-anterior:0
    const dt=Math.min(100,intervalo || 16)/1000
    tempo+=dt*1000
    const q=quadro(largura,altura,props.enquadramento==='ficha')
    const anima=[mov.andar(dt),iluminar(),enquadrar(q,dt),bairro(props.cena,q.largura),reciclar(props.cena,q.largura)]
    r.render(mundo,camera)
    if(!pronto){
      pronto=true
      if(!medida) afinar()
      medida=true
      avisar(true)
    }
    if(intervalo>0){
      const aviso=nitidez.passou(intervalo)
      if(aviso==='desistir'){
        lento=true
        avisar(false)
        return pausar()
      }
      if(aviso==='medir') afinar()
      if(aviso==='mudou') redimensionar()
    }
    if(anima.some(Boolean)) pedir()
    anterior=pedido?agora:0
  }

  function inicio(e:PointerEvent){
    if(props?.cena.tipo!=='lojas' || !e.isPrimary || e.button!==0) return
    dedo={id:e.pointerId,x:e.clientX,origem:mov.x,moveu:false}
    canvas.setPointerCapture(e.pointerId)
  }
  function unidades(){
    return quadro(largura,altura,props?.enquadramento==='ficha').largura/largura
  }
  function arrastar(e:PointerEvent){
    if(dedo && dedo.id===e.pointerId){
      const dx=dedo.x-e.clientX
      dedo.moveu ||= Math.abs(dx)>5
      if(dedo.moveu) mov.puxar(limitar(dedo.origem+dx*unidades(),0,mapaRua.centro(mapaRua.ultimo)))
    }else if(e.pointerType==='mouse' && !leve){
      mouse=(e.offsetX/largura-.5)*.05
    }else return
    pedir()
  }
  // Em que ponto da fachada o dedo encostou, já contando a câmera de lado.
  function tocar(e:PointerEvent){
    const q=canvas.getBoundingClientRect()
    raio.setFromCamera(new T.Vector2((e.clientX-q.left)/q.width*2-1,1-(e.clientY-q.top)/q.height*2),camera)
    return raio.ray.intersectPlane(frente,ponto)
  }
  function soltar(e:PointerEvent){
    if(!dedo || dedo.id!==e.pointerId || props?.cena.tipo!=='lojas') return
    const toque=dedo.moveu?null:tocar(e)
    const x=toque?toque.x:mov.x
    const i=mapaRua.perto(x)
    const y=toque?toque.y/rua.scale.y:0
    const dentro=dedo.moveu || (!!toque && y>=0 && y<=5.1)
    const ok=e.type==='pointerup' && dentro && Math.abs(x-mapaRua.centro(i))<=mapaRua.largura(i)/2
    dedo=undefined
    mov.ir(ok?mapaRua.centro(i):mapaRua.alvo)
    if(ok && props.cena.lojas[i]) props.aoEscolher?.(props.cena.lojas[i].id)
    // A tela pode recusar a troca (texto sem salvar): aí a câmera volta para a loja aberta.
    clearTimeout(conferencia)
    conferencia=setTimeout(()=>{
      if(dedo || props?.cena.tipo!=='lojas' || mov.alvo===mapaRua.alvo) return
      mov.ir(mapaRua.alvo)
      pedir()
    },320)
    pedir()
  }
  canvas.addEventListener('pointerdown',inicio)
  canvas.addEventListener('pointermove',arrastar)
  canvas.addEventListener('pointerup',soltar)
  canvas.addEventListener('pointercancel',soltar)
  canvas.addEventListener('pointerleave',()=>{mouse=0;pedir()})
  canvas.addEventListener('webglcontextlost',e=>{
    e.preventDefault()
    perdeu=true
    pronto=false
    pausar()
    avisar(false)
  })
  canvas.addEventListener('webglcontextrestored',()=>{
    perdeu=false
    estudo.restaurar()
    redimensionar()
  })
  const ro=new ResizeObserver(redimensionar)
  const io=new IntersectionObserver(([e])=>{
    visivel=e.isIntersecting
    if(visivel) pedir()
    else pausar()
  })
  document.addEventListener('visibilitychange',()=>document.hidden?pausar():pedir())
  document.fonts.load('800 100px "Archivo Variable"').then(()=>{
    rua.traverse(o=>o.userData.pintar?.())
    pedir()
  }).catch(()=>{})
  return {
    atualizar,
    montar(pai:HTMLElement,exibir:(ativo:boolean)=>void){
      pai.append(canvas)
      avisar=exibir
      visivel=false
      pronto=false
      ro.observe(canvas)
      io.observe(canvas)
      redimensionar()
      return ()=>{
        if(canvas.parentElement!==pai) return
        pausar()
        clearTimeout(conferencia)
        dedo=props=undefined
        pronto=false
        avisar=()=>{}
        ro.disconnect()
        io.disconnect()
        canvas.remove()
      }
    },
    info:()=>({chamadas:r.info.render.calls,triangulos:r.info.render.triangles,desenhando:!!pedido,
      modo:pronto&&!perdeu&&!lento?'cena':'desenho'}),
  }
}

export function posicionar(camera:T.PerspectiveCamera,x:number,dist:number,y:number,angulo:number){
  camera.position.set(x+Math.sin(angulo)*dist,y+.115*dist,Math.cos(angulo)*dist)
  camera.lookAt(x,y,0)
}
