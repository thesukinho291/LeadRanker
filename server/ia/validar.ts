import { z } from 'zod'

const esquemaConclusoes = z.object({
  combina: z.object({ nivel: z.enum(['alta', 'media', 'baixa', 'incerto']), motivo: z.string(), prova: z.string() }),
  parece_ativa: z.enum(['sim', 'nao', 'incerto']),
  prova_ativa: z.string(),
})

export const esquemaResultadoIa = esquemaConclusoes.extend({
  resumo: z.string(),
  motivo_ativa: z.string(),
  mensagem: z.string(),
  telefone_normalizado: z.string().nullable(),
  instagram_normalizado: z.string().nullable(),
})

export type ResultadoIa = z.infer<typeof esquemaResultadoIa>

const normalizarProva = (s: string) => s.normalize('NFD').replace(/[\p{M}\s]/gu, '').toLowerCase()
const provaLonga = (s: string) => normalizarProva(s).replace(/[^\p{L}\p{N}]/gu, '').length >= 10

export function lerConclusoesIa(ia: unknown) {
  const r = esquemaConclusoes.safeParse(ia)
  if (!r.success) return undefined
  return {
    combina: provaLonga(r.data.combina.prova) ? r.data.combina : { nivel: 'incerto' as const, motivo: '' },
    parece_ativa: provaLonga(r.data.prova_ativa) ? r.data.parece_ativa : 'incerto' as const,
  }
}

const digitos = (s: string) => s.replace(/\D/g, '')

// A IA pode "completar" um telefone ou Instagram que não existe. Aqui a regra é simples:
// só aceitamos se o número (ou o usuário) aparecer no material que mandamos para ela.
export function descartarInventado(ia: ResultadoIa, origem: { dados: string; fatos: string; textos: string }): ResultadoIa {
  const r = { ...ia }
  const material = `${origem.dados}\n${origem.textos}`
  const temProva = (prova: string, onde: string) => provaLonga(prova) && normalizarProva(onde).includes(normalizarProva(prova))
  if (r.combina.nivel === 'incerto' || !temProva(r.combina.prova, `${origem.fatos}\n${material}`)) {
    r.combina = { nivel: 'incerto', motivo: 'Não achei prova suficiente de que combina com a oferta.', prova: '' }
  } else {
    r.combina = { ...r.combina, motivo: r.combina.motivo.trim().slice(0, 180) || 'O material indica que combina com a oferta.' }
  }
  // Se está aberta ou fechada, só um texto do site ou da busca pode dizer. Falta de site não prova nada.
  if (r.parece_ativa === 'incerto' || !temProva(r.prova_ativa, origem.textos)) {
    r.parece_ativa = 'incerto'
    r.prova_ativa = ''
    r.motivo_ativa = 'Não achei prova suficiente sobre a atividade da empresa.'
  } else {
    r.motivo_ativa = r.motivo_ativa.trim().slice(0, 180)
  }
  if (r.telefone_normalizado) {
    const final = digitos(r.telefone_normalizado).slice(-8)
    if (final.length < 8 || !digitos(material).includes(final)) r.telefone_normalizado = null
  }
  if (r.instagram_normalizado) {
    const usuario = r.instagram_normalizado.replace(/^@/, '').replace(/.*instagram\.com\//, '').replace(/\/$/, '').toLowerCase()
    if (!usuario || !material.toLowerCase().includes(usuario)) r.instagram_normalizado = null
  }
  return r
}
