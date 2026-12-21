// Chamada ao Gemini para avaliar o lead e escrever a mensagem.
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
}

// Respostas que querem dizer "o Google está cheio agora, tente daqui a pouco".
const LOTADO = new Set([500, 502, 503, 504])
const ESPERAS_ENTRE_RODADAS = [2000, 4000]
const PRAZO_TOTAL_MS = 45_000
const TEMPO_POR_CHAMADA_MS = 20_000
const TEMPO_MINIMO_MS = 5000

const esquemaResposta = {
  type: 'OBJECT',
  properties: {
    resumo: { type: 'STRING' },
    parece_ativa: { type: 'STRING', enum: ['sim', 'nao', 'incerto'] },
    motivo_ativa: { type: 'STRING' },
    prova_ativa: { type: 'STRING' },
    combina: {
      type: 'OBJECT',
      properties: {
        nivel: { type: 'STRING', enum: ['alta', 'media', 'baixa', 'incerto'] },
        motivo: { type: 'STRING' },
        prova: { type: 'STRING' },
      },
      required: ['nivel', 'motivo', 'prova'],
    },
    mensagem: { type: 'STRING' },
    telefone_normalizado: { type: 'STRING', nullable: true },
    instagram_normalizado: { type: 'STRING', nullable: true },
  },
  required: ['resumo', 'parece_ativa', 'motivo_ativa', 'prova_ativa', 'combina', 'mensagem', 'telefone_normalizado', 'instagram_normalizado'],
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

export async function analisarComIa(entrada: EntradaIa, perfil: Perfil, o: OpcoesIa = {}): Promise<RespostaIa> {
  const chave = o.chave ?? process.env.GEMINI_API_KEY ?? ''
  const principal = o.modelo ?? process.env.GEMINI_MODELO ?? 'gemini-flash-latest'
  const reserva = o.modeloReserva ?? 'gemini-flash-lite-latest'
  const f = o.fetch ?? fetch
  if (!chave) return { ok: false, motivo: 'erro' }

  const corpo = JSON.stringify({
    systemInstruction: { parts: [{ text: montarInstrucao(perfil) }] },
    contents: [{ role: 'user', parts: [{ text: montarPedido(entrada) }] }],
    generationConfig: { responseMimeType: 'application/json', responseSchema: esquemaResposta, temperature: 0.7 },
  })

  // O plano grátis fica "lotado" (503) ou lento quando o Google está cheio. Isso costuma passar em segundos.
  // Então: tenta o principal e o reserva; se os dois falharem, espera um pouco e faz outra rodada (até 3).
  // Tudo cabe num prazo total, porque a função na Vercel tem 60 s e a análise do site também gasta tempo.
  const esperar = o.esperar ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)))
  const agora = o.agora ?? Date.now
  const fim = agora() + (o.prazoMs ?? PRAZO_TOTAL_MS)
  const modelos = [...new Set([principal, reserva])]

  let resposta: Response | null = null
  let lotou = false
  rodadas: for (let rodada = 0; rodada < ESPERAS_ENTRE_RODADAS.length + 1; rodada++) {
    if (rodada > 0) {
      if (fim - agora() < ESPERAS_ENTRE_RODADAS[rodada - 1] + TEMPO_MINIMO_MS) break
      await esperar(ESPERAS_ENTRE_RODADAS[rodada - 1])
    }
    let todosNoLimite = true
    for (const modelo of modelos) {
      const resta = fim - agora()
      if (resta < TEMPO_MINIMO_MS) break rodadas
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelo)}:generateContent`
      try {
        resposta = await f(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': chave },
          body: corpo,
          signal: AbortSignal.timeout(Math.min(TEMPO_POR_CHAMADA_MS, resta)),
        })
      } catch (erro) {
        console.error(`Gemini (${modelo}) não respondeu`, erro)
        resposta = null
        lotou = true
        todosNoLimite = false
        continue
      }
      if (resposta.status === 429) {
        // Cada modelo tem a própria cota: vale tentar o próximo.
        console.error(`Gemini (${modelo}) no limite do plano grátis (429)`)
        continue
      }
      todosNoLimite = false
      if (!LOTADO.has(resposta.status)) break rodadas
      console.error(`Gemini (${modelo}) lotado (${resposta.status})`)
      lotou = true
    }
    // Limite do plano não volta em segundos: não adianta esperar.
    if (todosNoLimite) break
  }

  if (!resposta) return { ok: false, motivo: lotou ? 'lotado' : 'erro' }
  if (resposta.status === 429) return { ok: false, motivo: 'limite' }
  if (LOTADO.has(resposta.status)) return { ok: false, motivo: 'lotado' }
  if (!resposta.ok) {
    console.error('Gemini respondeu', resposta.status, (await resposta.text()).slice(0, 500))
    return { ok: false, motivo: 'erro' }
  }

  try {
    const dados = (await resposta.json()) as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> }
    const texto = dados.candidates?.[0]?.content?.parts?.[0]?.text ?? ''
    const ia = esquemaResultadoIa.parse(JSON.parse(texto))
    return {
      ok: true,
      ia: descartarInventado(ia, {
        dados: Object.values(entrada.lead).filter((v) => typeof v === 'string').join('\n'),
        fatos: (entrada.fatos ?? []).join('\n'),
        textos: [entrada.textoSite, entrada.textoBusca ?? ''].join('\n'),
      }),
    }
  } catch (erro) {
    console.error('Resposta do Gemini fora do formato', erro)
    return { ok: false, motivo: 'erro' }
  }
}
