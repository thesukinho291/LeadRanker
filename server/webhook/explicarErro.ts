// Traduz o erro de uma entrega em "o que aconteceu" e "o que fazer", em português,
// do jeito que o suporte explicaria para o cliente.
import type { CodigoErroRede } from './tentativas.js'

export type Explicacao = { motivo: string; oQueFazer: string }

function hhmm(d: Date) {
  return d.toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' })
}

// Tira a mensagem de erro de dentro da resposta do CRM, se vier em JSON.
function motivoDoCrm(trecho: string): string {
  const t = trecho.trim()
  try {
    const j = JSON.parse(t)
    for (const chave of ['erro', 'mensagem', 'message', 'error']) {
      if (typeof j?.[chave] === 'string') return j[chave]
      if (typeof j?.[chave]?.mensagem === 'string') return j[chave].mensagem
      if (typeof j?.[chave]?.message === 'string') return j[chave].message
    }
  } catch {
    // não é JSON: usa o texto como veio
  }
  return t.slice(0, 200) || 'sem detalhes'
}

export function explicarErro(
  status: number | null,
  erro: CodigoErroRede | null,
  proximaEm: Date | null,
  trecho = '',
  contexto: 'envio' | 'ping' = 'envio',
): Explicacao {
  const passageiro =
    contexto === 'ping'
      ? 'Teste de novo daqui a pouco. Se repetir, veja se o CRM está fora do ar.'
      : proximaEm
        ? `Nova tentativa automática às ${hhmm(proximaEm)}.`
        : 'Desisti depois de 5 tentativas. Quando o CRM voltar, use Reenviar.'

  if (erro === 'timeout') {
    return {
      motivo: 'O CRM não respondeu em 10 segundos.',
      oQueFazer:
        contexto === 'envio' && proximaEm
          ? `Vamos tentar de novo às ${hhmm(proximaEm)}. Se repetir, veja se o CRM está fora do ar.`
          : passageiro,
    }
  }
  if (erro === 'dns' || erro === 'rede') {
    const extra = erro === 'rede' && contexto === 'envio' && proximaEm ? ` Nova tentativa automática às ${hhmm(proximaEm)}.` : ''
    return { motivo: 'Não consegui chegar no endereço do webhook.', oQueFazer: `Confira a URL na configuração.${extra}` }
  }
  if (erro === 'url_recusada') {
    return {
      motivo: 'O endereço do webhook não é aceito: precisa ser https e não pode ser um endereço interno.',
      oQueFazer: 'Confira a URL na configuração.',
    }
  }
  if (erro === 'redirecionamento') {
    return {
      motivo: 'O CRM respondeu mandando para outro endereço (redirecionamento).',
      oQueFazer: 'Use na configuração o endereço final, sem redirecionamento.',
    }
  }
  if (status === 401 || status === 403) {
    return { motivo: 'O CRM recusou a assinatura.', oQueFazer: 'Confira se o segredo é o mesmo nos dois lados.' }
  }
  if (status === 404) return { motivo: 'Esse endereço de webhook não existe no CRM.', oQueFazer: 'Confira a URL.' }
  if (status === 400 || status === 422) {
    return {
      motivo: `O CRM recusou os dados: ${motivoDoCrm(trecho).replace(/\.$/, '')}.`,
      oQueFazer: 'Corrija o lead e reenvie. Reenviar sem corrigir vai dar o mesmo erro.',
    }
  }
  if (status === 429) return { motivo: 'O CRM pediu para ir mais devagar.', oQueFazer: passageiro }
  if (status !== null && status >= 500) return { motivo: `Erro do lado do CRM (código ${status}).`, oQueFazer: passageiro }
  if (status === 408) return { motivo: 'O CRM desistiu de esperar o pedido (código 408).', oQueFazer: passageiro }
  return { motivo: `O CRM recusou o envio (código ${status}).`, oQueFazer: 'Confira a URL e o que o CRM espera receber.' }
}
