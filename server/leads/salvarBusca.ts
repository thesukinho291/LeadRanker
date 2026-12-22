// Transforma as empresas vindas do mapa em leads da conta e grava.
// Regras: busca repetida não mexe na etapa do funil, dado que a pessoa editou não é
// sobrescrito pelo mapa, e lead com mesmo telefone/site/nome perto de outro é marcado como duplicado.
import type { EmpresaBruta } from '../fontes/tipos.js'
import { lerConclusoesIa } from '../ia/validar.js'
import { calcularNota } from '../nota/calcularNota.js'
import { avaliarConfianca } from '../qualidade/confianca.js'
import { acharDuplicado } from '../qualidade/duplicados.js'
import { normalizarTelefone } from '../qualidade/telefone.js'
import type { AnaliseSite } from '../site/analisarSite.js'
import { daConta } from '../db/daConta.js'
import type { Lead } from './repositorio.js'

export type LeadExistente = {
  id: string
  osm_type: string
  osm_id: number
  nome: string
  telefone: string | null
  whatsapp: string | null
  site: string
  instagram: string
  endereco: string
  lat: number
  lon: number
  editados: string[]
  site_analise: AnaliseSite | null
  ia?: unknown
}

const LINHAS_POR_VEZ = 1000
const COLUNAS_EXISTENTE = 'id,osm_type,osm_id,nome,telefone,whatsapp,site,instagram,endereco,lat,lon,editados,site_analise,ia'

export function montarLinhas(
  empresas: EmpresaBruta[],
  existentes: LeadExistente[],
  cidade: string,
  nicho: string,
  agora: Date,
  oferta?: string,
): Lead[] {
  const porOsm = new Map(existentes.map((e) => [`${e.osm_type}/${e.osm_id}`, e]))
  const jaVistos = existentes.map((e) => ({ id: e.id, telefone: e.telefone, site: e.site, nome: e.nome, lat: e.lat, lon: e.lon }))

  return empresas.map((emp) => {
    const antigo = porOsm.get(`${emp.osmType}/${emp.osmId}`)
    const editados = antigo?.editados ?? []
    const manter = <T>(campo: string, doMapa: T, doAntigo: T | undefined): T =>
      editados.includes(campo) && antigo ? (doAntigo as T) : doMapa

    const telefone = manter('telefone', normalizarTelefone(emp.telefoneBruto), antigo?.telefone)
    const site = manter('site', emp.site, antigo?.site)
    const instagram = manter('instagram', emp.instagram, antigo?.instagram)
    const endereco = manter('endereco', emp.endereco, antigo?.endereco)
    const nome = manter('nome', emp.nome, antigo?.nome)
    const trocouSite = antigo !== undefined && site !== antigo.site
    const analise = trocouSite ? null : antigo?.site_analise ?? null
    const whatsappAntigo = antigo?.whatsapp ?? null
    const whatsappDoSiteAntigo = whatsappAntigo === antigo?.site_analise?.whatsappSite && !editados.includes('whatsapp')
    const whatsapp = trocouSite && whatsappDoSiteAntigo ? null : whatsappAntigo

    const confianca = avaliarConfianca(
      {
        telefoneMapa: telefone,
        telefonesSite: analise?.telefonesSite ?? [],
        whatsapp,
        whatsappSite: editados.includes('whatsapp') ? null : analise?.whatsappSite ?? null,
        editadoEm: emp.editadoEm,
        site,
        endereco,
        instagram,
        editados,
      },
      agora,
    )

    const nota = calcularNota({
      telefone: telefone ?? '',
      whatsapp: whatsapp ?? '',
      instagram,
      email: emp.email,
      site: analise,
      siteCadastrado: site,
      oferta,
      rede: emp.rede,
      motivoRede: emp.motivoRede,
      camposPreenchidosOsm: emp.camposPreenchidosOsm,
      editadoEm: emp.editadoEm,
      confianca,
      agora,
      ia: lerConclusoesIa(antigo?.ia),
      iaFalhou: (antigo?.ia as { analise_falhou?: boolean } | null)?.analise_falhou === true,
    })

    const outros = jaVistos.filter((v) => v.id !== antigo?.id)
    const duplicadoDe = acharDuplicado({ id: antigo?.id, telefone, site, nome, lat: emp.lat, lon: emp.lon }, outros)

    return {
      osm_type: emp.osmType,
      osm_id: emp.osmId,
      nome,
      telefone,
      site,
      site_analise: analise,
      whatsapp,
      instagram,
      email: emp.email,
      endereco,
      cidade,
      nicho,
      lat: emp.lat,
      lon: emp.lon,
      osm_editado_em: emp.editadoEm,
      osm_versao: emp.versao,
      campos_preenchidos_osm: emp.camposPreenchidosOsm,
      rede: emp.rede,
      motivo_rede: emp.motivoRede,
      duplicado_de: duplicadoDe,
      nota: nota.nota,
      nota_partes: nota.partes,
      classificacao: nota.classificacao,
      motivos: nota.motivos,
      confianca,
      atualizado_em: agora.toISOString(),
    }
  })
}

export async function salvarBusca(
  ownerId: string,
  empresas: EmpresaBruta[],
  cidade: string,
  nicho: string,
  { oferta, agora = new Date(), conta = daConta(ownerId) }: {
    oferta?: string
    agora?: Date
    conta?: Pick<ReturnType<typeof daConta>, 'select' | 'upsert'>
  } = {},
): Promise<Lead[]> {
  if (empresas.length === 0) return []
  // O Supabase devolve no máximo 1.000 linhas por vez. Lead que ficasse de fora perderia o que a pessoa editou.
  const existentes: LeadExistente[] = []
  for (let inicio = 0; ; inicio += LINHAS_POR_VEZ) {
    const { data, error } = await conta.select('leads', COLUNAS_EXISTENTE).order('id').range(inicio, inicio + LINHAS_POR_VEZ - 1)
    if (error) throw error
    existentes.push(...(data as unknown as LeadExistente[]))
    if (data.length < LINHAS_POR_VEZ) break
  }
  const linhas = montarLinhas(empresas, existentes, cidade, nicho, agora, oferta)
  const { data, error } = await conta.upsert('leads', linhas, 'owner_id,osm_type,osm_id').select()
  if (error) throw error
  const salvos = (data as unknown as Lead[]).map(({ owner_id: _o, ...resto }) => resto)
  return salvos.sort((a, b) => Number(b.nota) - Number(a.nota))
}
