import { gzipSync } from 'node:zlib'
import { describe, expect, it, vi } from 'vitest'
import { FonteOverture } from '../../server/fontes/overture.js'

const { baixar, doBucket } = vi.hoisted(() => {
  const baixar = vi.fn()
  return { baixar, doBucket: vi.fn(() => ({ download: baixar })) }
})
vi.mock('../../server/db/servico.js', () => ({ clienteServico: () => ({ storage: { from: doBucket } }) }))

function empresa(id: number, nome: string, tipo = 'bakery', confianca = 90, telefones: string[] = [], site = '', instagram = '', email = '', rua = '') {
  return [`aabb${id.toString(16).padStart(4, '0')}-1234-4567-890a-123456789abc`, nome, tipo, confianca, telefones, site, instagram, email, rua, -22, -46]
}

function arquivo(empresas: unknown[], cidade = 'Extrema', uf = 'MG') {
  return gzipSync(JSON.stringify({ versao: '2026-12-16', cidade, uf, empresas }))
}

describe('FonteOverture', () => {
  it.each(['Extrema', 'Extréma, MG', 'Extrema - MG', 'Extrema/MG'])('resolve %s pelo catálogo', async (cidade) => {
    const ler = vi.fn(async () => null)
    expect(await new FonteOverture(ler).buscar(cidade, 'padaria')).toEqual([])
    expect(ler).toHaveBeenCalledWith('v1/mg/extrema.json.gz')
  })

  it('resolve hífen no nome e rejeita UF incompatível e caminho digitado', async () => {
    const ler = vi.fn(async () => null)
    const fonte = new FonteOverture(ler)
    await fonte.buscar('Embu-Guaçu/SP', 'padaria')
    await fonte.buscar('Extrema/SP', 'padaria')
    await fonte.buscar('../extrema/MG', 'padaria')
    expect(ler.mock.calls).toEqual([['v1/sp/embu-guacu.json.gz']])
  })

  it('escolhe a UF mais populosa quando o nome é repetido', async () => {
    const ler = vi.fn(async () => null)
    const fonte = new FonteOverture(ler)
    await fonte.buscar('Boa Vista', 'padaria')
    await fonte.buscar('Boa Vista, PB', 'padaria')
    expect(ler.mock.calls).toEqual([['v1/rr/boa-vista.json.gz'], ['v1/pb/boa-vista.json.gz']])
  })

  it('baixa do bucket empresas e distingue arquivo ausente de erro do Storage', async () => {
    const falha = { status: 403, statusCode: 'AccessDenied' }
    baixar.mockResolvedValueOnce({ data: new Blob([new Uint8Array(arquivo([empresa(1, 'Padaria')]))]), error: null })
      .mockResolvedValueOnce({ error: { status: 400, statusCode: '404' } })
      .mockResolvedValueOnce({ error: falha })
    expect(await new FonteOverture().buscar('Extrema', 'padaria')).toHaveLength(1)
    expect(doBucket).toHaveBeenCalledWith('empresas')
    expect(baixar).toHaveBeenCalledWith('v1/mg/extrema.json.gz', {}, { signal: expect.any(AbortSignal) })
    expect(await new FonteOverture().buscar('Extrema', 'padaria')).toEqual([])
    await expect(new FonteOverture().buscar('Extrema', 'padaria')).rejects.toBe(falha)
  })

  it('prioriza o termo específico e inclui nomes do mesmo ramo', async () => {
    const fonte = new FonteOverture(async () => arquivo([
      empresa(1, 'Consultório X', 'doctors_office'),
      empresa(2, 'Studio X', 'medical_spa'),
      empresa(3, 'Estéticas Y', 'nail_salon'),
      empresa(4, 'Estética Animal', 'pet_groomer'),
      empresa(5, 'Clínica Y', 'nail_salon'),
    ]))
    expect((await fonte.buscar('Extrema', 'clínica de estéticas')).map((e) => e.nome)).toEqual(['Studio X', 'Estéticas Y'])
  })

  it('reconhece pet shop, plurais e busca livre no nome', async () => {
    const fonte = new FonteOverture(async () => arquivo([
      empresa(1, 'Bichos', 'pet_store'),
      empresa(2, 'Vet Local', 'veterinarian'),
      empresa(3, 'Casa Azul', 'furniture_store'),
      empresa(4, 'Loja da Serra', 'building_supply_store'),
    ]))
    for (const [nicho, nome] of [['pet shops', 'Bichos'], ['móveis', 'Casa Azul'], ['construções', 'Loja da Serra']]) {
      expect((await fonte.buscar('Extrema', nicho)).map((e) => e.nome)).toEqual([nome])
    }
    expect((await fonte.buscar('Extrema', 'vet local')).map((e) => e.nome)).toEqual(['Vet Local'])
  })

  it('converte campos, prioriza contatos e confiança, conta redes e tira supermercados', async () => {
    const fonte = new FonteOverture(async () => arquivo([
      empresa(1, 'Supermercado X'),
      empresa(2, 'Padaria Y', 'bakery', 99, [], 'https://facebook.com/exemplo'),
      empresa(3, 'Padaria Z', 'bakery', 90, [], 'https://instagram.com/padaria.z'),
      empresa(4, 'Padaria Y', 'bakery', 80, ['+553532321010', '+5535998765432'], 'https://linktr.ee/exemplo', '', 'padaria@example.com', 'Rua A'),
      empresa(5, 'Padaria Y', 'bakery', 70, [], 'https://wa.me/5535998765432', '', 'padaria@example.com'),
    ]))
    const leads = await fonte.buscar('Extrema', 'padarias')
    expect(leads.map((e) => e.osmId)).toEqual([4, 3, 5, 2].map((id) => 0xaabb00001234 + id * 0x10000))
    expect(leads[0]).toMatchObject({ osmType: 'overture', telefoneBruto: '+5535998765432;+553532321010', site: '', endereco: 'Rua A', email: 'padaria@example.com', camposPreenchidosOsm: 4, rede: true, editadoEm: null, versao: null })
    expect(leads[1]).toMatchObject({ site: '', instagram: 'https://instagram.com/padaria.z', endereco: 'Endereço não informado' })
    expect(leads[2].site).toBe('')
    expect(leads[3].site).toBe('')
  })

  it('pula a linha com defeito e ignora telefone de fora do Brasil', async () => {
    const fonte = new FonteOverture(async () => arquivo([
      empresa(1, 'Padaria A').slice(1),
      empresa(2, 'Padaria B', 'bakery', 90, ['+59176103596']),
      empresa(3, 'Padaria C', 'bakery', 80, ['+14157957171', '+553532321010']),
    ]))
    expect((await fonte.buscar('Extrema', 'padaria')).map((e) => [e.nome, e.telefoneBruto])).toEqual([['Padaria C', '+553532321010'], ['Padaria B', '']])
  })

  it('o nome inteiro do ramo traz tudo o que o polo contou', async () => {
    const fonte = new FonteOverture(async () => arquivo([
      empresa(1, 'Bar X', 'bar'), empresa(2, 'Lanche Y', 'fast_food_restaurant'), empresa(3, 'Padaria Z'), empresa(4, 'Doces W', 'candy_store'), empresa(5, 'Gelato', 'ice_cream_shop'),
    ]))
    expect((await fonte.buscar('Extrema', 'Lanches e bares')).map((e) => e.nome)).toEqual(['Bar X', 'Lanche Y'])
    expect((await fonte.buscar('Extrema', 'Padarias e doces')).map((e) => e.nome)).toEqual(['Padaria Z', 'Doces W', 'Gelato'])
    expect((await fonte.buscar('Extrema', 'padaria')).map((e) => e.nome)).toEqual(['Padaria Z'])
  })

  it('tira cadastro repetido pelo telefone e deixa as redes por último', async () => {
    const tel = (n: number) => [`+55353232101${n}`]
    const fonte = new FonteOverture(async () => arquivo([
      empresa(1, 'Doce Pão', 'bakery', 99, tel(1)), empresa(2, 'Doce Pão', 'bakery', 98, tel(2)), empresa(3, 'Doce Pão', 'bakery', 97, tel(3)),
      empresa(4, 'Padaria da Ana', 'bakery', 90, tel(4)), empresa(5, 'Padaria da Ana Ltda', 'bakery', 80, tel(4)),
    ]))
    const nomes = (await fonte.buscar('Extrema', 'padaria')).map((e) => [e.nome, e.rede])
    expect(nomes).toEqual([['Padaria da Ana', false], ['Doce Pão', true], ['Doce Pão', true], ['Doce Pão', true]])
  })

  it('o mesmo negócio cadastrado três vezes com um telefone não vira rede', async () => {
    const fonte = new FonteOverture(async () => arquivo([1, 2, 3].map((n) => empresa(n, 'Padaria da Ana', 'bakery', 90, ['+553532321010']))))
    expect((await fonte.buscar('Extrema', 'padaria')).map((e) => e.rede)).toEqual([false])
  })

  it('guarda na memória só as três últimas cidades', async () => {
    const ler = vi.fn(async (caminho: string) => {
      const [, uf, nome] = caminho.replace('.json.gz', '').split('/')
      return arquivo([empresa(1, 'Padaria')], nome, uf.toUpperCase())
    })
    const fonte = new FonteOverture(ler)
    for (const cidade of ['Extrema', 'Extrema', 'Sorocaba', 'Itu', 'Extrema', 'Salto', 'Extrema']) await fonte.buscar(cidade, 'padaria')
    expect(ler.mock.calls.map(([c]) => c.split('/')[2].split('.')[0])).toEqual(['extrema', 'sorocaba', 'itu', 'salto', 'extrema'])
  })

  it('download estragado não fica na memória', async () => {
    const ler = vi.fn(async () => arquivo([empresa(1, 'Padaria')])).mockResolvedValueOnce(Buffer.from([0]))
    const fonte = new FonteOverture(ler)
    await expect(fonte.buscar('Extrema', 'padaria')).rejects.toThrow()
    expect(await fonte.buscar('Extrema', 'padaria')).toHaveLength(1)
  })

  it('fora dos ramos, acha as palavras em qualquer ordem no nome', async () => {
    const fonte = new FonteOverture(async () => arquivo([empresa(1, 'Solar Sul Energia', 'contractor'), empresa(2, 'Energia Pura', 'gym')]))
    expect((await fonte.buscar('Extrema', 'energia solar')).map((e) => e.nome)).toEqual(['Solar Sul Energia'])
  })

  it('limita a 500 e rejeita gzip ou formato inválido', async () => {
    const fonte = new FonteOverture(async () => arquivo(Array.from({ length: 501 }, (_, i) => empresa(i, `Padaria ${i}`))))
    expect(await fonte.buscar('Extrema', 'padaria')).toHaveLength(500)
    for (const bytes of [new Uint8Array([0]), arquivo([empresa(1, 'Padaria').slice(1)]), arquivo([], 'Outra')]) {
      await expect(new FonteOverture(async () => bytes).buscar('Extrema', 'padaria')).rejects.toThrow()
    }
    const grande = gzipSync(Buffer.alloc(128 * 1024 * 1024 + 1))
    await expect(new FonteOverture(async () => grande).buscar('Extrema', 'padaria')).rejects.toMatchObject({ code: 'ERR_BUFFER_TOO_LARGE' })
  })
})
