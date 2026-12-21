import {useId,useLayoutEffect,useRef,useState} from 'react'
import type {LojaDaRua,PropsRua} from '../rua/contrato'
import {brilho,indice,linhas,lojaEm,placas,projeto,quadro} from '../rua/projeto'
import {mapa} from '../rua/movimento'
import {ramoDaRua} from '../rua/ramos'

const ferro='#24282b',creme='#fff1d6'
function vitrine(ramo:string){
  const familia=ramoDaRua(ramo)
  if(familia==='flor') return [-95,0,95].map(x=><g key={x} transform={`translate(${x} -60)`}>
    <path d="M0 -20L-26 -90M0 -20V-113M0 -20L26 -90" stroke="#377343" strokeWidth="7"/>
    <path d="M-23 -34H23L18 0H-18Z" fill="#b4603f"/>
    {[-1,0,1].map(i=><circle key={i} cx={26*i} cy={-113+23*Math.abs(i)} r="18" fill={i?'#c3355b':'#ffc4ab'}/>)}
  </g>)
  if(familia==='roupa') return <g>
    <path d="M-150 -219H150" stroke={ferro} strokeWidth="5"/>
    {[-1,0,1].map(i=><g key={i} transform={`translate(${i*97} -192)`}>
      <path d="M0 -27V0" stroke={creme} strokeWidth="5"/>
      <path d="M-12 0Q0 16 12 0L48 24L35 49L27 44V107H-27V44L-35 49L-48 24Z" fill={['#b64b42','#50828e','#e69958'][i+1]}/>
    </g>)}
  </g>
  if(familia==='pet') return [-70,70].map(x=><g key={x} transform={`translate(${x} -144)`}>
    <ellipse cy="55" rx="32" ry="40" fill={creme}/>
    <circle r="41" fill={x<0?'#deac73':creme}/>
    {[-1,1].map(s=><g key={s}>
      <ellipse cx={s*38} cy="-3" rx="13" ry="32" fill="#854430"/>
      <circle cx={s*15} cy="-6" r="5" fill={ferro}/>
    </g>)}
    <ellipse cy="15" rx="19" ry="13" fill="#fff5e2"/>
    <ellipse cy="10" rx="8" ry="6" fill={ferro}/>
    <path d="M-25 40H25" stroke="#c44c38" strokeWidth="8"/>
  </g>)
  if(familia==='comida') return <g>
    <path d="M0 0V-93M-100 -40V-64M100 -40V-64" stroke={ferro} strokeWidth="12"/>
    <path d="M-140 -104V-63H-69M140 -104V-63H69" stroke="#923f2d" fill="none" strokeWidth="17"/>
    <path d="M-52 -95H52" stroke="#8b4f32" strokeWidth="12"/>
    <path d="M-35 -101A35 27 0 0 1 35 -101Z" fill={creme}/>
    {[-90,0,90].map(x=><g key={x} transform={`translate(${x} -185)`}>
      <path d="M0 -69V0" stroke={ferro} strokeWidth="4"/>
      <circle cy="8" r="11" fill={creme}/>
      <path d="M-26 6A26 20 0 0 1 26 6Z" fill="#af4937"/>
    </g>)}
  </g>
  if(familia==='treino') return <g>
    <path d="M-90 0V-180M90 0V-180" stroke="#a5382a" strokeWidth="10"/>
    {[-90,-158].map(y=><g key={y} transform={`translate(0 ${y})`}>
      <path d="M-148 0H148" stroke={creme} strokeWidth="6"/>
      <path d="M-116 -30V30M116 -30V30M-132 -22V22M132 -22V22" stroke={ferro} strokeWidth="14"/>
    </g>)}
  </g>
  if(familia==='carro') return <g>
    <rect x="-45" y="-112" width="168" height="112" rx="5" fill="#a63829"/>
    {[0,1,2,3].map(i=><g key={i}>
      <rect x="-144" y={-33*(i+1)} width="79" height="31" rx="6" fill={ferro}/>
      <rect x="-33" y={-91+i*20} width="140" height="4" fill={creme}/>
    </g>)}
    {[0,84].map(x=><circle key={x} cx={x} cy="-155" r="32" fill="#b7b8b5" stroke={ferro} strokeWidth="19"/>)}
  </g>
  if(familia==='beleza') return [-70,70].map(x=><g key={x} transform={`translate(${x} 0)`}>
    <rect x="-46" y="-223" width="92" height="145" fill="#95afb2" stroke={creme} strokeWidth="7" rx="10"/>
    <path d="M0 0V-70 M-28 -4H28" stroke={ferro} strokeWidth="10"/>
    <rect x="-38" y="-115" width="76" height="65" rx="8" fill="#973f30"/>
  </g>)
  if(familia==='saude'||familia==='farmacia') return <path d="M-65 -151H65 M0 -216V-86" stroke="#bd5143" strokeWidth="42"/>
  return [0,1,2].map(j=><g key={j} transform={`translate(0 ${-65-j*45})`}>
    <rect x="-147" width="294" height="7" fill="#9e5938"/>
    {Array.from({length:8},(_,i)=>{
      const x=i*36-126
      if(familia==='pao'||familia==='mercado') return <ellipse key={i} cx={x} cy="-12" rx="16" ry="11" fill={familia==='pao'?'#efb966':['#dc6442','#9cab50','#e9904e'][j]}/>
      return <g key={i}><rect x={x-15} y="-31" width="30" height="31" rx="3" fill={['#bb5449','#e89359','#4e8792'][(i+j)%3]}/>
        <path d={familia==='papel'?`M${x-9} -8h18`:`M${x} -31v31m-15 -24h30`} stroke={creme} strokeWidth="3"/></g>
    })}
  </g>)
}

function Fachada({l,w,uid}:{l:LojaDaRua,w:number,uid:string}){
  const p=projeto(l.id),h=p.altura*100,a=131-h
  const s=p.invertida?-1:1,x=s*(w/2-91)
  const texto=linhas(l.nome)
  return <g>
    <rect x={-w/2} y={-h} width={w} height={h} fill={p.parede}/>
    <path d={`M${-w/2} -23h${w}`} stroke={p.lona} strokeWidth="46"/>
    {p.extra===0||p.extra===3?<g transform={`translate(76 ${-h})`}>
      <rect x="-69" y="-91" width="138" height="91" rx="5" fill="#204994"/>
      <path d="M-72 -89H72M-72 -60H72M-72 -30H72" stroke="#193875" strokeWidth="6"/>
    </g>:null}
    {(p.extra===1||p.extra===3)&&<path transform={`translate(-127 ${-h})`} d="M0 0V-130m-27 0h54m-59 7h64m-69 7h74" stroke={ferro} strokeWidth="4"/>}
    {p.extra===2&&<g transform={`translate(-110 ${-h-38})`}>
      <rect x="-57" y="-36" width="114" height="72" rx="6" fill={creme}/>
      <circle cx="-13" r="28" fill={ferro}/>
      {[-3,-2,-1,0,1,2,3].map(i=><rect key={i} x="-43" y={7*i} width="60" height="3" fill={creme}/>)}
    </g>}
    {p.topo===1&&<path d={`M${-w/2} ${-h}l${w/2} -35l${w/2} 35`} fill={p.parede} stroke={creme} strokeWidth="8"/>}
    <rect x={-w/2} y={-h-7} width={w} height="12" fill={p.topo===2?'#a85433':creme}/>
    <rect x={-w/2+20} y={-h+13} width={w-40} height="104" fill={creme} stroke={p.tinta} strokeWidth="2"/>
    {texto.map((t,i)=><text key={i} y={-h+(texto.length===1?88:58+i*43)} fill={p.tinta}
      fontSize={Math.min(texto.length===1?68:43,(w-64)/(t.length*.54))} fontWeight="850">{t}</text>)}
    <rect x={-w/2+38} y={a} width={w-76} height={-a} fill="#26373d"/>
    {l.nome?<g>
      <rect x={-w/2+38} y={a} width={w-76} height={-a} fill={`url(#${uid}luz)`} opacity={brilho[l.temperatura]}/>
      <g transform={`translate(${-s*57} 0)`}>
        {!['beleza','treino','carro','roupa','comida'].includes(ramoDaRua(l.ramo))&&
          <rect x="-145" y="-59" width="290" height="59" fill="#91492f" rx="7"/>}
        {vitrine(l.ramo)}
      </g>
      <path d={`M${s*(w/2-155)} 0V${a} M${-s*57} 0V${a} M${-w/2+37} ${a+56}h${w-74}`} stroke={ferro} strokeWidth="7"/>
    </g>:<g>
      <rect x={-w/2+38} y={a} width={w-76} height={-a} fill={`url(#${uid}aco)`}/>
      <rect x={-w/2+38} y={a} width={w-76} height={-a} fill={p.lona} opacity=".52"/>
      <path d={`M${-w/2+38} -4h${w-76}M-155 -24h34M121 -24h34M0 -4v-15`} stroke="#676767" strokeWidth="6"/>
    </g>}
    <rect x={-w/2+36} y={a} width={w-72} height="72" fill={`url(#${uid}sombra)`}/>
    {p.toldo<3&&Array.from({length:17},(_,i)=><g key={i}>
      <rect x={(i-8.5)*w/17} y={a} width={w/17+.5} height={p.toldo===2?15:43} rx="2" fill={p.toldo===2||(!p.toldo&&i%2)?creme:p.lona}/>
      <rect x={(i-8.5)*w/17} y={a+(p.toldo===2?10:30)} width={w/17} height="12" fill="#000" opacity=".13"/>
    </g>)}
    {l.nota>=0&&<g transform={`translate(${x} ${Math.max(-237,a+53)})`}>
      <path d="M-60 0H60M-42 0V26M42 0V26" stroke={ferro} strokeWidth="6"/>
      <rect x="-61" y="22" width="122" height="95" rx="8" fill={placas[l.temperatura]} stroke="#79592c" strokeWidth="2"/>
      <text y="95" fontSize={l.nota>=100?55:73} fontWeight="880" fill="#201e17">{l.nota}</text>
    </g>}
  </g>
}

export function FachadaDesenhada({cena,enquadramento,aoEscolher}:PropsRua){
  const uid=useId().replace(/:/g,'')
  const ref=useRef<SVGSVGElement>(null)
  const [[w,h],tamanho]=useState([390,390])
  useLayoutEffect(()=>{
    const svg=ref.current!
    const medir=()=>{if(svg.clientWidth&&svg.clientHeight)tamanho([svg.clientWidth,svg.clientHeight])}
    const ro=new ResizeObserver(medir)
    ro.observe(svg)
    medir()
    return ()=>ro.disconnect()
  },[])
  const q=quadro(w,h,enquadramento==='ficha')
  const W=q.largura*100,H=q.altura*100/q.escala
  const m=mapa(cena),atual=indice(cena)
  const inicio=useRef<number|null>(null)
  const quarteirao=useRef<SVGGElement>(null)
  const poste=cena.tipo==='lojas'?100*(m.centro(m.ultimo)+m.largura(m.ultimo)/2-m.alvo+1.09):295
  function deslocamento(x:number){
    const dx=((inicio.current??x)-x)*q.largura/w
    return Math.max(m.centro(Math.max(0,atual-1))-m.alvo,Math.min(m.centro(Math.min(m.ultimo,atual+1))-m.alvo,dx))
  }
  function soltar(){
    inicio.current=null
    quarteirao.current?.removeAttribute('transform')
  }
  return <svg aria-hidden="true" ref={ref} viewBox={`${-W/2} ${-q.base*H} ${W} ${H}`} preserveAspectRatio="none" textAnchor="middle"
    onPointerDown={e=>{
      if(cena.tipo!=='lojas'||!e.isPrimary||e.button!==0) return
      inicio.current=e.clientX
      e.currentTarget.setPointerCapture(e.pointerId)
    }}
    onPointerCancel={soltar}
    onPointerMove={e=>{
      if(inicio.current===null || !e.isPrimary) return
      quarteirao.current?.setAttribute('transform',`translate(${-100*deslocamento(e.clientX)} 0)`)
    }}
    onPointerUp={e=>{
      if(cena.tipo!=='lojas'||inicio.current===null||!e.isPrimary) return
      const arrastou=Math.abs(inicio.current-e.clientX)>6
      const rect=e.currentTarget.getBoundingClientRect()
      const x=m.alvo+(arrastou?deslocamento(e.clientX):(e.clientX-rect.left-w/2)*q.largura/w)
      const i=m.perto(x)
      soltar()
      if(!arrastou&&(e.clientY-rect.top>q.base*h||Math.abs(x-m.centro(i))>m.largura(i)/2)) return
      if(cena.lojas[i]) aoEscolher?.(cena.lojas[i].id)
    }}>
    <defs>
      <pattern id={uid+'aco'} width="10" height="12" patternUnits="userSpaceOnUse">
        <rect width="10" height="12" fill="#c1c1ba"/><path d="M0 1h10" stroke="#868884" strokeWidth="2"/>
      </pattern>
      <pattern id={uid+'pedra'} width="120" height="24" patternUnits="userSpaceOnUse">
        <rect width="120" height="24" fill="#dbd3be"/>
        <path d="M0 12Q30 -4 60 12T120 12" stroke="#484641" strokeWidth="9" fill="none"/>
      </pattern>
      <linearGradient id={uid+'luz'} x2="0" y2="1"><stop stopColor="#ffda93"/><stop offset="1" stopColor="#bb7541"/></linearGradient>
      <linearGradient id={uid+'sombra'} x2="0" y2="1"><stop stopOpacity=".38"/><stop offset="1" stopOpacity="0"/></linearGradient>
    </defs>
    <rect x={-W/2} width={W} height={H} fill="#676668"/>
    <rect x={-W/2} width={W} height="42" fill={`url(#${uid}pedra)`}/>
    <rect x={-W/2} y="42" width={W} height="15" fill="#b5ad9d"/>
    <path d={`M${-W/2} 139h${W}`} stroke={creme} strokeWidth="6" strokeDasharray="138 160"/>
    <g ref={quarteirao}>
    {[-3,-2,-1,0,1,2,3].map(j=>{
      const i=atual+j,l=lojaEm(cena,i)
      if(l&&Math.abs(m.centro(i)-m.alvo)>(q.largura+m.largura(i))/2+6.4) return null
      if(!l){
        if(i!==-1 && i!==m.ultimo+1) return null
        const lado=i<0?-1:1
        return <g key={i} transform={`translate(${100*(i<0?-m.largura(0)/2-m.alvo:m.centro(m.ultimo)+m.largura(m.ultimo)/2-m.alvo)} 0) scale(${lado} 1)`}>
          <rect y="-230" width="1600" height="230" fill="#b6c1b1"/>
          <path d="M0 -231H1600" stroke={creme} strokeWidth="12"/>
          <path d="M175 0V-321M175 -160L99 -315M175 -182L236 -321" stroke="#714c35" strokeWidth="18"/>
          {[0,1,2,3,4].map(k=><circle key={k} cx={92+42*k} cy={-315-60*Math.sin(k*.77)} r="75" fill={['#465f32','#6b883d','#809c48','#658439','#537437'][k]}/>)}
        </g>
      }
      return <g key={i} transform={`translate(${(m.centro(i)-m.alvo)*100} 0)`}><Fachada l={l} w={100*m.largura(i)} uid={uid}/></g>
    })}
    {poste<W/2+710&&<g transform={`translate(${poste} 0) scale(1 .915)`}>
      <path d="M0 0V-581" stroke="#aba598" strokeWidth="15"/>
      <path d="M-58 -562H58M-47 -562V-580M47 -562V-580" stroke={ferro} strokeWidth="8"/>
      <rect x="9" y="-536" width="39" height="68" rx="6" fill="#858785" stroke={ferro} strokeWidth="3"/>
      <rect x="-48" y="-115" width="40" height="61" rx="4" fill="#186640"/>
      <rect x="-93" y="-226" width="186" height="44" fill="#1f4fa3" stroke="white" strokeWidth="2"/>
      <text y="-195" fontWeight="780" fontSize="25" fill="white" textLength="163" lengthAdjust="spacingAndGlyphs">{cena.cidade||'Rua do Comércio'}</text>
    </g>}
    </g>
  </svg>
}
