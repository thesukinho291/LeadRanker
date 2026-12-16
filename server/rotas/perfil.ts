// GET/PUT /api/perfil: quem manda as mensagens. A IA usa isso para escrever em nome da pessoa.
import { Hono, type MiddlewareHandler } from 'hono'
import { z } from 'zod'
import { autenticar as autenticarPadrao } from '../auth/autenticar.js'
import { daConta } from '../db/daConta.js'
import { lerCorpoJson } from '../http/corpo.js'
import { validar } from '../http/validar.js'
import type { Perfil } from '../ia/instrucao.js'
import { lerPerfil } from '../leads/analisarLead.js'
import type { Ambiente } from '../tipos.js'

const esquemaPerfil = z.object({
  nome: z.string({ error: 'Informe seu nome.' }).trim().min(1, 'Informe seu nome.').max(60, 'No máximo 60 letras.'),
  empresa: z.string().trim().max(80, 'No máximo 80 letras.').default(''),
  oferta: z.string({ error: 'Diga o que você oferece.' }).trim().min(3, 'Diga o que você oferece, com pelo menos 3 letras.').max(120, 'No máximo 120 letras.'),
  cidade: z.string().trim().max(60, 'No máximo 60 letras.').default(''),
  exemplosTexto: z.string().trim().max(2000, 'No máximo 2000 letras.').default(''),
})

export type DepsPerfil = {
  autenticar: MiddlewareHandler<Ambiente>
  ler: (ownerId: string) => Promise<Perfil | null>
  gravar: (ownerId: string, p: Perfil) => Promise<void>
}

async function gravarPerfil(ownerId: string, p: Perfil) {
  const { error } = await daConta(ownerId).upsert('perfis', [{
    nome: p.nome, empresa: p.empresa, oferta: p.oferta, cidade: p.cidade, exemplos_texto: p.exemplosTexto,
    atualizado_em: new Date().toISOString(),
  }], 'owner_id')
  if (error) throw error
}

const vazio: Perfil = { nome: '', empresa: '', oferta: '', cidade: '', exemplosTexto: '' }

export function criarRotasPerfil(deps: DepsPerfil = { autenticar: autenticarPadrao, ler: lerPerfil, gravar: gravarPerfil }) {
  const rotas = new Hono<Ambiente>()
  rotas.use('*', deps.autenticar)

  rotas.get('/', async (c) => c.json({ perfil: (await deps.ler(c.get('ownerId'))) ?? vazio }))

  rotas.put('/', async (c) => {
    const corpo = await lerCorpoJson(c)
    if (!corpo.ok) return corpo.resposta
    const v = validar(c, esquemaPerfil, corpo.dados)
    if (!v.ok) return v.resposta
    await deps.gravar(c.get('ownerId'), v.dados)
    return c.json({ perfil: v.dados })
  })

  return rotas
}

export const rotasPerfil = criarRotasPerfil()
