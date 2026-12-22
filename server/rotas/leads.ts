// Rotas de leads: listar, resumir, ver, editar, excluir, enviar e analisar. Todas pedem login (token de sessão ou chave lr_).
import { Hono, type MiddlewareHandler } from 'hono'
import { z } from 'zod'
import { autenticar as autenticarPadrao } from '../auth/autenticar.js'
import { lerCorpoJson } from '../http/corpo.js'
import { responderErro } from '../http/erro.js'
import { validar } from '../http/validar.js'
import { analisarLead, depsAnalisePadrao, perfilCompleto, type DepsAnalise, notaDoLead } from '../leads/analisarLead.js'
import { POR_PAGINA, repositorioLeads, type Lead, type RepositorioLeads } from '../leads/repositorio.js'
import { mensagemLimite } from '../limites.js'
import { avaliarConfianca } from '../qualidade/confianca.js'
import { normalizarTelefone } from '../qualidade/telefone.js'
import type { AnaliseSite } from '../site/analisarSite.js'
import type { Ambiente } from '../tipos.js'
import { depsEnviosPadrao, enviarLeads, type DepsEnvios } from './envios.js'

const ETAPA = z.enum(['novo', 'contatado', 'respondeu', 'fechou', 'perdido'], { error: 'Use novo, contatado, respondeu, fechou ou perdido.' })

const filtrosListagem = z.object({
  etapa: ETAPA.optional(),
  classificacao: z.enum(['quente', 'bom', 'medio', 'frio'], { error: 'Use quente, bom, medio ou frio.' }).optional(),
  nota_min: z.coerce.number({ error: 'Precisa ser um número de 0 a 100.' }).int('Precisa ser um número inteiro.').min(0, 'O mínimo é 0.').max(100, 'O máximo é 100.').optional(),
  enviado: z.enum(['sim', 'nao'], { error: 'Use sim ou nao.' }).optional(),
  pagina: z.coerce.number({ error: 'Precisa ser um número.' }).int('Precisa ser um número inteiro.').min(1, 'A primeira página é 1.').default(1),
})

const texto = (max: number) => z.string({ error: 'Precisa ser texto.' }).trim().max(max, `No máximo ${max} letras.`)

// .strict(): campo que não existe na lista dá 400, em vez de ser ignorado sem aviso.
// Sem isso, quem manda "telfone" (com erro de digitação) acharia que alterou o telefone.
const edicaoLead = z.strictObject(
  {
    etapa: ETAPA.optional(),
    ultimo_contato_em: z.iso
      .datetime({ offset: true, error: 'Use data e hora no formato ISO, ex.: 2026-12-16T14:30:00-03:00.' })
      .nullable()
      .optional(),
    mensagem: z.string({ error: 'Precisa ser texto.' }).max(2000, 'No máximo 2000 letras.').optional(),
    nome: texto(120).min(1, 'O nome não pode ficar vazio.').optional(),
    telefone: texto(40).nullable().optional(),
    whatsapp: texto(40).nullable().optional(),
    site: texto(300).optional(),
    instagram: texto(100).optional(),
    endereco: texto(200).optional(),
  },
  {
    error: (p) => {
      if (p.code === 'unrecognized_keys') return `Campo que não existe: ${p.keys.join(', ')}.`
      if (p.code === 'invalid_type') return 'Mande um objeto JSON, ex.: {"etapa": "contatado"}.'
      return undefined
    },
  },
)

const exclusao = z.strictObject(
  {
    lead_ids: z
      .array(z.uuid('Id de lead inválido.'), { error: 'Mande lead_ids: a lista de ids dos leads.' })
      .min(1, 'Mande pelo menos um lead.')
      .max(POR_PAGINA, `No máximo ${POR_PAGINA} leads por vez.`),
  },
  { error: (p) => (p.code === 'unrecognized_keys' ? `Campo que não existe: ${p.keys.join(', ')}.` : undefined) },
)

const CAMPOS_CONTATO = ['telefone', 'whatsapp', 'site', 'instagram', 'endereco'] as const
const SEM_DDD = {
  telefone: 'Telefone precisa ter DDD, ex.: (15) 99876-5432.',
  whatsapp: 'WhatsApp precisa ter DDD, ex.: (15) 99876-5432.',
}

export type DepsLeads = {
  autenticar: MiddlewareHandler<Ambiente>
  repo: RepositorioLeads
  analise?: DepsAnalise
  agora?: () => Date
  envios?: DepsEnvios
}

export function criarRotasLeads(deps: DepsLeads = { autenticar: autenticarPadrao, repo: repositorioLeads }) {
  const analise = deps.analise ?? depsAnalisePadrao
  const relogio = deps.agora ?? (() => new Date())
  const rotas = new Hono<Ambiente>()
  rotas.use('*', deps.autenticar)

  rotas.get('/', async (c) => {
    const v = validar(c, filtrosListagem, c.req.query())
    if (!v.ok) return v.resposta
    const filtros = Object.fromEntries(Object.entries(v.dados).filter(([, valor]) => valor !== undefined)) as typeof v.dados
    const { leads, total } = await deps.repo.listar(c.get('ownerId'), filtros)
    return c.json({ leads, pagina: filtros.pagina, total })
  })

  rotas.get('/resumo', async (c) => c.json(await deps.repo.contar(c.get('ownerId'))))

  rotas.get('/:id', async (c) => {
    const lead = await deps.repo.pegar(c.get('ownerId'), c.req.param('id'))
    if (!lead) return responderErro(c, 404, 'lead_nao_encontrado', 'Não achei esse lead.')
    return c.json({ lead })
  })

  rotas.post('/enviar', (c) => enviarLeads(c, deps.envios ?? depsEnviosPadrao))

  rotas.post('/excluir', async (c) => {
    const corpo = await lerCorpoJson(c)
    if (!corpo.ok) return corpo.resposta
    const v = validar(c, exclusao, corpo.dados)
    if (!v.ok) return v.resposta
    const excluidos = await deps.repo.excluir(c.get('ownerId'), [...new Set(v.dados.lead_ids)])
    if (excluidos.length === 0) return responderErro(c, 404, 'lead_nao_encontrado', 'Não achei esses leads.')
    return c.json({ excluidos })
  })

  // PATCH: muda só os campos que vierem. Dado de contato corrigido à mão passa a valer como "editado por você".
  rotas.patch('/:id', async (c) => {
    const corpo = await lerCorpoJson(c)
    if (!corpo.ok) return corpo.resposta
    const v = validar(c, edicaoLead, corpo.dados)
    if (!v.ok) return v.resposta
    const dados = v.dados
    if (Object.keys(dados).length === 0) {
      return responderErro(c, 400, 'dados_invalidos', 'Mande pelo menos um campo para alterar.')
    }

    const ownerId = c.get('ownerId')
    const id = c.req.param('id')
    const lead = await deps.repo.pegar(ownerId, id)
    if (!lead) return responderErro(c, 404, 'lead_nao_encontrado', 'Não achei esse lead.')

    const agora = relogio()
    const valores: Lead = { ...dados, atualizado_em: agora.toISOString() }

    for (const campo of ['telefone', 'whatsapp'] as const) {
      const bruto = dados[campo]
      if (bruto === undefined) continue
      if (!bruto) {
        valores[campo] = null
        continue
      }
      const normalizado = normalizarTelefone(bruto)
      if (!normalizado) return responderErro(c, 400, 'dados_invalidos', 'Confira os campos destacados.', { [campo]: SEM_DDD[campo] })
      valores[campo] = normalizado
    }

    if ((dados.etapa === 'contatado' || dados.etapa === 'respondeu') && dados.ultimo_contato_em === undefined) {
      valores.ultimo_contato_em = agora.toISOString()
    }

    const editadosAgora = CAMPOS_CONTATO.filter((campo) => dados[campo] !== undefined)
    if (editadosAgora.length && Array.isArray(lead.sugestoes)) {
      valores.sugestoes = lead.sugestoes.filter((s) => !editadosAgora.some((campo) => campo === s?.campo))
    }
    if (editadosAgora.length > 0 || dados.nome !== undefined) {
      const anteriores = Array.isArray(lead.editados) ? (lead.editados as string[]) : []
      const editados = [...new Set([...anteriores, ...editadosAgora])]
      // Trocou o endereço do site: o que foi visto no site antigo não vale mais.
      const trocouSite = dados.site !== undefined && dados.site !== lead.site
      const siteAntigo = lead.site_analise as AnaliseSite | null
      const site = trocouSite ? null : siteAntigo
      if (trocouSite) {
        valores.site_analise = null
        if (!editados.includes('whatsapp') && lead.whatsapp === siteAntigo?.whatsappSite) valores.whatsapp = null
      }
      const final = { ...lead, ...valores }
      valores.editados = editados
      const confianca = avaliarConfianca(
        {
          telefoneMapa: (final.telefone as string | null) ?? null,
          telefonesSite: site?.telefonesSite ?? [],
          whatsapp: (final.whatsapp as string | null) ?? null,
          whatsappSite: editados.includes('whatsapp') ? null : site?.whatsappSite ?? null,
          editadoEm: (lead.osm_editado_em as string | null) ?? null,
          site: String(final.site ?? ''),
          endereco: String(final.endereco ?? ''),
          instagram: String(final.instagram ?? ''),
          editados,
        },
        agora,
      )
      // Antes da análise, a nota depende do que a pessoa oferece. Sem o perfil, a conta segue neutra.
      const perfil = lead.ia ? null : await analise.lerPerfil(ownerId).catch(() => null)
      const nota = notaDoLead(final, site, confianca, agora, perfil?.oferta)
      Object.assign(valores, { confianca, nota: nota.nota, nota_partes: nota.partes, classificacao: nota.classificacao, motivos: nota.motivos })
    }

    const atualizado = await deps.repo.atualizar(ownerId, id, valores)
    if (!atualizado) return responderErro(c, 404, 'lead_nao_encontrado', 'Não achei esse lead.')
    return c.json({ lead: atualizado })
  })

  rotas.post('/:id/analisar', async (c) => {
    const ownerId = c.get('ownerId')
    const id = c.req.param('id')
    const lead = await deps.repo.pegar(ownerId, id)
    if (!lead) return responderErro(c, 404, 'lead_nao_encontrado', 'Não achei esse lead.')

    // Na demonstração os leads já vêm analisados; não gasta o mapa nem a IA.
    if (c.get('anonimo')) return c.json({ lead })

    const perfil = await analise.lerPerfil(ownerId)
    if (!perfilCompleto(perfil)) {
      return responderErro(c, 422, 'perfil_incompleto', "Preencha 'Meu perfil' antes de analisar com IA.")
    }
    const agora = analise.agora()
    const limite = await analise.verificarLimite(ownerId, agora)
    if (limite) {
      return responderErro(c, 429, 'limite_atingido', mensagemLimite('analise', agora, limite))
    }

    const { valores, avisoIa } = await analisarLead(lead, perfil, analise)
    const atualizado = await deps.repo.atualizar(ownerId, id, valores)
    if (!atualizado) return responderErro(c, 404, 'lead_nao_encontrado', 'Não achei esse lead.')
    return c.json(avisoIa ? { lead: atualizado, avisoIa } : { lead: atualizado })
  })

  return rotas
}

export const rotasLeads = criarRotasLeads()
