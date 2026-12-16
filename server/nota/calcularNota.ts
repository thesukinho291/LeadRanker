// Port da nota da versão desktop (src/lead_scorer.py na tag v1-desktop).
// A nota diz o quanto vale a pena entrar em contato, não se a empresa é boa.
import { arredondarComoPython } from './arredondar.js'

export type DadosParaNota = {
  telefone: string
  endereco: string
  site: string
  instagram: string
  siteBasico: boolean
  siteMotivos: string[]
  rede: boolean
  motivoRede: string
  camposPreenchidosOsm: number
}

export type Classificacao = 'quente' | 'bom' | 'medio' | 'frio'

export type ResultadoNota = {
  nota: number
  partes: { contato: number; presenca: number; oportunidade: number; dados: number }
  classificacao: Classificacao
  motivos: string[]
}

const SEM_ENDERECO = 'Endereço não informado'

export function classificar(nota: number): Classificacao {
  if (nota >= 70) return 'quente'
  if (nota >= 50) return 'bom'
  if (nota >= 30) return 'medio'
  return 'frio'
}

function temEndereco(d: DadosParaNota) {
  return Boolean(d.endereco) && d.endereco !== SEM_ENDERECO
}

function parteContato(d: DadosParaNota): [number, string[]] {
  let nota = 0
  const motivos: string[] = []
  if (d.telefone) {
    nota += 70
    motivos.push('Possui telefone para contato.')
  } else {
    motivos.push('Não possui telefone cadastrado.')
  }
  if (temEndereco(d)) {
    nota += 20
    motivos.push('Possui endereço cadastrado.')
  }
  if (d.site || d.instagram) nota += 10
  return [Math.min(nota, 100), motivos]
}

function partePresenca(d: DadosParaNota): [number, string[]] {
  let nota = 0
  const motivos: string[] = []
  if (!d.site) {
    nota += 45
    motivos.push('Não possui site cadastrado.')
  } else if (!d.site.startsWith('https://')) {
    nota += 25
    motivos.push('Site cadastrado não usa HTTPS.')
  }
  if (!d.instagram) {
    nota += 30
    motivos.push('Não possui Instagram cadastrado no OpenStreetMap.')
  }
  if (d.siteBasico) {
    nota += 25
    motivos.push(d.siteMotivos[0] ? `Site pode melhorar: ${d.siteMotivos[0]}` : 'Site aparenta ser básico, lento ou instável.')
  }
  return [Math.min(nota, 100), motivos]
}

function parteOportunidade(d: DadosParaNota): [number, string[]] {
  let nota = 0
  const motivos: string[] = []
  if (!d.rede) {
    nota += 30
    motivos.push('Não parece ser uma grande rede.')
  }
  if (d.telefone) nota += 20
  if (!d.site) nota += 25
  if (!d.instagram) nota += 15
  if (d.siteBasico) nota += 10
  return [Math.min(nota, 100), motivos]
}

function parteDados(d: DadosParaNota): [number, string[]] {
  let nota = Math.min(d.camposPreenchidosOsm * 12, 70)
  const motivos = [`Cadastro possui ${d.camposPreenchidosOsm} dado(s) útil(eis) no OSM.`]
  if (temEndereco(d)) nota += 15
  if (d.telefone) nota += 15
  return [Math.min(nota, 100), motivos]
}

export function calcularNota(d: DadosParaNota): ResultadoNota {
  const [contato, mContato] = parteContato(d)
  const [presenca, mPresenca] = partePresenca(d)
  const [oportunidade, mOportunidade] = parteOportunidade(d)
  const [dados, mDados] = parteDados(d)

  let nota = arredondarComoPython(contato * 0.25 + presenca * 0.35 + oportunidade * 0.3 + dados * 0.1)
  const motivos = [...mContato, ...mPresenca, ...mOportunidade, ...mDados]

  if (d.rede) {
    nota = Math.max(nota - 35, 0)
    motivos.push(`Possível filial/rede: ${d.motivoRede}`)
  }
  nota = Math.min(nota, 100)

  return {
    nota,
    partes: { contato, presenca, oportunidade, dados },
    classificacao: classificar(nota),
    motivos: motivos.slice(0, 8),
  }
}
