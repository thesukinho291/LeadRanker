import {afterEach,expect,it,vi} from 'vitest'
import type {Camera,Scene} from 'three'
import {criarRua} from '../../src/rua/cena'
import type {CenaDaRua,LojaDaRua} from '../../src/rua/contrato'

let mundo:Scene,olho:Camera,pontos=0,branco=true
vi.mock('three',async importar=>{
  const three=await importar<typeof import('three')>()
  return {...three,WebGLRenderer:class {
    shadowMap={}
    info={render:{calls:0,triangles:0}}
    getContext(){return {readPixels(){}}}
    setPixelRatio(p:number){pontos=p}
    setSize(){branco=true}
    render(s:Scene,c:Camera){mundo=s;olho=c;branco=false}
  }}
})
vi.mock('../../src/cena/luz',async()=>{
  const T=await import('three')
  return {luz:()=>({sol:new T.DirectionalLight(),ceu:new T.HemisphereLight(),piso:{},restaurar(){}})}
})

// Quem monta também desmonta: um relógio esquecido dispararia depois do teste.
const desmontar:(()=>void)[]=[]
function bancada(){
  const ctx=new Proxy({createLinearGradient:()=>({addColorStop(){}})},{
    get:(alvo,k)=>Reflect.get(alvo,k)??(()=>{}),
  })
  const doc=Object.assign(new EventTarget(),{
    hidden:false,createElement:()=>({getContext:()=>ctx}),fonts:{load:async()=>{}},
  })
  vi.stubGlobal('document',doc)
  vi.stubGlobal('devicePixelRatio',1)
  let pendente:FrameRequestCallback|undefined
  vi.stubGlobal('requestAnimationFrame',(f:FrameRequestCallback)=>{pendente=f;return 1})
  vi.stubGlobal('cancelAnimationFrame',()=>{pendente=undefined})
  let ver=(valor:boolean)=>{void valor}
  vi.stubGlobal('IntersectionObserver',class {
    constructor(fn:(eventos:{isIntersecting:boolean}[])=>void){
      ver=valor=>fn([{isIntersecting:valor}])
    }
    observe(){}
    disconnect(){}
  })
  let mudarTamanho=()=>{}
  vi.stubGlobal('ResizeObserver',class {
    constructor(fn:()=>void){mudarTamanho=fn}
    observe(){}
    disconnect(){}
  })
  const pai={append(){}} as unknown as HTMLElement
  const tela=Object.assign(new EventTarget(),{
    clientWidth:390,clientHeight:390,parentElement:pai,remove(){},setPointerCapture(){},
    getBoundingClientRect:()=>({left:0,top:0}),
  }) as unknown as HTMLCanvasElement
  const rua=criarRua(tela,true)
  const selecionar=vi.fn()
  const exibir=vi.fn()
  let tempo=0
  function esperar(n:number,dt=16){
    for(let i=0;i<n;i++){
      tempo+=dt
      const f=pendente
      pendente=undefined
      f?.(tempo)
    }
  }
  function mudar(cena:CenaDaRua,escuro=false){
    rua.atualizar({cena,enquadramento:'palco',aoEscolher:selecionar},escuro)
  }
  function toque(tipo:string,x:number){
    tela.dispatchEvent(Object.assign(new Event(tipo),{isPrimary:true,button:0,clientX:x,clientY:190,pointerId:1}))
  }
  return {rua,mudarTamanho:()=>mudarTamanho(),ver:(v:boolean)=>ver(v),esperar,mudar,exibir,selecionar,toque,tela,doc,
    montar(){
      const soltar=rua.montar(pai,exibir)
      desmontar.push(soltar)
      return soltar
    }}
}

afterEach(()=>{
  desmontar.splice(0).forEach(soltar=>soltar())
  vi.unstubAllGlobals()
})
const lojas:LojaDaRua[]=Array.from({length:50},(_,i)=>({
  id:String(i),nome:'Exemplo '+i,ramo:'padaria',temperatura:'bom',nota:65,
}))
const lista={tipo:'lojas',lojas,atual:'7',cidade:'Sorocaba'} as const
const busca={tipo:'procurando',ramo:'padaria',cidade:'Sorocaba'} as const

it('remonta, passeia por 1 segundo, revela até 1,8 s e para',()=>{
  const b=bancada()
  b.montar()()
  b.montar()
  b.mudar({...busca,tipo:'digitando'})
  b.ver(true)
  b.esperar(90)
  expect(b.rua.info().desenhando).toBe(false)
  b.mudar(busca)
  b.esperar(63)
  expect(b.rua.info().desenhando).toBe(true)
  b.mudar(lista)
  b.esperar(112)
  expect(b.rua.info().desenhando).toBe(false)
  expect(mundo.getObjectByName('Exemplo 7')).toBeDefined()
  expect(mundo.getObjectsByProperty('name','Letreiro').length).toBeLessThanOrEqual(7)
  b.mudar({...lista,atual:'43'},true)
  b.esperar(110)
  expect(mundo.getObjectByName('Exemplo 43')).toBeDefined()
  expect(mundo.getObjectByName('Exemplo 7')).toBeUndefined()
  expect(b.rua.info().desenhando).toBe(false)
  b.toque('pointerdown',345)
  b.toque('pointermove',35)
  b.toque('pointerup',35)
  expect(b.selecionar).toHaveBeenCalledWith('44')
})

it('volta para a loja aberta quando a tela recusa a escolha',()=>{
  vi.useFakeTimers()
  try{
    const b=bancada()
    b.montar()
    b.mudar(lista)
    b.ver(true)
    b.esperar(110)
    const aberta=olho.position.x
    b.toque('pointerdown',345)
    b.toque('pointermove',35)
    b.toque('pointerup',35)
    expect(b.selecionar).toHaveBeenCalledWith('8')
    b.esperar(110)
    expect(olho.position.x-aberta).toBeGreaterThan(3)
    vi.advanceTimersByTime(400)
    b.esperar(110)
    expect(olho.position.x).toBeCloseTo(aberta,1)
    expect(b.rua.info().desenhando).toBe(false)
  }finally{
    vi.useRealTimers()
  }
})

it('pausa fora da vista, na aba oculta e ao perder o contexto',()=>{
  const b=bancada()
  b.montar()
  b.mudar(busca)
  b.ver(true)
  b.esperar(3)
  b.ver(false)
  expect(b.rua.info().desenhando).toBe(false)
  b.ver(true)
  b.doc.hidden=true
  b.doc.dispatchEvent(new Event('visibilitychange'))
  expect(b.rua.info().desenhando).toBe(false)
  b.doc.hidden=false
  b.doc.dispatchEvent(new Event('visibilitychange'))
  b.tela.dispatchEvent(new Event('webglcontextlost'))
  expect(b.rua.info()).toMatchObject({modo:'desenho',desenhando:false})
  expect(b.exibir).toHaveBeenLastCalledWith(false)
  b.tela.dispatchEvent(new Event('webglcontextrestored'))
  b.esperar(2)
  expect(b.rua.info().modo).toBe('cena')
})

it('reduz a nitidez aos poucos antes de desligar o 3D',()=>{
  const b=bancada()
  b.montar()
  b.mudar(busca)
  b.ver(true)
  b.esperar(1)
  expect(pontos).toBe(2)
  b.esperar(40,40)
  expect(pontos).toBe(.9)
  expect(b.rua.info().modo).toBe('cena')
  b.esperar(40,40)
  expect(b.rua.info()).toMatchObject({modo:'desenho',desenhando:false})
})

it('uma travada não embaça a rua, e um aperto passageiro não a deixa embaçada',()=>{
  const b=bancada()
  b.montar()
  b.mudar(busca)
  b.ver(true)
  b.esperar(20)
  b.esperar(1,1100)
  b.esperar(40)
  expect(pontos).toBe(2)
  b.esperar(24,40)
  expect(pontos).toBeLessThan(2)
  b.esperar(90)
  expect(pontos).toBe(2)
})

it('não pisca em branco quando a tela muda de tamanho ou de nitidez',()=>{
  const b=bancada()
  b.montar()
  b.mudar(busca)
  b.ver(true)
  b.esperar(3)
  Object.assign(b.tela,{clientWidth:800})
  b.mudarTamanho()
  expect(branco).toBe(false)
  for(let i=0;i<30;i++){
    b.esperar(1,40)
    expect(branco).toBe(false)
  }
})
