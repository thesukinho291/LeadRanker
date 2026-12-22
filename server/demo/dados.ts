// Dados de exemplo da demonstração. Tudo inventado: empresas fictícias, sites .exemplo
// e telefones que não existem (+5515900000…), para nunca mandar mensagem para alguém de verdade.
import { randomBytes } from 'node:crypto'
import { idFixo } from '../db/semRepetir.js'
import { calcularNota } from '../nota/calcularNota.js'
import { descartarInventado, type ResultadoIa } from '../ia/validar.js'
import type { AnaliseSite } from '../site/analisarSite.js'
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

// nome, tipo de negócio, encaixe com a oferta, site, instagram, endereço, etapa
const EMPRESAS: [string, string, ResultadoIa['combina']['nivel'], string, string, string, string][] = [
  ['Padaria Exemplo do Centro', 'padaria', 'alta', '', '@padariaexemplo', 'Rua Fictícia, 100 - Centro', 'respondeu'],
  ['Pet Shop Modelo da Vila', 'pet shop', 'alta', '', '@petmodelo', 'Avenida Inventada, 250 - Vila Exemplo', 'contatado'],
  ['Salão Beleza de Mentira', 'salão de beleza', 'alta', 'belezademente.exemplo', '@belezademente', 'Rua dos Testes, 12 - Jardim Demo', 'contatado'],
  ['Oficina Ficção Auto', 'oficina mecânica', 'alta', '', '', 'Rua Imaginária, 900 - Distrito Modelo', 'fechou'],
  ['Açougue Teste Bom Corte', 'açougue', 'alta', '', '@bomcorteteste', 'Rua Fictícia, 31 - Centro', 'novo'],
  ['Floricultura Jardim Inventado', 'floricultura', 'media', 'jardiminventado.exemplo', '@jardiminventado', 'Avenida Exemplo, 77 - Vila Demo', 'contatado'],
  ['Academia Corpo Exemplo', 'academia', 'media', 'corpoexemplo.exemplo', '@corpoexemplo', 'Rua Modelo, 400 - Parque Teste', 'novo'],
  ['Lanchonete Sabor de Teste', 'lanchonete', 'media', '', '@sabordeteste', 'Rua de Mentira, 15 - Centro', 'novo'],
  ['Papelaria Folha Fictícia', 'papelaria', 'media', '', '', 'Avenida Inventada, 820 - Vila Exemplo', 'novo'],
  ['Barbearia Navalha Demo', 'barbearia', 'media', '', '@navalhademo', 'Rua dos Testes, 66 - Jardim Demo', 'novo'],
  ['Mercadinho Exemplo do Bairro', 'mercado', 'baixa', 'mercadinhoexemplo.exemplo', '', 'Rua Imaginária, 5 - Parque Teste', 'novo'],
  ['Clínica Sorriso Inventado', 'dentista', 'baixa', 'sorrisoinventado.exemplo', '@sorrisoinventado', 'Avenida Exemplo, 1500 - Centro', 'novo'],
  ['Loja Moda de Teste', 'loja de roupas', 'baixa', 'modateste.exemplo', '@modateste', 'Rua Modelo, 210 - Vila Demo', 'novo'],
  ['Chaveiro Chave Fictícia', 'chaveiro', 'baixa', '', '', 'Endereço não informado', 'novo'],
  ['Rede Supermercados Demo', 'mercado', 'baixa', 'redesupermercadosdemo.exemplo', '@redesupdemo', 'Avenida Inventada, 3000 - Distrito Modelo', 'perdido'],
]

function mensagem(nome: string, site: string) {
  return (
    `Oi! Aqui é a Bia, da Bia Sites. Vi a ${nome} no mapa e ${site ? 'dei uma olhada no site de vocês' : 'não achei um site de vocês'}. ` +
    'Eu faço sites simples para comércio aqui de Sorocaba, com botão de WhatsApp e catálogo. Posso te mandar uma ideia de como ficaria?'
  )
}

// O mesmo formato que a IA devolve de verdade (server/ia/validar.ts).
function analiseIa(nome: string, nicho: string, nivel: ResultadoIa['combina']['nivel'], texto: string, atividade: string, provaCombina: string): ResultadoIa {
  const fechada = atividade === 'Unidade encerrada definitivamente.'
  return descartarInventado({
    resumo: nome + ' trabalha com ' + nicho + ' em Sorocaba.',
    parece_ativa: fechada ? 'nao' : 'sim',
    motivo_ativa: atividade,
    prova_ativa: atividade,
    combina: {
      nivel,
      motivo: nivel === 'alta' ? 'Um catálogo online pode ajudar.' : nivel === 'media' ? 'Um site pode reunir os serviços e contatos.' : 'O negócio já tem um canal para divulgar o que oferece.',
      prova: provaCombina,
    },
    mensagem: texto,
    telefone_normalizado: null,
    instagram_normalizado: null,
  }, { dados: '', fatos: provaCombina, textos: atividade })
}

const TELEFONE_PARA_CONTA = '(15) 99876-5432'

export function dadosDaDemo(ownerId: string, origem: string, agora: Date): DadosDemo {
  const quando = (minutosAtras: number) => new Date(agora.getTime() - minutosAtras * 60_000).toISOString()

  const leads: LeadDemo[] = EMPRESAS.map(([nome, nicho, nivel, site, instagram, endereco, etapa], i) => {
    const rede = nome.startsWith('Rede ')
    const telefone = `+5515900000${String(i + 1).padStart(2, '0')}`
    const whatsapp = i % 3 === 0 ? telefone : null
    // Cadastros de idades diferentes, para a demonstração ter confiança alta, média e baixa.
    const editadoEm = quando(60 * 24 * 365 * [0.5, 2, 5][i % 3])
    const confianca = avaliarConfianca(
      { telefoneMapa: telefone, telefonesSite: site ? [telefone] : [], whatsapp, whatsappSite: whatsapp, editadoEm, site, endereco, instagram, editados: [] },
      agora,
    )
    const atividade = rede ? 'Unidade encerrada definitivamente.' : 'Atendimento de segunda a sábado.'
    const provaCombina = nivel === 'alta' ? 'Catálogo disponível apenas no balcão.' : nivel === 'media' ? 'Informações de serviços por telefone.' : 'Produtos divulgados em um canal próprio.'
    const ia = analiseIa(nome, nicho, nivel, mensagem(nome, site), atividade, provaCombina)
    const siteAnalise: AnaliseSite | null = site ? {
      siteBasico: true, statusCode: 200, tempoResposta: 300, https: false, titulo: nome,
      temFormulario: false, temWhatsapp: Boolean(whatsapp), temInstagram: Boolean(instagram),
      telefonesSite: [telefone], whatsappSite: whatsapp, textoLimpo: atividade + ' ' + provaCombina, motivos: [],
    } : null
    const motivoRede = rede ? 'O nome começa com "Rede".' : ''
    const camposPreenchidosOsm = 4 + (i % 4)
    const nota = calcularNota({
      // Os números da demonstração não existem de propósito; na conta entram como se fossem válidos.
      telefone: TELEFONE_PARA_CONTA, whatsapp: whatsapp ? TELEFONE_PARA_CONTA : '', instagram, email: '', site: siteAnalise, rede, motivoRede,
      camposPreenchidosOsm, editadoEm, agora, confianca, ia,
    })
    return {
      id: idFixo('demo-lead', ownerId, String(i)),
      osm_type: 'node',
      osm_id: 900000001 + i,
      nome,
      telefone,
      whatsapp,
      site,
      instagram,
      email: '',
      endereco,
      cidade: 'Sorocaba',
      nicho,
      lat: -23.5 + i * 0.002,
      lon: -47.45 - i * 0.002,
      campos_preenchidos_osm: camposPreenchidosOsm,
      rede,
      motivo_rede: motivoRede,
      nota: nota.nota,
      nota_partes: nota.partes,
      classificacao: nota.classificacao,
      motivos: nota.motivos,
      mensagem: ia.mensagem,
      ia,
      site_analise: siteAnalise,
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
    id: idFixo('demo-envio', ownerId, l.id),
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
