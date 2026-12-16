// Teste de ponta a ponta contra o Supabase e o mapa de verdade, sem subir servidor.
// Cria um usuário de teste, busca, lista, repete a busca e apaga o usuário no fim.
// Rodar: npx tsx --env-file=.env scripts/testar-api.ts
import { randomBytes } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import { app } from '../server/app'
import { clienteServico } from '../server/db/servico'

const url = process.env.SUPABASE_URL!
const publica = process.env.SUPABASE_ANON_KEY!
const admin = clienteServico()

const email = `teste-${Date.now()}@exemplo.invalid`
const senha = randomBytes(18).toString('base64url')
const { data: criado, error: e1 } = await admin.auth.admin.createUser({ email, password: senha, email_confirm: true })
if (e1) throw e1
const id = criado.user.id

try {
  const { data: sessao, error: e2 } = await createClient(url, publica, { auth: { persistSession: false } }).auth.signInWithPassword({ email, password: senha })
  if (e2) throw e2
  const auth = { Authorization: `Bearer ${sessao.session!.access_token}` }
  const json = { ...auth, 'Content-Type': 'application/json' }

  const mostrar = async (rotulo: string, r: Response) => {
    const corpo = await r.json()
    const resumo = corpo.leads
      ? `${corpo.leads.length} leads; 1º: ${corpo.leads[0]?.nome} nota ${corpo.leads[0]?.nota} (${corpo.leads[0]?.classificacao}), etapa ${corpo.leads[0]?.etapa}${corpo.aviso ? `; aviso: ${corpo.aviso}` : ''}${corpo.total !== undefined ? `; total ${corpo.total}` : ''}`
      : JSON.stringify(corpo).slice(0, 200)
    console.log(`${rotulo} → ${r.status} ${resumo}`)
    return corpo
  }

  await mostrar('GET /api/saude', await app.request('/api/saude'))
  await mostrar('GET /api/leads sem token', await app.request('/api/leads'))
  await mostrar('POST /api/buscas cidade errada', await app.request('/api/buscas', { method: 'POST', headers: json, body: JSON.stringify({ cidade: 'Sorocabaxyzq', nicho: 'padaria', quantidade: 5 }) }))
  const busca = await mostrar('POST /api/buscas', await app.request('/api/buscas', { method: 'POST', headers: json, body: JSON.stringify({ cidade: 'Sorocaba', nicho: 'padaria', quantidade: 5 }) }))
  await mostrar('GET /api/leads?nota_min=50', await app.request('/api/leads?nota_min=50', { headers: auth }))

  const primeiro = busca.leads?.[0]
  if (primeiro) {
    await admin.from('leads').update({ etapa: 'contatado' }).eq('id', primeiro.id)
    await mostrar('POST /api/buscas de novo', await app.request('/api/buscas', { method: 'POST', headers: json, body: JSON.stringify({ cidade: 'Sorocaba', nicho: 'padaria', quantidade: 5 }) }))
    const { data } = await admin.from('leads').select('etapa').eq('id', primeiro.id).single()
    console.log(`etapa do 1º depois da busca repetida: ${data?.etapa} (esperado: contatado)`)
    await mostrar('POST analisar sem perfil', await app.request(`/api/leads/${primeiro.id}/analisar`, { method: 'POST', headers: auth }))
    await admin.from('perfis').insert({ owner_id: id, nome: 'Mario', empresa: 'PachBann', oferta: 'sites para negócios locais', cidade: 'Sorocaba' })
    const r = await app.request(`/api/leads/${primeiro.id}/analisar`, { method: 'POST', headers: auth })
    const analisado = await r.json()
    console.log(`POST analisar → ${r.status}; nota ${analisado.lead?.nota}; aviso: ${analisado.avisoIa ?? '(nenhum)'}`)
    console.log(`mensagem: ${analisado.lead?.mensagem}`)
  }
  await mostrar('GET /api/leads/<id aleatório>', await app.request('/api/leads/00000000-0000-0000-0000-000000000000', { headers: auth }))
} finally {
  await admin.auth.admin.deleteUser(id)
  console.log('usuário de teste apagado')
}
