// Manda os arquivos feitos por gerar.ts para o Storage do Supabase, num espaço fechado ("empresas").
// Só o servidor do LeadRanker lê esse espaço. Rodar de novo troca os arquivos pelos novos.
// Uso, na raiz do projeto: npx tsx --env-file=.env scripts/polos/enviar.ts <saida>
import { createClient } from '@supabase/supabase-js'
import { readFile, readdir } from 'node:fs/promises'

const BALDE = 'empresas'
const AO_MESMO_TEMPO = 16
const saida = process.argv[2]
const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = process.env
if (!saida) throw new Error('Diga a pasta com os arquivos.')
if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) throw new Error('Faltam SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY.')
const { storage } = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } })

const { data: baldes, error } = await storage.listBuckets()
if (error) throw error
const balde = baldes.find((b) => b.name === BALDE)
if (balde?.public) throw new Error(`O espaço "${BALDE}" está aberto ao público. Feche antes de enviar.`)
if (!balde) {
  const criado = await storage.createBucket(BALDE, { public: false, fileSizeLimit: '20MB' })
  if (criado.error) throw criado.error
}

const caminhos = (await readdir(`${saida}/v1`, { recursive: true })).filter((c) => c.endsWith('.json.gz')).map((c) => `v1/${c.replaceAll('\\', '/')}`)
const falhas: string[] = []
let feitos = 0
async function enviar(caminho: string) {
  const corpo = await readFile(`${saida}/${caminho}`)
  for (let vez = 1; vez <= 3; vez++) {
    const r = await storage.from(BALDE).upload(caminho, corpo, { upsert: true, contentType: 'application/gzip' })
    if (!r.error) { feitos++; return }
    if (vez === 3) falhas.push(`${caminho}: ${r.error.message}`)
    else await new Promise((ok) => setTimeout(ok, 1000 * vez))
  }
}
const fila = [...caminhos]
await Promise.all(Array.from({ length: AO_MESMO_TEMPO }, async () => {
  for (let c = fila.pop(); c; c = fila.pop()) {
    await enviar(c)
    if (feitos % 500 === 0) console.log(`${feitos} de ${caminhos.length}`)
  }
}))
console.log(`Enviados ${feitos} de ${caminhos.length}.`)
if (falhas.length) { console.error(falhas.slice(0, 20).join('\n')); process.exitCode = 1 }
