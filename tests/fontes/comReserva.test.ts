import { describe, expect, it, vi } from 'vitest'
import { FonteComReserva } from '../../server/fontes/comReserva.js'
import { CidadeNaoEncontrada, MapaIndisponivel } from '../../server/fontes/openstreetmap.js'
import type { EmpresaBruta } from '../../server/fontes/tipos.js'

const empresas: EmpresaBruta[] = [{
  osmType: 'overture', osmId: 123, nome: 'Padaria', telefoneBruto: '', site: '', instagram: '', email: '', endereco: '',
  lat: 0, lon: 0, editadoEm: null, versao: null, camposPreenchidosOsm: 1, rede: false, motivoRede: '',
}]

function fontes() {
  const overture = { buscar: vi.fn(async () => empresas) }
  const mapa = { buscar: vi.fn(async (): Promise<EmpresaBruta[]> => []) }
  return { overture, mapa, fonte: new FonteComReserva(overture, mapa) }
}

describe('FonteComReserva', () => {
  it('com resultado do Overture não chama o mapa', async () => {
    const { fonte, mapa } = fontes()
    expect(await fonte.buscar('Extrema', 'padaria')).toEqual(empresas)
    expect(mapa.buscar).not.toHaveBeenCalled()
  })

  it('usa o mapa quando Overture vem vazio ou falha e preserva seus erros', async () => {
    const { fonte, overture, mapa } = fontes()
    overture.buscar.mockResolvedValueOnce([]).mockRejectedValueOnce(new Error('dado que não vai para o log'))
    mapa.buscar.mockRejectedValueOnce(new CidadeNaoEncontrada()).mockRejectedValueOnce(new MapaIndisponivel())
    const avisar = vi.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      await expect(fonte.buscar('Extrema', 'padaria')).rejects.toBeInstanceOf(CidadeNaoEncontrada)
      await expect(fonte.buscar('Extrema', 'padaria')).rejects.toBeInstanceOf(MapaIndisponivel)
      expect(avisar.mock.calls.flat().join(' ')).not.toContain('dado que não vai para o log')
      expect(avisar).toHaveBeenCalledOnce()
    } finally {
      avisar.mockRestore()
    }
  })
})
