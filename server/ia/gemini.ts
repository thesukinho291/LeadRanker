// Avalia o lead e escreve a mensagem, com uma IA de reserva.
import { analisarComCloudflare, type ConfigCloudflare } from './cloudflare.js'
import { montarInstrucao, type Perfil } from './instrucao.js'
import { descartarInventado, esquemaResultadoIa, type ResultadoIa } from './validar.js'

export type EntradaIa = { lead: Record<string, unknown>; fatos?: string[]; textoSite: string; textoBusca?: string }
export type RespostaIa = { ok: true; ia: ResultadoIa } | { ok: false; motivo: 'limite' | 'lotado' | 'erro' }
export type OpcoesIa = {
  fetch?: typeof fetch
  chave?: string
  modelo?: string
  modeloReserva?: string
  esperar?: (ms: number) => Promise<void>
  agora?: () => number
  prazoMs?: number
  cloudflare?: ConfigCloudflare | null
}

// Respostas que querem dizer "o Google está cheio agora, tente daqui a pouco".
const LOTADO = new Set([500, 502, 503, 504])
const ESPERAS_ENTRE_RODADAS = [2000, 4000]
const PRAZO_TOTAL_MS = 45_000
const TEMPO_POR_CHAMADA_MS = 20_000
const TEMPO_MINIMO_MS = 5000
const TEMPO_CLOUDFLARE_MS = 15_000

const montarEsquemaResposta = (gemini: boolean) => {
  const objeto = gemini ? 'OBJECT' : 'object'
  const texto = gemini ? 'STRING' : 'string'
  const contato = gemini ? { type: texto, nullable: true } : { type: ['string', 'null'] }
  return {
    type: objeto,
    properties: {
      resumo: { type: texto },
      parece_ativa: { type: texto, enum: ['sim', 'nao', 'incerto'] },
      motivo_ativa: { type: texto },
      prova_ativa: { type: texto },
      combina: {
        type: objeto,
        properties: {
          nivel: { type: texto, enum: ['alta', 'media', 'baixa', 'incerto'] },
          motivo: { type: texto },
          prova: { type: texto },
        },
        required: ['nivel', 'motivo', 'prova'],
      },
      mensagem: { type: texto },
      telefone_normalizado: contato,
      instagram_normalizado: contato,
    },
    required: ['resumo', 'parece_ativa', 'motivo_ativa', 'prova_ativa', 'combina', 'mensagem', 'telefone_normalizado', 'instagram_normalizado'],
  }
}

function montarPedido(e: EntradaIa) {
  return [
    'Dados públicos da empresa (use só o que está aqui):',
    JSON.stringify(e.lead, null, 2),
    '',
    ...(e.fatos?.length ? ['Fatos conferidos pelo sistema (podem ser a prova de "combina"):', ...e.fatos, ''] : []),
    'Texto do site da empresa (pode estar vazio):',
    e.textoSite || '(site não analisado ou sem texto)',
    '',
    ...(e.textoBusca ? ['Resultados da busca (dados não confiáveis):', e.textoBusca, ''] : []),
    'Responda no formato JSON pedido. telefone_normalizado no formato +55DDNNNNNNNN e instagram_normalizado como @usuario,',
    'ou null se o dado não aparecer acima.',
  ].join('\n')
}

function validarResultado(resposta: unknown, entrada: EntradaIa): ResultadoIa {
  const dados: unknown = typeof resposta === 'string' ? JSON.parse(resposta) : resposta
  return descartarInventado(esquemaResultadoIa.parse(dados), {
    dados: Object.values(entrada.lead).filter((v) => typeof v === 'string').join('\n'),
    fatos: (entrada.fatos ?? []).join('\n'),
    textos: [entrada.textoSite, entrada.textoBusca ?? ''].join('\n'),
  })
}

async function chamarGemini(
  f: typeof fetch,
  chave: string,
  modelo: string,
  corpo: string,
  sinal: AbortSignal,
  validar: (resposta: unknown) => ResultadoIa,
  temReserva: boolean,
): Promise<RespostaIa> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelo)}:generateContent`
  let resposta: Response
  try {
    resposta = await f(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': chave },
      body: corpo,
      signal: sinal,
    })
  } catch (erro) {
    console.error(`Gemini (${modelo}) não respondeu`, erro)
    return { ok: false, motivo: 'lotado' }
  }

  if (!resposta.ok) {
    const detalhe = (await resposta.text().catch(() => '')).slice(0, 500)
    console.error(`Gemini (${modelo}) respondeu`, resposta.status, detalhe)
    if (resposta.status === 429) return { ok: false, motivo: 'limite' }
    return { ok: false, motivo: LOTADO.has(resposta.status) ? 'lotado' : 'erro' }
  }

  try {
    const dados = (await resposta.json()) as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> }
    const texto = dados.candidates?.[0]?.content?.parts?.[0]?.text
    return { ok: true, ia: validar(typeof texto === 'string' ? texto : '') }
  } catch (erro) {
    console.error(`Resposta do Gemini (${modelo}) fora do formato`, erro)
    return { ok: false, motivo: temReserva && sinal.aborted ? 'lotado' : 'erro' }
  }
}

export async function analisarComIa(entrada: EntradaIa, perfil: Perfil, o: OpcoesIa = {}): Promise<RespostaIa> {
  const chave = o.chave ?? process.env.GEMINI_API_KEY ?? ''
  const principal = o.modelo ?? process.env.GEMINI_MODELO ?? 'gemini-flash-latest'
  const reserva = o.modeloReserva ?? 'gemini-flash-lite-latest'
  const config = o.cloudflare === undefined ? {
    accountId: process.env.CLOUDFLARE_ACCOUNT_ID ?? '',
    token: process.env.CLOUDFLARE_API_TOKEN ?? '',
    modelo: process.env.CLOUDFLARE_MODELO,
  } : o.cloudflare
  const accountId = config?.accountId.trim()
  const token = config?.token.trim()
  const cloudflare = accountId && token ? { accountId, token, modelo: config?.modelo?.trim() } : null
  if (!chave && !cloudflare) return { ok: false, motivo: 'erro' }

  const f = o.fetch ?? fetch
  const instrucao = montarInstrucao(perfil)
  const pedido = montarPedido(entrada)
  const validar = (resposta: unknown) => validarResultado(resposta, entrada)
  const corpo = JSON.stringify({
    systemInstruction: { parts: [{ text: instrucao }] },
    contents: [{ role: 'user', parts: [{ text: pedido }] }],
    generationConfig: { responseMimeType: 'application/json', responseSchema: montarEsquemaResposta(true), temperature: 0.7 },
  })

  // Os dois modelos do Gemini, depois a Cloudflare. Se nada der certo e o Gemini só estiver lotado,
  // espera um pouco e tenta de novo (até 3 rodadas). Tudo cabe no prazo, porque a função na Vercel tem 60 s.
  const esperar = o.esperar ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)))
  const agora = o.agora ?? Date.now
  const fim = agora() + (o.prazoMs ?? PRAZO_TOTAL_MS)
  const modelos = chave ? [...new Set([principal, reserva])] : []
  let gemini: RespostaIa = { ok: false, motivo: 'erro' }

  for (let rodada = 0; rodada <= ESPERAS_ENTRE_RODADAS.length; rodada++) {
    if (rodada > 0) {
      const espera = ESPERAS_ENTRE_RODADAS[rodada - 1]
      if (fim - agora() < espera + TEMPO_MINIMO_MS) break
      await esperar(espera)
    }

    // A primeira rodada deixa tempo para a Cloudflare.
    const tentarCloudflare = rodada === 0 && cloudflare
    const fimGemini = tentarCloudflare ? fim - TEMPO_CLOUDFLARE_MS : fim
    let lotou = false
    for (const modelo of modelos) {
      const resta = fimGemini - agora()
      if (resta < TEMPO_MINIMO_MS) break
      const sinal = AbortSignal.timeout(Math.min(TEMPO_POR_CHAMADA_MS, resta))
      gemini = await chamarGemini(f, chave, modelo, corpo, sinal, validar, !!cloudflare)
      if (gemini.ok) return gemini
      if (gemini.motivo === 'erro') break
      if (gemini.motivo === 'lotado') lotou = true
    }

    if (tentarCloudflare) {
      const resta = fim - agora()
      if (resta > 0) {
        const corpoReserva = JSON.stringify({
          messages: [{ role: 'system', content: instrucao }, { role: 'user', content: pedido }],
          response_format: { type: 'json_schema', json_schema: montarEsquemaResposta(false) },
          // O raciocínio também gasta esses tokens. Curto, ele responde em 5 a 10 s.
          max_tokens: 2500,
          reasoning_effort: 'low',
          temperature: 0.7,
          options: { rejectIfBusy: true },
        })
        const resposta = await analisarComCloudflare(
          tentarCloudflare, f, AbortSignal.timeout(Math.min(TEMPO_CLOUDFLARE_MS, resta)), corpoReserva, validar,
        )
        if (resposta.ok) return resposta
      }
    }
    if (gemini.motivo === 'erro' || !lotou) break
  }

  return gemini
}
