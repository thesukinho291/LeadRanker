import { z } from 'zod'

export const esquemaResultadoIa = z.object({
  resumo: z.string(),
  parece_ativa: z.enum(['sim', 'nao', 'incerto']),
  motivo_ativa: z.string(),
  explicacao_nota: z.string(),
  mensagem: z.string(),
  telefone_normalizado: z.string().nullable(),
  instagram_normalizado: z.string().nullable(),
})

export type ResultadoIa = z.infer<typeof esquemaResultadoIa>

const digitos = (s: string) => s.replace(/\D/g, '')

// A IA pode "completar" um telefone ou Instagram que não existe. Aqui a regra é simples:
// só aceitamos se o número (ou o usuário) aparecer no material que mandamos para ela.
export function descartarInventado(ia: ResultadoIa, material: string): ResultadoIa {
  const r = { ...ia }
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
