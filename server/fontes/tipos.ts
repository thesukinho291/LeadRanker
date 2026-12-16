// Formato comum de uma empresa vinda de qualquer fonte (hoje só o OpenStreetMap).
// Para trocar de fonte, basta outra classe que implemente FonteDeEmpresas.
export type EmpresaBruta = {
  osmType: 'node' | 'way' | 'relation'
  osmId: number
  nome: string
  telefoneBruto: string
  site: string
  instagram: string
  endereco: string
  lat: number
  lon: number
  editadoEm: string | null
  versao: number | null
  camposPreenchidosOsm: number
  rede: boolean
  motivoRede: string
}

export interface FonteDeEmpresas {
  buscar(cidade: string, nicho: string, quantidade: number): Promise<EmpresaBruta[]>
}
