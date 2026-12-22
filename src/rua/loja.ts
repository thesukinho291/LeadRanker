import * as T from 'three'
import {azul,creme,ferro,grupo,oficina,vidro,type Kit} from '../cena/formas'
import {placa} from '../cena/texturas'
import type {LojaDaRua} from './contrato'
import {brilho,linhas,placas,projeto} from './projeto'
import {ramoDaRua} from './ramos'
import {vitrine} from './vitrines'

const curva=T.MathUtils.smoothstep
const cor=(hex:string)=>new T.Color(hex).getHex()

export function liberar(g:T.Object3D){
  g.removeFromParent()
  g.traverse(m=>{
    if(!(m instanceof T.Mesh)) return
    m.geometry.dispose()
    m.material.map?.dispose()
    m.material.emissiveMap?.dispose()
    m.material.bumpMap?.dispose()
    m.material.dispose()
    if(m instanceof T.InstancedMesh) m.dispose()
  })
}

function cobertura({raiz,b,fio}:Kit,p:ReturnType<typeof projeto>,w:number,h:number){
  const g=grupo(raiz,'Cobertura',0,h)
  b(g,creme,0,0,0,w,.11,.28)
  if(p.topo===1){
    for(let i=0;i<6;i++) b(g,cor(p.parede),0,.04+i*.06,-.14,w*(1-i/6),.07,.25)
    for(const s of [-1,1]) b(g,creme,s*w/4,.22,0,w/2+.04,.09,.31).rotation.z=-s*.12
  }
  if(p.topo===2){
    for(let i=0;i<30;i++) b(g,i%3?0xbf6242:0xa74b35,(i-14.5)*w/30,.095,-.27,w/29,.93,.24,'telha').rotation.x=1.84
  }
  if(p.extra===0 || p.extra===3){
    b(g,azul,.76,.49,-.97,1.4,.96,1.4,'rolo')
    for(const y of [.26,.55,.84,.97]) b(g,azul,.76,y,-.97,1.46,.056,1.46,'rolo')
  }
  if(p.extra===1 || p.extra===3){
    fio(g,ferro,.032,[-1.27,0,-.45],[-1.27,1.31,-.45])
    for(let i=0;i<4;i++) b(g,ferro,-1.27,1.3-i*.07,-.45,.52+i*.1,.028,.03)
  }
  if(p.extra===2){
    b(g,creme,-1.1,.39,-.42,1.15,.72,.46,'borda')
    b(g,ferro,-1.23,.4,-.18,.57,.04,.57,'rolo').rotation.x=1.57
    for(let i=-3;i<=3;i++) b(g,creme,-1.23,.4+i*.068,-.15,.6,.024,.025)
  }
}

function toldo({raiz,b}:Kit,p:ReturnType<typeof projeto>,w:number,h:number){
  const g=grupo(raiz,'Toldo',0,h)
  if(p.toldo===3) return
  if(p.toldo===2){
    b(g,creme,0,-.05,.4,w,.16,.91)
    b(g,cor(p.lona),0,-.095,.86,w,.082,.035)
    return
  }
  const n=17
  for(let i=0;i<n;i++){
    const x=(i-8)*w/n
    const tinta=p.toldo===0 && i%2?creme:cor(p.lona)
    b(g,tinta,x,-.155,.36,w/n,.07,.83).rotation.x=.4
    b(g,tinta,x,-.385,.745,w/n,.18,.072,'borda')
    if(p.toldo===1) b(g,creme,x,-.429,.784,w/n,.026,.01)
  }
}

function letreiro(g:T.Group,nome:string,w:number,h:number,tinta:string,italico:boolean){
  const m=placa(g,0,h,.094,w,1.04,'#fff1d6',tinta,'')
  const mapa=m.material.map!
  const tela=mapa.image as HTMLCanvasElement
  const ctx=tela.getContext('2d')!
  const fundo=m.userData.pintar
  m.userData.pintar=()=>{
    fundo()
    const texto=linhas(nome)
    const alto=m.userData.alto as number
    ctx.save()
    ctx.translate(256,alto/2)
    ctx.rotate(-.012)
    ctx.font=(italico?'italic ':'')+'820 '+alto*(texto.length===1?.7:.425)+'px "Archivo Variable", sans-serif'
    texto.forEach((t,i)=>ctx.fillText(t,0,alto*(texto.length===1?.035:-.185+i*.416),466))
    ctx.restore()
    mapa.needsUpdate=true
  }
  m.userData.pintar()
  m.name='Letreiro'
  return m
}

let aco:T.CanvasTexture|undefined
function texturaAco(){
  const tela=document.createElement('canvas')
  tela.width=512
  tela.height=512
  const ctx=tela.getContext('2d')!
  const luz=ctx.createLinearGradient(0,0,0,512)
  luz.addColorStop(0,'#898984')
  luz.addColorStop(.25,'#d4d2c8')
  luz.addColorStop(1,'#b5b4af')
  ctx.fillStyle=luz
  ctx.fillRect(0,0,512,512)
  for(let y=0;y<512;y+=19){
    ctx.fillStyle='#767773'
    ctx.fillRect(0,y,512,2)
    ctx.fillStyle='#eeebe1'
    ctx.fillRect(0,y+2,512,2)
  }
  ctx.fillStyle='#595a59'
  ctx.fillRect(0,502,512,10)
  for(const x of [95,377]){
    ctx.fillRect(x,468,40,8)
    ctx.fillStyle='#e9e7db'
    ctx.fillRect(x,465,40,3)
    ctx.fillStyle='#595a59'
  }
  ctx.fillRect(249,483,14,24)
  const map=new T.CanvasTexture(tela)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=8
  return map
}

function persiana(g:T.Group,w:number,h:number,lona:string){
  // Cada porta tem seu próprio recorte da mesma textura e a cor da loja.
  aco??=texturaAco()
  const map=aco.clone()
  const porta=new T.Mesh(new T.PlaneGeometry(w,h).translate(0,-h/2,0),new T.MeshStandardMaterial({
    map,roughness:.56,color:new T.Color(lona).lerp(new T.Color('#ffffff'),.3),
  }))
  porta.name='Porta de enrolar'
  porta.position.set(0,h,.055)
  porta.receiveShadow=true
  g.add(porta)
  return porta
}

function pendurar(g:T.Group,x:number,y:number,l:LojaDaRua){
  const suporte=grupo(g,'Correntes',x,y,1)
  const elos=new T.InstancedMesh(new T.TorusGeometry(.029,.009,4,8),new T.MeshStandardMaterial({color:ferro}),10)
  const elo=new T.Object3D()
  for(const s of [-1,1]) for(let i=0;i<5;i++){
    elo.position.set(s*.42,-.03-i*.045,0)
    elo.rotation.y=i%2?1.4:0
    elo.updateMatrix()
    elos.setMatrixAt((s>0?5:0)+i,elo.matrix)
  }
  suporte.add(elos)
  const nota=placa(suporte,0,-.69,0,1.23,.96,placas[l.temperatura],'#201e17',String(l.nota))
  nota.name='Nota'
  return suporte
}

// Iluminação indireta pintada no fundo, sem uma luz dinâmica por vitrine.
function interior(w:number,h:number){
  const tela=document.createElement('canvas')
  tela.width=64
  tela.height=64
  const ctx=tela.getContext('2d')!
  const luz=ctx.createLinearGradient(0,0,0,64)
  luz.addColorStop(0,'#956741')
  luz.addColorStop(.24,'#fff7de')
  luz.addColorStop(.64,'#dfad85')
  luz.addColorStop(1,'#624637')
  ctx.fillStyle=luz
  ctx.fillRect(0,0,64,64)
  const emissiveMap=new T.CanvasTexture(tela)
  const fundo=new T.Mesh(new T.PlaneGeometry(w-.69,h),new T.MeshStandardMaterial({
    color:vidro,emissive:0xffb865,emissiveMap,
  }))
  fundo.name='Luz da vitrine'
  fundo.position.set(0,h/2,-1.17)
  return fundo
}

function reflexo(g:T.Group,w:number,h:number){
  const pontos:number[]=[]
  for(const [x,d] of [[-w*.31,.26],[-w*.31+.36,.08],[w*.17,.15]]){
    const alto=x+.79
    pontos.push(x,0,0,x+d,0,0,alto,h,0,alto,h,0,x+d,0,0,alto+d,h,0)
  }
  const faixa=new T.BufferGeometry()
  faixa.setAttribute('position',new T.Float32BufferAttribute(pontos,3))
  const vidro=new T.Mesh(faixa,new T.MeshBasicMaterial({
    color:0xdbeaf4,opacity:.09,transparent:true,depthWrite:false,
  }))
  vidro.name='Reflexo no vidro'
  vidro.position.z=-.066
  g.add(vidro)
  return vidro
}

export function criarLoja(l:LojaDaRua,w:number){
  const kit=oficina(),{raiz:g,b}=kit
  const p=projeto(l.id),h=p.altura,vao=h-1.31
  const parede=cor(p.parede),lona=cor(p.lona)
  const s=p.invertida?-1:1
  const x=s*(w/2-.91),y=Math.min(2.37,vao-.53)
  g.name=l.nome || 'Fachada'
  cobertura(kit,p,w,h)
  toldo(kit,p,w,vao)
  b(g,parede,0,h-.65,-.59,w,1.3,1.26)
  b(g,creme,0,vao,.05,w,.09,.16)
  b(g,0x685949,0,.015,-.59,w,.03,1.22)
  for(const lado of [-1,1]){
    const u=lado*(w/2-.19)
    b(g,parede,u,vao/2,-.59,.38,vao,1.2)
    b(g,lona,u,.23,.037,.38,.46,.07)
    b(g,creme,u,.475,.04,.38,.038,.08)
    b(g,ferro,lado*(w/2-.4),vao/2,0,.055,vao,.08)
  }
  if(l.nome){
    vitrine(kit,ramoDaRua(l.ramo),-s*.57)
    const porta=s*(w/2-1.55)
    for(const u of [porta,-s*.57]) b(g,ferro,u,vao/2,-.014,.065,vao,.065)
    b(g,ferro,0,vao-.57,-.014,w-.74,.072,.066)
    b(g,creme,porta+s*.12,1.03,.023,.045,.41,.05)
    b(g,vidro,porta+s*.56,.17,-.05,1.07,.34,.08)
    b(g,ferro,porta+s*.14,1.04,.012,.084,.49,.033)
  }
  if(l.nota>=0){
    b(g,ferro,s*(w/2-.21),y,.51,.08,.09,1.04)
    b(g,ferro,x+s*.07,y,1,1.38,.078,.075)
  }
  kit.fechar()
  const reflexos=l.nome?reflexo(g,w,vao):null
  const placaNome=letreiro(g,l.nome,w-.36,h-.65,p.tinta,ramoDaRua(l.ramo)==='pao')
  const porta=persiana(g,w-.73,vao,p.lona)
  const fundo=interior(w,vao)
  g.add(fundo)
  let nota=l.nota>=0?pendurar(g,x,y,l):null
  let luz=brilho[l.temperatura]
  let pendente:LojaDaRua|undefined
  function trocarNota(nova:LojaDaRua){
    pendente=nova
  }
  function animar(ms:number,balanco:number,giro:number,noite:number,escala=1,virada=ms){
    const abre=l.nome?curva(ms,0,690):0
    porta.scale.y=1-abre
    porta.visible=abre<1
    porta.material.map!.repeat.y=1-abre
    placaNome.rotation.x=l.nome?(1-curva(virada,0,510))*Math.PI/2:0
    placaNome.material.color.setRGB(1-.24*noite,1-.32*noite,1-.43*noite)
    if(pendente && giro>=270){
      if(nota) liberar(nota)
      nota=pendurar(g,x,y,pendente)
      luz=brilho[pendente.temperatura]
      pendente=undefined
    }
    fundo.material.emissiveIntensity=abre*luz*luz*1.54
    if(reflexos) reflexos.material.opacity=.09-.065*noite
    if(nota){
      const queda=curva(ms,350,680)
      nota.scale.y=queda*Math.min(1.22,1/escala)
      nota.visible=queda>0
      const t=Math.max(0,Math.min(ms-580,balanco))/700
      nota.rotation.z=t<1?.23*Math.sin(t*12)*(1-t)**2:0
      const volta=curva(giro,0,540)
      nota.rotation.y=(volta<.5?volta:volta-1)*Math.PI
    }
    return abre*luz
  }
  return {g,animar,trocarNota,temNome:!!l.nome}
}
