import {expect,it} from 'vitest'
import {criarNitidez} from '../../src/cena/nitidez'

type Nitidez=ReturnType<typeof criarNitidez>
const pontos=(n:Nitidez,dpr=1)=>n.pontos(1920,598,dpr)
// Passa n quadros iguais e devolve os avisos que vieram.
const passar=(n:Nitidez,vezes:number,ms:number)=>
  Array.from({length:vezes},()=>n.passou(ms)).filter(Boolean)
function boa(dpr=1){
  const n=criarNitidez(false)
  pontos(n,dpr)
  n.mediu(1.5)
  return n
}

it('com placa boa, a tela comum recebe quatro pontos por pixel',()=>{
  const n=criarNitidez(false)
  expect(pontos(n)).toBe(1)
  expect(n.mediu(1.5)).toBe(true)
  expect(pontos(n)).toBe(2)
  expect(n.mediu(5)).toBe(false)
  expect(pontos(n)).toBe(2)
})

it.each([[1,1],[1.25,1.25],[2,2]])('com placa fraca, a tela de escala %s fica como já era',(dpr,esperado)=>{
  const n=criarNitidez(false)
  pontos(n,dpr)
  expect(n.mediu(14)).toBe(false)
  expect(pontos(n,dpr)).toBe(esperado)
})

it('se quatro pontos pesarem, fica no meio do caminho e nunca abaixo da tela',()=>{
  const n=boa()
  expect(n.mediu(18)).toBe(true)
  expect(pontos(n)).toBeCloseTo(1.41,1)
  expect(n.mediu(60)).toBe(true)
  expect(pontos(n)).toBe(1)
})

it('perto do máximo, encaixa no máximo',()=>{
  const n=criarNitidez(false)
  pontos(n)
  for(const custo of [4.5,5.5,5.5]) n.mediu(custo)
  expect(pontos(n)).toBe(2)
})

it('uma travada sozinha não embaça a rua',()=>{
  const n=boa()
  passar(n,20,6)
  expect(n.passou(1100)).toBeUndefined()
  expect(passar(n,40,6)).not.toContain('mudou')
  expect(pontos(n)).toBe(2)
})

it('lentidão que continua baixa aos poucos, e a nitidez volta quando ela passa',()=>{
  const n=boa()
  expect(passar(n,12,40)).toEqual(['mudou'])
  expect(pontos(n)).toBeCloseTo(1.4)
  expect(passar(n,12,40)).toEqual(['mudou'])
  expect(pontos(n)).toBe(1)
  expect(passar(n,60,6)).toEqual(['medir'])
  n.mediu(1.5)
  expect(pontos(n)).toBe(2)
})

it('não fica subindo e descendo: espera cada vez mais para tentar de novo',()=>{
  const n=boa()
  const calma=[60,120,240].map(vezes=>{
    passar(n,12,40)
    const antes=passar(n,vezes-1,6)
    const depois=passar(n,1,6)
    n.mediu(1.5)
    return [antes,depois]
  })
  expect(calma).toEqual([[[],['medir']],[[],['medir']],[[],['medir']]])
})

it('quem já está no máximo não para para medir',()=>{
  expect(passar(boa(),600,6)).toEqual([])
})

it('tela de 30 quadros por segundo não perde a nitidez que já tinha',()=>{
  const n=criarNitidez(true)
  expect(n.pontos(390,390,3)).toBe(1.5)
  n.mediu(14)
  expect(passar(n,48,33.3)).toEqual([])
  expect(n.pontos(390,390,3)).toBe(1.5)
})

it('só troca o 3D pelo desenho no mínimo, e depois de insistir',()=>{
  const n=criarNitidez(false)
  pontos(n)
  n.mediu(30)
  expect(passar(n,12,50)).toEqual(['mudou'])
  expect(pontos(n)).toBe(.9)
  expect(passar(n,24,50)).toEqual([])
  expect(passar(n,12,16)).toEqual([])
  expect(passar(n,35,50)).toEqual([])
  expect(n.passou(50)).toBe('desistir')
})

it('janela enorme não passa dos pontos de uma tela 4K, e zoom menor não desperdiça',()=>{
  const n=boa()
  const p=n.pontos(3840,1200,1)
  expect(3840*1200*p*p).toBeLessThanOrEqual(3840*2160*1.001)
  expect(p).toBeGreaterThan(1.3)
  expect(n.pontos(2400,700,.8)).toBeCloseTo(1.6)
  expect(n.pontos(1920,598,1)).toBe(2)
})
