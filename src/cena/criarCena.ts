import * as T from 'three'
import {oficina,grupo} from './formas'
import {predios} from './predios'
import {detalhes} from './detalhes'
import {rua} from './rua'
import {luz} from './luz'
import {camera} from './camera'
import {placa} from './texturas'
export function criarCena(canvas:HTMLCanvasElement){
 const r=new T.WebGLRenderer({canvas,antialias:true}),s=new T.Scene(),c=new T.PerspectiveCamera(44,1,.1,180)
 r.shadowMap.enabled=true;r.shadowMap.type=T.PCFShadowMap
 const sol=luz(s),kit=oficina()
 s.add(kit.raiz);rua(kit);detalhes(kit)
 const {notas,pinos}=predios(kit);kit.fechar()
 const tag=grupo(s,'Correção',.39,1.94,.15)
 placa(tag,0,0,0,1.54,.43,'#fffaed','#292920','sem site')
 const risco=placa(tag,0,0,.01,1.26,.035,'#a43219','#a43219','')
 risco.rotation.z=.08
 const novo=placa(tag,0,-.45,.02,1.54,.43,'#fffaed','#185337','tem site')
 novo.rotation.z=-.067
 let p=0,meta=0,id=0,ativo=true,perda=false,fim=false
 const reduz=matchMedia('(prefers-reduced-motion: reduce)')
 function pedir(){if(!id&&ativo&&!perda&&!fim)id=requestAnimationFrame(render)}
 function render(){
 id=0;if(!ativo||perda||fim)return
 p=reduz.matches||Math.abs(meta-p)<.0001?meta:p+(meta-p)*.14
 camera(c,p)
 const f=T.MathUtils.smoothstep(p,.07,.22)
 notas.forEach(g=>{g.visible=f>0;g.scale.setScalar(Math.max(.001,f))})
 pinos.forEach(g=>{g.visible=f<1;g.scale.setScalar(Math.max(.001,1-f))})
 tag.visible=p>.36&&p<.64
 risco.scale.x=Math.max(.001,T.MathUtils.smoothstep(p,.4,.445))
 novo.scale.x=Math.max(.001,T.MathUtils.smoothstep(p,.445,.5))
 r.render(s,c);if(p!==meta)pedir()}
 function redimensionar(){
 const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return
 r.setPixelRatio(Math.min(2,devicePixelRatio));r.setSize(w,h,false);c.aspect=w/h;pedir()}
 const ro=new ResizeObserver(redimensionar),io=new IntersectionObserver(([e])=>{ativo=e.isIntersecting;pedir()})
 ro.observe(canvas);io.observe(canvas)
 function perder(e:Event){e.preventDefault();perda=true}
 function voltar(){perda=false;redimensionar()}
 canvas.addEventListener('webglcontextlost',perder);canvas.addEventListener('webglcontextrestored',voltar)
 document.fonts.ready.then(()=>{if(!fim){s.traverse(o=>o.userData.pintar?.());pedir()}})
 redimensionar()
 return {progresso(v:number){meta=T.MathUtils.clamp(v,0,1);pedir()},
 quadro(n:1|2|3|4|5){meta=p=(n-1)/4;pedir()},redimensionar,
 info(){return {chamadas:r.info.render.calls,triangulos:r.info.render.triangles}},
 destruir(){fim=true;cancelAnimationFrame(id);ro.disconnect();io.disconnect()
 canvas.removeEventListener('webglcontextlost',perder);canvas.removeEventListener('webglcontextrestored',voltar)
 s.traverse(o=>{if(o instanceof T.Mesh){o.geometry.dispose();o.material.map?.dispose();o.material.dispose();if(o instanceof T.InstancedMesh)o.dispose()}})
 sol.shadow.dispose();r.dispose()}}
}
