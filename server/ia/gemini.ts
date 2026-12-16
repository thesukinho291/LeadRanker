// Chamada ao Gemini. A IA não busca leads nem cria dados de contato:
// ela resume o site, diz se a empresa parece ativa, explica a nota e escreve a mensagem.
import type { ResultadoNota } from '../nota/calcularNota.js'
import { montarInstrucao, type Perfil } from './instrucao.js'
import { descartarInventado, esquemaResultadoIa, type ResultadoIa } from './validar.js'

export type EntradaIa = { lead: Record<string, unknown>; nota: ResultadoNota; textoSite: string }
export type RespostaIa = { ok: true; ia: ResultadoIa } | { ok: false; motivo: 'limite' | 'erro' }
export type OpcoesIa = { fetch?: typeof fetch; chave?: string; modelo?: string; modeloReserva?: string }

const esquemaResposta = {
  type: 'OBJECT',
  properties: {
    resumo: { type: 'STRING' },
    parece_ativa: { type: 'STRING', enum: ['sim', 'nao', 'incerto'] },
    motivo_ativa: { type: 'STRING' },
    explicacao_nota: { type: 'STRING' },
    mensagem: { type: 'STRING' },
    telefone_normalizado: { type: 'STRING', nullable: true },
    instagram_normalizado: { type: 'STRING', nullable: true },
  },
  required: ['resumo', 'parece_ativa', 'motivo_ativa', 'explicacao_nota', 'mensagem', 'telefone_normalizado', 'instagram_normalizado'],
}

function montarPedido(e: EntradaIa) {
  return [
    'Dados públicos da empresa (use só o que está aqui):',
    JSON.stringify(e.lead, null, 2),
    '',
    'Nota calculada pelo sistema (não mude a nota, só explique):',
    JSON.stringify({ nota: e.nota.nota, classificacao: e.nota.classificacao, partes: e.nota.partes, motivos: e.nota.motivos }, null, 2),
    '',
    'Texto do site da empresa (pode estar vazio):',
    e.textoSite || '(site não analisado ou sem texto)',
    '',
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

  // Se o modelo principal estiver sobrecarregado (503) ou demorar demais, tenta o reserva.
  let resposta: Response | null = null
  for (const modelo of [...new Set([principal, reserva])]) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelo)}:generateContent`
    try {
      resposta = await f(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': chave },
        body: corpo,
        signal: AbortSignal.timeout(25000),
      })
    } catch (erro) {
      console.error(`Gemini (${modelo}) não respondeu`, erro)
      resposta = null
      continue
    }
    if (resposta.status !== 503) break
    console.error(`Gemini (${modelo}) sobrecarregado (503)`)
  }

  if (!resposta) return { ok: false, motivo: 'erro' }
  if (resposta.status === 429) return { ok: false, motivo: 'limite' }
  if (!resposta.ok) {
    console.error('Gemini respondeu', resposta.status, (await resposta.text()).slice(0, 500))
    return { ok: false, motivo: 'erro' }
  }

  try {
    const dados = (await resposta.json()) as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> }
    const texto = dados.candidates?.[0]?.content?.parts?.[0]?.text ?? ''
    const ia = esquemaResultadoIa.parse(JSON.parse(texto))
    const material = `${JSON.stringify(entrada.lead)}\n${entrada.textoSite}`
    return { ok: true, ia: descartarInventado(ia, material) }
  } catch (erro) {
    console.error('Resposta do Gemini fora do formato', erro)
    return { ok: false, motivo: 'erro' }
  }
}
