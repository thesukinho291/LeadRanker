// Procura primeiro nos dados do Overture. Sem arquivo da cidade, sem resultado ou com erro, usa o OpenStreetMap.
import type { FonteDeEmpresas } from './tipos.js'

export class FonteComReserva implements FonteDeEmpresas {
  constructor(private readonly principal: FonteDeEmpresas, private readonly reserva: FonteDeEmpresas) {}

  async buscar(cidade: string, nicho: string) {
    try {
      const empresas = await this.principal.buscar(cidade, nicho)
      if (empresas.length) return empresas
    } catch (erro) {
      // Só o tipo do erro: a mensagem pode trazer pedaço dos dados.
      console.warn('Falha na busca do Overture, usando o OpenStreetMap:', erro instanceof Error ? erro.name : 'erro desconhecido')
    }
    return this.reserva.buscar(cidade, nicho)
  }
}
