// Confiança de cada dado do lead: alta, média ou baixa, sempre com o motivo.
export type NivelConfianca = 'alta' | 'media' | 'baixa'
export type Origem = 'mapa' | 'site' | 'editado'
export type ItemConfianca = { nivel: NivelConfianca; motivo: string; origem: Origem }
export type Campo = 'telefone' | 'whatsapp' | 'site' | 'endereco' | 'instagram'
export type Confianca = Record<Campo, ItemConfianca | null>

export type EntradaConfianca = {
  telefoneMapa: string | null
  telefonesSite: string[]
  whatsapp: string | null
  whatsappSite: string | null
  editadoEm: string | null
  site: string
  endereco: string
  instagram: string
  editados: string[]
}

const ANOS_CADASTRO_ANTIGO = 3
const ORDEM: NivelConfianca[] = ['baixa', 'media', 'alta']
const EDITADO: ItemConfianca = { nivel: 'alta', motivo: 'Você corrigiu esse dado.', origem: 'editado' }

function anosDesde(iso: string, agora: Date) {
  return (agora.getTime() - new Date(iso).getTime()) / (365.25 * 24 * 3600 * 1000)
}

function textoIdade(anos: number) {
  const n = Math.floor(anos)
  if (n < 1) return 'menos de 1 ano'
  return n === 1 ? '1 ano' : `${n} anos`
}

function doMapa(valor: string, editadoEm: string | null, agora: Date): ItemConfianca | null {
  if (!valor) return null
  if (!editadoEm) return { nivel: 'media', motivo: 'Veio do mapa, sem data de edição.', origem: 'mapa' }
  const anos = anosDesde(editadoEm, agora)
  if (anos > ANOS_CADASTRO_ANTIGO) {
    return { nivel: 'media', motivo: `Veio do mapa, mas o cadastro foi editado há ${textoIdade(anos)}.`, origem: 'mapa' }
  }
  return { nivel: 'alta', motivo: `Veio do mapa, cadastro editado há ${textoIdade(anos)}.`, origem: 'mapa' }
}

function confiancaTelefone(e: EntradaConfianca, agora: Date): ItemConfianca | null {
  const mapa = e.telefoneMapa
  const site = e.telefonesSite
  if (mapa && site.includes(mapa)) return { nivel: 'alta', motivo: 'Mesmo número no mapa e no site.', origem: 'mapa' }
  if (mapa && site.length > 0) {
    return { nivel: 'media', motivo: `O mapa diz ${mapa} e o site diz ${site[0]}.`, origem: 'mapa' }
  }
  if (mapa) {
    const antigo = e.editadoEm && anosDesde(e.editadoEm, agora) > ANOS_CADASTRO_ANTIGO
    if (antigo) {
      return { nivel: 'baixa', motivo: `Só o mapa tem esse número, e o cadastro foi editado há ${textoIdade(anosDesde(e.editadoEm!, agora))}.`, origem: 'mapa' }
    }
    return { nivel: 'media', motivo: 'Só o mapa tem esse número.', origem: 'mapa' }
  }
  if (site.length > 0) return { nivel: 'media', motivo: 'Número achado só no site.', origem: 'site' }
  return null
}

export function avaliarConfianca(e: EntradaConfianca, agora: Date): Confianca {
  const c: Confianca = {
    telefone: confiancaTelefone(e, agora),
    whatsapp: e.whatsappSite ? { nivel: 'alta', motivo: 'Link de WhatsApp no site da empresa.', origem: 'site' } : null,
    site: doMapa(e.site, e.editadoEm, agora),
    endereco: doMapa(e.endereco === 'Endereço não informado' ? '' : e.endereco, e.editadoEm, agora),
    instagram: doMapa(e.instagram, e.editadoEm, agora),
  }
  // Corrigido vale como certo. Apagado não ganha selo, nem o que o site dizia.
  const atual = { telefone: e.telefoneMapa, whatsapp: e.whatsapp, site: e.site, endereco: e.endereco, instagram: e.instagram }
  for (const campo of e.editados) {
    if (campo in c) c[campo as Campo] = atual[campo as Campo] ? EDITADO : null
  }
  return c
}

export function confiancaGeral(c: Confianca): NivelConfianca {
  const niveis = [c.telefone, c.site].filter((i): i is ItemConfianca => i !== null).map((i) => i.nivel)
  if (niveis.length === 0) return 'baixa'
  return niveis.reduce((menor, n) => (ORDEM.indexOf(n) < ORDEM.indexOf(menor) ? n : menor))
}
