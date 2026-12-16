// Variáveis que o middleware de autenticação coloca em cada pedido.
export type Ambiente = {
  Variables: {
    ownerId: string
    anonimo: boolean
  }
}
