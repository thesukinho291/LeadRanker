// Para dois pedidos no mesmo instante (ou um que parou no meio) não gravarem a mesma coisa duas vezes.
import { createHash } from 'node:crypto'
import type { daConta, TabelaDaConta } from './daConta.js'

// O mesmo id para as mesmas partes, no formato de UUID.
export function idFixo(...partes: string[]): string {
  const bytes = createHash('sha256').update(JSON.stringify(partes)).digest()
  bytes[6] = (bytes[6] & 0x0f) | 0x80 // UUID versão 8
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = bytes.toString('hex', 0, 16)
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

// Grava só o que ainda não existe e devolve o que entrou agora.
export async function gravarNovos<T>(
  conta: Pick<ReturnType<typeof daConta>, 'upsert'>, tabela: TabelaDaConta, linhas: Record<string, unknown>[], chave: string, colunas = chave,
): Promise<T[]> {
  const gravar = () => conta.upsert(tabela, linhas, chave, { ignoreDuplicates: true }).select(colunas)
  let r = await gravar()
  // Pedidos no mesmo instante podem esbarrar um no outro. Nesse ponto o outro já gravou, e repetir resolve.
  if (r.error?.code === '23505') r = await gravar()
  if (r.error) throw r.error
  return r.data as unknown as T[]
}
