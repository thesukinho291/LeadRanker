// Assinatura do webhook (HMAC-SHA256). Os dois lados conhecem o mesmo segredo.
// Quem manda calcula a assinatura de "timestamp.corpo" e envia no cabeçalho;
// quem recebe calcula de novo e compara. Se alguém mudar uma vírgula do corpo
// no caminho, ou não souber o segredo, a conta não bate.
// O timestamp entra na conta para que um pedido copiado não possa ser repetido
// depois de 5 minutos (ataque de repetição).
import { createHmac, timingSafeEqual } from 'node:crypto'

const TOLERANCIA_S = 300

export function assinar(segredo: string, timestamp: number, corpo: string): string {
  return 'sha256=' + createHmac('sha256', segredo).update(`${timestamp}.${corpo}`).digest('hex')
}

export function conferirAssinatura(
  segredo: string,
  timestamp: number,
  corpo: string,
  recebida: string,
  agora: number,
): 'ok' | 'invalida' | 'expirada' {
  const esperada = Buffer.from(assinar(segredo, timestamp, corpo))
  const veio = Buffer.from(recebida)
  // timingSafeEqual leva o mesmo tempo acerte ou erre, para ninguém adivinhar a assinatura medindo o tempo.
  if (esperada.length !== veio.length || !timingSafeEqual(esperada, veio)) return 'invalida'
  if (!Number.isFinite(timestamp) || Math.abs(agora - timestamp) > TOLERANCIA_S) return 'expirada'
  return 'ok'
}
