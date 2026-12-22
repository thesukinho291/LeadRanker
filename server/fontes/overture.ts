// Busca empresas nos dados abertos do Overture Maps: um arquivo por cidade, guardado no Storage (scripts/polos).
import { gunzip } from 'node:zlib'
import { promisify } from 'node:util'
import { clienteServico } from '../db/servico.js'
import { MUNICIPIOS } from '../polos/municipios.js'
import { ESPECIFICOS, RAMOS } from '../polos/ramos.js'
import { perfilInstagram, prioridadeContato } from './contato.js'
import { nichoAceitaSupermercado, pareceSupermercado } from './filtros.js'
import { detectarRede } from './rede.js'
import { normalizarTexto } from './texto.js'
import type { EmpresaBruta, FonteDeEmpresas } from './tipos.js'

type Ler = (caminho: string) => Promise<Uint8Array | null>
type Linha = [id: string, nome: string, tipo: string, confianca: number, telefones: string[], site: string, instagram: string, email: string, rua: string, lat: number, lon: number]
type Municipio = { slug: string; uf: string }

const descompactar = promisify(gunzip)
const LIMITE_DESCOMPACTADO = 128 * 1024 * 1024
const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i
const SITE_SO_CONTATO = /(?:^|\.)(?:facebook\.com|fb\.com|fb\.me|whatsapp\.com|wa\.me|linktr\.ee)$/

const slugDaCidade = (cidade: string) => normalizarTexto(cidade).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

function municipioDaBusca(cidade: string): Municipio | null {
  const partes = /^([\p{L}\p{M}\d .’'-]+?)(?:\s*[,/]\s*([a-z]{2})|\s+-\s+([a-z]{2}))?$/iu.exec(cidade.trim())
  if (!partes) return null
  const slug = slugDaCidade(partes[1])
  if (!Object.hasOwn(MUNICIPIOS, slug)) return null
  const ufs = MUNICIPIOS[slug].split(',')
  const uf = (partes[2] ?? partes[3])?.toUpperCase() ?? ufs[0]
  return ufs.includes(uf) ? { slug, uf } : null
}

async function lerStorage(caminho: string): Promise<Uint8Array | null> {
  const { data, error } = await clienteServico().storage.from('empresas')
    .download(caminho, {}, { signal: AbortSignal.timeout(8_000) })
  if (error) {
    if (error.status === 404 || error.statusCode === '404' || error.statusCode === 'NoSuchKey') return null
    throw error
  }
  return new Uint8Array(await data.arrayBuffer())
}

function dentroDoIntervalo(valor: unknown, min: number, max: number): valor is number {
  return typeof valor === 'number' && valor >= min && valor <= max
}

function linhaValida(linha: unknown): linha is Linha {
  if (!Array.isArray(linha) || linha.length !== 11) return false
  const [id, nome, tipo, confianca, telefones, site, instagram, email, rua, lat, lon] = linha
  return typeof id === 'string' && UUID.test(id)
    && typeof nome === 'string' && nome.trim().length > 0
    && typeof tipo === 'string' && tipo.trim().length > 0
    && dentroDoIntervalo(confianca, 0, 100)
    && Array.isArray(telefones) && telefones.every((t) => typeof t === 'string')
    && [site, instagram, email, rua].every((campo) => typeof campo === 'string')
    && dentroDoIntervalo(lat, -90, 90) && dentroDoIntervalo(lon, -180, 180)
}

async function lerEmpresas(bytes: Uint8Array, municipio: Municipio): Promise<Linha[]> {
  const texto = new TextDecoder('utf-8', { fatal: true }).decode(await descompactar(bytes, { maxOutputLength: LIMITE_DESCOMPACTADO }))
  const dados: unknown = JSON.parse(texto)
  if (typeof dados !== 'object' || !dados) throw new Error('Formato inválido no arquivo do Overture')
  const { versao, cidade, uf, empresas } = dados as Record<string, unknown>
  if (typeof versao !== 'string' || !versao.trim() || typeof cidade !== 'string' || slugDaCidade(cidade) !== municipio.slug
    || uf !== municipio.uf || !Array.isArray(empresas)) {
    throw new Error('Formato inválido no arquivo do Overture')
  }
  // Uma linha com defeito sai sozinha. Se nenhuma serve, o arquivo é que está errado.
  const validas = empresas.filter(linhaValida)
  if (empresas.length && !validas.length) throw new Error('Formato inválido no arquivo do Overture')
  return validas
}

function textoDoRamo(texto: string): string {
  return normalizarTexto(texto).replace(/[^a-z0-9]+/g, ' ').trim().replace(/\bpet shops?\b/g, 'petshop')
}

function temPalavra(palavras: string[], chave: string) {
  return palavras.includes(chave) || palavras.includes(`${chave}s`) || palavras.includes(`${chave}es`)
    || (chave.endsWith('ao') && palavras.includes(`${chave.slice(0, -2)}oes`))
    || (chave.endsWith('vel') && palavras.includes(`${chave.slice(0, -3)}veis`))
}

function filtroDoRamo(nicho: string): (linha: Linha) => boolean {
  const texto = textoDoRamo(nicho)
  const palavras = texto.split(' ')
  // O botão dos polos manda o nome do ramo inteiro ("Lanches e bares"): vale tudo o que ele contou.
  const inteiro = RAMOS.find((ramo) => textoDoRamo(ramo.nome) === texto)
  if (inteiro) {
    const tiposDoRamo = new Set<string>(inteiro.tipos)
    return ([, , tipo]) => tiposDoRamo.has(tipo)
  }
  const especificos = Object.keys(ESPECIFICOS).filter((chave) => temPalavra(palavras, chave))
  if (especificos.length) {
    const tipos = new Set(especificos.flatMap((chave) => ESPECIFICOS[chave]))
    const porNome = especificos.filter((chave) => chave.length >= 5).map((chave) => ({
      chave,
      tipos: new Set<string>(RAMOS.filter((ramo) => ramo.palavras.some((p) => p === chave)).flatMap((ramo) => ramo.tipos)),
    }))
    return ([, nome, tipo]) => tipos.has(tipo) || porNome.some((termo) =>
      termo.tipos.has(tipo) && temPalavra(textoDoRamo(nome).split(' '), termo.chave))
  }
  const tipos = new Set<string>(RAMOS.filter((ramo) => ramo.palavras.some((chave) => temPalavra(palavras, chave))).flatMap((ramo) => ramo.tipos))
  if (tipos.size) return ([, , tipo]) => tipos.has(tipo)
  // Fora dos ramos conhecidos, procura no nome. As palavras podem vir em outra ordem: "energia solar" acha "Solar Sul Energia".
  const termos = palavras.filter((palavra) => palavra.length >= 3)
  return ([, nome]) => {
    const doNome = textoDoRamo(nome)
    return (texto.length > 0 && doNome.includes(texto)) || (termos.length > 0 && termos.every((termo) => temPalavra(doNome.split(' '), termo)))
  }
}

function siteSoContato(site: string): boolean {
  const url = URL.parse(/^[a-z][a-z\d+.-]*:\/\//i.test(site) ? site : `https://${site}`)
  return url !== null && SITE_SO_CONTATO.test(url.hostname.replace(/\.$/, ''))
}

const celular = (telefone: string) => /^\+55\d{2}9\d{8}$/.test(telefone)

function montarEmpresa(linha: Linha, nomes: Map<string, number>): EmpresaBruta {
  const [id, nome, , , telefones, siteBruto, instagramBruto, emailBruto, ruaBruta, lat, lon] = linha
  const siteLimpo = siteBruto.trim()
  const siteEhInstagram = perfilInstagram(siteLimpo)
  const site = siteEhInstagram || siteSoContato(siteLimpo) ? '' : siteLimpo
  const instagram = instagramBruto.trim() || (siteEhInstagram ? siteLimpo : '')
  const email = emailBruto.trim()
  const rua = ruaBruta.trim()
  const telefoneBruto = telefones.filter((t) => t.startsWith('+55')).sort((a, b) => Number(celular(b)) - Number(celular(a))).join(';')
  const { rede, motivo } = detectarRede({ name: nome }, nomes)
  return {
    osmType: 'overture', osmId: Number.parseInt(id.replaceAll('-', '').slice(0, 12), 16),
    nome: nome.trim(), telefoneBruto, site, instagram, email, endereco: rua || 'Endereço não informado',
    lat, lon, editadoEm: null, versao: null,
    camposPreenchidosOsm: [nome, telefoneBruto, site, rua, email].filter(Boolean).length,
    rede, motivoRede: motivo,
  }
}

// O mesmo negócio às vezes está cadastrado duas vezes. O arquivo vem do mais confiável para o menos: fica o primeiro.
function semTelefoneRepetido(linhas: Linha[]) {
  const vistos = new Set<string>()
  return linhas.filter(([, , , , telefones]) => {
    if (telefones.some((telefone) => vistos.has(telefone))) return false
    for (const telefone of telefones) vistos.add(telefone)
    return true
  })
}

const ARQUIVOS_NA_MEMORIA = 3

export class FonteOverture implements FonteDeEmpresas {
  // "Trazer outras" logo depois usa o mesmo arquivo. Na memória ele não ocupa o banco nem gasta download.
  private readonly recentes = new Map<string, Uint8Array>()

  constructor(private readonly ler: Ler = lerStorage) {}

  private async empresasDe(municipio: Municipio): Promise<Linha[]> {
    const caminho = `v1/${municipio.uf.toLowerCase()}/${municipio.slug}.json.gz`
    const bytes = this.recentes.get(caminho) ?? await this.ler(caminho)
    if (bytes === null) return []
    const empresas = await lerEmpresas(bytes, municipio)
    // Só guarda depois de conferir: um download estragado não pode ficar na memória.
    this.recentes.set(caminho, bytes)
    if (this.recentes.size > ARQUIVOS_NA_MEMORIA) this.recentes.delete(this.recentes.keys().next().value!)
    return empresas
  }

  async buscar(cidade: string, nicho: string): Promise<EmpresaBruta[]> {
    const municipio = municipioDaBusca(cidade)
    if (!municipio) return []
    const aceitaMercado = nichoAceitaSupermercado(nicho)
    const linhas = semTelefoneRepetido((await this.empresasDe(municipio)).filter(filtroDoRamo(nicho))
      .filter(([, nome, tipo]) => aceitaMercado || !pareceSupermercado({ name: nome, shop: tipo })))
    const nomes = new Map<string, number>()
    for (const [, nome] of linhas) {
      const chave = normalizarTexto(nome)
      nomes.set(chave, (nomes.get(chave) ?? 0) + 1)
    }
    return linhas
      .map((linha) => {
        const empresa = montarEmpresa(linha, nomes)
        return { empresa, confianca: linha[3], prioridade: prioridadeContato(empresa) }
      })
      .sort((a, b) => a.prioridade - b.prioridade || Number(a.empresa.rede) - Number(b.empresa.rede) || b.confianca - a.confianca)
      .slice(0, 500)
      .map(({ empresa }) => empresa)
  }
}
