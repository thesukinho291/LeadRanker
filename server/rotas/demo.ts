// POST /api/demo/iniciar: quem entrou como visitante ganha os dados de exemplo (uma vez só).
import { Hono, type MiddlewareHandler } from 'hono'
import { autenticar as autenticarPadrao } from '../auth/autenticar.js'
import { criarDemo } from '../demo/criarDemo.js'
import type { Ambiente } from '../tipos.js'

export type DepsDemo = {
  autenticar: MiddlewareHandler<Ambiente>
  criar: (ownerId: string, origem: string) => Promise<void>
}

export function criarRotasDemo(deps: DepsDemo = { autenticar: autenticarPadrao, criar: (dono, origem) => criarDemo(dono, origem) }) {
  const rotas = new Hono<Ambiente>()
  rotas.use('*', deps.autenticar)

  rotas.post('/iniciar', async (c) => {
    if (!c.get('anonimo')) {
      return c.json({ erro: { codigo: 'so_demonstracao', mensagem: 'Esta rota é só para a demonstração.' } }, 403)
    }
    await deps.criar(c.get('ownerId'), new URL(c.req.url).origin)
    return c.json({ ok: true }, 201)
  })

  return rotas
}

export const rotasDemo = criarRotasDemo()
