import {afterAll,beforeAll,expect,it,vi} from 'vitest'
import * as T from 'three'
import {criarLoja,liberar} from '../../src/rua/loja'
import {chao,hatch,ponta,poste} from '../../src/rua/bairro'
import {posicionar} from '../../src/rua/cena'
import {quadro} from '../../src/rua/projeto'
import {mapa,movimento} from '../../src/rua/movimento'
import type {LojaDaRua} from '../../src/rua/contrato'

// Substitui apenas a tinta do canvas. Todas as malhas e projeções são reais.
beforeAll(()=>{
  const ctx=new Proxy({createLinearGradient:()=>({addColorStop(){}})},{
    get:(alvo,k)=>Reflect.get(alvo,k)??(()=>{}),
  })
  vi.stubGlobal('document',{createElement:()=>({getContext:()=>ctx})})
})
afterAll(()=>vi.unstubAllGlobals())

function dados(i:number,ramo='padaria'):LojaDaRua {
  return {id:'loja-'+i,nome:'Comércio '+i,ramo,nota:72,temperatura:'quente'}
}

function contar(g:T.Group){
  let chamadas=0,triangulos=0
  g.traverseVisible(m=>{
    if(!(m instanceof T.Mesh)) return
    chamadas++
    const n=m.geometry.index?.count??m.geometry.attributes.position.count
    triangulos+=(n/3)*(m instanceof T.InstancedMesh?m.count:1)
  })
  return {chamadas,triangulos}
}

it('mantém o orçamento geométrico com cinco padarias e o carro',()=>{
  const g=new T.Group()
  g.add(chao(),hatch().g,poste('Rua'))
  for(let i=0;i<5;i++){
    const loja=criarLoja(dados(i),5.7)
    loja.animar(560,900,900,0)
    g.add(loja.g)
  }
  const total=contar(g)
  expect(total.chamadas).toBeLessThanOrEqual(150)
  expect(total.triangulos).toBeLessThanOrEqual(120000)
  liberar(g)
})

it('monta vitrines com porta aberta inclusive no frio',()=>{
  for(const ramo of ['padaria','salão','café','academia','pet','dentista','oficina',
    'farmácia','roupas','mercado','floricultura','papelaria','outros']){
    const loja=criarLoja({...dados(7,ramo),temperatura:'frio'},5)
    loja.animar(1800,1800,1800,1)
    expect(loja.g.getObjectByName('Porta de enrolar')?.visible).toBe(false)
    expect(loja.g.getObjectByName('Nota')?.visible).toBe(true)
    liberar(loja.g)
  }
  liberar(ponta(-1))
})

it.each([[1440,544],[1536,374],[1366,302],[1280,292],[390,375],[390,200],[390,152],[360,128]] as const)(
  'em %sx%s as lojas não saem achatadas',(w,h)=>{
    const ficha=h<=232
    expect(quadro(w,h,ficha).escala).toBeGreaterThanOrEqual(.79)
  })

it('na faixa mais larga ainda há rua, calçada e muro até a borda',()=>{
  const campo=quadro(1366,302,false).largura
  for(const g of [chao(),ponta(1)]){
    const alcance=new T.Box3().setFromObject(g).max.x
    // O piso acompanha a câmera de 3 em 3: pode estar até 1,5 para trás.
    expect(alcance).toBeGreaterThan(campo*.62+1.5)
    liberar(g)
  }
})

it.each([[390,200,true],[720,232,true],[390,390,false],[1440,560,false],[1366,302,false],[390,152,true],[360,128,true]] as const)(
  'enquadra letreiro e nota em %sx%s',(w,h,ficha)=>{
    const q=quadro(w,h,ficha),camera=new T.PerspectiveCamera(28,w/h,.05,100)
    const dist=q.altura/(2*Math.tan(14*Math.PI/180))
    for(const a of [-.001,.049]){
      posicionar(camera,0,dist,(q.base-.5)*q.altura,a)
      camera.updateMatrixWorld()
      for(const i of [0,1,6,10]){
        const loja=criarLoja(dados(i),6.4)
        loja.g.scale.y=q.escala
        loja.animar(2000,2000,2000,0)
        loja.g.updateMatrixWorld()
        for(const nome of ['Letreiro','Nota']){
          const m=loja.g.getObjectByName(nome) as T.Mesh
          const vertices=m.geometry.attributes.position
          for(let j=0;j<vertices.count;j++){
            const v=new T.Vector3().fromBufferAttribute(vertices,j).applyMatrix4(m.matrixWorld).project(camera)
            expect(Math.abs(v.x)).toBeLessThan(1)
            expect(Math.abs(v.y)).toBeLessThan(1)
          }
        }
        liberar(loja.g)
      }
    }
  })

it('encaixa sem ultrapassar o destino e para de atualizar',()=>{
  const lojas=Array.from({length:50},(_,i)=>dados(i))
  const m=mapa({tipo:'lojas',lojas,atual:lojas[43].id,cidade:''})
  const mov=movimento()
  mov.ir(m.alvo)
  expect(m.perto(mov.x)).toBe(41)
  for(let i=0;i<70;i++){
    mov.andar(1/60)
    expect(mov.x).toBeLessThanOrEqual(m.alvo)
  }
  expect(mov.x).toBe(m.alvo)
  expect(mov.andar(1/60)).toBe(false)
})
