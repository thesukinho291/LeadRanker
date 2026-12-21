import {useEffect,useLayoutEffect,useRef,useState} from 'react'
import {permiteCena} from '../cena/permiteCena'
import {useTema} from '../lib/tema'
import type {PropsRua} from '../rua/contrato'
import type {criarRua} from '../rua/cena'
import {FachadaDesenhada} from './FachadaDesenhada'
import '../rua/rua.css'

let sessao:ReturnType<typeof criarRua>|undefined
let falhou=false
let tela:HTMLCanvasElement|undefined

export function Rua(props:PropsRua){
  const noite=useTema()==='escuro'
  const pai=useRef<HTMLDivElement>(null)
  const [visivel,mostrar]=useState(false)
  const [ramo,confirmar]=useState('')
  const texto=props.cena.tipo==='digitando'?props.cena.ramo:''
  useEffect(()=>{
    const id=setTimeout(()=>confirmar(texto),texto?350:0)
    return ()=>clearTimeout(id)
  },[texto])
  const dados=props.cena.tipo==='digitando'?{...props,cena:{...props.cena,ramo:texto?ramo:''}}:props
  const valores=useRef({dados,noite})
  useLayoutEffect(()=>{
    valores.current={dados,noite}
    if(pai.current && tela?.parentElement===pai.current) sessao?.atualizar(dados,noite)
  })

  useEffect(()=>{
    const suporte=pai.current!
    const reduzir=matchMedia('(prefers-reduced-motion: reduce)')
    const nav=navigator as Navigator & {deviceMemory?:number,connection?:{saveData?:boolean}}
    let versao=0,id=0
    let soltar=()=>{}
    if(import.meta.env.DEV) Object.assign(window,{__rua:{
      info:()=>sessao?.info()??{chamadas:0,triangulos:0,desenhando:false,modo:'desenho'},
    }})
    function limpar(){
      versao++
      cancelAnimationFrame(id)
      soltar()
      soltar=()=>{}
    }
    function preparar(){
      limpar()
      mostrar(false)
      const atual=versao
      if(!permiteCena({reduzir:reduzir.matches,economizar:nav.connection?.saveData,
        memoria:nav.deviceMemory,webgl:!!window.WebGL2RenderingContext,falhou})) return
      async function carregar(){
        try{
          const {criarRua}=await import('../rua/cena')
          if(atual!==versao) return
          tela??=document.createElement('canvas')
          sessao??=criarRua(tela,matchMedia('(max-width: 767px), (pointer: coarse)').matches)
          soltar=sessao.montar(suporte,mostrar)
          sessao.atualizar(valores.current.dados,valores.current.noite)
        }catch(erro){
          falhou=true
          if(import.meta.env.DEV) console.warn('Rua em SVG',erro)
          if(atual===versao) mostrar(false)
        }
      }
      id=requestAnimationFrame(()=>{id=requestAnimationFrame(carregar)})
    }
    reduzir.addEventListener('change',preparar)
    preparar()
    return ()=>{
      limpar()
      reduzir.removeEventListener('change',preparar)
    }
  },[])

  return <div aria-hidden="true" className="rua-viva" data-cena={visivel} data-estado={props.cena.tipo} data-noite={noite}>
    <FachadaDesenhada {...dados}/>
    <div ref={pai}/>
  </div>
}
