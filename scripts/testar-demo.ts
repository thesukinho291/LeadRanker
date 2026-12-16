// Teste de ponta a ponta da demonstração no banco de verdade: entra como visitante,
// chama a rota duas vezes, confere o que foi criado e apaga o visitante no fim.
// Rodar com o servidor ligado: npx tsx --env-file=.env scripts/testar-demo.ts
import { createClient } from '@supabase/supabase-js'

const url = process.env.SUPABASE_URL!
const base = process.argv[2] ?? 'http://localhost:5173'
const cliente = createClient(url, process.env.SUPABASE_ANON_KEY!, { auth: { persistSession: false } })
const admin = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } })

const { data, error } = await cliente.auth.signInAnonymously()
if (error || !data.session || !data.user) throw error ?? new Error('Não consegui entrar como visitante.')
const token = data.session.access_token
const id = data.user.id
const pedir = (metodo: string, caminho: string) =>
  fetch(`${base}/api${caminho}`, { method: metodo, headers: { Authorization: `Bearer ${token}` } })

try {
  console.log('iniciar:', (await pedir('POST', '/demo/iniciar')).status)
  console.log('iniciar de novo:', (await pedir('POST', '/demo/iniciar')).status)
  const l = await (await pedir('GET', '/leads')).json()
  console.log('leads:', l.total, '| primeiro:', l.leads?.[0]?.nome, l.leads?.[0]?.nota, l.leads?.[0]?.classificacao)
  const p = await (await pedir('GET', '/perfil')).json()
  console.log('perfil:', p.perfil?.nome, '/', p.perfil?.empresa)
  const { data: envios } = await admin.from('envios').select('status').eq('owner_id', id)
  console.log('envios:', envios?.map((e) => e.status).sort().join(', '))
  const { data: integ } = await admin.from('integracoes').select('webhook_url').eq('owner_id', id).single()
  console.log('webhook:', integ?.webhook_url?.replace(id, '<id do visitante>'))
} finally {
  const { error: e } = await admin.auth.admin.deleteUser(id)
  console.log('visitante apagado:', !e)
}
