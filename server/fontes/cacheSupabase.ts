// Guarda no banco as cidades já achadas e as buscas já feitas no mapa.
// Assim a mesma busca não bate de novo no OpenStreetMap por 7 dias (e serve de reserva se o mapa cair).
import { clienteServico } from '../db/servico.js'
import type { Bbox, CacheMapa } from './openstreetmap.js'
import type { EmpresaBruta } from './tipos.js'

export const cacheSupabase: CacheMapa = {
  async lerGeocode(cidade) {
    const { data } = await clienteServico().from('cache_geocode').select('bbox').eq('cidade', cidade).maybeSingle()
    return data ? (data.bbox as Bbox) : null
  },
  async gravarGeocode(cidade, bbox) {
    await clienteServico().from('cache_geocode').upsert({ cidade, bbox, criado_em: new Date().toISOString() })
  },
  async lerBusca(chave) {
    const { data } = await clienteServico().from('cache_busca').select('empresas,criado_em').eq('chave', chave).maybeSingle()
    return data ? { empresas: data.empresas as EmpresaBruta[], criadoEm: Date.parse(data.criado_em as string) } : null
  },
  async gravarBusca(chave, empresas) {
    await clienteServico().from('cache_busca').upsert({ chave, empresas, criado_em: new Date().toISOString() })
  },
}
