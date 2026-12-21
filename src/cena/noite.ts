import * as T from 'three'
import type {luz} from './luz'

export function anoitecer(cena:T.Scene, renderer:T.WebGLRenderer,
  estudio:ReturnType<typeof luz>, pinos:T.Group[], noite:boolean){
  const {sol, ceu, piso}=estudio
  const duracao=900
  const nivel={value:Number(noite)}
  let de=nivel.value
  let alvo=de
  let inicio=0

  function cor(c:T.Color, destino:number){
    const dia=c.clone()
    const escuro=new T.Color(destino)
    return (t:number)=>c.lerpColors(dia, escuro, t)
  }
  const cores=[
    cor(sol.color, 0x94baff),
    cor(ceu.color, 0xaacaff),
    cor(ceu.groundColor, 0x675e58)
  ]
  function ponto(nome:string, x:number, y:number, z:number, tom:number, alcance:number, potencia:number){
    const luz=new T.PointLight(tom, 0, alcance)
    luz.name=nome
    luz.position.set(x, y, z)
    cena.add(luz)
    return (t:number)=>{luz.intensity=potencia*t}
  }
  const pontos=[
    ponto('Vitrine', .24, 1.68, 1.45, 0xffb567, 4.2, 7.8),
    ponto('Salao', 4.72, 1.72, -.82, 0xffc381, 4, 5.5),
    ponto('Oficina', -3.56, 2.03, -1.98, 0xffcb93, 3.6, 1.9),
    ponto('Poste', 5.82, 3.75, .72, 0xffda9d, 6.8, 33)
  ]
  const emissores:Record<string,number>={
    padariablocovidro:1.28,
    salaoblocovidro:.68,
    oficinabloco:.12,
    lampadabola:3
  }
  cena.traverse(obj=>{
    if(!(obj instanceof T.Mesh))return
    const m=obj.material
    if(m instanceof T.MeshStandardMaterial){
      if(obj.name==='padariablocovidro'){
        const dia=m.roughness
        pontos.push(t=>{m.roughness=T.MathUtils.lerp(dia, .85, t)})
      }
      const intensidade=emissores[obj.name]
      if(intensidade){
        m.emissive.setHex(0xffb462)
        pontos.push(t=>{m.emissiveIntensity=intensidade*t})
      }else if(pinos.some(pin=>pin===obj.parent)&&obj.geometry instanceof T.SphereGeometry){
        // A ponta e a esfera usam o mesmo material.
        cores.push(cor(m.emissive, 0x285bb5))
      }
    }
    // As placas ja usam cor propria. Simula a luz de cima sem clarear a tinta preta.
    if(m instanceof T.MeshBasicMaterial&&obj.userData.pintar){
      m.onBeforeCompile=shader=>{
        shader.uniforms.noite=nivel
        shader.fragmentShader='uniform float noite;\n'+shader.fragmentShader.replace(
          '#include <map_fragment>',
          `#include <map_fragment>
          float altura = smoothstep(0.0, 1.0, vMapUv.y);
          vec3 luz = mix(vec3(.55,.48,.41), vec3(1.,.94,.81), altura);
          diffuseColor.rgb *= mix(vec3(1.), luz, noite);`
        )
      }
    }
  })

  return {
    trocar(valor:boolean){
      if(alvo===Number(valor))return
      de=nivel.value
      alvo=Number(valor)
      inicio=performance.now()
    },
    atualizar(agora:number, reduz:boolean){
      const f=reduz||de===alvo?1:T.MathUtils.smoothstep(agora-inicio, 0, duracao*Math.abs(alvo-de))
      const t=f===1?alvo:T.MathUtils.lerp(de, alvo, f)
      nivel.value=t
      cores.forEach(aplicar=>aplicar(t))
      pontos.forEach(aplicar=>aplicar(t*t))
      sol.intensity=T.MathUtils.lerp(4.3, 1.2, t)
      ceu.intensity=T.MathUtils.lerp(.36, .35, t)
      cena.environmentIntensity=T.MathUtils.lerp(.42, .115, t)
      renderer.toneMappingExposure=T.MathUtils.lerp(.84, .73, t)
      piso.material.opacity=.16*(1-t)
      return f<1
    }
  }
}
