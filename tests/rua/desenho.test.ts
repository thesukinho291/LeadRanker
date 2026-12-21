import {createElement} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {expect,it} from 'vitest'
import {FachadaDesenhada} from '../../src/componentes/FachadaDesenhada'
import type {CenaDaRua,LojaDaRua} from '../../src/rua/contrato'
import {placas} from '../../src/rua/projeto'

function desenhar(cena:CenaDaRua){
  return renderToStaticMarkup(createElement(FachadaDesenhada,{cena,enquadramento:'palco'}))
}

it('exibe rua e ramo antes de carregar o Three',()=>{
  const html=desenhar({tipo:'digitando',ramo:'padaria',cidade:''})
  expect(html).toContain('Rua do Comércio')
  expect(html).toContain('Padaria')
  expect(html).toContain('aria-hidden="true"')
  expect(html).not.toContain('NaN')
})

it.each(['frio','medio','bom','quente'] as const)('desenha empresa única e nota em %s',temperatura=>{
  const l:LojaDaRua={nome:'Rosa & Flor',id:'unica',ramo:'floricultura',nota:54,temperatura}
  const html=desenhar({tipo:'lojas',lojas:[l],atual:l.id,cidade:'Sorocaba'})
  expect(html).toContain('Rosa &amp; Flor')
  expect(html).toContain('>54</text>')
  expect(html).toContain(placas[temperatura])
  expect(html).not.toContain('aco)"')
})
