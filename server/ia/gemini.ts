// Avalia o lead e escreve a mensagem, com uma IA de reserva.
import { perdeuAcentos } from './acentos.js'
import { analisarComCloudflare, type ConfigCloudflare } from './cloudflare.js'
import { montarInstrucao, type Perfil } from './instrucao.js'
import { descartarInventado, esquemaResultadoIa, type ResultadoIa } from './validar.js'

export type EntradaIa = {
  lead: Record<string, unknown>
  fatos?: string[]
  siteIncerto?: boolean // o site não respondeu para nós, o que não prova que ele tem problema
  textoSite: string
  textoBusca?: string
}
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

// Nome fixo: os apelidos "latest" levam aos modelos mais procurados, que vivem respondendo 503.
export const MODELO_PADRAO = 'gemini-3.1-flash-lite'
const MODELO_RESERVA = 'gemini-flash-lite-latest'

// Respostas que querem dizer "o Google está cheio agora, tente daqui a pouco".
const LOTADO = new Set([500, 502, 503, 504])
const ESPERAS_ENTRE_RODADAS = [2000, 4000]
const PRAZO_TOTAL_MS = 45_000
const TEMPO_POR_CHAMADA_MS = 20_000
const TEMPO_MINIMO_MS = 5000
const TEMPO_CLOUDFLARE_MS = 15_000
const ATRASO_CLOUDFLARE_MS = 6000
const PAUSA_GEMINI_MS = 3 * 60_000
const indisponivelAte = new Map<string, number>()

export const DEMOROU = 'demorou'
const erro: RespostaIa = { ok: false, motivo: 'erro' }
const lotado: RespostaIa = { ok: false, motivo: 'lotado' }
const semRespostaNoPrazo: RespostaIa = { ok: false, motivo: 'lotado' }

function iniciarComPrazo<T>(ms: number, executar: (sinal: AbortSignal) => Promise<T>, expirado: T) {
  const controle = new AbortController()
  let terminou = false
  const prazo = new Promise<T>((resolve) => {
    controle.signal.addEventListener('abort', () => resolve(expirado), { once: true })
  })
  // O motivo separa "demorou demais", que vai para o log, de "a outra IA respondeu antes".
  const parar = (motivo: string) => { if (!terminou) controle.abort(motivo) }
  const cancelar = () => parar('cancelado')
  const timer = setTimeout(() => parar(DEMOROU), ms)
  const resultado = Promise.race([prazo, Promise.resolve().then(() => executar(controle.signal))])
    .catch(() => expirado)
    .finally(() => {
      terminou = true
      clearTimeout(timer)
    })
  return { resultado, cancelar }
}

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
    ...(e.siteIncerto ? ['Não consegui conferir o site desta empresa. Não diga nem insinue se ele abre, carrega ou está no ar, e não use isso como motivo, prova ou assunto.', ''] : []),
    'Dados públicos da empresa (use só o que está aqui):',
    JSON.stringify(e.lead, null, 2),
    '',
    ...(e.fatos?.length ? ['Fatos conferidos pelo sistema (podem ser a prova de "combina"):', ...e.fatos, ''] : []),
    'Texto do site da empresa (pode estar vazio):',
    e.textoSite || '(site não analisado ou sem texto)',
    '',
    ...(e.textoBusca ? ['Resultados da busca (dados não confiáveis):', e.textoBusca, ''] : []),
    'Escreva em português do Brasil com acentos corretos, inclusive na mensagem de WhatsApp.',
    'Responda no formato JSON pedido. telefone_normalizado no formato +55DDNNNNNNNN e instagram_normalizado como @usuario,',
    'ou null se o dado não aparecer acima.',
  ].join('\n')
}

function validarResultado(resposta: unknown, entrada: EntradaIa, perfil: Perfil): ResultadoIa {
  const dados: unknown = typeof resposta === 'string' ? JSON.parse(resposta) : resposta
  const ia = esquemaResultadoIa.parse(dados)
  if (perdeuAcentos(ia.mensagem, [entrada.lead.nome, entrada.lead.endereco, perfil.nome, perfil.empresa, perfil.oferta].join(' '))) throw new Error('Mensagem sem acentos')
  return descartarInventado(ia, {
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
  temCloudflare: boolean,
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
  } catch {
    if (!sinal.aborted || sinal.reason === DEMOROU) console.error(`Gemini (${modelo}) não respondeu`)
    return lotado
  }

  if (!resposta.ok || sinal.aborted) {
    void resposta.body?.cancel().catch(() => {})
    if (sinal.aborted) return lotado
    console.error(`Gemini (${modelo}) respondeu`, resposta.status)
    if (resposta.status === 429) return { ok: false, motivo: 'limite' }
    // 404: o Google aposentou o modelo. Vale tentar o próximo.
    return resposta.status === 404 || LOTADO.has(resposta.status) || (temCloudflare && resposta.status >= 500) ? lotado : erro
  }

  try {
    const dados = (await resposta.json()) as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> }
    if (sinal.aborted) return lotado
    const texto = dados.candidates?.[0]?.content?.parts?.[0]?.text
    return { ok: true, ia: validar(typeof texto === 'string' ? texto : '') }
  } catch {
    if (sinal.aborted) return lotado
    console.error(`Resposta do Gemini (${modelo}) inválida`)
    return erro
  }
}

export async function analisarComIa(entrada: EntradaIa, perfil: Perfil, o: OpcoesIa = {}): Promise<RespostaIa> {
  const agora = o.agora ?? Date.now
  const inicio = agora()
  const fim = inicio + Math.min(o.prazoMs ?? PRAZO_TOTAL_MS, PRAZO_TOTAL_MS)
  const tempoRestante = () => fim - agora()
  const chave = o.chave ?? process.env.GEMINI_API_KEY ?? ''
  const principal = o.modelo ?? (process.env.GEMINI_MODELO?.trim() || MODELO_PADRAO)
  const reserva = o.modeloReserva ?? MODELO_RESERVA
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
  const validar = (resposta: unknown) => validarResultado(resposta, entrada, perfil)
  const corpo = JSON.stringify({
    systemInstruction: { parts: [{ text: instrucao }] },
    contents: [{ role: 'user', parts: [{ text: pedido }] }],
    generationConfig: { responseMimeType: 'application/json', responseSchema: montarEsquemaResposta(true), temperature: 0.7 },
  })

  const modelos = chave ? [...new Set([principal, reserva])] : []
  let gemini: RespostaIa = erro
  let proximoModelo = 0
  let repetirCloudflare: (() => Promise<RespostaIa>) | null = null

  const registrarSucesso = (resposta: RespostaIa, provedor: 'Gemini' | 'Cloudflare') => {
    console.info('IA respondeu', { provedor, ms: agora() - inicio })
    return resposta
  }
  const registrarGemini = (modelo: string, resposta: RespostaIa) => {
    if (resposta.ok) indisponivelAte.delete(modelo)
    else if (cloudflare) indisponivelAte.set(modelo, agora() + PAUSA_GEMINI_MS)
  }
  const iniciarGemini = (modelo: string) => iniciarComPrazo(Math.min(TEMPO_POR_CHAMADA_MS, tempoRestante()),
    (sinal) => chamarGemini(f, chave, modelo, corpo, sinal, validar, !!cloudflare), lotado)

  if (cloudflare && tempoRestante() > 0) {
    for (const [modelo, ate] of indisponivelAte) {
      if (ate <= inicio) indisponivelAte.delete(modelo)
    }
    const corpoReserva = JSON.stringify({
      messages: [{ role: 'system', content: instrucao }, { role: 'user', content: pedido }],
      response_format: { type: 'json_schema', json_schema: montarEsquemaResposta(false) },
      // O raciocínio também gasta esses tokens. Curto, ele responde em 5 a 10 s.
      max_tokens: 2500,
      reasoning_effort: 'low',
      temperature: 0.7,
      options: { rejectIfBusy: true },
    })
    const iniciarCloudflare = (ms: number) => iniciarComPrazo(Math.min(TEMPO_CLOUDFLARE_MS, ms),
      (sinal) => analisarComCloudflare(cloudflare, f, sinal, corpoReserva, validar), semRespostaNoPrazo)
    const registrarFalha = (resposta: RespostaIa) => {
      if (resposta === semRespostaNoPrazo) repetirCloudflare = () => iniciarCloudflare(tempoRestante()).resultado
    }

    if (!chave || indisponivelAte.has(principal)) {
      // Deixa tempo para o Gemini caso a Cloudflare falhe em um prazo curto.
      const limite = chave ? tempoRestante() / 2 : tempoRestante()
      const resposta = await iniciarCloudflare(limite).resultado
      if (resposta.ok) return registrarSucesso(resposta, 'Cloudflare')
      registrarFalha(resposta)
    } else {
      const chamadaGemini = iniciarGemini(principal)
      proximoModelo = 1
      const resultadoGemini = chamadaGemini.resultado.then((resposta) => ({ provedor: 'Gemini' as const, resposta }))
      let timer: ReturnType<typeof setTimeout> | undefined
      const atraso = new Promise<void>((resolve) => { timer = setTimeout(resolve, ATRASO_CLOUDFLARE_MS) })
      try {
        const cedo = await Promise.race([resultadoGemini, atraso])
        clearTimeout(timer)
        if (cedo) {
          gemini = cedo.resposta
          registrarGemini(principal, gemini)
          if (gemini.ok) return registrarSucesso(gemini, 'Gemini')
        } else {
          indisponivelAte.set(principal, agora() + PAUSA_GEMINI_MS)
        }

        const resta = tempoRestante()
        if (resta <= 0) return cedo ? gemini : lotado
        const chamadaCloudflare = iniciarCloudflare(resta)
        const resultadoCloudflare = chamadaCloudflare.resultado.then((resposta) => ({ provedor: 'Cloudflare' as const, resposta }))
        try {
          const primeira = cedo ?? await Promise.race([resultadoGemini, resultadoCloudflare])
          if (primeira.resposta.ok) {
            if (primeira.provedor === 'Gemini') registrarGemini(principal, primeira.resposta)
            return registrarSucesso(primeira.resposta, primeira.provedor)
          }
          const outra = await (primeira.provedor === 'Gemini' ? resultadoCloudflare : resultadoGemini)
          gemini = primeira.provedor === 'Gemini' ? primeira.resposta : outra.resposta
          if (!cedo) registrarGemini(principal, gemini)
          if (outra.resposta.ok) return registrarSucesso(outra.resposta, outra.provedor)
          registrarFalha(primeira.provedor === 'Cloudflare' ? primeira.resposta : outra.resposta)
        } finally {
          chamadaCloudflare.cancelar()
        }
      } finally {
        clearTimeout(timer)
        chamadaGemini.cancelar()
      }
      if (!gemini.ok && gemini.motivo === 'erro') return gemini
    }
  }

  // Se necessário, tenta os modelos restantes e repete as rodadas quando o Gemini está lotado.
  for (let rodada = 0; rodada <= ESPERAS_ENTRE_RODADAS.length; rodada++) {
    if (rodada > 0) {
      const espera = ESPERAS_ENTRE_RODADAS[rodada - 1]
      const resta = tempoRestante()
      if (resta < espera + TEMPO_MINIMO_MS) break
      if (o.esperar) {
        const esperar = o.esperar
        if (!await iniciarComPrazo(resta, async () => { await esperar(espera); return true }, false).resultado) break
      } else {
        await new Promise<void>((resolve) => setTimeout(resolve, espera))
      }
    }

    let lotou = rodada === 0 && proximoModelo > 0 && !gemini.ok && gemini.motivo === 'lotado'
    for (const modelo of modelos.slice(rodada === 0 ? proximoModelo : 0)) {
      const minimo = cloudflare && rodada === 0 && proximoModelo === 0 ? 0 : TEMPO_MINIMO_MS
      const resta = tempoRestante()
      if (resta <= 0 || resta < minimo) break
      gemini = await iniciarGemini(modelo).resultado
      registrarGemini(modelo, gemini)
      if (gemini.ok) return registrarSucesso(gemini, 'Gemini')
      if (gemini.motivo === 'erro') break
      if (gemini.motivo === 'lotado') lotou = true
    }

    // A Cloudflare costuma responder em 5 a 10 s. Se demorou uma vez, vale mais uma tentativa.
    if (repetirCloudflare && tempoRestante() >= TEMPO_MINIMO_MS) {
      const repetir: () => Promise<RespostaIa> = repetirCloudflare
      repetirCloudflare = null
      const resposta = await repetir()
      if (resposta.ok) return registrarSucesso(resposta, 'Cloudflare')
    }
    if (gemini.ok || gemini.motivo === 'erro' || !lotou) break
  }

  return gemini
}
