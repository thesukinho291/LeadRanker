// Dados de exemplo da demonstração. Tudo inventado: empresas fictícias, sites .exemplo
// e telefones que não existem (+5515900000…), para nunca mandar mensagem para alguém de verdade.
import { randomBytes, randomUUID } from 'node:crypto'
import { classificar } from '../nota/calcularNota.js'
import { avaliarConfianca } from '../qualidade/confianca.js'

export type LeadDemo = { id: string; telefone: string; [campo: string]: unknown }
export type EnvioDemo = { lead_id: string; status: string; [campo: string]: unknown }
export type DadosDemo = {
  perfil: { nome: string; empresa: string; oferta: string; cidade: string; exemplos_texto: string }
  leads: LeadDemo[]
  integracao: { webhook_url: string; segredo: string }
  envios: EnvioDemo[]
  tentativas: Record<string, unknown>[]
}

// nome, tipo de negócio, nota, site, instagram, endereço, etapa
const EMPRESAS: [string, string, number, string, string, string, string][] = [
  ['Padaria Exemplo do Centro', 'padaria', 88, '', '@padariaexemplo', 'Rua Fictícia, 100 - Centro', 'respondeu'],
  ['Pet Shop Modelo da Vila', 'pet shop', 84, '', '@petmodelo', 'Avenida Inventada, 250 - Vila Exemplo', 'contatado'],
  ['Salão Beleza de Mentira', 'salão de beleza', 79, 'belezademente.exemplo', '@belezademente', 'Rua dos Testes, 12 - Jardim Demo', 'contatado'],
  ['Oficina Ficção Auto', 'oficina mecânica', 74, '', '', 'Rua Imaginária, 900 - Distrito Modelo', 'fechou'],
  ['Açougue Teste Bom Corte', 'açougue', 71, '', '@bomcorteteste', 'Rua Fictícia, 31 - Centro', 'novo'],
  ['Floricultura Jardim Inventado', 'floricultura', 66, 'jardiminventado.exemplo', '@jardiminventado', 'Avenida Exemplo, 77 - Vila Demo', 'contatado'],
  ['Academia Corpo Exemplo', 'academia', 63, 'corpoexemplo.exemplo', '@corpoexemplo', 'Rua Modelo, 400 - Parque Teste', 'novo'],
  ['Lanchonete Sabor de Teste', 'lanchonete', 58, '', '@sabordeteste', 'Rua de Mentira, 15 - Centro', 'novo'],
  ['Papelaria Folha Fictícia', 'papelaria', 55, '', '', 'Avenida Inventada, 820 - Vila Exemplo', 'novo'],
  ['Barbearia Navalha Demo', 'barbearia', 52, '', '@navalhademo', 'Rua dos Testes, 66 - Jardim Demo', 'novo'],
  ['Mercadinho Exemplo do Bairro', 'mercado', 47, 'mercadinhoexemplo.exemplo', '', 'Rua Imaginária, 5 - Parque Teste', 'novo'],
  ['Clínica Sorriso Inventado', 'dentista', 43, 'sorrisoinventado.exemplo', '@sorrisoinventado', 'Avenida Exemplo, 1500 - Centro', 'novo'],
  ['Loja Moda de Teste', 'loja de roupas', 38, 'modateste.exemplo', '@modateste', 'Rua Modelo, 210 - Vila Demo', 'novo'],
  ['Chaveiro Chave Fictícia', 'chaveiro', 33, '', '', 'Endereço não informado', 'novo'],
  ['Rede Supermercados Demo', 'mercado', 24, 'redesupermercadosdemo.exemplo', '@redesupdemo', 'Avenida Inventada, 3000 - Distrito Modelo', 'perdido'],
]

function motivos(site: string, instagram: string, endereco: string, rede: boolean) {
  return [
    'Possui telefone para contato.',
    endereco.startsWith('Endereço não') ? 'Sem endereço cadastrado.' : 'Possui endereço cadastrado.',
    site ? 'Tem site, mas sem botão de WhatsApp.' : 'Não tem site: dá para oferecer um.',
    instagram ? 'Tem Instagram.' : 'Não possui Instagram cadastrado no OpenStreetMap.',
    rede ? 'Parece ser uma grande rede.' : 'Não parece ser uma grande rede.',
  ]
}

function mensagem(nome: string, site: string) {
  return (
    `Oi! Aqui é a Bia, da Bia Sites. Vi a ${nome} no mapa e ${site ? 'dei uma olhada no site de vocês' : 'não achei um site de vocês'}. ` +
    'Eu faço sites simples para comércio aqui de Sorocaba, com botão de WhatsApp e catálogo. Posso te mandar uma ideia de como ficaria?'
  )
}

// O mesmo formato que a IA devolve de verdade (server/ia/validar.ts).
function analiseIa(nome: string, nicho: string, nota: number, site: string, rede: boolean, texto: string) {
  return {
    resumo: site
      ? `${nome} trabalha com ${nicho} em Sorocaba. O site mostra os serviços e o endereço, mas não tem botão de WhatsApp.`
      : `${nome} trabalha com ${nicho} em Sorocaba. Não achei site, só o cadastro no mapa.`,
    parece_ativa: site ? 'sim' : 'incerto',
    motivo_ativa: site ? 'O site está no ar e tem telefone.' : 'Só tenho o cadastro do mapa para olhar.',
    explicacao_nota: rede
      ? 'Nota baixa porque parece ser uma grande rede.'
      : nota >= 50
        ? `Vale o contato: tem telefone e ${site ? 'o site pode melhorar' : 'não tem site'}.`
        : 'Tem telefone, mas falta coisa para saber se vale o contato.',
    mensagem: texto,
    telefone_normalizado: null,
    instagram_normalizado: null,
  }
}

export function dadosDaDemo(ownerId: string, origem: string, agora: Date): DadosDemo {
  const quando = (minutosAtras: number) => new Date(agora.getTime() - minutosAtras * 60_000).toISOString()

  const leads: LeadDemo[] = EMPRESAS.map(([nome, nicho, nota, site, instagram, endereco, etapa], i) => {
    const rede = nome.startsWith('Rede ')
    const telefone = `+5515900000${String(i + 1).padStart(2, '0')}`
    const whatsapp = i % 3 === 0 ? telefone : null
    // Cadastros de idades diferentes, para a demonstração ter confiança alta, média e baixa.
    const editadoEm = quando(60 * 24 * 365 * [0.5, 2, 5][i % 3])
    const confianca = avaliarConfianca(
      { telefoneMapa: telefone, telefonesSite: site ? [telefone] : [], whatsapp, whatsappSite: whatsapp, editadoEm, site, endereco, instagram, editados: [] },
      agora,
    )
    return {
      id: randomUUID(),
      osm_type: 'node',
      osm_id: 900000001 + i,
      nome,
      telefone,
      whatsapp,
      site,
      instagram,
      endereco,
      cidade: 'Sorocaba',
      nicho,
      lat: -23.5 + i * 0.002,
      lon: -47.45 - i * 0.002,
      campos_preenchidos_osm: 4 + (i % 4),
      rede,
      motivo_rede: rede ? 'O nome começa com "Rede".' : '',
      nota,
      classificacao: classificar(nota),
      motivos: motivos(site, instagram, endereco, rede),
      mensagem: mensagem(nome, site),
      ia: analiseIa(nome, nicho, nota, site, rede, mensagem(nome, site)),
      osm_editado_em: editadoEm,
      confianca,
      etapa,
      ultimo_contato_em: etapa === 'novo' ? null : quando(60 * (i + 2)),
      criado_em: quando(60 * 24 - i),
      atualizado_em: quando(30 + i),
    }
  })

  const payload = (l: LeadDemo) => ({
    evento: 'lead.enviado',
    lead: { id: l.id, nome: l.nome, telefone: l.telefone, nota: l.nota, classificacao: l.classificacao, cidade: l.cidade, nicho: l.nicho, mensagem: l.mensagem },
  })

  const envio = (l: LeadDemo, status: string, http: number, erro: string | null, minutosAtras: number): EnvioDemo => ({
    id: randomUUID(),
    lead_id: l.id,
    status,
    tentativas: 1,
    proxima_tentativa_em: status === 'erro_aguardando' ? quando(-5) : null,
    ultimo_status_http: http,
    ultimo_erro: erro,
    payload: payload(l),
    criado_em: quando(minutosAtras),
    entregue_em: status === 'enviado' ? quando(minutosAtras) : null,
  })

  const envios = [
    envio(leads[0], 'enviado', 200, null, 180),
    envio(leads[1], 'enviado', 200, null, 120),
    envio(leads[2], 'erro_aguardando', 500, 'Erro do lado do CRM (código 500).', 30),
    envio(leads[5], 'erro_definitivo', 422, 'O CRM recusou os dados: telefone sem DDD.', 20),
  ]
  const respostas: Record<number, string> = { 200: '{"recebido":true}', 500: '{"erro":"erro interno (modo de teste)"}', 422: '{"erro":"telefone sem DDD"}' }
  const tentativas = envios.map((e) => ({
    envio_id: e.id,
    numero: 1,
    iniciado_em: e.criado_em,
    payload: e.payload,
    cabecalhos: {
      'Content-Type': 'application/json',
      'X-LeadRanker-Evento': 'lead.enviado',
      'X-LeadRanker-Timestamp': String(Math.floor(new Date(String(e.criado_em)).getTime() / 1000)),
      'X-LeadRanker-Assinatura': 'sha256=3f9a2…',
      'Idempotency-Key': e.id,
    },
    duracao_ms: 180,
    status_http: e.ultimo_status_http,
    resposta_trecho: respostas[Number(e.ultimo_status_http)],
    erro_codigo: null,
  }))

  return {
    perfil: { nome: 'Bia', empresa: 'Bia Sites', oferta: 'sites para comércio local', cidade: 'Sorocaba', exemplos_texto: '' },
    leads,
    integracao: { webhook_url: `${origem}/api/crm-teste/${ownerId}/webhook`, segredo: randomBytes(32).toString('hex') },
    envios,
    tentativas,
  }
}
