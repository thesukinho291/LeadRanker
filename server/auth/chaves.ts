// Chave de API (lr_...): é como uma senha para usar a API de fora (Postman, curl, outro sistema).
// Igual senha, a chave em si nunca fica guardada: só o hash SHA-256 dela. Quem chega com uma
// chave tem o hash calculado de novo e comparado com o banco.
import { createHash, randomBytes } from 'node:crypto'
import { clienteServico } from '../db/servico.js'

export function hashDaChave(chave: string): string {
  return createHash('sha256').update(chave).digest('hex')
}

export function gerarChave(): { chave: string; prefixo: string; hash: string } {
  const chave = `lr_${randomBytes(32).toString('base64url')}`
  return { chave, prefixo: chave.slice(3, 11), hash: hashDaChave(chave) }
}

export type ChaveGuardada = { id: string; owner_id: string; hash: string; revogada_em: string | null; anonimo: boolean }

export type BancoChaves = {
  porHash: (hash: string) => Promise<ChaveGuardada | null>
  marcarUso: (id: string) => Promise<void>
}

// Aqui o banco é lido sem filtro de dono porque ainda não sabemos quem é o dono:
// é justamente a chave que diz isso.
const bancoPadrao: BancoChaves = {
  porHash: async (hash) => {
    const { data, error } = await clienteServico()
      .from('api_chaves')
      .select('id, owner_id, hash, revogada_em, anonimo')
      .eq('hash', hash)
      .maybeSingle()
    if (error) throw error
    return data as ChaveGuardada | null
  },
  marcarUso: async (id) => {
    await clienteServico().from('api_chaves').update({ ultimo_uso_em: new Date().toISOString() }).eq('id', id)
  },
}

export async function validarChave(chave: string, banco: BancoChaves = bancoPadrao): Promise<{ ownerId: string; anonimo: boolean } | null> {
  const achada = await banco.porHash(hashDaChave(chave))
  if (!achada || achada.revogada_em) return null
  await banco.marcarUso(achada.id)
  return { ownerId: achada.owner_id, anonimo: achada.anonimo }
}
