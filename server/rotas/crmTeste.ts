// CRM de teste: um "CRM de mentira" dentro do próprio LeadRanker, para ver o webhook chegando.
//   POST /api/crm-teste/:conta/webhook  público: recebe, confere a assinatura e responde conforme o modo
//   GET/PUT /api/crm-teste/modo         escolhe o comportamento (aceitar, erro_500, ...)
//   GET /api/crm-teste/recebidos        o que chegou
import { Hono, type MiddlewareHandler } from 'hono'
import type { ContentfulStatusCode } from 'hono/utils/http-status'
import { z } from 'zod'
import { autenticar as autenticarPadrao } from '../auth/autenticar.js'
import { daConta } from '../db/daConta.js'
import { lerCorpoJson } from '../http/corpo.js'
import { responderErro } from '../http/erro.js'
import { validar } from '../http/validar.js'
import type { Ambiente } from '../tipos.js'
import { conferirAssinatura } from '../webhook/assinatura.js'

export const MODOS = ['aceitar', 'erro_500', 'recusar_422', 'lento', 'instavel', 'assinatura_401'] as const
export type ModoCrm = (typeof MODOS)[number]

export type Recebido = {
  id: number
  recebido_em: string
  idempotency_key: string | null
  evento: string | null
  payload: unknown
  assinatura_ok: boolean
  repetido: boolean
  status_respondido: number | null
}
type NovoRecebido = Omit<Recebido, 'id' | 'recebido_em'>

export type DepsCrmTeste = {
  autenticar: MiddlewareHandler<Ambiente>
  banco: {
    segredoDaConta: (conta: string) => Promise<string | null>
    modo: (conta: string) => Promise<ModoCrm>
    salvarModo: (conta: string, modo: ModoCrm) => Promise<void>
    jaAceito: (conta: string, chave: string) => Promise<boolean>
    contarSemAssinatura: (conta: string, desde: string) => Promise<number>
    registrar: (conta: string, linha: NovoRecebido) => Promise<void>
    recebidos: (conta: string) => Promise<Recebido[]>
  }
  esperar: (ms: number) => Promise<void>
  aleatorio: () => number
  agora: () => Date
}

// Aqui a conta vem da URL, então daConta(conta) já garante que só mexe nos dados dela.
const depsPadrao: DepsCrmTeste = {
  autenticar: autenticarPadrao,
  banco: {
    segredoDaConta: async (conta) => {
      const { data, error } = await daConta(conta).select('integracoes', 'segredo').maybeSingle()
      if (error) throw error
      return (data as { segredo: string } | null)?.segredo ?? null
    },
    modo: async (conta) => {
      const { data } = await daConta(conta).select('crm_teste_config', 'modo').maybeSingle()
      return ((data as { modo: ModoCrm } | null)?.modo ?? 'aceitar') as ModoCrm
    },
    salvarModo: async (conta, modo) => {
      const { error } = await daConta(conta).upsert('crm_teste_config', [{ modo }], 'owner_id')
      if (error) throw error
    },
    jaAceito: async (conta, chave) => {
      const { data, error } = await daConta(conta)
        .select('crm_teste_recebidos', 'id')
        .eq('idempotency_key', chave)
        .gte('status_respondido', 200)
        .lt('status_respondido', 300)
        .limit(1)
      if (error) throw error
      return (data ?? []).length > 0
    },
    contarSemAssinatura: async (conta, desde) => {
      const { count, error } = await daConta(conta)
        .select('crm_teste_recebidos', 'id', { count: 'exact' })
        .eq('assinatura_ok', false)
        .gte('recebido_em', desde)
        .limit(1)
      if (error) throw error
      if (count === null) throw new Error('Não consegui contar as tentativas sem assinatura.')
      return count
    },
    registrar: async (conta, linha) => {
      const { error } = await daConta(conta).insert('crm_teste_recebidos', [linha])
      if (error) throw error
    },
    recebidos: async (conta) => {
      const { data, error } = await daConta(conta)
        .select('crm_teste_recebidos', 'id, recebido_em, idempotency_key, evento, payload, assinatura_ok, repetido, status_respondido')
        .order('recebido_em', { ascending: false })
        .limit(50)
      if (error) throw error
      return data as unknown as Recebido[]
    },
  },
  esperar: (ms) => new Promise((r) => setTimeout(r, ms)),
  aleatorio: Math.random,
  agora: () => new Date(),
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const LIMITE_SEM_ASSINATURA = 20
const UMA_HORA_MS = 60 * 60 * 1000
const esquemaModo = z.object({ modo: z.enum(MODOS, { error: 'Use aceitar, erro_500, recusar_422, lento, instavel ou assinatura_401.' }) })

export function criarRotasCrmTeste(deps: DepsCrmTeste = depsPadrao) {
  const rotas = new Hono<Ambiente>()
  // Na mesma instância, cada conta espera o registro anterior antes de contar de novo.
  const registrosPendentes = new Map<string, Promise<Response>>()

  rotas.get('/modo', deps.autenticar, async (c) => c.json({ modo: await deps.banco.modo(c.get('ownerId')) }))

  rotas.put('/modo', deps.autenticar, async (c) => {
    const corpo = await lerCorpoJson(c)
    if (!corpo.ok) return corpo.resposta
    const v = validar(c, esquemaModo, corpo.dados)
    if (!v.ok) return v.resposta
    await deps.banco.salvarModo(c.get('ownerId'), v.dados.modo)
    return c.json({ modo: v.dados.modo })
  })

  rotas.get('/recebidos', deps.autenticar, async (c) => c.json({ recebidos: await deps.banco.recebidos(c.get('ownerId')) }))

  rotas.post('/:conta/webhook', async (c) => {
    const conta = c.req.param('conta').toLowerCase()
    const segredo = UUID.test(conta) ? await deps.banco.segredoDaConta(conta) : null
    if (segredo === null) return responderErro(c, 404, 'conta_nao_encontrada', 'Não existe CRM de teste para essa conta.')

    // A assinatura é conferida em cima do corpo exatamente como chegou, antes de qualquer conversão.
    const corpo = await c.req.text()
    let payload: unknown = null
    try {
      payload = JSON.parse(corpo)
    } catch {
      payload = null
    }
    const evento = c.req.header('X-LeadRanker-Evento') ?? null
    const chave = c.req.header('Idempotency-Key') ?? null
    const conferencia = conferirAssinatura(
      segredo,
      Number(c.req.header('X-LeadRanker-Timestamp')),
      corpo,
      c.req.header('X-LeadRanker-Assinatura') ?? '',
      Math.floor(deps.agora().getTime() / 1000),
    )
    const assinaturaOk = conferencia === 'ok'
    const modo = await deps.banco.modo(conta)

    const responder = async (status: ContentfulStatusCode, json: object, repetido = false) => {
      const registrar = async () => {
        // Sem assinatura válida, registra a tentativa, mas não o conteúdo.
        await deps.banco.registrar(conta, {
          idempotency_key: assinaturaOk ? chave : (chave?.slice(0, 100) ?? null),
          evento: assinaturaOk ? evento : (evento?.slice(0, 100) ?? null),
          payload: assinaturaOk ? payload : null,
          assinatura_ok: assinaturaOk,
          repetido,
          status_respondido: status,
        })
        return c.json(json, status)
      }
      if (assinaturaOk) return registrar()

      const registrarSemAssinatura = async () => {
        const desde = new Date(deps.agora().getTime() - UMA_HORA_MS).toISOString()
        const total = await deps.banco.contarSemAssinatura(conta, desde)
        if (total >= LIMITE_SEM_ASSINATURA) {
          return responderErro(c, 429, 'limite_sem_assinatura', 'Limite de tentativas sem assinatura válida na última hora.')
        }
        return registrar()
      }

      const anterior = registrosPendentes.get(conta)
      const atual = anterior ? anterior.then(registrarSemAssinatura, registrarSemAssinatura) : registrarSemAssinatura()
      registrosPendentes.set(conta, atual)
      try {
        return await atual
      } finally {
        if (registrosPendentes.get(conta) === atual) registrosPendentes.delete(conta)
      }
    }

    if (modo === 'assinatura_401') return responder(401, { erro: 'assinatura recusada (modo de teste)' })
    if (!assinaturaOk) return responder(401, { erro: conferencia === 'expirada' ? 'assinatura expirada' : 'assinatura inválida' })

    // Idempotência: essa chave já foi aceita antes? Então não cria o lead de novo.
    if (chave && (await deps.banco.jaAceito(conta, chave))) return responder(200, { recebido: true, repetido: true }, true)
    if (payload === null) return responder(400, { erro: 'o corpo não é um JSON válido' })

    switch (modo) {
      case 'erro_500':
        return responder(500, { erro: 'erro interno (modo de teste)' })
      case 'recusar_422':
        return evento === 'ping' ? responder(200, { recebido: true }) : responder(422, { erro: 'telefone sem DDD' })
      case 'lento':
        await deps.esperar(12_000)
        return responder(200, { recebido: true })
      case 'instavel':
        return deps.aleatorio() < 0.5 ? responder(500, { erro: 'erro interno (instável)' }) : responder(200, { recebido: true })
      default:
        return responder(200, { recebido: true })
    }
  })

  return rotas
}

export const rotasCrmTeste = criarRotasCrmTeste()
