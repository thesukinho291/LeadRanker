// Mensagens que a pessoa escreveu e que o servidor ainda não confirmou, por empresa.
// Vivem fora da ficha: dá para trocar de empresa, e voltar, com o texto ainda indo, sem perder nada.
export type Rascunho = { texto: string; falhou: boolean }

const guardados = new Map<string, Rascunho>()
const filas = new Map<string, Promise<unknown>>()
const ouvintes = new Set<() => void>()

function guardar(id: string, rascunho: Rascunho | null) {
  if (rascunho) guardados.set(id, rascunho)
  else if (!guardados.delete(id)) return
  for (const avisar of ouvintes) avisar()
}

export const lerRascunho = (id: string) => guardados.get(id)

export const temRascunho = () => guardados.size > 0

export const esquecerRascunho = (id: string) => guardar(id, null)

export function observarRascunhos(avisar: () => void) {
  ouvintes.add(avisar)
  return () => {
    ouvintes.delete(avisar)
  }
}

/** Espera os textos desta empresa que ainda estão indo para o servidor. */
export const esperarRascunho = (id: string): Promise<unknown> => filas.get(id) ?? Promise.resolve()

/**
 * Manda o texto, um de cada vez por empresa: o antigo não pode chegar ao servidor depois do novo.
 * Devolve 'passou' quando outro texto tomou o lugar deste antes da resposta.
 */
export function salvarRascunho(id: string, texto: string, enviar: (texto: string) => Promise<unknown>) {
  guardar(id, { texto, falhou: false })
  const aindaVale = () => guardados.get(id)?.texto === texto

  const vez = esperarRascunho(id).then(async (): Promise<'salvou' | 'falhou' | 'passou'> => {
    if (!aindaVale()) return 'passou'
    try {
      await enviar(texto)
      if (!aindaVale()) return 'passou'
      guardar(id, null)
      return 'salvou'
    } catch {
      if (!aindaVale()) return 'passou'
      guardar(id, { texto, falhou: true })
      return 'falhou'
    }
  })
  filas.set(id, vez)
  return vez
}
