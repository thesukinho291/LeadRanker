import {expect,it} from 'vitest'
import {ramoDaRua} from '../../src/rua/ramos'
import {linhas,projeto} from '../../src/rua/projeto'

it.each([
  ['PÃES e doces','pao'],['Salão de Beleza','beleza'],['CAFÉ','comida'],
  ['Academia','treino'],['Clínica veterinária','pet'],['Dentista','saude'],
  ['Oficina mecânica','carro'],['Funilaria','carro'],['FARMÁCIA','farmacia'],
  ['Loja de roupas','roupa'],['Açougue','mercado'],['Floricultura','flor'],
  ['Papelaria','papel'],['Escritório','geral'],['','geral'],['competição','geral'],
])('%s → %s',(texto,ramo)=>expect(ramoDaRua(texto)).toBe(ramo))

it('mantém o projeto por id e abrevia nomes extensos',()=>{
  expect(projeto('1')).toEqual(projeto('1'))
  expect(projeto('1')).not.toEqual(projeto('2'))
  expect(linhas('a'.repeat(80))[1]).toMatch(/…$/)
})
