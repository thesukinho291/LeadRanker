// Teste de ponta a ponta do envio ao CRM, no banco de verdade e com o servidor ligado:
// entra como visitante, envia leads para o CRM de teste, força erro, reenvia, usa chave de API
// e apaga o visitante no fim.  Rodar: npx tsx --env-file=.env scripts/testar-envio.ts
import { createClient } from '@supabase/supabase-js'

const base = process.argv[2] ?? 'http://localhost:5173'
const url = process.env.SUPABASE_URL!
const cliente = createClient(url, process.env.SUPABASE_ANON_KEY!, { auth: { persistSession: false } })
const admin = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } })

const { data, error } = await cliente.auth.signInAnonymously()
if (error || !data.session || !data.user) throw error ?? new Error('Não consegui entrar como visitante.')
const id = data.user.id
let token = data.session.access_token

async function pedir(metodo: string, caminho: string, corpo?: unknown, cabecalhos: Record<string, string> = {}) {
  const r = await fetch(`${base}/api${caminho}`, {
    method: metodo,
    headers: { Authorization: `Bearer ${token}`, ...(corpo ? { 'Content-Type': 'application/json' } : {}), ...cabecalhos },
    body: corpo ? JSON.stringify(corpo) : undefined,
  })
  const texto = await r.text()
  return { status: r.status, json: texto ? JSON.parse(texto) : null }
}

try {
  await pedir('POST', '/demo/iniciar')
  const { json: lista } = await pedir('GET', '/leads?enviado=nao')
  const [a, b] = lista.leads.slice(-2)
  console.log('leads ainda não enviados:', lista.total)

  const i = await pedir('GET', '/integracao')
  console.log('integração aponta para o CRM de teste:', i.json.integracao.webhook_url.endsWith(`/api/crm-teste/${id}/webhook`))

  let r = await pedir('POST', '/leads/enviar', { lead_ids: [a.id] })
  console.log('enviar (aceitar):', r.status, r.json.criados?.[0]?.status)

  r = await pedir('POST', '/leads/enviar', { lead_ids: [a.id] })
  console.log('enviar de novo:', r.status, r.json.erro?.codigo)

  const rec = await pedir('GET', '/crm-teste/recebidos')
  console.log('CRM recebeu:', rec.json.recebidos.length, '| assinatura conferiu:', rec.json.recebidos[0]?.assinatura_ok)

  await pedir('PUT', '/crm-teste/modo', { modo: 'erro_500' })
  r = await pedir('POST', '/leads/enviar', { lead_ids: [b.id] })
  const envioB = r.json.criados[0].envio_id
  console.log('enviar (erro_500):', r.status, r.json.criados[0].status)
  const det = await pedir('GET', `/envios/${envioB}`)
  console.log('detalhe:', det.json.motivo, '|', det.json.oQueFazer)

  await pedir('PUT', '/crm-teste/modo', { modo: 'recusar_422' })
  r = await pedir('POST', `/envios/${envioB}/reenviar`)
  console.log('reenviar (422):', r.status, r.json.envio.status, '|', r.json.envio.ultimo_erro)

  await pedir('PUT', '/crm-teste/modo', { modo: 'aceitar' })
  r = await pedir('POST', `/envios/${envioB}/reenviar`)
  console.log('reenviar (aceitar):', r.status, r.json.envio.status, '| tentativas:', r.json.envio.tentativas)

  const t = await pedir('POST', '/integracao/testar')
  console.log('testar conexão:', t.json.resultado.status)

  const ch = await pedir('POST', '/chaves')
  console.log('chave criada:', ch.status, ch.json.chave.startsWith('lr_'))
  token = ch.json.chave
  const comChave = await pedir('GET', '/leads')
  console.log('GET /leads com a chave:', comChave.status, comChave.json.total)
  const p = await pedir('PATCH', `/leads/${b.id}`, { etapa: 'contatado' })
  console.log('PATCH etapa:', p.status, p.json.lead.etapa, Boolean(p.json.lead.ultimo_contato_em))
  const trava = await pedir('PUT', '/integracao', { url: 'https://exemplo.com/webhook' })
  console.log('demo trocar URL:', trava.status, trava.json.erro?.codigo)
  await pedir('DELETE', `/chaves/${ch.json.id}`)
  console.log('chave revogada, de novo:', (await pedir('GET', '/leads')).status)

  token = process.env.INTERNO_SECRET!
  console.log('processar-envios:', JSON.stringify((await pedir('POST', '/interno/processar-envios')).json))
  token = 'errado'
  console.log('processar-envios sem segredo:', (await pedir('POST', '/interno/processar-envios')).status)
} finally {
  const { error: e } = await admin.auth.admin.deleteUser(id)
  console.log('visitante apagado:', !e)
}
