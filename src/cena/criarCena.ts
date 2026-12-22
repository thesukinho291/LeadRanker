import * as T from 'three'
import {oficina} from './formas'
import {predios} from './predios'
import {detalhes} from './detalhes'
import {rua} from './rua'
import {anoitecer} from './noite'
import {luz} from './luz'
import {camera} from './camera'
import {cartaz} from './texturas'
import {criarNitidez, custoDoQuadro} from './nitidez'

export function criarCena(canvas:HTMLCanvasElement, {noite=false, leve=false, pronto=()=>{}, lento=()=>{}}={}){
  const r=new T.WebGLRenderer({canvas, alpha:true, antialias:true}), s=new T.Scene(), c=new T.PerspectiveCamera(44, 1, .1, 180)
  r.shadowMap.enabled=true
  r.shadowMap.type=T.PCFShadowMap
  // A maquete não se mexe: a sombra só é refeita quando as plaquinhas aparecem.
  r.shadowMap.autoUpdate=false
  let sombraDe=-1
  const estudio=luz(s, r), kit=oficina()
  if(leve)estudio.sol.shadow.mapSize.set(1024, 1024)
  s.add(kit.raiz)
  rua(kit)
  detalhes(kit)
  const {notas, pinos}=predios(kit)
  kit.fechar()
  const papel=cartaz(s)
  const ciclo=anoitecer(s, r, estudio, pinos, noite)
  let p=0, meta=0, id=0, ativo=!leve, perda=false, fim=false
  const mascara=canvas.style.maskImage
  const reduz=matchMedia('(prefers-reduced-motion: reduce)')
  const nitidez=criarNitidez(leve)
  let primeiro=true, anterior=0
  function visibilidade(){
    anterior=0
    if(document.hidden){
      cancelAnimationFrame(id)
      id=0
    }else pedir()
  }
  document.addEventListener('visibilitychange', visibilidade)
  function pedir(){
    if(!document.hidden&&!id&&ativo&&!perda&&!fim)id=requestAnimationFrame(render)
  }
  function render(agora:number){
    id=0
    if(!ativo||perda||fim)return
    p=reduz.matches||Math.abs(meta-p)<.0001?meta:p+(meta-p)*.14
    camera(c, p, leve)
    const borda=28*Math.min(T.MathUtils.smoothstep(p, 0, .2), 1-T.MathUtils.smoothstep(p, .8, 1))
    canvas.style.maskImage=!leve&&c.aspect>1.15&&borda>0?'linear-gradient(to right, transparent '+borda+'%, black '+(borda+18)+'%)':mascara
    const f=T.MathUtils.smoothstep(p, .07, .22)
    if(f!==sombraDe){
      sombraDe=f
      r.shadowMap.needsUpdate=true
    }
    notas.forEach(g=>{
      g.rotation.z=reduz.matches?0:.12*Math.sin(f*11)*(1-f)**2
      g.visible=f>0
      g.scale.setScalar(Math.max(.001, f))
    })
    pinos.forEach(g=>{
      g.visible=f<1
      g.scale.setScalar(Math.max(.001, 1-f))
    })
    papel(p)
    if(ciclo.atualizar(agora, reduz.matches))pedir()
    r.render(s, c)
    if(primeiro){
      primeiro=false
      afinar()
      pronto()
    }
    if(p!==meta)pedir()
    // Medir apenas intervalos entre desenhos consecutivos, sem contar pausas.
    if(anterior){
      const aviso=nitidez.passou(agora-anterior)
      if(aviso==='desistir')return lento()
      if(aviso==='medir')afinar()
      if(aviso==='mudou')redimensionar()
    }
    anterior=id?agora:0
  }
  function afinar(){
    for(let i=0;i<3&&nitidez.mediu(custoDoQuadro(r, s, c));i++)redimensionar()
  }
  function redimensionar(){
    const w=canvas.clientWidth, h=canvas.clientHeight
    if(!w||!h)return
    r.setPixelRatio(nitidez.pontos(w, h, devicePixelRatio))
    r.setSize(w, h, false)
    c.aspect=w/h
    // Trocar o tamanho apaga a tela: desenha na hora para não piscar em branco.
    if(!primeiro&&!perda){
      camera(c, p, leve)
      r.render(s, c)
    }
    pedir()
  }
  const ro=new ResizeObserver(redimensionar), io=new IntersectionObserver(([e])=>{
    anterior=0
    ativo=e.isIntersecting
    pedir()
  })
  ro.observe(canvas)
  io.observe(canvas)
  function perder(e:Event){
    e.preventDefault()
    perda=true
  }
  function voltar(){
    perda=false
    sombraDe=-1
    estudio.restaurar()
    redimensionar()
  }
  canvas.addEventListener('webglcontextlost', perder)
  canvas.addEventListener('webglcontextrestored', voltar)
  // Pede a fonte de verdade: a página pode não usar esse nome em lugar nenhum.
  document.fonts.load('800 100px "Archivo Variable"').catch(()=>{}).then(()=>{
    if(!fim){
      s.traverse(o=>o.userData.pintar?.())
      pedir()
    }
  })
  redimensionar()
  return {
    noite(valor:boolean){
      if(fim)return
      ciclo.trocar(valor)
      pedir()
    },
    progresso(v:number){
      if(!Number.isFinite(v))return
      if(meta===v)return
      meta=T.MathUtils.clamp(v, 0, 1)
      if(leve&&primeiro)p=meta
      pedir()
    },
    quadro(n:1|2|3|4|5){
      if(!Number.isFinite(n))return
      meta=p=(n-1)/4
      pedir()
    },
    redimensionar,
    info(){
      return {chamadas:r.info.render.calls, triangulos:r.info.render.triangles}
    },
    destruir(){
      fim=true
      document.removeEventListener('visibilitychange', visibilidade)
      canvas.style.maskImage=mascara
      cancelAnimationFrame(id)
      ro.disconnect()
      io.disconnect()
      canvas.removeEventListener('webglcontextlost', perder)
      canvas.removeEventListener('webglcontextrestored', voltar)
      s.traverse(o=>{
        if(o instanceof T.Mesh){
          o.geometry.dispose()
          o.material.map?.dispose()
          o.material.bumpMap?.dispose()
          o.material.dispose()
          if(o instanceof T.InstancedMesh)o.dispose()
        }
      })
      estudio.destruir()
      r.dispose()
    }
  }
}
