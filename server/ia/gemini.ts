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
type Motivo = 'limite' | 'lotado' | 'erro'
export type RespostaIa = { ok: true; ia: ResultadoIa } | { ok: false; motivo: Motivo }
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

const ESPERAS_ENTRE_RODADAS = [2000, 4000]
const PRAZO_TOTAL_MS = 45_000
const TEMPO_POR_CHAMADA_MS = 15_000
const TEMPO_MINIMO_MS = 5000
// O Gemini costuma responder em 1 a 2,5 s. Calado por mais que isso, vale chamar outra IA.
const ESPERA_PELA_PROXIMA_MS = 3000

export const DEMOROU = 'demorou'
const erro: RespostaIa = { ok: false, motivo: 'erro' }
const lotado: RespostaIa = { ok: false, motivo: 'lotado' }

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
    return resposta.status >= 500 ? lotado : erro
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

type Ia = { modelo: string; chamar: (sinal: AbortSignal) => Promise<RespostaIa> }

// Chama as IAs em fila. A próxima entra quando as anteriores falham ou ficam caladas, e a primeira resposta certa vence.
function primeiraCerta(ias: Ia[], tempoRestante: () => number) {
  return new Promise<{ certa: { modelo: string; resposta: RespostaIa } | null; falhas: Map<Ia, Motivo> }>((resolver) => {
    const abertas = new Set<() => void>()
    const falhas = new Map<Ia, Motivo>()
    let proxima = 0
    let acabou = false
    let timer: ReturnType<typeof setTimeout> | undefined

    const terminar = (certa: { modelo: string; resposta: RespostaIa } | null) => {
      acabou = true
      clearTimeout(timer)
      for (const cancelar of abertas) cancelar()
      resolver({ certa, falhas })
    }
    const chamarProxima = () => {
      clearTimeout(timer)
      const resta = tempoRestante()
      if (proxima >= ias.length || resta <= 0 || (proxima > 0 && resta < TEMPO_MINIMO_MS)) {
        if (!abertas.size) terminar(null)
        return
      }
      const ia = ias[proxima++]
      const { resultado, cancelar } = iniciarComPrazo(Math.min(TEMPO_POR_CHAMADA_MS, resta), ia.chamar, lotado)
      abertas.add(cancelar)
      if (proxima < ias.length) timer = setTimeout(chamarProxima, ESPERA_PELA_PROXIMA_MS)
      void resultado.then((resposta) => {
        abertas.delete(cancelar)
        if (acabou) return
        if (resposta.ok) return terminar({ modelo: ia.modelo, resposta })
        falhas.set(ia, resposta.motivo)
        if (!abertas.size) chamarProxima()
      })
    }
    chamarProxima()
  })
}

export async function analisarComIa(entrada: EntradaIa, perfil: Perfil, o: OpcoesIa = {}): Promise<RespostaIa> {
  const agora = o.agora ?? Date.now
  const inicio = agora()
  const fim = inicio + Math.min(o.prazoMs ?? PRAZO_TOTAL_MS, PRAZO_TOTAL_MS)
  const tempoRestante = () => fim - agora()
  const esperar = o.esperar ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)))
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

  const f = o.fetch ?? fetch
  const instrucao = montarInstrucao(perfil)
  const pedido = montarPedido(entrada)
  const validar = (resposta: unknown) => validarResultado(resposta, entrada, perfil)
  const ias: Ia[] = []

  if (chave) {
    const corpo = JSON.stringify({
      systemInstruction: { parts: [{ text: instrucao }] },
      contents: [{ role: 'user', parts: [{ text: pedido }] }],
      generationConfig: { responseMimeType: 'application/json', responseSchema: montarEsquemaResposta(true), temperature: 0.7 },
    })
    for (const modelo of new Set([principal, reserva])) {
      ias.push({ modelo, chamar: (sinal) => chamarGemini(f, chave, modelo, corpo, sinal, validar) })
    }
  }
  if (accountId && token) {
    const corpo = JSON.stringify({
      messages: [{ role: 'system', content: instrucao }, { role: 'user', content: pedido }],
      response_format: { type: 'json_schema', json_schema: montarEsquemaResposta(false) },
      // O raciocínio também gasta esses tokens. Curto, ele responde em 5 a 10 s.
      max_tokens: 2500,
      reasoning_effort: 'low',
      temperature: 0.7,
      options: { rejectIfBusy: true },
    })
    const cloudflare = { accountId, token, modelo: config?.modelo?.trim() }
    ias.push({ modelo: 'Cloudflare', chamar: (sinal) => analisarComCloudflare(cloudflare, f, sinal, corpo, validar) })
  }

  // Quem estava lotado ganha outra chance depois de uma pausa. Sem cota ou com erro, não adianta insistir.
  let fila = ias
  const motivos = new Map<Ia, Motivo>()
  for (let rodada = 0; fila.length; rodada++) {
    const { certa, falhas } = await primeiraCerta(fila, tempoRestante)
    if (certa) {
      console.info('IA respondeu', { modelo: certa.modelo, ms: agora() - inicio })
      return certa.resposta
    }
    for (const [ia, motivo] of falhas) motivos.set(ia, motivo)
    fila = fila.filter((ia) => !falhas.has(ia) || falhas.get(ia) === 'lotado')

    const espera = ESPERAS_ENTRE_RODADAS[rodada]
    if (!fila.length || espera === undefined || tempoRestante() < espera + TEMPO_MINIMO_MS) break
    await esperar(espera)
  }
  const vistos = [...motivos.values()]
  return vistos.includes('lotado') ? lotado : vistos.includes('limite') ? { ok: false, motivo: 'limite' } : erro
}
