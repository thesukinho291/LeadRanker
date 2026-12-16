// Descobre quem está chamando a API e guarda o dono (ownerId) no contexto.
// Aceita o token de sessão do Supabase (telas) ou uma chave de API lr_ (Postman, curl).
import { createMiddleware } from 'hono/factory'
import { responderErro } from '../http/erro.js'
import type { Ambiente } from '../tipos.js'
import { clienteServico } from '../db/servico.js'
import { validarChave } from './chaves.js'

type Usuario = { id: string; anonimo: boolean }

export type DepsAutenticar = {
  obterUsuario: (token: string) => Promise<Usuario | null>
  validarChave: (chave: string) => Promise<{ ownerId: string; anonimo?: boolean } | null>
}

const padrao: DepsAutenticar = {
  obterUsuario: async (token) => {
    const { data, error } = await clienteServico().auth.getUser(token)
    if (error || !data.user) return null
    return { id: data.user.id, anonimo: Boolean(data.user.is_anonymous) }
  },
  validarChave,
}

export function criarAutenticar(deps: DepsAutenticar = padrao) {
  return createMiddleware<Ambiente>(async (c, next) => {
    const cabecalho = c.req.header('Authorization') ?? ''
    const token = cabecalho.startsWith('Bearer ') ? cabecalho.slice(7).trim() : ''
    const naoAutenticado = () => responderErro(c, 401, 'nao_autenticado', 'Faça login ou mande uma chave de API válida.')
    if (!token) return naoAutenticado()

    if (token.startsWith('lr_')) {
      const chave = await deps.validarChave(token)
      if (!chave) return naoAutenticado()
      c.set('ownerId', chave.ownerId)
      // Chave criada na demonstração continua presa às regras da demonstração.
      c.set('anonimo', chave.anonimo ?? false)
    } else {
      const usuario = await deps.obterUsuario(token)
      if (!usuario) return naoAutenticado()
      c.set('ownerId', usuario.id)
      c.set('anonimo', usuario.anonimo)
    }
    await next()
  })
}

export const autenticar = criarAutenticar()
