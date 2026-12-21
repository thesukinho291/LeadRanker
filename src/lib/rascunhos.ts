// Mensagens que a pessoa escreveu e que o servidor ainda não confirmou, por empresa.
// Ficam fora da ficha: dá para trocar de empresa com o texto ainda indo, sem perder nada.
type Rascunho = { texto: string; falhou: boolean }

const guardados = new Map<string, Rascunho>()

export const lerRascunho = (id: string) => guardados.get(id)

export const temRascunho = () => guardados.size > 0

export function guardarRascunho(id: string, texto: string) {
  guardados.set(id, { texto, falhou: false })
}

/** Com texto, só esquece se ele ainda for o atual: a resposta de um envio antigo não apaga o mais novo. */
export function esquecerRascunho(id: string, texto?: string) {
  if (texto === undefined || guardados.get(id)?.texto === texto) guardados.delete(id)
}

/** Devolve se a falha vale para o texto atual. */
export function marcarFalha(id: string, texto: string) {
  if (guardados.get(id)?.texto !== texto) return false
  guardados.set(id, { texto, falhou: true })
  return true
}
